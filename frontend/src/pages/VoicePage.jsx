import { useEffect, useState } from 'react'
import { apiUrl } from '../lib/api.js'
import BrowserVoice from '../components/BrowserVoice.jsx'

export default function VoicePage() {
  const [phoneEnabled, setPhoneEnabled] = useState(false)
  const [aiEnabled, setAiEnabled] = useState(false)
  const [request, setRequest] = useState(() => {
    const context = window.sessionStorage.getItem('lifeline-voice-request')
    window.sessionStorage.removeItem('lifeline-voice-request')
    return context || 'A volunteer is being asked about a resource request in Bengaluru. They should confirm whether they are available before any coordinator follow-up.'
  })
  const [resource, setResource] = useState(() => {
    const selected = new URLSearchParams(window.location.search).get('resource')
    return ['blood', 'icu', 'oxygen'].includes(selected) ? selected : 'blood'
  })
  useEffect(() => {
    let active = true
    fetch(apiUrl('/api/voice-demo/health')).then((response) => response.ok ? response.json() : null)
      .then((health) => { if (active) { setPhoneEnabled(Boolean(health?.configured)); setAiEnabled(Boolean(health?.browser_configured)) } })
      .catch(() => {})
    return () => { active = false }
  }, [])

  return (
    <main className="inner-page voice-page">
      <div className="page-heading">
        <span className="site-eyebrow"><i /> HUMAN-IN-THE-LOOP VOICE</span>
        <h1>Let the AI ask.<br /><em>Keep the decision human.</em></h1>
        <p>Have a live, request-specific conversation with the AI using your browser microphone and speakers. Its spoken replies come from the configured language model.</p>
      </div>
      <div className="voice-layout">
        <section className="voice-main-card">
          <span className="section-kicker">BROWSER VOICE SESSION</span>
          <label className="field-label" htmlFor="voice-request">Conversation context</label>
          <textarea id="voice-request" value={request} onChange={(event) => setRequest(event.target.value)} maxLength={500} rows={4} />
          <label className="field-label" htmlFor="voice-resource">Resource type</label>
          <select id="voice-resource" value={resource} onChange={(event) => setResource(event.target.value)}>
            <option value="blood">Blood</option><option value="icu">ICU bed</option><option value="oxygen">Oxygen</option>
          </select>
          <BrowserVoice configured={aiEnabled} scenario={resource} request={request} />
        </section>
        <aside className="voice-status-card">
          <span className="section-kicker">TELEPHONE ROUTE</span>
          <h2>{phoneEnabled ? 'Phone provider settings are present' : 'Phone calls are not configured'}</h2>
          <p>{phoneEnabled ? 'Staff can request a call to an opted-in donor from a matching result. The server checks that the Twilio account is still a trial before dialing.' : 'This server is missing the public callback address or supported caller ID needed to place a real phone call. The browser conversation works independently when the AI service is configured.'}</p>
          <div className={`service-state ${phoneEnabled ? 'service-ready' : ''}`}><span />{phoneEnabled ? 'Provider configuration detected' : 'No outbound call will be placed'}</div>
          <div className="voice-safety-note"><strong>What the AI can do</strong><p>Ask about availability, collect a short response and report it to a coordinator.</p><strong>What the AI cannot confirm</strong><p>Blood stock, donor eligibility, clinical suitability, a reservation or an ambulance response.</p></div>
        </aside>
      </div>
    </main>
  )
}
