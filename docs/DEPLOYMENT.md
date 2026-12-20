# Free demo deployment

`render.yaml` defines a free Render Python API service and a free Render static frontend. Supabase PostgreSQL stores coordinator accounts, requests, partner inventory, donors and audit records. This combination keeps the React site and API in one Render account and avoids a second hosting setup.

## First Render Blueprint setup

1. Push or connect the repository branch that contains `render.yaml` to Render, then create a Blueprint from that branch.
2. Provide a Supabase PostgreSQL connection string for `DATABASE_URL`. Keep it in the Render secret field. The API rejects SQLite in production.
3. Provide the first coordinator administrator email for `OPS_BOOTSTRAP_EMAIL`. Render generates the initial password.
4. Provide the existing OpenRouter key for `OPENROUTER_API_KEY`. It stays in Render's secret settings and is only used by the backend.
5. Deploy both services. The static frontend reads the public URL from the API service reference in the Blueprint. Open the static site's URL and use the API health page to confirm service readiness.

The Blueprint disables the legacy scripted public simulation. Phone calling and WhatsApp remain disabled until their separate providers are configured. No channel credentials are required for location search, partner matching or browser voice.

## Supabase

Use the PostgreSQL connection string from the existing project and keep it private. The application creates its tables and applies the additive donor-registry schema upgrade at startup. Back up an existing database before changing production data. The bootstrap password is only used when the database has no administrator account. Store the generated password securely, sign in once, and remove or rotate the bootstrap variable after setup.

## Data and limits

- The locations search uses the public OpenStreetMap Overpass endpoint. Results are cached for five minutes by approximate search area. If Overpass is unavailable, the interface says so and can still show registered partner records.
- Search records and voice sessions are kept in memory for up to one hour. Run a single API worker. Restarting or sleeping the service can clear those short-lived records.
- Availability is read from coordinator-maintained, opted-in partner records. A mapped location has no stock status unless a separate registered partner record supplies one.
- A free hosted API can sleep when idle, and public map and AI free tiers can limit requests. This is appropriate for a supervised demo only.

## Optional WhatsApp

Use [WhatsApp setup](WHATSAPP.md) after the public API is live. Store Meta credentials as Render secrets. Verify that your Meta product and account are eligible for the selected no-cost demo traffic before enabling the worker.

## Optional phone calling

Use [voice setup](PHONE_DEMO.md) after the API has a public HTTPS callback URL. The server allows only a Twilio Trial account, an enabled call switch, an opted-in donor, and a compatible caller ID. India requires an international caller ID for Twilio outbound calls. Calls also need trial balance and a verified recipient. When any condition fails, the coordinator receives a clear error and no simulated call is shown.

## Before real operational use

This build has no hospital inventory feed, emergency dispatch connection, clinical eligibility service, verified donor screening or production uptime guarantee. Add institutionally approved data sources, security and privacy review, monitored durable job processing, tested backup and recovery, and clinical and operational governance before considering real-world emergency use.
