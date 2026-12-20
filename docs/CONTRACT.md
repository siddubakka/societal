# LIFELINE — Frontend/Backend API Contract (v1)

## Base URL
`http://localhost:8000`

## 1. Create a case
`POST /api/cases`

```json
{ "input": "need 2 units O+ blood for accident victim in Jayanagar", "channel": "web", "mode": "live" }
```
- `input`: raw text OR a transcript from voice
- `channel`: `web` | `whatsapp` | `voice`
- `mode`: `live` (real Twilio if configured) | `simulated` (instant scripted responses)

**Response**
```json
{ "case_id": "CASE-2471", "events_url": "/api/cases/CASE-2471/events" }
```

## 2. SSE event stream
`GET /api/cases/{case_id}/events`  (text/event-stream)

Every event:
```json
{
  "type": "intake|triage|geo|match|rank|outreach|verify|notify|escalate|done",
  "ts": 1735000000.123,
  "agent": "RANKER",
  "title": "Ranking 14 candidates",
  "payload": { }
}
```

### Key payloads

**intake**
```json
{ "case": { "resource": "blood|icu|oxygen", "blood_group": "O+", "units": 2,
            "locality": "Jayanagar", "city": "Bengaluru", "urgency_raw": "accident",
            "language": "en", "patient_age": null } }
```

**triage**
```json
{ "grade": "RED|ORANGE|GREEN", "sla_minutes": 15, "reasons": ["word: accident"] }
```

**geo**
```json
{ "lat": 12.9250, "lng": 77.5938, "radius_km": 25, "step": 1 }
```

**match**
```json
{ "pool_size": 14, "tier": 1, "exact": 6, "compatible": 5, "deferred": 3 }
```

**rank**  ← the money shot
```json
{
  "candidates": [
    {
      "rank": 1, "id": "bb-01", "name": "Rotaract Blood Bank",
      "kind": "blood_bank", "score": 94.2, "distance_km": 3.2,
      "stock": "6 units", "freshness_min": 4, "tier": 1,
      "breakdown": { "stockFit": 0.98, "proximity": 0.94, "freshness": 0.97,
                     "compatibility": 1.0, "trust": 0.9, "responseHistory": 0.88,
                     "capacityFit": 1.0 },
      "weights":   { "stockFit": 0.22, "proximity": 0.18, "freshness": 0.12,
                     "compatibility": 0.16, "trust": 0.12, "responseHistory": 0.10,
                     "capacityFit": 0.10 },
      "why": ["6 units available (need 2)", "3.2 km away", "stock updated 4 min ago",
              "exact O+ match", "licensed facility"]
    }
  ]
}
```

**outreach**
```json
{ "channel": "call|whatsapp|sms|tel", "candidate_id": "bb-01",
  "candidate_name": "Rotaract Blood Bank", "phone": "+91...",
  "status": "dialing|ringing|answered|no_answer|confirmed",
  "sequence": 1, "tier": 1, "transcript": ["agent: ...", "them: ..."],
  "tel_link": "tel:+918012345678" }
```

**verify**
```json
{ "candidate_id": "bb-01", "confirmed": true, "units_available": 3,
  "eta_minutes": 10, "quote": "3 units available, come in 10 min" }
```

**notify**
```json
{ "channel": "web|whatsapp", "message": "✅ ...", "card": { ...ranked card... } }
```

**escalate**
```json
{ "from_tier": 1, "to_tier": 2, "reason": "no confirmation in 60s",
  "radius_km": 50, "action": "activating donor network" }
```

**done**
```json
{ "case_id": "CASE-2471", "resolution": "confirmed|escalated|handoff",
  "winner": "bb-01", "elapsed_seconds": 42 }
```

## 3. Case state (polling fallback if SSE drops)
`GET /api/cases/{case_id}` → full case object + `events: [...]`

## 4. Scenarios (judge buttons)
`POST /api/scenarios/{key}` → creates a case from a preset
Keys: `accident` | `neonatal` | `oxygen` | `icu` | `impossible`
(`impossible` = deliberately unfindable → shows Tier-2 donor escalation live)

## 5. Health / config
`GET /api/health`
```json
{ "llm": false, "twilio": false, "whatsapp": false, "mode": "simulated", "version": "1.0" }
```
