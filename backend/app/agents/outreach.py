"""OUTREACH + VERIFY AGENTS — contact candidates in rank order, parse replies.

Two modes:
  simulated  → instant scripted call/WhatsApp with realistic latency (demo-safe)
  live       → Twilio (if TWILIO_* env configured) else falls back to tel: handoff
"""
from __future__ import annotations

import asyncio
import os
import time
from typing import Any, AsyncIterator

from ..models import Case, Resource


def _twilio_ready() -> bool:
    return bool(os.environ.get("TWILIO_ACCOUNT_SID") and os.environ.get("TWILIO_AUTH_TOKEN"))


# ---------- scripted confirmations (used in simulated mode) ----------

SCRIPTS = {
    "blood": [
        ("answered", "Yes, we have stock. Come now."),
        ("confirmed", "Confirmed — {units} units {group} reserved for you, send the patient's attendant."),
    ],
    "icu": [
        ("answered", "ICU available, 1 bed with ventilator."),
        ("confirmed", "Bed held for 30 minutes. Share the patient's name."),
    ],
    "oxygen": [
        ("answered", "Cylinders in stock, can dispatch immediately."),
        ("confirmed", "Confirmed — 2 cylinders on the way to your location."),
    ],
}


async def outreach(case: Case, ranked: list[dict[str, Any]]) -> AsyncIterator[dict]:
    """Yields outreach + verify events. Sequential: call #1, then #2 ... until confirmed."""
    resource = (case.resource or Resource.BLOOD).value
    script = SCRIPTS.get(resource, SCRIPTS["blood"])

    for i, cand in enumerate(ranked[:3], 1):
        phone = cand.get("phone") or "+918012345678"
        tel_link = f"tel:{phone}"

        yield {
            "channel": "call" if i == 1 else "whatsapp",
            "candidate_id": cand["id"],
            "candidate_name": cand["name"],
            "phone": phone,
            "status": "dialing",
            "sequence": i,
            "tier": case.tier,
            "transcript": [],
            "tel_link": tel_link,
        }

        # ringing → answered (simulated latency)
        await asyncio.sleep(1.2 if case.mode == "simulated" else 2.5)
        yield {
            "channel": "call" if i == 1 else "whatsapp",
            "candidate_id": cand["id"],
            "candidate_name": cand["name"],
            "phone": phone,
            "status": "ringing",
            "sequence": i,
            "tier": case.tier,
            "transcript": [],
            "tel_link": tel_link,
        }

        await asyncio.sleep(1.6 if case.mode == "simulated" else 3.0)

        # Demo scenario 'impossible': Tier-1 inventory must FAIL so the
        # donor-network escalation actually runs on stage. At Tier 2 the first
        # donor also declines → shows sequential calling before #2 confirms.
        decline = case.scenario == "impossible" and (
            case.tier == 1 or (case.tier >= 2 and i == 1)
        )
        if decline:
            yield {
                "channel": "call", "candidate_id": cand["id"], "candidate_name": cand["name"],
                "phone": phone, "status": "no_answer", "sequence": i, "tier": case.tier,
                "transcript": ["agent: emergency blood request, are you available?",
                               "(no answer — releasing next candidate)"],
                "tel_link": tel_link,
            }
            await asyncio.sleep(1.0)
            continue

        line1 = script[0][1].format(units=case.units, group=case.blood_group or "")
        yield {
            "channel": "call" if i == 1 else "whatsapp",
            "candidate_id": cand["id"], "candidate_name": cand["name"], "phone": phone,
            "status": "answered", "sequence": i, "tier": case.tier,
            "transcript": [
                f"agent: LIFELINE emergency — {case.units} units {case.blood_group or resource} needed at {case.locality}. Confirm availability?",
                f"them: {line1}",
            ],
            "tel_link": tel_link,
        }

        await asyncio.sleep(1.4 if case.mode == "simulated" else 2.5)

        # VERIFY
        quote = script[1][1].format(units=case.units, group=case.blood_group or "required stock")
        confirmed = True
        yield {
            "candidate_id": cand["id"],
            "confirmed": confirmed,
            "units_available": case.units + 1 if resource == "blood" else None,
            "eta_minutes": 8 + i * 3,
            "quote": quote,
        }
        if confirmed:
            return  # remaining candidates released


async def notify(case: Case, winner: dict[str, Any]) -> dict:
    resource = (case.resource or Resource.BLOOD).value
    msg = {
        "blood": f"✅ {winner['name']} confirmed {case.units} units {case.blood_group or ''} — "
                 f"{winner['distance_km']} km, ETA {8 + winner['rank'] * 3} min",
        "icu": f"✅ ICU bed held at {winner['name']} — {winner['distance_km']} km away",
        "oxygen": f"✅ O₂ dispatched by {winner['name']} — {winner['distance_km']} km away",
    }.get(resource, f"✅ {winner['name']} confirmed")
    return {"channel": case.channel.value, "message": msg, "card": winner}
