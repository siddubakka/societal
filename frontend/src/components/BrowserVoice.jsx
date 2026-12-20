import { useEffect, useRef, useState } from 'react'
import { apiUrl } from '../lib/api'

const REQUESTS = {
  blood: 'A fictional hospital needs 2 units of O positive blood in Jayanagar.',
  icu: 'A fictional hospital needs one ICU bed with a ventilator in Koramangala.',
  oxygen: 'A fictional home-care team needs an oxygen cylinder in Hebbal.',
}

export default function BrowserVoice({ configured, accessKey, scenario }) {
  const [lines, setLines] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [ended, setEnded] = useState(false)
  const [sessionScenario, setSessionScenario] = useState(scenario)
  const [error, setError] = useState('')
  const recognition = useRef(null)
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition

  useEffect(() => () => {
    recognition.current?.abort()
    window.speechSynthesis?.cancel()
  }, [])

  function speak(text) {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-IN'
    window.speechSynthesis.speak(utterance)
  }

  function begin() {
    recognition.current?.abort()
    setSessionScenario(scenario)
    const text = 'Hello, this is LIFELINE, an AI demo assistant. ' + REQUESTS[scenario] +
      ' Is it available, and what is the estimated time?'
    setLines([{ speaker: 'LIFELINE AI', text }])
    setEnded(false)
    setError('')
    speak(text)
  }

  function listen() {
    if (!SpeechRecognition) {
      setError('Speech recognition is unavailable in this browser. Type your answer below.')
      return
    }
    window.speechSynthesis?.cancel()
    const rec = new SpeechRecognition()
    rec.lang = 'en-IN'
    rec.interimResults = false
    rec.onresult = (e) => setInput(e.results[0][0].transcript)
    rec.onerror = () => setError('Microphone unavailable. Check permission or type your answer.')
    rec.onend = () => setListening(false)
    recognition.current = rec
    try {
      rec.start()
      setListening(true)
      setError('')
    } catch {
      setError('Could not start speech recognition.')
    }
  }

  async function send(e) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy || ended) return
    const next = [...lines, { speaker: 'Caller', text: text.slice(0, 800) }]
    setLines(next)
    setInput('')
    setBusy(true)
    setError('')
    try {
      const r = await fetch(apiUrl('/api/voice-demo/browser-turn'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Demo-Key': accessKey },
        body: JSON.stringify({ scenario: sessionScenario, transcript: next }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'AI request failed')
      setLines([...next, { speaker: 'LIFELINE AI', text: data.reply }])
      setEnded(data.end || next.length >= 12)
      speak(data.reply)
    } catch (err) {
      setError(err.message)
      setLines(lines)
      setInput(text)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="info-card" style={{ marginTop: 24, maxWidth: 640 }}>
      <h3>Browser voice demo</h3>
      <p>Talk to an OpenRouter free model through your browser without a phone account. Select the scenario and enter the demo access key above.</p>
      <button className="send-btn" type="button" disabled={!configured || !accessKey || busy} onClick={begin}>
        {lines.length ? 'Restart browser demo' : 'Start browser demo'}
      </button>
      {!configured && <p>Configure an OpenRouter API key to enable this demo.</p>}
      {lines.length > 0 && (
        <>
          <div aria-live="polite">
            {lines.map((line, i) => <p key={i}><b>{line.speaker}</b> · {line.text}</p>)}
          </div>
          {!ended && <form onSubmit={send} style={{ display: 'grid', gap: 8 }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={800}
              placeholder="Your response" aria-label="Your response" />
            <button type="button" onClick={listen} disabled={listening || busy}>
              {listening ? 'Listening…' : 'Speak answer'}
            </button>
            <button className="send-btn" disabled={busy || listening || !input.trim()}>Send to AI</button>
          </form>}
          {ended && <p>Conversation complete.</p>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
