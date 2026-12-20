"""Human-reviewed coordination. No clinical eligibility or dispatch decisions."""
import re
import time
from sqlalchemy import select, insert, update, func
from . import store as db
from ..agents.geo import haversine
from ..data.seed import LOCALITIES

RESOURCES = {"blood", "icu", "oxygen"}
GROUPS = {"O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"}
URGENCIES = {"routine", "urgent", "emergency"}

class WorkflowError(ValueError):
    pass

def validate(resource, group, quantity, locality=None, urgency=None):
    if resource not in RESOURCES or not 1 <= quantity <= 100:
        raise WorkflowError("Invalid resource or quantity")
    if (resource == "blood" and group not in GROUPS) or (resource != "blood" and group):
        raise WorkflowError("Blood group is required only for blood requests")
    if locality is not None and locality not in LOCALITIES:
        raise WorkflowError("Unsupported Bengaluru locality")
    if urgency is not None and urgency not in URGENCIES:
        raise WorkflowError("Invalid urgency")

def phone_ok(phone):
    return bool(re.fullmatch(r"\+[1-9][0-9]{7,14}", phone or ""))

def new_case(conn, resource, group, quantity, locality, urgency, owner=None, operator=None):
    validate(resource, group, quantity, locality, urgency)
    if not locality or not urgency:
        raise WorkflowError("Locality and urgency are required")
    if owner and not phone_ok(owner):
        raise WorkflowError("Invalid phone")
    if owner:
        count = conn.execute(select(func.count()).select_from(db.cases).where(
            db.cases.c.owner_phone == owner, db.cases.c.created_at > time.time() - 3600)).scalar_one()
        if count >= 5:
            raise WorkflowError("Request limit reached; contact your coordinator")
    cid = "LF-" + db.uid().upper()
    now = time.time()
    conn.execute(insert(db.cases).values(id=cid, resource=resource, blood_group=group,
        quantity=quantity, locality=locality, urgency=urgency, owner_phone=owner,
        status="awaiting_review", created_at=now, updated_at=now))
    db.log(conn, "case_created", cid, source="whatsapp" if owner else "staff", operator=operator)
    return cid

def register_facility(conn, data, operator):
    validate(data.resource, data.blood_group, 1)
    if not 0 <= data.quantity <= 1000 or not phone_ok(data.phone):
        raise WorkflowError("Invalid facility quantity or phone")
    if not 12.6 <= data.lat <= 13.4 or not 77.2 <= data.lng <= 77.9:
        raise WorkflowError("Facility must be in the Bengaluru service area")
    service_key = data.resource + ":" + (data.blood_group or "-")
    found = conn.execute(select(db.facilities).where(db.facilities.c.phone == data.phone,
        db.facilities.c.service_key == service_key).with_for_update()).mappings().first()
    old = dict(found) if found else None
    if not data.opt_in and not old:
        raise WorkflowError("Record facility consent before registration")
    vals = dict(name=data.name, phone=data.phone, service_key=service_key,
                resource=data.resource, blood_group=data.blood_group,
                quantity=data.quantity, lat=data.lat, lng=data.lng, opt_in=data.opt_in, updated_at=time.time())
    if old:
        fid = old["id"]
        conn.execute(update(db.facilities).where(db.facilities.c.id == fid).values(**vals))
    else:
        fid = db.uid()
        conn.execute(insert(db.facilities).values(id=fid, **vals))
    db.log(conn, "facility_updated" if old else "facility_registered", facility_id=fid, operator=operator)
    return fid

def candidates(conn, case):
    lat, lng = LOCALITIES[case["locality"]]
    result = []
    for f in conn.execute(select(db.facilities)).mappings():
        if not f["opt_in"] or f["resource"] != case["resource"] or f["blood_group"] != case["blood_group"]:
            continue
        distance = haversine(lat, lng, f["lat"], f["lng"])
        age = max(0, (time.time() - f["updated_at"]) / 60)
        result.append({"id": f["id"], "name": f["name"], "distance_km": round(distance, 2),
            "reported_quantity": f["quantity"], "age_minutes": round(age, 1),
            "stale": age > 60, "can_message": db.in_window(conn, f["phone"])})
    return sorted(result, key=lambda f: (f["stale"], f["reported_quantity"] < case["quantity"],
                                          f["distance_km"], f["age_minutes"]))

def request_availability(conn, cid, fid, operator):
    c = db.row(conn, db.cases, "id", cid, lock=True)
    f = db.row(conn, db.facilities, "id", fid, lock=True)
    if not c or not f:
        raise WorkflowError("Case or facility not found")
    if c["status"] not in {"awaiting_review", "response_received"}:
        raise WorkflowError("Case is not ready for outreach")
    if not f["opt_in"] or f["resource"] != c["resource"] or f["blood_group"] != c["blood_group"]:
        raise WorkflowError("Facility does not match the request")
    if not db.in_window(conn, f["phone"]):
        raise WorkflowError("Facility must message the business within the last 24 hours")
    conn.execute(update(db.cases).where(db.cases.c.id == cid).values(status="awaiting_response",
        facility_id=fid, response_quantity=None, response_eta=None, updated_at=time.time()))
    db.enqueue(conn, f["phone"], f"LIFELINE availability check {cid}: {c['resource']} "
        f"{c['blood_group'] or ''}, quantity {c['quantity']}. Reply AVAILABLE {cid} <quantity> <ETA minutes> "
        f"or UNAVAILABLE {cid}. Please verify current availability.", cid, "outreach")
    db.log(conn, "outreach_queued", cid, facility_id=fid, operator=operator)

def facility_reply(conn, phone, command, cid, quantity=None, eta=None):
    c = db.row(conn, db.cases, "id", cid, lock=True)
    if not c or c["status"] != "awaiting_response" or not c["facility_id"]:
        raise WorkflowError("No matching pending request")
    f = db.row(conn, db.facilities, "id", c["facility_id"])
    if not f or f["phone"] != phone or not f["opt_in"]:
        raise WorkflowError("No matching pending request")
    if command == "AVAILABLE":
        if quantity is None or eta is None or not 1 <= quantity <= 1000 or not 0 <= eta <= 1440:
            raise WorkflowError("Invalid quantity or ETA")
        status = "response_received"
    else:
        status = "awaiting_review"
    conn.execute(update(db.cases).where(db.cases.c.id == cid).values(status=status,
        response_quantity=quantity, response_eta=eta, updated_at=time.time()))
    db.log(conn, "facility_response", cid, facility_id=f["id"], response=command,
           quantity=quantity, eta=eta)
    return "Response recorded for coordinator review."

def finalize(conn, cid, decision, note, operator):
    c = db.row(conn, db.cases, "id", cid, lock=True)
    if not c or c["status"] in {"confirmed", "handoff"}:
        raise WorkflowError("Case not found or already closed")
    if decision == "confirmed" and (c["status"] != "response_received" or
            (c["response_quantity"] or 0) < c["quantity"]):
        raise WorkflowError("A sufficient facility response is required")
    if decision not in {"confirmed", "handoff"} or not note.strip():
        raise WorkflowError("Decision and review note required")
    conn.execute(update(db.cases).where(db.cases.c.id == cid).values(status=decision, updated_at=time.time()))
    db.log(conn, "human_" + decision, cid, operator=operator, note=note)
    if c["owner_phone"] and db.in_window(conn, c["owner_phone"]):
        db.enqueue(conn, c["owner_phone"], f"LIFELINE {cid} status: {decision}. "
                   "A coordinator has reviewed this request. Contact your care team for next steps.")
