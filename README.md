# LIFELINE

LIFELINE is a Bengaluru resource coordination pilot. It searches real OpenStreetMap health locations, compares them with fresh, opted-in partner inventory reports, and keeps donor follow-up behind a staff review step.

## Product pages

- `/` explains how the workflow and its data sources work.
- `/request` accepts a request, resource, quantity, blood group and location. A locality uses a reference point. Device location is optional and requires a user action.
- `/results/{id}` shows actual nearby map results, their distance and source, partner-reported inventory, and opted-in donor leads when no fresh partner report meets the request.
- `/voice` provides a request-specific OpenRouter conversation through browser speech and text. This is a browser session, not a telephone call.
- `/login` and `/workspace` contain the protected staff desk, donor registry and consent management.

## Data and matching

Nearby hospitals and clinics are fetched from OpenStreetMap through the public Overpass service and cached briefly by search area. Map records describe location and facility type. They never imply inventory.

Partner inventory is read from the coordinator-managed database. The ranking uses reported quantity, freshness and distance. A result marked as partner-reported is still not a reservation. Staff must confirm availability directly.

Donors are registered by staff with explicit contact consent. Matching filters to compatible recorded blood groups and shows approximate distance. It does not assess medical eligibility or current availability. Donor phone numbers remain in the protected workspace. A staff member must review the match and confirm before starting a phone call.

## Run locally

From PowerShell at the repository root:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
Set-Location backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --port 8001
```

In another terminal:

```powershell
Set-Location frontend
npm.cmd ci
$env:LIFELINE_API_TARGET = 'http://127.0.0.1:8001'
npm.cmd run dev
```

For a local judges walkthrough, set `ENABLE_MATCH_DEMO_DATA=true` in `backend/.env`. This adds visibly labelled sample facility and donor records to matching results. They are not live inventory or real people, cannot be called, and the Render Blueprint keeps this switch off.

Open `http://localhost:5173`. Configure `OPS_BOOTSTRAP_EMAIL` and a 12-character-or-longer `OPS_BOOTSTRAP_PASSWORD` before the first backend start to create the initial staff administrator. Keep the local `.env` file private.

## Deployment

`render.yaml` defines a Python API and a static React site. The frontend API URL is linked to the Render API service. Configure a Supabase PostgreSQL connection and the OpenRouter key in Render secrets. The public simulation is disabled in the Blueprint.

See [deployment setup](docs/DEPLOYMENT.md), [voice and calling](docs/PHONE_DEMO.md), and [WhatsApp setup](docs/WHATSAPP.md).

## Boundaries

This pilot has no live hospital inventory feed, emergency dispatch integration, clinical approval or service-level guarantees. Public map data can be incomplete or unavailable. Outbound donor calls require an enabled, supported Twilio trial and a public HTTPS callback service. WhatsApp requires a configured Meta business number and webhook. Free provider quotas and free hosting can stop or pause.

Do not use LIFELINE to make clinical decisions or as an emergency service. For an emergency, contact local emergency services.
