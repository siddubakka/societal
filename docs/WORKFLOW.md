# Request and matching workflow

1. The requester describes a need and supplies a resource, amount, and location. Bengaluru locality names use reference coordinates. Device coordinates are used only after a person clicks **Use my location** and grants browser permission.
2. Intake extracts the resource, blood group, quantity and recognized locality. It does not silently default an unrecognized location to Jayanagar. A request with missing required fields is rejected with a prompt for the missing field.
3. The backend queries OpenStreetMap for nearby hospitals, clinics and mapped blood banks. Haversine distance is calculated from the requested coordinates. The result list is sorted by distance and each item links to its map record.
4. Coordinator-managed facility reports are matched by resource and blood group, then ranked by quantity fit, distance and freshness. Only fresh and adequate reports are marked as partner-reported matches. Reports remain unverified until a coordinator confirms them.
5. If no fresh adequate partner report exists for a blood request, compatible records from the opted-in donor registry can appear as donor leads. The public result does not reveal their phone numbers or exact coordinates. Matching does not determine donor eligibility or willingness.
6. The requester may send the match for staff review. A signed-in coordinator can review the request, call an opted-in donor through the restricted Twilio route when it is configured, and record a confirmation or handoff. A call is never triggered automatically from public matching.

The browser voice page is a separate request-specific OpenRouter conversation. It uses the browser microphone and speakers when supported. It does not place a phone call. Real phone conversations use the optional signed Twilio callback route and are available only if the account passes its trial and caller-ID checks.

The mapped places are sourced from OpenStreetMap. Inventory is sourced only from staff-entered partner reports. The system has no connected hospital stock API or live donor availability feed. A matching score orders reported signals and is not a clinical decision.

## Local judges sample data

Set `ENABLE_MATCH_DEMO_DATA=true` in the local backend `.env` to show simulated blood, ICU, oxygen and donor matches. Every sample is labelled `DEMO ONLY`; simulated matches do not change the verified status and simulated donors cannot be called. The Render Blueprint sets this option to `false`.
