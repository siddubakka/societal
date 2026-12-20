# 🩸 LIFELINE — Emergency Blood · ICU · Oxygen Finder
### A multi-agent system: you speak once — agents match, rank, CALL, and confirm.

---

## The Flow
```
text/voice input
   → INTAKE (parse: resource, blood group, units, locality, language)
   → TRIAGE (RED/ORANGE/GREEN + SLA)
   → GEO (locality → lat/lng, radius ladder 25→50→100 km)
   → MATCH (inventory pool: exact / compatible / capacity)
   → RANK (7-factor weighted score with full decomposition)   ⭐ differentiator
   → OUTREACH (call #1, WhatsApp #2… sequential in rank order)
   → VERIFY (parse the reply, confirm stock)
   → NOTIFY (ranked confirmation card)
   ↘ ESCALATE: Tier 1 inventory → Tier 2 registered donors →
     Tier 3 widen + NGOs → Tier 4 human coordinator handoff
```

## Run it

### Backend (port 8000)
```powershell
cd lifeline/backend
python -m uvicorn app.main:app --port 8000
```

### Frontend (port 5173)
```powershell
cd lifeline/frontend
npm.cmd install
npm.cmd run dev
```
Open http://localhost:5173 — the page works **even without the backend** (simulated feed badge).

## Judge scenarios
| Button | What it shows |
|---|---|
| `accident` | Happy path: RED case → rank → call → confirmed in ~7 s |
| `neonatal` | Infant escalation (auto-RED), O− compatibility |
| `oxygen` | LPM/cylinder capacity ranking |
| `icu` | Bed + ventilator capacity matching |
| `impossible` | **Tier 1 fails → donor network activates → sequential calls → donor confirms** (the money shot) |

`POST /api/scenarios/{key}` or the on-page buttons.

## API
See [`docs/CONTRACT.md`](docs/CONTRACT.md).

## Calling / WhatsApp — $0 demo strategy
- **Twilio free trial** (no credit card): 75 voice minutes + 100 WhatsApp messages + TTS/STT included.
  Calls ring **your verified phone**. Trial plays a short announcement first.
- Without Twilio creds the system runs in **simulated mode** and emits a `tel:` link —
  one tap opens the real dialer. The stage demo never breaks.
- Set env vars to go live:
```powershell
$env:TWILIO_ACCOUNT_SID = "AC..."
$env:TWILIO_AUTH_TOKEN  = "..."
$env:TWILIO_FROM        = "+1..."
$env:TWILIO_WHATSAPP_FROM = "+1415..."
```

## Layout
```
lifeline/
  docs/CONTRACT.md        API + SSE contract
  backend/app/
    main.py               FastAPI + SSE
    orchestrator.py       agent supervisor + scenario presets
    models.py             Case / events
    agents/               intake · triage · geo · matcher · ranker · outreach · escalate
    channels/telephony.py Twilio live vs simulated + tel: fallback
    data/seed.py          Bengaluru hospitals, blood banks, O₂ suppliers, donors
  frontend/               React + Vite + GSAP + Lenis + Framer Motion
```
