import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { gsap, scrollToTarget } from '../lib/lenis'
import { checkHealth, createCase, openEventStream } from '../lib/api.js'
import { SCENARIOS, scenarioFor, runScripted } from '../demo/fixtures.js'

const PIPE = ['intake', 'triage', 'geo', 'match', 'rank', 'outreach', 'verify', 'notify']
const STAGE_LABEL = {
  intake: 'Intake',
  triage: 'Triage',
  geo: 'Geo',
  match: 'Match',
  rank: 'Rank',
  outreach: 'Outreach',
  verify: 'Verify',
  notify: 'Notify',
  escalate: 'Escalate',
  done: 'Done',
}

const uid = () => Math.random().toString(36).slice(2, 9)

const FORCE_SIM =
  typeof location !== 'undefined' && /[?&](demo|sim)=1/.test(location.search)

const p2 = (n) => String(n).padStart(2, '0')
function stamp(ts) {
  const d = new Date(ts * 1000)
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`
}

function guessScenario(text = '') {
  const t = text.toLowerCase()
  if (/oxygen|o2|cylinder|breath/.test(t)) return 'oxygen'
  if (/icu|ventilat|bed|cardiac/.test(t)) return 'icu'
  if (/neo|baby|infant|nicu|newborn/.test(t)) return 'neonatal'
  if (/rare|ab-|phenotype|impossible|nowhere/.test(t)) return 'impossible'
  return 'accident'
}

/* ---------------------------------------------------------- score counter */

function ScoreCount({ value }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const o = { v: 0 }
    const tw = gsap.to(o, {
      v: value,
      duration: 1.4,
      ease: 'power3.out',
      onUpdate: () => {
        if (ref.current) ref.current.textContent = o.v.toFixed(1)
      },
    })
    return () => tw.kill()
  }, [value])
  return <b ref={ref}>0.0</b>
}

/* ---------------------------------------------------------- breakdown */

const BD_ORDER = ['stockFit', 'proximity', 'freshness', 'compatibility', 'trust', 'responseHistory', 'capacityFit']
const BD_TINT = [
  'linear-gradient(90deg,#0a84ff,#64d2ff)',
  'linear-gradient(90deg,#30d158,#00c2a8)',
  'linear-gradient(90deg,#ff9f0a,#ffd60a)',
  'linear-gradient(90deg,#ff3b30,#ff6b3d)',
  'linear-gradient(90deg,#5e5ce6,#0a84ff)',
  'linear-gradient(90deg,#64d2ff,#30d158)',
  'linear-gradient(90deg,#ff375f,#ff9f0a)',
]

function Breakdown({ cand }) {
  const b = cand.breakdown || {}
  const w = cand.weights || {}
  const contrib = BD_ORDER.map((k, i) => ({
    k,
    i,
    v: b[k] ?? 0,
    w: w[k] ?? 0,
    c: (b[k] ?? 0) * (w[k] ?? 0) * 100,
  }))
  const sum = contrib.reduce((s, x) => s + x.c, 0)

  return (
    <div>
      <div className="detail-title">
        <span>Score decomposition · weighted</span>
        <span>7 factors</span>
      </div>
      {contrib.map((row) => (
        <div className="bd-row" key={row.k}>
          <span className="bd-k">{row.k}</span>
          <span className="bd-track">
            <motion.i
              className="bd-fill"
              style={{ background: BD_TINT[row.i], width: `${Math.round(row.v * 100)}%` }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.05 * row.i, ease: [0.16, 1, 0.3, 1] }}
            />
          </span>
          <span className="bd-v">{row.v.toFixed(2)}</span>
        </div>
      ))}
      <div className="bd-foot">
        <span>Σ (value × weight × 100)</span>
        <b>{sum.toFixed(1)}</b>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------- rank card */

function RankCard({ payload, generation }) {
  const [open, setOpen] = useState(null)
  const rows = payload?.candidates || []
  const tier = rows[0]?.tier || 1

  return (
    <div className="results">
      <div className="col-head">
        <span>Ranked candidates · {rows.length} · tier {tier}</span>
        <span>{tier > 1 ? 'Re-ranked after escalation' : 'Tap a card for the math'}</span>
      </div>

      {rows.map((c) => {
        const isOpen = open === c.id
        return (
          <div className={`rank-card ${isOpen ? 'open' : ''}`} key={`${generation}-${c.id}`}>
            <div
              className="rank-main"
              onClick={() => setOpen(isOpen ? null : c.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setOpen(isOpen ? null : c.id)
                }
              }}
            >
              <span className={`rank-badge ${c.rank === 1 ? 'gold' : ''}`}>{c.rank}</span>
              <span className="rank-info">
                <span className="rank-name">{c.name}</span>
                <span className="rank-chips">
                  <span className="chip">{c.distance_km} km</span>
                  <span className="chip">{c.stock}</span>
                  <span className="chip">{c.freshness_min}m fresh</span>
                  {c.rank === 1 && <span className="chip green">best match</span>}
                </span>
              </span>
              <span className="rank-score">
                <ScoreCount value={c.score} />
                <span>score</span>
              </span>
              <span className="rank-caret">›</span>
            </div>

            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  key="detail"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  style={{ overflow: 'hidden' }}
                >
                  <div className="rank-detail">
                    <Breakdown cand={c} />
                    <div className="why">
                      {(c.why || []).map((w, i) => (
                        <span className="chip" key={i}>{w}</span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------------- call card */

function CallCard({ payload }) {
  const st = payload.status || 'dialing'
  const transcript = payload.transcript || []
  const label = {
    dialing: 'Dialing',
    ringing: 'Ringing',
    answered: 'Answered',
    no_answer: 'No answer',
    confirmed: 'Confirmed',
  }[st]

  const initials = (payload.candidate_name || '?')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

  return (
    <div className={`call-card ${st}`}>
      <div className="call-head">
        <span className="call-avatar">{initials}</span>
        <span className="call-who">
          <span className="call-name">{payload.candidate_name}</span>
          <span className="call-number">
            {payload.phone} · seq {payload.sequence || 1} · tier {payload.tier || 1}
          </span>
        </span>
        <span className="call-state">
          <span className={`dot ${st === 'no_answer' ? 'red' : ''} ${st === 'ringing' ? 'pulse' : ''}`} />
          {label}
        </span>
      </div>

      <div className="transcript">
        {transcript.length === 0 && <span className="bubble sys">establishing {payload.channel}…</span>}
        {transcript.map((line, i) => {
          const isAgent = line.startsWith('agent:')
          return (
            <motion.span
              key={i}
              className={`bubble ${isAgent ? 'agent' : 'them'}`}
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            >
              {line.replace(/^(agent|them):\s*/, '')}
            </motion.span>
          )
        })}
      </div>

      {payload.tel_link && (
        <div className="call-actions">
          <a className="btn-call" href={payload.tel_link}>
            ↻ Dial directly
          </a>
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------- info blocks */

function InfoCard({ cls, label, right, value, mono, chips }) {
  return (
    <div className={`info-card ${cls || ''}`}>
      <div className="info-top">
        <span className="info-label">
          <span className={`dot ${cls === 'danger' ? 'red' : cls === 'warn' ? 'blue' : ''}`} />
          {label}
        </span>
        <span className="info-label">{right}</span>
      </div>
      {value && <div className={`info-value ${mono ? 'mono' : ''}`}>{value}</div>}
      {chips && (
        <div className="info-chips">
          {chips.map((c, i) => (
            <span className="chip" key={i}>{c}</span>
          ))}
        </div>
      )}
    </div>
  )
}

function Block({ block }) {
  const { kind, payload } = block

  if (kind === 'rank') return <RankCard payload={payload} generation={block.id} />
  if (kind === 'outreach') return <CallCard payload={payload} />

  if (kind === 'done') {
    const esc = payload.resolution === 'escalated' || payload.resolution === 'handoff'
    return (
      <div className={`done-card ${esc ? 'escalated' : ''}`}>
        <div>
          <div className="info-label" style={{ marginBottom: 6 }}>
            Orchestrator · {payload.case_id}
          </div>
          <div className="done-res">{esc ? 'Resolved via escalation' : 'Resolved · confirmed'}</div>
        </div>
        <div className="done-meta">
          <span>
            Winner <b>{payload.winner || 'human handoff'}</b>
          </span>
          <span>
            Elapsed <b>{payload.elapsed_seconds}s</b>
          </span>
        </div>
      </div>
    )
  }

  if (kind === 'triage') {
    const g = payload.grade || 'GREEN'
    return (
      <InfoCard
        cls={g === 'RED' ? 'danger' : g === 'ORANGE' ? 'warn' : 'ok'}
        label={`Triage · grade ${g}`}
        right={`SLA ${payload.sla_minutes} min`}
        chips={payload.reasons || []}
      />
    )
  }

  if (kind === 'intake') {
    const c = payload.case || {}
    return (
      <InfoCard
        cls="ok"
        label="Intake · parsed"
        right={c.city || '—'}
        chips={[
          `resource ${c.resource}`,
          c.blood_group && `group ${c.blood_group}`,
          `units ${c.units}`,
          `locality ${c.locality}`,
          c.patient_age != null && `age ${c.patient_age}`,
        ].filter(Boolean)}
      />
    )
  }

  if (kind === 'geo') {
    return (
      <InfoCard
        label={`Geofence · step ${payload.step}`}
        right={`${payload.radius_km} km radius`}
        value={`${payload.lat.toFixed(4)}°N · ${payload.lng.toFixed(4)}°E`}
        mono
      />
    )
  }

  if (kind === 'match') {
    return (
      <InfoCard
        cls="ok"
        label={`Match · pool ${payload.pool_size}`}
        right={`Tier ${payload.tier}`}
        chips={[
          `exact ${payload.exact}`,
          `compatible ${payload.compatible}`,
          `deferred ${payload.deferred}`,
        ]}
      />
    )
  }

  if (kind === 'verify') {
    return (
      <InfoCard
        cls="ok"
        label={payload.confirmed ? 'Verifier · stock confirmed' : 'Verifier · unconfirmed'}
        right={`ETA ${payload.eta_minutes} min`}
        value={payload.quote}
        mono
        chips={[
          `candidate ${payload.candidate_id}`,
          `available ${payload.units_available}`,
        ]}
      />
    )
  }

  if (kind === 'escalate') {
    return (
      <InfoCard
        cls="danger"
        label={`Escalator · tier ${payload.from_tier} → tier ${payload.to_tier}`}
        right={`Widened to ${payload.radius_km} km`}
        value={payload.action}
        chips={[payload.reason]}
      />
    )
  }

  if (kind === 'notify') {
    return (
      <InfoCard
        cls="ok"
        label={`Notifier · ${payload.channel}`}
        right="Delivered"
        value={payload.message}
      />
    )
  }

  return null
}

/* ---------------------------------------------------------- console */

export default function Console() {
  const [feed, setFeed] = useState('checking')
  const [input, setInput] = useState('')
  const [events, setEvents] = useState([])
  const [blocks, setBlocks] = useState([])
  const [running, setRunning] = useState(false)
  const [activeKey, setActiveKey] = useState(null)
  const [caseId, setCaseId] = useState(null)
  const [listening, setListening] = useState(false)
  const [micNote, setMicNote] = useState('')

  const logRef = useRef(null)
  const cancelRef = useRef(null)
  const streamRef = useRef(null)
  const prevCountRef = useRef(0)
  const srRef = useRef(null)
  const seenKeysRef = useRef(new Set())

  const SR =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null

  useEffect(() => {
    if (FORCE_SIM) {
      setFeed('sim')
      return
    }
    let alive = true
    checkHealth().then((h) => {
      if (alive) setFeed(h ? 'live' : 'sim')
    })
    return () => {
      alive = false
      cancelRef.current?.()
      streamRef.current?.()
    }
  }, [])

  const push = useCallback((e) => {
    const key = `${e.type}:${e.ts}`
    if (seenKeysRef.current.has(key)) return
    seenKeysRef.current.add(key)

    setEvents((prev) => [...prev, { ...e, id: uid() }])
    setBlocks((prev) => {
      const kind = e.type
      if (kind === 'rank') {
        const hasEsc = prev.some((b) => b.kind === 'escalate')
        const lastRankIdx = [...prev].map((b) => b.kind).lastIndexOf('rank')
        if (lastRankIdx >= 0 && !hasEsc) {
          const copy = [...prev]
          copy[lastRankIdx] = { ...copy[lastRankIdx], payload: e.payload }
          return copy
        }
        return [...prev, { id: uid(), kind, payload: e.payload }]
      }
      if (kind === 'outreach') {
        const last = prev[prev.length - 1]
        const finished =
          last && last.kind === 'outreach' && ['confirmed', 'no_answer'].includes(last.payload.status)
        if (last && last.kind === 'outreach' && !finished) {
          const copy = [...prev]
          copy[copy.length - 1] = { ...last, payload: e.payload }
          return copy
        }
        return [...prev, { id: uid(), kind, payload: e.payload }]
      }
      const i = prev.findIndex((b) => b.kind === kind)
      if (i >= 0) {
        const copy = [...prev]
        copy[i] = { ...copy[i], payload: e.payload }
        return copy
      }
      return [...prev, { id: uid(), kind, payload: e.payload }]
    })
    if (e.type === 'done') {
      streamRef.current?.()
      streamRef.current = null
      setRunning(false)
    }
  }, [])

  useEffect(() => {
    const el = logRef.current
    if (!el) return
    const n = events.length
    if (n < prevCountRef.current) {
      prevCountRef.current = 0
      el.scrollTop = 0
      return
    }
    if (n === prevCountRef.current) return
    const fresh = []
    for (let i = prevCountRef.current; i < el.children.length; i++) fresh.push(el.children[i])
    prevCountRef.current = n
    if (fresh.length) {
      gsap.fromTo(
        fresh,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power3.out', overwrite: true }
      )
      el.scrollTop = el.scrollHeight
    }
  }, [events])

  const stopAll = () => {
    cancelRef.current?.()
    cancelRef.current = null
    streamRef.current?.()
    streamRef.current = null
  }

  const runScriptFallback = (key, text) => {
    const sc = scenarioFor(key || guessScenario(text))
    setCaseId(sc.caseId || 'CASE-DEMO')
    cancelRef.current = runScripted(sc.events, push)
  }

  const run = async (text, scenarioKey = null) => {
    const clean = (text || '').trim()
    if (!clean && !scenarioKey) return
    stopAll()
    setEvents([])
    setBlocks([])
    setCaseId(null)
    setRunning(true)
    setActiveKey(scenarioKey)
    prevCountRef.current = 0
    seenKeysRef.current = new Set()
    window.dispatchEvent(new CustomEvent('lifeline:spike'))

    const sendText = clean || scenarioFor(scenarioKey).input

    if (feed === 'live') {
      try {
        const res = await createCase(sendText, 'web', 'simulated')
        setCaseId(res.case_id)
        streamRef.current = openEventStream(res.case_id, {
          onEvent: push,
          onFatal: () => {
            setFeed('sim')
            runScriptFallback(scenarioKey, sendText)
          },
        })
        return
      } catch {
        setFeed('sim')
      }
    }
    runScriptFallback(scenarioKey, sendText)
  }

  const send = () => {
    if (running) return
    run(input)
    setInput('')
  }

  const runScenario = (key) => {
    const sc = scenarioFor(key)
    setInput(sc.input)
    run(sc.input, key)
    setTimeout(() => scrollToTarget('#console'), 60)
  }

  const toggleMic = () => {
    if (!SR) {
      setMicNote('Speech API unavailable in this browser — type instead')
      return
    }
    if (listening) {
      try {
        srRef.current?.stop()
      } catch {}
      return
    }
    try {
      const rec = new SR()
      rec.lang = 'en-IN'
      rec.interimResults = true
      rec.continuous = false
      rec.onresult = (e) => {
        let t = ''
        for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript
        setInput(t.trim())
      }
      rec.onend = () => setListening(false)
      rec.onerror = () => {
        setListening(false)
        setMicNote('Mic blocked — type instead')
      }
      srRef.current = rec
      rec.start()
      setListening(true)
      setMicNote('Listening… speak now')
    } catch {
      setListening(false)
      setMicNote('Mic unavailable — type instead')
    }
  }

  const lastType = events.length ? events[events.length - 1].type : null
  const seen = new Set(events.map((e) => e.type))
  const activeIdx = PIPE.indexOf(lastType)
  const stageStatus = (t) => {
    if (lastType === 'done') return 'done'
    const i = PIPE.indexOf(t)
    if (i < 0) return 'idle'
    if (i === activeIdx) return 'active'
    if (seen.has(t)) return 'done'
    return i < activeIdx ? 'done' : 'idle'
  }

  return (
    <section className="section light" id="console">
      <div className="container">
        <div className="sec-head">
          <span className="eyebrow">
            <span className={`dot ${feed === 'live' ? '' : 'blue'}`} />
            {feed === 'live' ? 'Live feed' : feed === 'sim' ? 'Simulated feed' : 'Probing backend…'}
          </span>
          <h2 className="sec-title">
            Run it <span className="red">yourself.</span>
          </h2>
          <p className="sec-sub">
            Type a request in plain language — or hit the mic and speak. The same nine agents run
            exactly as they would at 3am on a real case.
          </p>
        </div>

        <div className="pills">
          <span className="pills-label">Judge scenarios</span>
          {SCENARIOS.map((s) => (
            <button
              key={s.key}
              className={`pill ${running && activeKey === s.key ? 'is-running' : ''}`}
              onClick={() => runScenario(s.key)}
            >
              <b>{s.label}</b>
              <span>{s.hint}</span>
            </button>
          ))}
        </div>

        <form
          className="cmdbar"
          style={{ marginTop: 22 }}
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
        >
          <input
            className="cmd-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="2 units O+ for an accident in Jayanagar…"
            aria-label="Describe what you need"
          />
          <button
            type="button"
            className={`mic-btn ${listening ? 'listening' : ''}`}
            onClick={toggleMic}
            title="Voice input"
            aria-label="Voice input"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
              <rect x="9" y="2.5" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0" />
              <path d="M12 18v3.5" />
            </svg>
          </button>
          <button type="submit" className="send-btn" disabled={running}>
            {running ? 'Running…' : 'Send'}
          </button>
        </form>
        <div className="cmd-hint">
          {micNote ||
            (SR ? 'Mic ready · Web Speech API · en-IN' : 'Speech API unavailable — type instead')}
        </div>

        <div className="demo-grid">
          <div>
            <div className="col-head">
              <span>Agent pipeline</span>
              <span>{caseId || (events.length ? 'streaming' : 'idle')}</span>
            </div>

            <div className="rail" style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>
              {PIPE.map((t) => {
                const st = stageStatus(t)
                return (
                  <span
                    key={t}
                    className={`chip ${st === 'done' ? 'green' : ''} ${
                      t === 'triage' && seen.has('triage') ? 'red' : ''
                    }`}
                    style={{ opacity: st === 'idle' ? 0.45 : 1 }}
                  >
                    {STAGE_LABEL[t]}
                  </span>
                )
              })}
              {seen.has('escalate') && <span className="chip red">Escalate</span>}
            </div>

            <div className="timeline" ref={logRef}>
              {events.length === 0 && (
                <div className="tl-empty">
                  <b>Standing by</b>
                  Send a line or hit a judge scenario — the swarm takes it from there.
                </div>
              )}
              {events.map((e) => (
                <div className="tl-card" key={e.id}>
                  <span className={`tl-icon ${e.type}`}>{e.agent.slice(0, 2)}</span>
                  <span className="tl-body">
                    <span className="tl-top">
                      <span className="tl-agent">{e.agent}</span>
                      <span className="tl-time">{stamp(e.ts)}</span>
                    </span>
                    <span className="tl-msg">{e.title}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="col-head">
              <span>Output</span>
              <span>{blocks.length ? `${blocks.length} blocks` : 'bus idle'}</span>
            </div>

            <div className="results">
              {blocks.length === 0 && (
                <div className="results-empty">
                  <b>Nothing running yet</b>
                  The ranked leaderboard, live call cards and confirmations appear here.
                </div>
              )}
              <AnimatePresence initial={false}>
                {blocks.map((b) => (
                  <motion.div
                    key={b.id}
                    layout
                    initial={{ opacity: 0, y: 22 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <Block block={b} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
