"""Protected coordinator API. Shared-key access is intended for a limited pilot."""
import time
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
