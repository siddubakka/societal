# WhatsApp Cloud API

The adapter uses Meta directly. It sends only text replies within the 24-hour customer service window. Facility outreach requires an opted-in registered facility that has already messaged the business number within that window. The app never sends templates.

## Configure a test integration

1. Create a Meta developer app and add WhatsApp in the app dashboard. Use the provided test business number and add the permitted test recipients. Test-number access and recipient limits are controlled by Meta.
2. In the backend environment set `WHATSAPP_APP_SECRET` to the app secret, `WHATSAPP_ACCESS_TOKEN` to the Cloud API access token, `WHATSAPP_PHONE_NUMBER_ID` to the business phone number ID, and `WHATSAPP_VERIFY_TOKEN` to a unique random string you choose. Never put these in frontend variables.
3. Check current Meta pricing and account settings. Set `WHATSAPP_ACCOUNT_TIMEZONE` to the messaging account timezone. Set `WHATSAPP_FREE_TIER_CONFIRMED=true` only after confirming the free allowance and using a dedicated number. Keep the account without a payment method if you require no charges. Meta controls eligibility and pricing.
4. Deploy the backend. In the Meta WhatsApp webhook configuration use `https://YOUR-BACKEND/api/whatsapp/webhook` as the callback URL and the same verification token. Subscribe to the `messages` field and ensure the app is subscribed to the business account.
5. Send `HELP` to the test number. Check the coordinator queue for sent, delivered or failed status. A temporary token expires, so replace it through the Meta dashboard when needed.

The application counts every attempted outgoing message against a local limit of 900 per account-timezone month. Meta currently documents a 1,000 delivered service-message monthly free tier, with charges possible after that. The local guard assumes one worker, a dedicated number and an intact database. Other senders or changed provider rules can invalidate the estimate. The provider is authoritative. No payment-free delivery is guaranteed.

## Commands

```text
NEW|blood|O+|2|jayanagar|urgent
NEW|icu|-|1|whitefield|urgent
NEW|oxygen|-|2|hsr layout|routine
STATUS LF-<case-id>
```

Use the complete case ID returned by the bot. Supported localities are shown by `GET /api/ops/localities` with coordinator access. The requester's number can query only its own requests.

The coordinator registers a facility with its WhatsApp number, resource, exact blood group when applicable, quantity, coordinates and consent. The facility must first message the business number. The coordinator then requests availability in the workspace. The facility replies using the case ID in the message

```text
AVAILABLE LF-<case-id> 2 15
UNAVAILABLE LF-<case-id>
```

The last number is ETA in minutes. A response is a report of availability. A coordinator must independently verify it and record a review note before marking a case confirmed. No resource is dispatched automatically. Reset pending outreach only after checking whether an earlier message was delivered.

## Operations

The webhook checks the raw-body HMAC signature and business phone number ID. Message IDs are deduplicated in the database. Failed and uncertain sends remain visible in the queue. A provider timeout can mean a message was delivered; check Meta before retrying. The app does not automatically resend uncertain messages. Status updates depend on the webhook being subscribed and reachable.

Avoid patient names, clinical notes and other sensitive data. The database stores phone numbers, request details, outgoing message text and audit notes. Restrict access and establish a retention policy before real use.

[Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) · [Cloud API overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview)
