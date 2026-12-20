# Free demo deployment

Use Render Free for the FastAPI service, Supabase Free for PostgreSQL, and Vercel Hobby for the frontend for a personal or non-commercial demonstration. A Render static site is an alternative for the frontend. Free hosting has cold starts and availability limits and is unsuitable for emergency operations.

## Database

1. Create a Supabase Free project. In its connection settings copy the **session pooler** PostgreSQL connection string if the direct host is unreachable over IPv4. Replace the password placeholder and URL-encode special characters in the password.
2. Use TLS with `sslmode=require` in the connection string. Store the full string only in the Render `DATABASE_URL` secret. The backend creates the initial tables on startup. Existing schema changes require a reviewed migration and backup before deployment.
3. Supabase Free projects can pause after inactivity and do not have automatic backups. Export and test backups before relying on stored data.

## Render

1. Push the repository to your Git host without `.env` or database files. Create a Blueprint from `render.yaml`, or create a free Python web service with root directory `backend`, build command `pip install -r requirements.txt` and start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`.
2. Set `DATABASE_URL`. Keep `APP_ENV=production`. The service refuses to start with SQLite in production. Set `OPS_BOOTSTRAP_EMAIL` to the first administrator’s email. The Blueprint generates `OPS_BOOTSTRAP_PASSWORD`. These values create the first admin on an empty database. After signing in, remove the bootstrap password from the environment.
3. Deploy and record the HTTPS origin. Set `PUBLIC_HTTPS_BASE` to that origin for the optional phone demo. Set `CORS_ORIGINS` to the exact frontend HTTPS origin, without a trailing slash. Redeploy after changing environment values.
4. Keep `DEMO_CALL_ENABLED=false` and `WHATSAPP_FREE_TIER_CONFIRMED=false` until the corresponding free-provider setup is verified. Configure channels using their guides. `ENABLE_PUBLIC_DEMO=true` enables the public fictional simulation. Disable it for a private pilot.
5. Check `/api/ready` and `/api/health`. The ready endpoint checks the database and configured WhatsApp worker.

Use one worker and one service instance. The demo sessions, phone demo and rate limits are process-local. Render Free spins down after inactivity, and waking can take about a minute. Webhooks and voice callbacks can fail during a cold start. Do not rely on this setup for emergency response.

## Vercel

1. Import the same repository and set the root directory to `frontend`. The included configuration builds Vite into `dist`.
2. Set `VITE_API_BASE_URL` to the Render backend HTTPS origin. This is a public build-time value. Redeploy after changes.
3. Set the Render `CORS_ORIGINS` to the resulting Vercel origin. Open the site, unlock the coordinator workspace and create a fictional request.
4. Vercel Hobby is for personal or non-commercial use. For a free alternative, create a Render Static Site with root `frontend`, build command `npm ci && npm run build`, publish directory `dist` and the same Vite variable.

## Smoke test

- Run a judge scenario and inspect the simulated trace.
- Unlock the coordinator workspace, register a fictional opted-in facility and create a request.
- With a Meta test number, send a structured WhatsApp request, have the facility message the business first, then request availability and verify the reply and audit trail.
- Only after verifying free trial eligibility and public callbacks, start the phone demo and answer the configured number. No live provider calls are included in automated tests.

## Before real use

Harden the individual staff authentication with institutional identity, MFA and formal access reviews. Add centralized rate limiting, monitored durable jobs, tested backups and migrations, retention/deletion policies, incident response, accessibility and security testing. Verify provider agreements and applicable health-data obligations. Obtain clinical and operational approval for every workflow, including resource verification and escalation. Free plans do not provide the reliability guarantees required for emergency care.

## References

- [Render free service limits](https://render.com/docs/free)
- [Supabase connection strings](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Supabase free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Supabase free backups](https://supabase.com/kb/faqs/platform/free-plan-backups)
- [Vercel terms](https://vercel.com/legal/terms)
