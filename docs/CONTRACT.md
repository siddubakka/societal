# API contract

The public demo and coordinator API are separate. All coordinator routes require an `Authorization: Bearer <token>` header. Obtain a session from `POST /api/auth/login` with email and password. Sessions expire after eight hours. `POST /api/auth/logout` revokes the current session. Administrators can create accounts at `POST /api/auth/users`, reset passwords at `POST /api/auth/users/{email}/reset-password` and disable accounts at `POST /api/auth/users/{email}/disable`.

## Simulation

`POST /api/cases` accepts JSON with `input` up to 500 characters, `channel` set to `web` and `mode` set to `simulated`. It returns a case ID and events URL. `POST /api/scenarios/{key}` starts a preset scenario.

`GET /api/cases/{id}/events` streams JSON events as SSE. Each event contains `type`, `ts`, `agent`, `title` and `payload`. Event types include intake, triage, geo, match, rank, outreach, verify, notify, escalate and done. Case records are temporary and use fictional data. No calls or messages are sent.

## Coordinator

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/ops/localities | Supported Bengaluru localities |
| GET | /api/ops/cases | Latest requests and review-due flags |
| POST | /api/ops/cases | Create a structured request |
| GET | /api/ops/cases/{id} | Request, candidates and audit history |
| POST | /api/ops/facilities | Register or update one facility resource and consent |
| POST | /api/ops/cases/{id}/outreach | Queue a request to a selected facility |
| POST | /api/ops/cases/{id}/decision | Record a confirmed or handoff decision |
| POST | /api/ops/cases/{id}/reset | Reset pending outreach with an audit note |
| GET | /api/ops/outbox | Inspect outgoing message status |

The authenticated staff email is recorded as the operator. Case creation accepts `resource`, `blood_group`, `quantity`, `locality` and `urgency`. Use null for the blood group of non-blood requests. Facility registration accepts `name`, `phone` in E.164, `resource`, `blood_group`, `quantity`, `lat`, `lng` and `opt_in`. Outreach accepts `facility_id`. Decisions accept `decision` and `note`. Reset accepts `note`.

Review-due flags use pilot coordination targets of 5, 15 and 60 minutes for emergency, urgent and routine requests. They do not perform clinical triage or notify an on-call team.

## Channels

`GET /api/whatsapp/webhook` verifies Meta's challenge. `POST /api/whatsapp/webhook` requires the raw-body signature. See [WhatsApp setup](WHATSAPP.md).

The protected `POST /api/voice-demo/calls` endpoint accepts a scenario of blood, icu or oxygen and requires `X-Demo-Key`. The corresponding status endpoint is `GET /api/voice-demo/calls/{id}`. Twilio callbacks require a valid Twilio signature. See [Phone demo](PHONE_DEMO.md).

`GET /api/ready` checks database connectivity and the configured WhatsApp worker. `GET /api/health` reports channel configuration.
