"""ORCHESTRATOR — supervises the agent pipeline, emits SSE events.

Flow: INTAKE → TRIAGE → GEO → MATCH → RANK → OUTREACH → VERIFY → NOTIFY
      ↘ (no confirmation) ESCALATE → tier 2 donor network → tier 3 → tier 4 handoff
"""
from __future__ import annotations

import asyncio
import time
from typing import Any, AsyncIterator

from .models import Case, Resource, event
from .agents import intake, triage, geo, matcher, ranker, outreach as outreach_mod, escalate as escalate_mod
from .data.seed import DB

def public_demo_data(value):
    if isinstance(value, dict):
        return {k: public_demo_data(v) for k, v in value.items() if k not in {"phone", "tel_link"}}
    if isinstance(value, list):
        return [public_demo_data(v) for v in value]
    return value


async def run_case(case: Case) -> AsyncIterator[dict[str, Any]]:
    """Async generator of SSE events for one case."""
    if case.mode != "simulated":
        raise ValueError("The demonstration pipeline only supports simulated cases")
    t0 = time.time()

    # 1. INTAKE
    intake.parse(case)
    ev = event("intake", "INTAKE", "Parsed request", {
        "case": {
            "resource": case.resource.value if case.resource else None,
            "blood_group": case.blood_group, "units": case.units,
            "locality": case.locality, "city": case.city,
            "urgency_raw": case.urgency_raw[:120], "language": case.language,
            "patient_age": case.patient_age, "oxygen_lpm": case.oxygen_lpm,
        }})
    case.events.append(ev); yield ev
    await asyncio.sleep(0.5)

    # 2. TRIAGE
    triage.triage(case)
    ev = event("triage", "TRIAGE", f"Graded {case.grade.value} · SLA {case.sla_minutes} min",
               {"grade": case.grade.value, "sla_minutes": case.sla_minutes,
                "reasons": case.triage_reasons})
    case.events.append(ev); yield ev
    await asyncio.sleep(0.4)

    # 3. GEO
    geo.geocode(case)
    ev = event("geo", "GEO", f"Located {case.locality} · radius {case.radius_km:.0f} km",
               {"lat": case.lat, "lng": case.lng, "radius_km": case.radius_km, "step": case.geo_step})
    case.events.append(ev); yield ev
    await asyncio.sleep(0.4)

    # ---- resolution loop across tiers ----
    max_tiers = 4
    while case.tier <= max_tiers:
        # 4. MATCH
        pool, stats = matcher.match(case)
        ev = event("match", "MATCHER", f"Tier {case.tier}: {stats['pool_size']} candidates found",
                   stats)
        case.events.append(ev); yield ev
        await asyncio.sleep(0.5)

        if pool:
            # 5. RANK
            ranked = ranker.rank(case, pool)
            if case.tier >= 2:
                # Tier 2+ story: the DONOR network gets contacted first
                ranked.sort(key=lambda c: (c["kind"] != "donor", -c["score"]))
                for i, c in enumerate(ranked, 1):
                    c["rank"] = i
            ev = event("rank", "RANKER", f"Ranked {len(ranked)} candidates",
                       {"candidates": public_demo_data(ranked[:6])})
            case.events.append(ev); yield ev
            await asyncio.sleep(0.8)

            # 6/7. OUTREACH + VERIFY (sequential, rank order)
            async for out_ev in outreach_mod.outreach(case, ranked):
                if out_ev.get("confirmed") is not None:
                    ev = event("verify", "VERIFY",
                               "✅ Confirmed: " + out_ev["quote"][:50], public_demo_data(out_ev))
                else:
                    ev = event("outreach", "OUTREACH",
                               f"{out_ev['status'].upper()} · {out_ev['candidate_name']}", public_demo_data(out_ev))
                case.events.append(ev); yield ev

                if out_ev.get("confirmed"):
                    winner = next(c for c in ranked if c["id"] == out_ev["candidate_id"])
                    case.winner = winner["id"]
                    case.status = "confirmed"

                    # 8. NOTIFY
                    await asyncio.sleep(0.4)
                    n = await outreach_mod.notify(case, winner)
                    ev = event("notify", "NOTIFY", n["message"], public_demo_data(n))
                    case.events.append(ev); yield ev

                    case.resolved_at = time.time()
                    ev = event("done", "ORCHESTRATOR",
                               f"Case resolved in {case.resolved_at - t0:.0f}s",
                               {"case_id": case.case_id, "resolution": "confirmed",
                                "winner": case.winner,
                                "elapsed_seconds": round(case.resolved_at - t0, 1)})
                    case.events.append(ev); yield ev
                    return

        # nothing confirmed → ESCALATE
        reason = (f"no confirmation from {len(pool)} candidates at tier {case.tier}"
                  if pool else f"empty pool at tier {case.tier} (radius {case.radius_km:.0f} km)")
        esc = escalate_mod.escalate(case, reason)
        ev = event("escalate", "ESCALATE", esc["action"], esc)
        case.events.append(ev); yield ev
        await asyncio.sleep(0.8)

        if case.tier == 4:
            # final: human handoff
            case.status = "handoff"
            case.resolved_at = time.time()
            ev = event("done", "ORCHESTRATOR",
                       "Human coordinator alerted with full case file",
                       {"case_id": case.case_id, "resolution": "handoff",
                        "winner": None,
                        "elapsed_seconds": round(case.resolved_at - t0, 1),
                        "handoff": {"to": "human-coordinator",
                                    "case_file": True,
                                    "ranked_list_available": bool(pool)}})
            case.events.append(ev); yield ev
            return


SCENARIOS: dict[str, str] = {
    "accident": "Emergency! Road accident victim needs 3 units O+ blood, Jayanagar, bleeding heavily",
    "neonatal": "Neonatal unit needs 1 unit O- blood for a 2 day old baby, Koramangala, ASAP",
    "oxygen": "Need oxygen urgently - 10 lpm for a critical patient in HSR Layout, breathing difficulty",
    "icu": "Need an ICU bed with ventilator for stroke patient, Whitefield, unconscious",
    "impossible": "Need 4 units AB- blood immediately for surgery, outskirts of Yelahanka, life threatening",
}
