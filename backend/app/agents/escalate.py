"""ESCALATE AGENT — the 4-tier safety ladder."""
from __future__ import annotations

from typing import Any

from ..models import Case

TIER_ACTIONS = {
    1: "Tier 1 — querying live inventory (blood banks, hospitals, O₂ suppliers)",
    2: "Tier 2 — no confirmation: ACTIVATING REGISTERED DONOR NETWORK",
    3: "Tier 3 — widening radius + mobilising NGO / reciprocal-sharing network",
    4: "Tier 4 — SLA breach: HANDING OFF to human coordinator with full case file",
}


def escalate(case: Case, reason: str) -> dict[str, Any]:
    frm = case.tier
    case.tier = min(4, case.tier + 1)
    case.status = "escalated" if case.tier < 4 else "handoff"
    if case.tier >= 2:
        case.radius_km = min(100.0, case.radius_km * 2)
        case.geo_step += 1
    return {
        "from_tier": frm,
        "to_tier": case.tier,
        "reason": reason,
        "radius_km": case.radius_km,
        "action": TIER_ACTIONS[case.tier],
    }
