"""INTAKE AGENT — raw text/voice → structured Case fields.

Deterministic rule-based parser (works offline, never fails on stage).
If an LLM key is configured later, it can be slotted in as an enhancer;
the rule engine remains the safety net.
"""
from __future__ import annotations

import re
from typing import Optional

from ..models import Case, Resource
from ..data.seed import LOCALITIES

GROUP_RE = re.compile(r"\b(o|a|b|ab)\s*[-+]?\s*(positive|negative)?\b", re.I)
UNIT_RE = re.compile(r"(\d+)\s*(units?|bags?|pints?|units)\b", re.I)
UNIT_RE2 = re.compile(r"(?:need|require|wanted?|for)\s*[:\-]?\s*(\d+)", re.I)

URGENCY_WORDS = {
    "RED": ["accident", "trauma", "road accident", "crash", "unconscious", "bleeding",
            "surgery now", "emergency", "icu", "critical", "collapsed", "gunshot",
            "immediately", "asap", "life threatening", "heart attack", "stroke"],
    "ORANGE": ["surgery", "transfusion", "dialysis", "tomorrow", "scheduled",
               "patient", "hospitalised", "hospitalized", "low hemoglobin", "haemoglobin"],
    "GREEN": ["routine", "checkup", "stock up", "awareness", "later", "next week"],
}

OXYGEN_RE = re.compile(r"(oxygen|o2|cylinder|lpm|breathing|ventilat)", re.I)
ICU_RE = re.compile(r"\b(icu|nicu|ventilator|bed\b|intensive)", re.I)
BLOOD_RE = re.compile(r"(blood|units?|bags?|transfusion|donat|haemoglobin|hemoglobin)", re.I)

LANG_HINTS = {
    "hi": ["bhai", "chahiye", "karo", "jaldi", "zaroori", "bhag", "koi"],
    "kn": ["beda", "beku", "magalu", "turtu"],
    "ta": ["vendum", "kanakka", "udavu"],
}


def _detect_language(text: str) -> str:
    low = text.lower()
    for lang, hints in LANG_HINTS.items():
        if any(h in low for h in hints):
            return lang
    return "en"


def _detect_locality(text: str) -> Optional[str]:
    low = text.lower()
    for name in LOCALITIES:
        if name in low:
            return name.title()
    # landmark fallbacks
    if "st. john" in low or "st john" in low:
        return "Koramangala"
    if "airport" in low:
        return "Indiranagar"
    if "victoria" in low:
        return "Majestic"
    return None


def parse(case: Case) -> Case:
    text = case.raw_input
    low = text.lower()

    # resource type
    if OXYGEN_RE.search(low) and not BLOOD_RE.search(low):
        case.resource = Resource.OXYGEN
    elif ICU_RE.search(low) and not re.search(r"blood", low):
        case.resource = Resource.ICU
    elif BLOOD_RE.search(low):
        case.resource = Resource.BLOOD
    else:
        case.resource = None

    # blood group (longest match first: AB before A/B)
    m = re.search(r"\b(ab)\s*[-+]?\s*(positive|negative)?\b", text, re.I)
    if not m:
        m = GROUP_RE.search(text)
    if m:
        base = m.group(1).upper()
        sign = m.group(2)
        if sign:
            case.blood_group = f"{base}{'+' if sign.lower().startswith('p') else '-'}"
        elif re.search(rf"{base}\s*[+]", text, re.I):
            case.blood_group = f"{base}+"
        elif re.search(rf"{base}\s*[-]", text, re.I):
            case.blood_group = f"{base}-"
        else:
            case.blood_group = f"{base}+"

    # units
    um = UNIT_RE.search(text) or UNIT_RE2.search(text)
    if um:
        case.units = max(1, min(int(um.group(1)), 12))

    # locality
    case.locality = _detect_locality(text)

    # urgency raw + oxygen specifics
    case.urgency_raw = text
    lm = re.search(r"(\d+)\s*lpm", low)
    if lm:
        case.oxygen_lpm = float(lm.group(1))
    am = re.search(r"(\d+\s*(?:month|year|day|old|yr))", low)
    if am:
        case.patient_age = am.group(1)

    case.language = _detect_language(text)
    return case
