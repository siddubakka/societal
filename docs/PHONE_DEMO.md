# Browser voice and optional phone calls

## Browser conversation

The `/voice` page speaks through the browser and sends each caller reply to the backend. OpenRouter's `openrouter/free` model generates the agent's response. A browser speech-recognition service is used when the browser supports it. Text input is available when microphone recognition is unavailable. The page does not need a demo access key and does not start an outbound call.

Conversation context is request-specific. The agent can ask whether a volunteer is available and willing to help. It does not confirm blood inventory, donor eligibility, a reservation or dispatch.

## Real donor phone call

The staff workspace has a call action on an opted-in donor shown for a recent blood request. A coordinator must press the call action and confirm. Donor consent is checked again on the server. The call transcript and status are returned only to signed-in staff.

For the Whitefield judges scenario, a blood search with no fresh, adequate real report shows a staff-review fallback. A signed-in coordinator can press **Call the configured demo recipient** once the phone route is ready. This calls only `DEMO_PHONE_NUMBER`; simulated donors are never callable. The AI asks whether the recipient is willing and available and does not infer their blood group or eligibility.

The route is available only when the backend has all of the following:

- `DEMO_CALL_ENABLED=true`
- `PUBLIC_HTTPS_BASE` set to the deployed HTTPS API origin so Twilio can reach signed callbacks
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and a voice-capable `TWILIO_FROM`
- `DEMO_PHONE_NUMBER` set to the verified demo recipient
- `OPENROUTER_API_KEY`
- A Twilio Trial account with balance and verified destination phone numbers

The service checks that the account is still a Twilio Trial before creating each call. It declines to start when required configuration is missing or the trial check fails. Twilio restricts outbound calls to India from Indian caller IDs, so an Indian destination requires a supported international caller ID. Provider acceptance still depends on the account, destination verification, regional rules and available trial balance. The Whitefield demo call is staff-authenticated and is rate-limited with other phone calls.

Phone calls use Twilio speech gathering and OpenRouter replies. Provider requests and speech may be processed outside the LIFELINE server. Do not send patient identifiers or sensitive clinical details through a demo call.

If there is no verified free trial setup, the real phone route stays off. Use browser voice for a live AI conversation and label it accurately as a browser session.
