import { useEffect, useRef, useState } from 'react'
import { apiUrl } from '../lib/api'
import BrowserVoice from './BrowserVoice'

const LABELS = { blood: 'Blood request', icu: 'ICU bed request', oxygen: 'Oxygen request' }
const FINISHED = new Set(['ended', 'stream_error', 'failed', 'busy', 'no-answer', 'completed',
  'no_stream_received', 'unknown', 'provider_rejected', 'ai_error', 'canceled'])

export default function VoiceDemo() {
  const [configured, setConfigured] = useState(false)
  const [browserConfigured, setBrowserConfigured] = useState(false)
  const [key, setKey] = useState('')
  const [scenario, setScenario] = useState('blood')
  const [session, setSession] = useState(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef(null)
  const active = session && !FINISHED.has(session.status)

  useEffect(() => {
    fetch(apiUrl('/api/voice-demo/health'))
      .then((r) => r.ok ? r.json() : null)
      .then((h) => {
        setConfigured(Boolean(h?.configured))
        setBrowserConfigured(Boolean(h?.browser_configured))
      })
      .catch(() => {})
    return () => clearInterval(timer.current)
  }, [])

  async function start(e) {
    e.preventDefault()
    if (starting || active || !configured || !key) return
    setStarting(true)
    setError('')
    try {
      const headers = { 'Content-Type': 'application/json', 'X-Demo-Key': key }
      const r = await fetch(apiUrl('/api/voice-demo/calls'), {
        method: 'POST', headers, body: JSON.stringify({ scenario }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Call could not be started')
      setSession(data)
      clearInterval(timer.current)
      let polling = false
      timer.current = setInterval(async () => {
        if (polling) return
        polling = true
        try {
          const res = await fetch(apiUrl('/api/voice-demo/calls/' + data.id), { headers })
          if (!res.ok) throw new Error('Unable to read call status')
          const next = await res.json()
          setSession(next)
          if (FINISHED.has(next.status)) clearInterval(timer.current)
        } catch (err) {
          clearInterval(timer.current)
          setError(err.message)
          setSession((s) => s && { ...s, status: 'unknown' })
        } finally {
          polling = false
        }
      }, 2000)
    } catch (err) {
      setError(err.message || 'Call could not be started')
    } finally {
      setStarting(false)
    }
  }

  return (
    <section className="section light" id="phone-demo">
      <div className="container">
        <div className="sec-head">
          <span className="eyebrow">Interactive phone demonstration</span>
          <h2 className="sec-title">Talk to <span className="red">LIFELINE.</span></h2>
          <p className="sec-sub">Receive a real call on the configured test number. Role-play a facility coordinator while the AI asks about availability and timing.</p>
        </div>
        <form onSubmit={start} style={{ display: 'grid', gap: 12, maxWidth: 540 }}>
          <label>Demo scenario
            <select value={scenario} onChange={(e) => setScenario(e.target.value)} style={{ display: 'block', width: '100%', padding: 10 }}>
              {Object.entries(LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label>Demo access key
            <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)}
              style={{ display: 'block', width: '100%', padding: 10 }} />
          </label>
          <button className="send-btn" type="submit" disabled={!configured || !key || starting || active}>
            {starting ? 'Starting call…' : 'Call my test number'}
          </button>
          {!configured && <p>Phone calling is awaiting server configuration.</p>}
          {error && <p role="alert">{error}</p>}
        </form>
        <BrowserVoice configured={browserConfigured} accessKey={key} scenario={scenario} />
        {session && (
          <div className="info-card" style={{ marginTop: 20 }} aria-live="polite">
            <strong>Call status · {session.status}</strong>
            {session.transcript.length === 0 && <p>Conversation will appear here as turns finish.</p>}
            {session.transcript.map((line, i) => <p key={i}><b>{line.speaker}</b> · {line.text}</p>)}
          </div>
        )}
      </div>
    </section>
  )
}
