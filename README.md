# LIFELINE

A Bengaluru resource-coordination prototype with a public agent simulation, a protected coordinator workspace, a WhatsApp Cloud API adapter and an optional real Twilio trial call to one configured test number.

## What works

- The public console runs intake, rule-based triage, geolocation, matching, weighted ranking, scripted outreach, verification, notification and escalation using fictional data. The browser can also run a scripted fallback.
- The coordinator workspace persists requests and opted-in facilities in SQL. It ranks exact resource and blood-group matches by reported freshness, quantity and distance. A coordinator chooses outreach and records a final decision after checking the facility response.
- WhatsApp accepts signed inbound messages, deduplicates them, handles structured requests and status queries, and records replies from the specific registered facility contacted. A durable outbox tracks provider acceptance and delivery updates.
- The phone demo can place a real call to the configured number when an eligible Twilio trial is available. OpenRouter generates replies from the caller's speech. No real call is made by the simulated pipeline.

## Run locally

From the repository root in PowerShell

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
Set-Location backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --port 8000
```

In another terminal

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173. Local storage defaults to an ignored SQLite database. Set `OPS_BOOTSTRAP_EMAIL` and `OPS_BOOTSTRAP_PASSWORD` (12 or more characters) before the first start. Sign in with that administrator account. An existing local `backend/.env` should be kept rather than overwritten.

## Deployment and channels

- [Free demo deployment](docs/DEPLOYMENT.md)
- [WhatsApp setup and commands](docs/WHATSAPP.md)
- [Real phone demo setup](docs/PHONE_DEMO.md)
- [Agent workflow and limitations](docs/WORKFLOW.md)

## Verification

```powershell
Set-Location backend
python -m unittest discover -s tests -v
Set-Location ../frontend
npm.cmd run build
```

## Scope

This is a supervised hackathon pilot. It has no clinical validation, hospital inventory feed, emergency dispatch integration or production identity provider. Use fictional data for demonstrations. Real patient care requires institutional approval, independent clinical verification, privacy and security review, reliable hosting, monitored operations and an incident plan. The service does not replace local emergency services.

Never commit environment files or paste credentials into chat. Rotate any keys previously shared or captured in screenshots.
