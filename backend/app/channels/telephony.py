"""Channel adapters: Twilio Voice/WhatsApp (live) vs simulated + tel: fallback.

Zero-cost demo strategy:
  - Twilio free trial (75 voice min / 100 WhatsApp msgs, no card) when env set
  - otherwise: simulated events + `tel:` link handoff to the phone's dialer
"""
from __future__ import annotations

import base64
import os
from typing import Any


def twilio_ready() -> bool:
    return bool(os.environ.get("TWILIO_ACCOUNT_SID") and os.environ.get("TWILIO_AUTH_TOKEN"))


def whatsapp_ready() -> bool:
    return twilio_ready() and bool(os.environ.get("TWILIO_WHATSAPP_FROM"))


async def place_call(to: str, message: str) -> dict[str, Any]:
    """Live call via Twilio trial. Returns status dict; never raises."""
    if not twilio_ready():
        return {"status": "simulated", "tel_link": f"tel:{to}"}
    try:
        import httpx
        sid = os.environ["TWILIO_ACCOUNT_SID"]
        token = os.environ["TWILIO_AUTH_TOKEN"]
        from_ = os.environ.get("TWILIO_FROM", "")
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Calls.json",
                auth=(sid, token),
                data={"To": to, "From": from_, "Twiml": f"<Response><Say>{message}</Say></Response>"},
            )
            if r.status_code == 201:
                return {"status": "dialing", "call_sid": r.json().get("sid"), "tel_link": f"tel:{to}"}
            return {"status": "error", "detail": r.text[:200], "tel_link": f"tel:{to}"}
    except Exception as e:  # network fail → instant fallback, never breaks the demo
        return {"status": "fallback", "detail": str(e)[:200], "tel_link": f"tel:{to}"}


async def send_whatsapp(to: str, body: str) -> dict[str, Any]:
    if not whatsapp_ready():
        return {"status": "simulated"}
    try:
        import httpx
        sid = os.environ["TWILIO_ACCOUNT_SID"]
        token = os.environ["TWILIO_AUTH_TOKEN"]
        from_ = os.environ["TWILIO_WHATSAND_FROM" if False else "TWILIO_WHATSAPP_FROM"]
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                auth=(sid, token),
                data={"To": f"whatsapp:{to}", "From": f"whatsapp:{from_}", "Body": body},
            )
            return {"status": "sent" if r.status_code == 201 else "error"}
    except Exception as e:
        return {"status": "fallback", "detail": str(e)[:200]}
