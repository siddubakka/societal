"""LIFELINE core data models."""
from __future__ import annotations

import time
import uuid
from enum import Enum
from typing import Any, Optional, Literal

from pydantic import BaseModel, Field


class Resource(str, Enum):
    BLOOD = "blood"
    ICU = "icu"
    OXYGEN = "oxygen"


class Grade(str, Enum):
    RED = "RED"
    ORANGE = "ORANGE"
    GREEN = "GREEN"


class Channel(str, Enum):
    WEB = "web"
    WHATSAPP = "whatsapp"
    VOICE = "voice"


class CaseInput(BaseModel):
    input: str = Field(min_length=1, max_length=500)
    channel: Literal[Channel.WEB] = Channel.WEB
    mode: Literal["simulated"] = "simulated"


class Case(BaseModel):
    case_id: str
    created_at: float = Field(default_factory=time.time)
    channel: Channel = Channel.WEB
    mode: str = "simulated"
    # intake
    raw_input: str = ""
    scenario: Optional[str] = None  # judge scenario key (accident/neonatal/oxygen/icu/impossible)
    resource: Optional[Resource] = None
    blood_group: Optional[str] = None
    units: int = 1
    locality: Optional[str] = None
    city: str = "Bengaluru"
    urgency_raw: str = ""
    language: str = "en"
    patient_age: Optional[str] = None
    icu_need: Optional[str] = None
    oxygen_lpm: Optional[float] = None
    # triage
    grade: Optional[Grade] = None
    sla_minutes: int = 30
    triage_reasons: list[str] = []
    # geo
    lat: float = 0.0
    lng: float = 0.0
    radius_km: float = 25.0
    geo_step: int = 1
    # state
    tier: int = 1
    status: str = "open"  # open | escalated | confirmed | handoff | closed
    winner: Optional[str] = None
    events: list[dict[str, Any]] = []
    resolved_at: Optional[float] = None

    @staticmethod
    def new_id() -> str:
        return f"CASE-{uuid.uuid4().hex.upper()}"


def now() -> float:
    return time.time()


def event(type_: str, agent: str, title: str, payload: dict[str, Any]) -> dict[str, Any]:
    return {"type": type_, "ts": now(), "agent": agent, "title": title, "payload": payload}
