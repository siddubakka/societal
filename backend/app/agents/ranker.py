"""RANKER AGENT — weighted multi-factor score with full decomposition.

SCORE = w1·stockFit + w2·proximity + w3·freshness + w4·compatibility
      + w5·trust + w6·responseHistory + w7·capacityFit        (weights sum to 1.0)
"""
from __future__ import annotations

import math
import time
from typing import Any

from ..models import Case, Resource

WEIGHTS: dict[str, float] = {
    "stockFit": 0.22,
    "proximity": 0.18,
    "compatibility": 0.16,
    "freshness": 0.12,
    "trust": 0.12,
    "responseHistory": 0.10,
    "capacityFit": 0.10,
}


def _proximity(distance_km: float, radius_km: float) -> float:
    return math.exp(-distance_km / max(radius_km, 1.0))


def _freshness(age_min: float | None) -> float:
    if age_min is None:
        return 0.5
    if age_min <= 5:
        return 1.0
    if age_min >= 360:
        return 0.15
    return max(0.15, 1.0 - (age_min - 5) / 355 * 0.85)


def _stock_fit(cand: dict[str, Any], case: Case) -> float:
    if case.resource == Resource.BLOOD:
        stock = cand.get("stock", {})
        if not stock:
            return 0.55  # hospital blood centre — capacity, not counted stock
        have = stock.get(case.blood_group or "", 0)
        if have >= case.units:
            return 1.0
        if have > 0:
            return 0.5 + 0.4 * (have / max(case.units, 1))
        # compatible substitutes present? (donors who can give TO this group)
        from ..data.seed import COMPAT
        donors_ok = {g for g, recips in COMPAT.items() if (case.blood_group or "O+") in recips}
        subs = [g for g in donors_ok if stock.get(g, 0) > 0]
        return 0.35 + 0.2 * min(1.0, sum(stock[g] for g in subs) / max(case.units, 1))
    if case.resource == Resource.ICU:
        beds = cand.get("icu_beds", 0)
        return 1.0 if beds >= 3 else 0.7 if beds >= 1 else 0.4
    if case.resource == Resource.OXYGEN:
        o2 = cand.get("oxygen", {})
        if not o2:
            return 0.3
        avail = min(o2["lpm"], o2["cylinders"] * 40)
        need = (case.oxygen_lpm or 5.0) * 6
        return min(1.0, avail / need)
    return 0.5


def _capacity_fit(cand: dict[str, Any], case: Case) -> float:
    if case.resource == Resource.ICU:
        vents = cand.get("vent_available", 0)
        return 1.0 if vents >= 2 else 0.6 if vents >= 1 else 0.35
    if case.resource == Resource.OXYGEN:
        o2 = cand.get("oxygen", {})
        return min(1.0, o2.get("lpm", 0) / 1500) if o2 else 0.3
    # blood: licensed facility + donor eligibility (56-day rule)
    if cand["kind"] == "donor":
        days = cand.get("last_donation_days", 0)
        return 1.0 if days >= 56 else 0.2
    return 0.9 if cand.get("licensed") else 0.5


def rank(case: Case, pool: list[dict[str, Any]]) -> list[dict[str, Any]]:
    scored: list[dict[str, Any]] = []
    for c in pool:
        factors = {
            "stockFit": _stock_fit(c, case),
            "proximity": _proximity(c.get("distance_km", 25.0), case.radius_km),
            "freshness": _freshness(c.get("freshness_min")),
            "compatibility": float(c.get("compatibility", 0.5)),
            "trust": float(c.get("trust", 0.6)),
            "responseHistory": float(c.get("response", 0.6)),
            "capacityFit": _capacity_fit(c, case),
        }
        score = round(100 * sum(WEIGHTS[k] * factors[k] for k in WEIGHTS), 1)

        why: list[str] = []
        if case.resource == Resource.BLOOD and c.get("stock"):
            have = c["stock"].get(case.blood_group or "", 0)
            if have:
                why.append(f"{have} units {case.blood_group} available (need {case.units})")
            else:
                subs = [g for g, n in c["stock"].items() if n > 0][:2]
                if subs:
                    why.append(f"compatible substitutes: {', '.join(subs)}")
        if c.get("distance_km") is not None:
            why.append(f"{c['distance_km']} km away")
        if c.get("freshness_min") is not None:
            why.append(f"stock updated {int(c['freshness_min'])} min ago")
        if c.get("match_role") == "exact":
            why.append("exact match")
        if c.get("licensed"):
            why.append("licensed facility")
        if c["kind"] == "donor":
            days = c.get("last_donation_days", 0)
            why.append(f"last donation {days} days ago — {'eligible' if days >= 56 else 'not yet eligible'}")
        why.append(f"answers {int(c.get('response', 0.6) * 100)}% of calls")

        scored.append({
            "id": c["id"], "name": c["name"], "kind": c["kind"],
            "score": score, "distance_km": c.get("distance_km"),
            "stock": _stock_label(c, case),
            "freshness_min": c.get("freshness_min"),
            "tier": case.tier,
            "match_role": c.get("match_role"),
            "breakdown": {k: round(v, 3) for k, v in factors.items()},
            "weights": dict(WEIGHTS),
            "why": why,
            "phone": c.get("phone"),
        })

    scored.sort(key=lambda x: -x["score"])
    for i, s in enumerate(scored, 1):
        s["rank"] = i
    return scored


def _stock_label(c: dict[str, Any], case: Case) -> str:
    if case.resource == Resource.BLOOD:
        if c.get("stock"):
            total = sum(c["stock"].values())
            return f"{total} units in bank"
        if c["kind"] == "hospital":
            return f"{c.get('icu_beds', 0)} ICU beds" if "icu" in c.get("services", []) else "blood centre"
        if c["kind"] == "donor":
            return f"donor · {c.get('blood_group', '?')}"
        return "available"
    if case.resource == Resource.ICU:
        return f"{c.get('icu_beds', 0)} ICU beds · {c.get('vent_available', 0)} vents"
    o2 = c.get("oxygen", {})
    if o2:
        return f"{o2.get('cylinders', 0)} cylinders · {o2.get('lpm', 0)} LPM"
    return "available"
