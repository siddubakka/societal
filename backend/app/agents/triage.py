"""TRIAGE AGENT — grades urgency, sets SLA."""
from __future__ import annotations

from ..models import Case, Grade

SEVERITY = {
    Grade.RED: ("accident", "trauma", "crash", "unconscious", "bleeding", "emergency",
                "critical", "collapsed", "gunshot", "immediately", "asap",
                "life threatening", "heart attack", "stroke", "road accident"),
    Grade.ORANGE: ("surgery", "transfusion", "dialysis", "tomorrow", "scheduled",
                   "patient", "hospitalised", "hospitalized", "haemoglobin",
                   "hemoglobin", "low hb", "icu"),
    Grade.GREEN: ("routine", "checkup", "next week", "later", "awareness"),
}

SLA = {Grade.RED: 15, Grade.ORANGE: 60, Grade.GREEN: 240}


def triage(case: Case) -> Case:
    low = case.raw_input.lower()
    reasons: list[str] = []

    for grade in (Grade.RED, Grade.ORANGE, Grade.GREEN):
        hits = [w for w in SEVERITY[grade] if w in low]
        if hits:
            reasons.append(f"matched urgency words: {', '.join(hits[:3])}")
            case.grade = grade
            break

    if case.grade is None:
        case.grade = Grade.ORANGE
        reasons.append("no explicit urgency signal — defaulted to ORANGE")

    # resource escalates grade: neonatal / ventilator / O2 shortage → RED
    if case.patient_age and any(u in case.patient_age for u in ("day", "month")):
        case.grade = Grade.RED
        reasons.append("neonatal/infant patient → escalated to RED")
    if case.oxygen_lpm and case.oxygen_lpm >= 5:
        case.grade = Grade.RED
        reasons.append(f"high-flow O₂ demand ({case.oxygen_lpm} LPM) → RED")

    case.sla_minutes = SLA[case.grade]
    case.triage_reasons = reasons
    return case
