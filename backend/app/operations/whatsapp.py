"""Meta WhatsApp Cloud API webhook and durable, window-limited delivery."""
import asyncio
import hashlib
import hmac
import os
import re
import time
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from sqlalchemy import insert
from sqlalchemy.exc import IntegrityError
from . import store as db
from . import workflow as wf

router = APIRouter(prefix="/api/whatsapp", tags=["WhatsApp"])
HELP = ("LIFELINE coordination. Commands: NEW|resource|group|quantity|locality|urgency "
        "(example NEW|blood|O+|2|jayanagar|urgent). Use - for group with icu or oxygen. "
        "STATUS <case ID>. For emergencies contact local emergency services directly.")

def env(key):
    return os.getenv(key, "").strip()

def configured():
    try:
        ZoneInfo(env("WHATSAPP_ACCOUNT_TIMEZONE") or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return False
    return env("WHATSAPP_FREE_TIER_CONFIRMED").lower() == "true" and all(env(k) for k in ("WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN",
        "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID")) and bool(
        re.fullmatch(r"[0-9]+", env("WHATSAPP_PHONE_NUMBER_ID"))) and bool(
        re.fullmatch(r"v[0-9]+\.[0-9]+", env("WHATSAPP_GRAPH_VERSION") or "v24.0"))

def signature_ok(raw, signature):
    secret = env("WHATSAPP_APP_SECRET")
    if not secret:
        return False
    expected = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature or "")

def command(conn, phone, body):
    body = body.strip()
    parts = [p.strip() for p in body.split("|")]
    if len(parts) == 6 and parts[0].upper() == "NEW":
        try:
            qty = int(parts[3])
        except ValueError:
            raise wf.WorkflowError("Invalid quantity")
        group = None if parts[2] == "-" else parts[2].upper()
        cid = wf.new_case(conn, parts[1].lower(), group, qty, parts[4].lower(),
                          parts[5].lower(), owner=phone)
        return f"Request {cid} received for coordinator review. No resource is reserved yet."
    words = body.upper().split()
    if len(words) == 2 and words[0] == "STATUS":
        c = db.row(conn, db.cases, "id", words[1])
        if c and c["owner_phone"] == phone:
            return f"LIFELINE {c['id']}: {c['status']}."
        return "Request not found for this number."
    if len(words) == 4 and words[0] == "AVAILABLE":
        try:
            return wf.facility_reply(conn, phone, words[0], words[1], int(words[2]), int(words[3]))
        except ValueError:
            raise wf.WorkflowError("Invalid quantity or ETA")
    if len(words) == 2 and words[0] == "UNAVAILABLE":
        return wf.facility_reply(conn, phone, words[0], words[1])
    return HELP

def ingest(payload):
    if payload.get("object") != "whatsapp_business_account":
        return
    for entry in payload.get("entry", []):
        if not isinstance(entry, dict):
            continue
        for change in entry.get("changes", []):
            if not isinstance(change, dict) or change.get("field") != "messages":
                continue
            value = change.get("value") or {}
            if (value.get("metadata") or {}).get("phone_number_id") != env("WHATSAPP_PHONE_NUMBER_ID"):
                continue
            for status in value.get("statuses", []):
                if not isinstance(status, dict) or status.get("status") not in {"delivered", "read", "failed"}:
                    continue
                from sqlalchemy import update
                provider_id = status.get("id")
                if not isinstance(provider_id, str) or len(provider_id) > 200:
                    continue
                new_status = status["status"]
                prior = {"delivered": ("sent",), "read": ("sent", "delivered"),
                         "failed": ("sent",)}[new_status]
                with db.engine.begin() as conn:
                    conn.execute(update(db.outbox).where(db.outbox.c.provider_id == provider_id,
                        db.outbox.c.status.in_(prior)).values(
                        status="delivery_failed" if new_status == "failed" else new_status,
                        error="provider_delivery_failed" if new_status == "failed" else None))
            for msg in value.get("messages", []):
                if not isinstance(msg, dict):
                    continue
                mid = msg.get("id", "")
                phone = "+" + str(msg.get("from", ""))
                try:
                    stamp = int(msg.get("timestamp", 0))
                except (ValueError, TypeError):
                    continue
                now = time.time()
                if not isinstance(mid, str) or not 1 <= len(mid) <= 200 or not wf.phone_ok(phone):
                    continue
                if not 0 < stamp <= now + 60 or stamp < now - 86400:
                    continue
                with db.engine.begin() as conn:
                    try:
                        with conn.begin_nested():
                            conn.execute(insert(db.receipts).values(id=mid, created_at=now))
                    except IntegrityError:
                        continue
                    db.touch_contact(conn, phone, min(stamp, now))
                    from sqlalchemy import select, func
                    recent = conn.execute(select(func.count()).select_from(db.outbox).where(
                        db.outbox.c.phone == phone, db.outbox.c.created_at > now - 3600)).scalar_one()
                    if recent >= 12:
                        continue
                    body = (msg.get("text") or {}).get("body", "") if msg.get("type") == "text" else ""
                    if not isinstance(body, str) or len(body) > 500:
                        body = ""
                    try:
                        reply = command(conn, phone, body)
                    except wf.WorkflowError as exc:
                        reply = str(exc) + ". " + HELP
                    db.enqueue(conn, phone, reply)

