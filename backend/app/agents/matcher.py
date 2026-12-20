"""MATCHER AGENT — builds candidate pools per resource type + tier."""
from __future__ import annotations

from typing import Any

from ..models import Case, Resource
from ..data.seed import DB, COMPAT
from .geo import haversine


def _age_min(updated_at: float) -> float:
    import time
    return max(0.0, (time.time() - updated_at) / 60.0)


def match(case: Case) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Returns (candidates, stats). Candidates carry raw signals for the RANKER."""
    pool: list[dict[str, Any]] = []
    exact = compatible = deferred = 0

    def add(c: dict[str, Any], dist: float, role: str, comp: float):
        nonlocal exact, compatible, deferred
        item = dict(c)
        item["distance_km"] = round(dist, 1)
        item["match_role"] = role          # exact | compatible | partial | capacity
        item["compatibility"] = comp
        item["freshness_min"] = round(_age_min(c.get("updated_at", c.get("oxygen", {}).get("updated_at", 0))), 0) \
            if c.get("updated_at") or c.get("oxygen") else None
        if role == "exact":
            exact += 1
        elif role == "compatible":
            compatible += 1
        else:
            deferred += 1
        pool.append(item)

    resources = [case.resource] if case.resource else [Resource.BLOOD]
    for res in resources:
        if res == Resource.BLOOD:
            want = case.blood_group
            # donor groups that can give TO `want` (donor→recipient direction)
            donors_ok = {g for g, recipients in COMPAT.items() if want in recipients} if want else set()
            compat_set = donors_ok
            for bb in DB["blood_banks"] + DB["hospitals"]:
                d = haversine(case.lat, case.lng, bb["lat"], bb["lng"])
                if d > case.radius_km:
                    continue
                stock = bb.get("stock", {})
                have = {g: n for g, n in stock.items() if n > 0} if stock else {}
                if not have and bb["kind"] == "hospital":
                    # hospitals can draw from their blood centre — treat as capacity
                    add(bb, d, "capacity", 0.6)
                    continue
                if want and want in have and have[want] >= case.units:
                    add(bb, d, "exact", 1.0)
                elif want and any(g in have for g in compat_set) and \
                        sum(have[g] for g in compat_set if g in have) >= case.units:
                    # enough via compatible substitutes
                    add(bb, d, "compatible", 0.7)
                elif not want and have:
                    add(bb, d, "partial", 0.5)
                # insufficient stock → NOT added (forces escalation — real behaviour)

        elif res == Resource.ICU:
            for h in DB["hospitals"]:
                d = haversine(case.lat, case.lng, h["lat"], h["lng"])
                if d > case.radius_km:
                    continue
                beds = h.get("icu_beds", 0)
                vents = h.get("vent_available", 0)
                if beds <= 0 and vents <= 0:
                    continue
                role = "exact" if beds >= 2 else "compatible"
                add(h, d, role, 1.0 if beds >= 2 else 0.65)

        elif res == Resource.OXYGEN:
            need_lpm = case.oxygen_lpm or 5.0
            for s in DB["hospitals"] + DB["suppliers"]:
                d = haversine(case.lat, case.lng, s["lat"], s["lng"])
                if d > case.radius_km:
                    continue
                o2 = s.get("oxygen")
                if not o2:
                    continue
                avail = min(o2["lpm"], o2["cylinders"] * 40)
                if avail >= need_lpm * 6:      # ≥6 units of runtime headroom
                    add(s, d, "exact", 1.0)
                elif avail >= need_lpm * 2:
                    add(s, d, "compatible", 0.7)
                elif avail >= need_lpm:
                    add(s, d, "partial", 0.5)

    # TIER 2+: registered donor network (only after inventory failed)
    if case.tier >= 2 and case.resource == Resource.BLOOD and case.blood_group:
        for dn in DB["donors"]:
            d = haversine(case.lat, case.lng, dn["lat"], dn["lng"])
            if d > case.radius_km:
                continue
            can_donate = case.blood_group in COMPAT.get(dn["blood_group"], set())
            eligible = dn.get("last_donation_days", 0) >= 56
            if can_donate and eligible:
                add(dn, d, "exact", 0.85)

    # de-dup: a hospital may appear for multiple signals — keep best role
    rank_order = {"exact": 0, "compatible": 1, "capacity": 2, "partial": 3}
    seen: dict[str, dict] = {}
    for p in pool:
        if p["id"] not in seen or rank_order[p["match_role"]] < rank_order[seen[p["id"]]["match_role"]]:
            seen[p["id"]] = p
    pool = sorted(seen.values(), key=lambda x: rank_order[x["match_role"]])

    stats = {
        "pool_size": len(pool),
        "exact": exact, "compatible": compatible, "deferred": deferred,
        "tier": case.tier,
    }
    return pool, stats
