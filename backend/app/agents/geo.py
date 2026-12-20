"""GEO AGENT — locality → lat/lng, radius ladder (25 → 50 → 100 km)."""
from __future__ import annotations

import math

from ..models import Case
from ..data.seed import LOCALITIES

RADIUS_STEPS = [25.0, 50.0, 100.0]


def geocode(case: Case) -> Case:
    key = (case.locality or "").lower()
    if key in LOCALITIES:
        case.lat, case.lng = LOCALITIES[key]
    else:
        case.lat, case.lng = LOCALITIES["jayanagar"]
    case.radius_km = RADIUS_STEPS[min(case.geo_step - 1, len(RADIUS_STEPS) - 1)]
    return case


def haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
