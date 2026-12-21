"""Location-aware requests using OpenStreetMap places and opted-in partners."""
from __future__ import annotations

import asyncio
import math
import os
import time
import uuid
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select

from ..agents.geo import haversine
from ..agents.intake import parse
from ..data.seed import COMPAT, LOCALITIES
from ..models import Case, Resource
from . import store

router = APIRouter(prefix="/api/matches", tags=["location matching"])
_results: dict[str, dict] = {}
_private_results: dict[str, dict] = {}
_cache: dict[tuple[float, float, str], tuple[float, list[dict]]] = {}
_osm_lock = asyncio.Lock()
_last_osm_request = 0.0
_starts: list[float] = []

_DEMO_PARTNERS = (
    {"id": "demo-partner-blood-jayanagar", "name": "DEMO ONLY — Jayanagar Sample Blood Centre",
     "resource": "blood", "blood_group": "O+", "quantity": 3,
     "lat": 12.925, "lng": 77.584, "age_minutes": 4},
    {"id": "demo-partner-blood-basavanagudi", "name": "DEMO ONLY — Basavanagudi Sample Blood Desk",
     "resource": "blood", "blood_group": "O+", "quantity": 1,
     "lat": 12.942, "lng": 77.568, "age_minutes": 8},
    {"id": "demo-partner-blood-jp-nagar", "name": "DEMO ONLY — JP Nagar Sample Blood Desk",
     "resource": "blood", "blood_group": "O+", "quantity": 4,
     "lat": 12.911, "lng": 77.586, "age_minutes": 125},
    {"id": "demo-partner-blood-whitefield", "name": "DEMO ONLY — Whitefield Sample Blood Desk",
     "resource": "blood", "blood_group": "O+", "quantity": 0,
     "lat": 12.9698, "lng": 77.75, "age_minutes": 5},
    {"id": "demo-partner-icu-koramangala", "name": "DEMO ONLY — Koramangala Sample ICU Desk",
     "resource": "icu", "blood_group": None, "quantity": 2,
     "lat": 12.935, "lng": 77.616, "age_minutes": 5},
    {"id": "demo-partner-oxygen-hsr", "name": "DEMO ONLY — HSR Sample Oxygen Desk",
     "resource": "oxygen", "blood_group": None, "quantity": 5,
     "lat": 12.912, "lng": 77.638, "age_minutes": 6},
)
_DEMO_DONORS = (
    {"id": "demo-donor-o-positive", "name": "DEMO ONLY — Sample O+ volunteer",
     "blood_group": "O+", "lat": 12.931, "lng": 77.589, "age_minutes": 6},
    {"id": "demo-donor-o-negative", "name": "DEMO ONLY — Sample O− volunteer",
     "blood_group": "O-", "lat": 12.919, "lng": 77.598, "age_minutes": 18},
    {"id": "demo-donor-whitefield-o-positive", "name": "DEMO ONLY — Whitefield sample O+ volunteer",
     "blood_group": "O+", "lat": 12.981, "lng": 77.746, "age_minutes": 7},
    {"id": "demo-donor-whitefield-o-negative", "name": "DEMO ONLY — Whitefield sample O− volunteer",
     "blood_group": "O-", "lat": 12.958, "lng": 77.759, "age_minutes": 14},
)


def _demo_data_enabled() -> bool:
    return os.getenv("ENABLE_MATCH_DEMO_DATA", "false").strip().lower() == "true"