@router.get("/webhook")
async def verify(request: Request):
    q = request.query_params
    token = env("WHATSAPP_VERIFY_TOKEN")
    if q.get("hub.mode") != "subscribe" or not token or not hmac.compare_digest(
            q.get("hub.verify_token", "").encode(), token.encode()):
        raise HTTPException(403, "Verification failed")
    return Response(q.get("hub.challenge", ""), media_type="text/plain")

@router.post("/webhook")
async def webhook(request: Request):
    if not configured():
        raise HTTPException(503, "WhatsApp is not configured")
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > 1048576:
            raise HTTPException(413, "Payload too large")
    raw = bytes(data)
    if not signature_ok(raw, request.headers.get("X-Hub-Signature-256")):
        raise HTTPException(403, "Invalid signature")
    import json
    try:
        payload = json.loads(raw)
        if not isinstance(payload, dict):
            raise ValueError()
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(400, "Invalid payload")
    await asyncio.to_thread(ingest, payload)
    return {"ok": True}

def permitted(item):
    with db.engine.begin() as conn:
        # Count every attempted send, including uncertain and failed attempts.
        # This assumes a dedicated business number and one worker.
        from sqlalchemy import select, func
        local = datetime.now(ZoneInfo(env("WHATSAPP_ACCOUNT_TIMEZONE") or "Asia/Kolkata"))
        month_start = local.replace(day=1, hour=0, minute=0, second=0, microsecond=0).timestamp()
        attempts = conn.execute(select(func.count()).select_from(db.outbox)
            .where(db.outbox.c.attempted_at >= month_start)).scalar_one()
        if attempts > 900:
            return False
        if not db.in_window(conn, item["phone"]):
            return False
        if item["kind"] == "outreach":
            c = db.row(conn, db.cases, "id", item["case_id"])
            if not c or c["status"] != "awaiting_response" or not c["facility_id"]:
                return False
            f = db.row(conn, db.facilities, "id", c["facility_id"])
            return bool(f and f["opt_in"] and f["phone"] == item["phone"])
        return True

async def deliver_one(client):
    item = await asyncio.to_thread(db.claim)
    if not item:
        return False
    if not await asyncio.to_thread(permitted, item):
        await asyncio.to_thread(db.finish, item["id"], "failed", "window_closed_or_request_changed")
        return True
    version = env("WHATSAPP_GRAPH_VERSION") or "v24.0"
    url = f"https://graph.facebook.com/{version}/{env('WHATSAPP_PHONE_NUMBER_ID')}/messages"
    try:
        r = await client.post(url, headers={"Authorization": "Bearer " + env("WHATSAPP_ACCESS_TOKEN")},
            json={"messaging_product": "whatsapp", "to": item["phone"][1:],
                  "type": "text", "text": {"body": item["body"]}})
        if r.is_success:
            provider_id = (r.json().get("messages") or [{}])[0].get("id")
            if not isinstance(provider_id, str) or not provider_id:
                await asyncio.to_thread(db.finish, item["id"], "unknown", "provider_id_missing")
                return True
            await asyncio.to_thread(db.finish, item["id"], "sent", None, provider_id)
        elif r.status_code >= 500:
            await asyncio.to_thread(db.finish, item["id"], "unknown", "provider_server_error")
        else:
            await asyncio.to_thread(db.finish, item["id"], "failed", "provider_http_" + str(r.status_code))
    except (httpx.HTTPError, ValueError, IndexError):
        await asyncio.to_thread(db.finish, item["id"], "unknown", "provider_result_unverified")
    return True

async def worker():
    if not configured():
        return
    # One process per deployment. A crash during a send leaves an uncertain outcome.
    from sqlalchemy import update
    with db.engine.begin() as conn:
        conn.execute(update(db.outbox).where(db.outbox.c.status == "sending")
                     .values(status="unknown", error="interrupted_send"))
    async with httpx.AsyncClient(timeout=15) as client:
        while True:
            try:
                if not await deliver_one(client):
                    await asyncio.sleep(2)
            except asyncio.CancelledError:
                raise
            except Exception:
                # Avoid logging provider payloads or credentials.
                await asyncio.sleep(5)
