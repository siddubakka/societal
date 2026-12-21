"""Protected coordinator API. Shared-key access is intended for a limited pilot."""
import time
from sqlalchemy import insert, update
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from . import store as db, workflow as wf
from .auth import principal as authorized

router = APIRouter(prefix="/api/ops", tags=["Coordinator"])

def with_review_age(record):
    result = {k: v for k, v in record.items() if k != "owner_phone"}
    # Pilot coordination targets, not clinical triage thresholds.
    target = {"emergency": 5, "urgent": 15, "routine": 60}[record["urgency"]]
    result["review_target_minutes"] = target
    result["review_due"] = record["status"] not in {"confirmed", "handoff"} and (
        time.time() - record["created_at"] >= target * 60)
    return result

class CaseInput(BaseModel):
    resource: Literal["blood", "icu", "oxygen"]
    blood_group: str | None = None
    quantity: int = Field(ge=1, le=100)
    locality: str = Field(min_length=1, max_length=80)
    urgency: Literal["routine", "urgent", "emergency"]

class FacilityInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=20)
    resource: Literal["blood", "icu", "oxygen"]
    blood_group: str | None = None
    quantity: int = Field(ge=0, le=1000)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    opt_in: bool

class DonorInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=20)
    blood_group: Literal["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    consent_to_contact: bool

class OutreachInput(BaseModel):
    facility_id: str = Field(max_length=40)

class DecisionInput(BaseModel):
    decision: Literal["confirmed", "handoff"]
    note: str = Field(min_length=3, max_length=500)

class ResetInput(BaseModel):
    note: str = Field(min_length=3, max_length=500)

def transact(fn):
    try:
        with db.engine.begin() as conn:
            return fn(conn)
    except wf.WorkflowError as exc:
        raise HTTPException(400, str(exc))
    except IntegrityError:
        raise HTTPException(409, "A conflicting record already exists")

@router.get("/localities", dependencies=[Depends(authorized)])
def localities():
    return sorted(wf.LOCALITIES)

@router.post("/cases", dependencies=[Depends(authorized)])
def create_case(body: CaseInput, actor=Depends(authorized)):
    cid = transact(lambda conn: wf.new_case(conn, body.resource, body.blood_group,
        body.quantity, body.locality.strip().lower(), body.urgency, operator=actor["email"]))
    return {"id": cid}

@router.post("/facilities", dependencies=[Depends(authorized)])
def register(body: FacilityInput, actor=Depends(authorized)):
    fid = transact(lambda conn: wf.register_facility(conn, body, actor["email"]))
    return {"id": fid}

@router.get("/donors", dependencies=[Depends(authorized)])
def list_donors():
    with db.engine.begin() as conn:
        return [dict(row) for row in conn.execute(
            select(db.donors).order_by(db.donors.c.updated_at.desc())).mappings()]

@router.post("/donors", dependencies=[Depends(authorized)])
def register_donor(body: DonorInput, actor=Depends(authorized)):
    if not body.consent_to_contact:
        raise HTTPException(400, "The donor must explicitly consent to coordinator contact.")
    if not wf.phone_ok(body.phone):
        raise HTTPException(400, "Enter the donor number with country code.")
    if not 12.6 <= body.lat <= 13.4 or not 77.2 <= body.lng <= 77.9:
        raise HTTPException(400, "Donor must be within the Bengaluru service area.")
    donor_id = db.uid()
    try:
        with db.engine.begin() as conn:
            conn.execute(insert(db.donors).values(
                id=donor_id, name=body.name.strip(), phone=body.phone.strip(),
                blood_group=body.blood_group, lat=body.lat, lng=body.lng,
                opt_in=True, updated_at=time.time()))
            db.log(conn, "donor_registered", operator=actor["email"], donor_id=donor_id,
                   consent_to_contact=True)
    except IntegrityError:
        raise HTTPException(409, "This donor number is already registered.")
    return {"id": donor_id}

@router.post("/donors/{donor_id}/withdraw", dependencies=[Depends(authorized)])
def withdraw_donor(donor_id: str, actor=Depends(authorized)):
    with db.engine.begin() as conn:
        donor = db.row(conn, db.donors, "id", donor_id, lock=True)
        if not donor:
            raise HTTPException(404, "Donor not found")
        conn.execute(update(db.donors).where(db.donors.c.id == donor_id)
                     .values(opt_in=False, updated_at=time.time()))
        db.log(conn, "donor_contact_withdrawn", operator=actor["email"], donor_id=donor_id)
    return {"ok": True}

@router.get("/matches/{match_id}", dependencies=[Depends(authorized)])
def match_for_coordinator(match_id: str):
    from . import matching
    result = matching.coordinator_match(match_id)
    if not result:
        raise HTTPException(404, "Search expired or is unavailable. Run the match again.")
    return result

@router.post("/matches/{match_id}/donors/{donor_id}/call", dependencies=[Depends(authorized)])
async def call_matched_donor(match_id: str, donor_id: str, actor=Depends(authorized)):
    from . import matching
    result = matching.coordinator_match(match_id)
    if not result:
        raise HTTPException(404, "Search expired or is unavailable. Run the match again.")
    candidate = next((candidate for candidate in result["donors"] if candidate["id"] == donor_id), None)
    if not candidate:
        raise HTTPException(403, "This donor is not a matched lead for the current search.")
    if candidate.get("simulated"):
        raise HTTPException(409, "Simulated demo donors are display-only and cannot be called.")
    with db.engine.begin() as conn:
        donor = db.row(conn, db.donors, "id", donor_id)
    if not donor or not donor["opt_in"]:
        raise HTTPException(409, "The donor withdrew contact consent or is no longer available.")
    request = result["parsed"]
    context = "A coordinator is contacting you about a possible {} {} blood donation request near {}."
    context = context.format(request["quantity"], request["blood_group"], result["location"].get("locality") or "Bengaluru")
    from ..channels.voice_demo import start_registered_donor_call
    try:
        session = await start_registered_donor_call(donor["phone"], donor["blood_group"], context)
    except HTTPException as exc:
        with db.engine.begin() as conn:
            db.log(conn, "donor_call_not_started", match_id=match_id, operator=actor["email"],
                   donor_id=donor_id, reason=exc.detail)
        raise
    with db.engine.begin() as conn:
        db.log(conn, "donor_call_started", match_id=match_id, operator=actor["email"],
               donor_id=donor_id, voice_session_id=session["id"])
    return {"status": session["status"], "voice_session_id": session["id"]}

@router.post("/matches/{match_id}/demo-call", dependencies=[Depends(authorized)])
async def call_whitefield_demo_recipient(match_id: str, actor=Depends(authorized)):
    """Staff-triggered fallback call to the one recipient configured for the demo."""
    from . import matching
    from ..channels import voice_demo
    result = matching.coordinator_match(match_id)
    if not result:
        raise HTTPException(404, "Search expired or is unavailable. Run the match again.")
    if result["parsed"]["resource"] != "blood" or (
            result["location"].get("locality") or "").strip().lower() != "whitefield":
        raise HTTPException(400, "The demo call is only available for a Whitefield blood search.")
    if result.get("verified_partner_match"):
        raise HTTPException(409, "A fresh, adequate partner report exists. The demo fallback call is disabled.")
    if (result.get("demo_call") or {}).get("status") == "started":
        raise HTTPException(409, "The automatic Whitefield demo call was already requested for this search.")
    phone = voice_demo.env("DEMO_PHONE_NUMBER")
    if not phone:
        raise HTTPException(503, "The demo recipient is not configured on the server.")
    request = result["parsed"]
    context = ("No fresh, adequate real partner inventory report was found for a demo request near Whitefield. "
               "A coordinator is asking whether the configured demo volunteer is willing and available to help. "
               "The volunteer's blood group and eligibility are not known; do not assume either. "
               "Request: {} units of {} blood.".format(request["quantity"], request["blood_group"]))
    try:
        session = await voice_demo.start_registered_donor_call(
            phone, request["blood_group"], context)
    except HTTPException as exc:
        with db.engine.begin() as conn:
            db.log(conn, "whitefield_demo_call_not_started", match_id=match_id,
                   operator=actor["email"], reason=exc.detail)
        raise
    with db.engine.begin() as conn:
        db.log(conn, "whitefield_demo_call_started", match_id=match_id,
               operator=actor["email"], voice_session_id=session["id"])
    return {"status": session["status"], "voice_session_id": session["id"]}

@router.get("/voice-sessions/{session_id}", dependencies=[Depends(authorized)])
def voice_session_status(session_id: str):
    from ..channels import voice_demo
    session = voice_demo.SESSIONS.get(session_id)
    if not session:
        raise HTTPException(404, "Voice session expired or unavailable")
    return voice_demo.public_session(session)

@router.get("/cases", dependencies=[Depends(authorized)])
def list_cases():
    from sqlalchemy import case as sql_case
    with db.engine.begin() as conn:
        closed = db.cases.c.status.in_(("confirmed", "handoff"))
        priority = sql_case({"emergency": 0, "urgent": 1, "routine": 2}, value=db.cases.c.urgency, else_=3)
        rows = conn.execute(select(db.cases).order_by(closed, priority,
            sql_case((closed, -db.cases.c.created_at), else_=db.cases.c.created_at)).limit(100)).mappings()
        return [with_review_age(r) for r in rows]

@router.get("/cases/{cid}", dependencies=[Depends(authorized)])
def detail(cid: str):
    with db.engine.begin() as conn:
        c = db.row(conn, db.cases, "id", cid)
        if not c:
            raise HTTPException(404, "Case not found")
        history = conn.execute(select(db.audit).where(db.audit.c.case_id == cid)
            .order_by(db.audit.c.created_at)).mappings()
        return {"case": with_review_age(c),
                "candidates": wf.candidates(conn, c), "audit": [dict(r) for r in history]}

@router.post("/cases/{cid}/outreach", dependencies=[Depends(authorized)])
def outreach(cid: str, body: OutreachInput, actor=Depends(authorized)):
    from .whatsapp import configured
    if not configured():
        raise HTTPException(503, "WhatsApp free-tier delivery is not configured")
    transact(lambda conn: wf.request_availability(conn, cid, body.facility_id, actor["email"]))
    return {"status": "awaiting_response"}

@router.post("/cases/{cid}/decision", dependencies=[Depends(authorized)])
def decision(cid: str, body: DecisionInput, actor=Depends(authorized)):
    transact(lambda conn: wf.finalize(conn, cid, body.decision, body.note, actor["email"]))
    return {"status": body.decision}

@router.post("/cases/{cid}/reset", dependencies=[Depends(authorized)])
def reset(cid: str, body: ResetInput, actor=Depends(authorized)):
    from sqlalchemy import update
    def action(conn):
        c = db.row(conn, db.cases, "id", cid, lock=True)
        if not c or c["status"] != "awaiting_response":
            raise wf.WorkflowError("Only pending outreach can be reset")
        conn.execute(update(db.outbox).where(db.outbox.c.case_id == cid,
            db.outbox.c.kind == "outreach", db.outbox.c.status == "queued")
            .values(status="failed", error="outreach_reset"))
        import time
        conn.execute(update(db.cases).where(db.cases.c.id == cid).values(
            status="awaiting_review", facility_id=None, updated_at=time.time()))
        db.log(conn, "outreach_reset", cid, operator=actor["email"], note=body.note)
    transact(action)
    return {"status": "awaiting_review"}

@router.get("/outbox", dependencies=[Depends(authorized)])
def delivery_status():
    with db.engine.begin() as conn:
        rows = conn.execute(select(db.outbox.c.id, db.outbox.c.case_id, db.outbox.c.kind,
            db.outbox.c.status, db.outbox.c.error, db.outbox.c.created_at)
            .order_by(db.outbox.c.created_at.desc()).limit(100)).mappings()
        return [dict(r) for r in rows]