class MatchRequest(BaseModel):
    request: str = Field(min_length=5, max_length=500)
    resource: Literal["blood", "icu", "oxygen"] | None = None
    blood_group: Literal["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] | None = None
    quantity: int | None = Field(default=None, ge=1, le=100)
    locality: str | None = Field(default=None, max_length=80)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def paired_coordinates(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must be provided together")
        return self


def _rate_limit() -> None:
    now = time.monotonic()
    _starts[:] = [value for value in _starts if now - value < 60]
    if len(_starts) >= 30:
        raise HTTPException(429, "Too many match searches. Please wait a minute.")
    _starts.append(now)


async def _nominatim_places(lat: float, lng: float, resource: str) -> list[dict]:
    """Fallback to OSM's search API when the Overpass interpreter is unavailable."""
    global _last_osm_request
    lat_pad = 0.135
    lng_pad = 0.135 / max(math.cos(math.radians(lat)), 0.2)
    viewbox = f"{lng - lng_pad},{lat + lat_pad},{lng + lng_pad},{lat - lat_pad}"
    queries = ["hospital", "blood bank"] if resource == "blood" else ["hospital", "clinic"]

    found: dict[str, dict] = {}
    async with _osm_lock:
        async with httpx.AsyncClient(timeout=9, headers={
            "User-Agent": "LIFELINE-hackathon-demo/1.0 (location search)",
            "Accept": "application/json",
        }) as client:
            for query in queries:
                delay = 1.1 - (time.monotonic() - _last_osm_request)
                if delay > 0:
                    await asyncio.sleep(delay)
                _last_osm_request = time.monotonic()
                try:
                    response = await client.get(
                        "https://nominatim.openstreetmap.org/search",
                        params={"q": query, "format": "jsonv2", "viewbox": viewbox,
                                "bounded": 1, "limit": 40},
                    )
                    response.raise_for_status()
                    elements = response.json()
                    if not isinstance(elements, list):
                        continue
                except (httpx.HTTPError, ValueError, TypeError):
                    continue

                for item in elements:
                    try:
                        place_lat, place_lng = float(item["lat"]), float(item["lon"])
                    except (KeyError, TypeError, ValueError):
                        continue
                    distance = haversine(lat, lng, place_lat, place_lng)
                    if distance > 15:
                        continue
                    osm_type, osm_id = item.get("osm_type"), item.get("osm_id")
                    key = f"osm-{osm_type}-{osm_id}" if osm_type and osm_id else (
                        f"osm-search-{round(place_lat, 5)}-{round(place_lng, 5)}")
                    display_name = item.get("display_name") or ""
                    label = (item.get("name") or display_name.split(",")[0]
                             or "Unnamed health facility").strip()
                    kind = "blood bank" if query == "blood bank" else query
                    found[key] = {
                        "id": key,
                        "name": label,
                        "kind": kind,
                        "distance_km": round(distance, 2),
                        "latitude": place_lat,
                        "longitude": place_lng,
                        "availability": "not reported by OpenStreetMap",
                        "map_url": "https://www.openstreetmap.org/?mlat={}&mlon={}#map=16/{}/{}".format(
                            place_lat, place_lng, place_lat, place_lng),
                        "source": "OpenStreetMap",
                    }
    places = sorted(found.values(), key=lambda value: value["distance_km"])[:30]
    return places


async def _nearby_places(lat: float, lng: float, resource: str) -> tuple[list[dict], str]:
    global _last_osm_request
    cache_key = (round(lat, 3), round(lng, 3), resource)
    cached = _cache.get(cache_key)
    if cached and time.time() - cached[0] < 300:
        return cached[1], "openstreetmap_cache"

    radius = 15000
    query = f"""[out:json][timeout:8];
(
  nwr(around:{radius},{lat:.6f},{lng:.6f})["amenity"~"^(hospital|clinic|blood_bank)$"];
  nwr(around:{radius},{lat:.6f},{lng:.6f})["healthcare"~"^(hospital|clinic|blood_bank)$"];
);
out center tags 50;"""
    try:
        async with _osm_lock:
            delay = 1.1 - (time.monotonic() - _last_osm_request)
            if delay > 0:
                await asyncio.sleep(delay)
            _last_osm_request = time.monotonic()
            async with httpx.AsyncClient(timeout=5, headers={
                "User-Agent": "LIFELINE-hackathon-demo/1.0 (location search)",
                "Accept": "application/json",
            }) as client:
                response = await client.post("https://overpass-api.de/api/interpreter", data={"data": query})
                response.raise_for_status()
                elements = response.json().get("elements", [])
    except (httpx.HTTPError, ValueError, TypeError):
        elements = []

    if not elements:
        places = await _nominatim_places(lat, lng, resource)
        if places:
            _cache[cache_key] = (time.time(), places)
            return places, "openstreetmap_nominatim"
        if cached:
            return cached[1], "openstreetmap_cached_fallback"
        return [], "openstreetmap_unavailable"

    places = []
    for item in elements:
        tags = item.get("tags", {})
        point = item.get("center") or item
        try:
            place_lat, place_lng = float(point["lat"]), float(point["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        name = (tags.get("name") or tags.get("name:en") or "Unnamed health facility").strip()
        amenity = tags.get("amenity", "")
        healthcare = tags.get("healthcare", "")
        kind = "blood bank" if "blood_bank" in (amenity, healthcare) else (
            "hospital" if "hospital" in (amenity, healthcare) else "clinic")
        distance = haversine(lat, lng, place_lat, place_lng)
        places.append({
            "id": "osm-{}-{}".format(item.get("type", "place"), item.get("id", "")),
            "name": name,
            "kind": kind,
            "distance_km": round(distance, 2),
            "latitude": place_lat,
            "longitude": place_lng,
            "availability": "not reported by OpenStreetMap",
            "map_url": "https://www.openstreetmap.org/?mlat={}&mlon={}#map=16/{}/{}".format(
                place_lat, place_lng, place_lat, place_lng),
            "source": "OpenStreetMap",
        })
    places.sort(key=lambda value: value["distance_km"])
    places = places[:30]
    _cache[cache_key] = (time.time(), places)
    return places, "openstreetmap"


def _partner_candidates(conn, resource: str, group: str | None, quantity: int,
                        lat: float, lng: float) -> list[dict]:
    now = time.time()
    rows = conn.execute(select(store.facilities).where(
        store.facilities.c.opt_in == True,
        store.facilities.c.resource == resource,
    )).mappings()
    found = []
    for row in rows:
        if resource == "blood" and row["blood_group"] != group:
            continue
        if resource != "blood" and row["blood_group"]:
            continue
        distance = haversine(lat, lng, row["lat"], row["lng"])
        if distance > 15:
            continue
        age = max(0, (now - row["updated_at"]) / 60)
        have = int(row["quantity"])
        freshness = max(0, 1 - age / 360)
        fit = min(1, have / max(quantity, 1))
        proximity = math.exp(-distance / 15)
        score = round(100 * (0.55 * fit + 0.30 * proximity + 0.15 * freshness), 1)
        found.append({
            "id": row["id"], "name": row["name"], "kind": "registered partner",
            "distance_km": round(distance, 2), "reported_quantity": have,
            "age_minutes": round(age, 1), "availability": "partner-reported",
            "fresh": age <= 60, "adequate": have >= quantity,
            "score": score, "source": "opted-in partner registry",
            "map_url": "https://www.openstreetmap.org/?mlat={}&mlon={}#map=16/{}/{}".format(
                row["lat"], row["lng"], row["lat"], row["lng"]),
            "reasons": ["{} reported, {} requested".format(have, quantity),
                        "{:.2f} km away".format(distance), "updated {:.0f} minutes ago".format(age)],
            "simulated": False,
        })
    if _demo_data_enabled():
        for sample in _DEMO_PARTNERS:
            if sample["resource"] != resource or (resource == "blood" and sample["blood_group"] != group):
                continue
            distance = haversine(lat, lng, sample["lat"], sample["lng"])
            if distance > 15:
                continue
            age = sample["age_minutes"]
            have = sample["quantity"]
            freshness = max(0, 1 - age / 360)
            fit = min(1, have / max(quantity, 1))
            proximity = math.exp(-distance / 15)
            found.append({
                "id": sample["id"], "name": sample["name"], "kind": "simulated sample",
                "distance_km": round(distance, 2), "reported_quantity": have,
                "age_minutes": age, "availability": "SIMULATED ONLY — not live inventory",
                "fresh": age <= 60, "adequate": have >= quantity,
                "score": round(100 * (0.55 * fit + 0.30 * proximity + 0.15 * freshness), 1),
                "source": "local demo fixture", "simulated": True,
                "map_url": "https://www.openstreetmap.org/?mlat={}&mlon={}#map=16/{}/{}".format(
                    sample["lat"], sample["lng"], sample["lat"], sample["lng"]),
                "reasons": ["simulated quantity: {} (not a real report)".format(have),
                            "{:.2f} km from search point".format(distance),
                            "sample record age: {} minutes".format(age)],
            })
    found.sort(key=lambda value: (value["simulated"],
                                  not (value["fresh"] and value["adequate"]), -value["score"]))
    return found


def _donor_leads(conn, group: str, lat: float, lng: float) -> list[dict]:
    donors = conn.execute(select(store.donors).where(store.donors.c.opt_in == True)).mappings()
    compatible_donors = {donor_group for donor_group, recipients in COMPAT.items() if group in recipients}
    now = time.time()
    found = []
    for donor in donors:
        if donor["blood_group"] not in compatible_donors:
            continue
        distance = haversine(lat, lng, donor["lat"], donor["lng"])
        if distance > 15:
            continue
        age = max(0, (now - donor["updated_at"]) / 60)
        found.append({
            "id": donor["id"], "name": donor["name"], "phone": donor["phone"],
            "blood_group": donor["blood_group"],
            "distance_km": round(distance, 1), "updated_minutes_ago": round(age, 0),
            "availability": "availability not yet confirmed",
            "contact_status": "requires coordinator outreach",
            "simulated": False,
        })
    if _demo_data_enabled():
        compatible_samples = {donor_group for donor_group, recipients in COMPAT.items() if group in recipients}
        for sample in _DEMO_DONORS:
            if sample["blood_group"] not in compatible_samples:
                continue
            distance = haversine(lat, lng, sample["lat"], sample["lng"])
            if distance > 15:
                continue
            found.append({
                "id": sample["id"], "name": sample["name"], "phone": None,
                "blood_group": sample["blood_group"], "distance_km": round(distance, 1),
                "updated_minutes_ago": sample["age_minutes"],
                "availability": "simulated sample only — no real donor",
                "contact_status": "display only; calling disabled", "simulated": True,
            })
    found.sort(key=lambda value: (value["distance_km"], value["updated_minutes_ago"]))
    return found


@router.post("")
async def create_match(body: MatchRequest):
    _rate_limit()
    case = Case(case_id="MATCH-" + uuid.uuid4().hex.upper(), raw_input=body.request)
    parse(case)
    resource = body.resource or (case.resource.value if case.resource else None)
    if not resource:
        raise HTTPException(422, "Select blood, ICU or oxygen so matching uses the right resource.")
    group = body.blood_group or case.blood_group
    if resource == "blood" and not group:
        raise HTTPException(422, "Choose the required blood group.")
    quantity = body.quantity or case.units or 1

    lat, lng = body.latitude, body.longitude
    location_source = "device location"
    locality = body.locality or case.locality
    if lat is None and lng is None:
        key = (locality or "").strip().lower()
        if key not in LOCALITIES:
            raise HTTPException(422, "Add a Bengaluru locality in the request or allow device location.")
        lat, lng = LOCALITIES[key]
        locality = key.title()
        location_source = "Bengaluru locality reference point"
    if not (12.6 <= lat <= 13.4 and 77.2 <= lng <= 77.9):
        raise HTTPException(422, "This demo currently searches within the Bengaluru service area.")

    case.resource = Resource(resource)
    case.blood_group = group if resource == "blood" else None
    case.units = quantity
    case.locality = locality
    case.lat, case.lng = lat, lng
    places, place_source = await _nearby_places(lat, lng, resource)
    with store.engine.begin() as conn:
        partners = _partner_candidates(conn, resource, case.blood_group, quantity, lat, lng)
        donors = _donor_leads(conn, case.blood_group, lat, lng) if resource == "blood" else []

    verified = [item for item in partners if item["fresh"] and item["adequate"] and not item["simulated"]]
    simulated_match = any(item["fresh"] and item["adequate"] and item["simulated"] for item in partners)
    demo_call = None
    if resource == "blood" and (locality or "").strip().lower() == "whitefield" and not verified:
        from ..channels.voice_demo import env, start_registered_donor_call
        if env("ENABLE_WHITEFIELD_AUTO_CALL").lower() == "true":
            call_context = ("No fresh, adequate real partner inventory report was found for this Whitefield request. "
                            "Ask the configured demo volunteer if they are willing and available to help with "
                            "{} units of {} blood. Their blood group and eligibility are unknown; do not assume either."
                            .format(quantity, case.blood_group))
            try:
                session = await start_registered_donor_call(
                    env("DEMO_PHONE_NUMBER"), case.blood_group, call_context)
                demo_call = {"status": "started", "message": "Twilio accepted the call request."}
            except HTTPException as exc:
                demo_call = {"status": "not_started", "message": str(exc.detail)}
        else:
            demo_call = {"status": "disabled", "message": "Automatic demo calls are disabled on this server."}
    result_id = case.case_id
    result = {
        "id": result_id,
        "created_at": time.time(),
        "request": body.request.strip(),
        "parsed": {"resource": resource, "blood_group": case.blood_group,
                   "quantity": quantity, "urgency": "needs human review"},
        "location": {"locality": locality, "latitude": lat, "longitude": lng,
                     "source": location_source},
        "map_embed_url": "https://www.openstreetmap.org/export/embed.html?bbox={},{},{},{}&layer=mapnik&marker={},{}".format(
            lng - 0.14 / max(math.cos(math.radians(lat)), 0.2), lat - 0.14,
            lng + 0.14 / max(math.cos(math.radians(lat)), 0.2), lat + 0.14, lat, lng),
        "status": "partner_reported_match" if verified else (
            "simulated_match" if simulated_match else "availability_unconfirmed"),
        "demo_call": demo_call,
        "partner_matches": partners,
        "donor_leads": [{"name": donor["name"] if donor["simulated"] else "Opted-in donor",
                         "blood_group": donor["blood_group"], "simulated": donor["simulated"],
                         "distance_km": donor["distance_km"],
                         "updated_minutes_ago": donor["updated_minutes_ago"],
                         "availability": donor["availability"],
                         "contact_status": donor["contact_status"]} for donor in donors] if not verified else [],
        "nearby_places": places,
        "data_sources": {"places": place_source,
                         "availability": "coordinator reports; demo fixtures are explicitly flagged"},
        "notice": "Nearby place data identifies map locations only. It does not confirm inventory, treatment, donor eligibility or acceptance. A coordinator must verify every response.",
    }
    now = time.time()
    for old_id in [key for key, value in _results.items() if now - value["created_at"] > 3600]:
        _results.pop(old_id, None)
        _private_results.pop(old_id, None)
    _results[result_id] = result
    _private_results[result_id] = {
        "id": result_id, "request": body.request.strip(), "parsed": result["parsed"],
        "location": result["location"], "donors": donors if not verified else [],
        "verified_partner_match": bool(verified), "demo_call": demo_call,
    }
    return result


def coordinator_match(match_id: str) -> dict | None:
    private = _private_results.get(match_id)
    if not private or time.time() - _results.get(match_id, {}).get("created_at", 0) > 3600:
        return None
    return private


@router.get("/{match_id}")
def get_match(match_id: str):
    result = _results.get(match_id)
    if not result:
        raise HTTPException(404, "This match expired. Please search again.")
    return result
