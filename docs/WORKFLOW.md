# Agent workflow

## Public demonstration

The orchestrator runs intake, triage, geo, matcher, ranker, outreach, verify and notify. It escalates through wider searches and a fictional donor pool before a handoff. The UI streams events over SSE. When the backend is unavailable the browser can replay a scripted scenario.

The seed data, availability, donor eligibility, triage grades, calls and confirmations are synthetic. The seven weighted factors are stock fit, proximity, compatibility, freshness, trust, response history and capacity fit. The score is an illustrative calculation. It has no clinical validation. No external call or WhatsApp message is sent by this pipeline.

## Coordinator workflow

1. A staff member or WhatsApp user submits a structured resource request.
2. The service validates resource, quantity, locality, urgency and exact blood group when applicable. Urgency is supplied by the requester.
3. The workspace lists opted-in registered facilities with the same resource and group. It displays straight-line distance, reported quantity, age and whether the messaging window is open. Recent records with sufficient quantity are listed first, followed by distance.
4. A coordinator selects a facility and explicitly queues an availability request. The outbox sends it through Meta when the service window and free-tier guard permit.
5. The registered facility responds with quantity and ETA or unavailability. The sender must match the selected facility. A coordinator reviews the response and records a final confirmation or handoff with a note.
6. The requester can check status over WhatsApp. A final update is queued if the requester is still within the service window. All state changes are audited.

## Phone demonstration

A separate protected endpoint requests a real Twilio trial call to one server-configured number. Twilio gathers speech and reads OpenRouter-generated replies. The transcript appears in the dashboard. The conversation is a fictional role-play and cannot reserve resources or trigger a dispatch.

## Limits

No live clinical triage, donor eligibility decisions, facility licence verification, inventory integrations or automated dispatch are implemented. Reported quantities can be stale. The coordinator must verify availability through approved clinical channels. The public demo and operational database are separate.
