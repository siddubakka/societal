import { useEffect, useState } from 'react'
import { apiUrl } from '../lib/api'
import './Coordinator.css'

export default function Coordinator() {
  const [key, setKey] = useState(() => window.sessionStorage.getItem('lifeline-staff-session') || '')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('')
  const [operator, setOperator] = useState('')
  const [newUser, setNewUser] = useState({ email: '', password: '', role: 'coordinator' })
  const [manageUser, setManageUser] = useState({ email: '', password: '' })
  const [cases, setCases] = useState([])
  const [localities, setLocalities] = useState([])
  const [detail, setDetail] = useState(null)
  const [outbox, setOutbox] = useState([])
  const [donors, setDonors] = useState([])
  const [voiceSession, setVoiceSession] = useState(null)
  const [demoCallReady, setDemoCallReady] = useState(false)
  const [callNotice, setCallNotice] = useState('')
  const [matchId, setMatchId] = useState(() => window.sessionStorage.getItem('lifeline-pending-match-id') || '')
  const [matchReview, setMatchReview] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [request, setRequest] = useState({ resource: 'blood', blood_group: 'O+', quantity: 1, locality: 'jayanagar', urgency: 'urgent' })
  const [facility, setFacility] = useState({ name: '', phone: '', resource: 'blood', blood_group: 'O+', quantity: 0, lat: '', lng: '', opt_in: false })
  const [donor, setDonor] = useState({ name: '', phone: '', blood_group: 'O+', lat: '', lng: '', consent_to_contact: false })
  const selectedId = detail?.case?.id

  useEffect(() => {
    let active = true
    fetch(apiUrl('/api/voice-demo/health'))
      .then((response) => response.ok ? response.json() : null)
      .then((health) => { if (active) setDemoCallReady(Boolean(health?.demo_call_ready)) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  async function call(path, body, access = key) {
    const r = await fetch(apiUrl('/api/ops' + path), {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + access, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const data = await r.json()
    if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed')
    return data
  }
  async function refresh(access = key) {
    const [list, places, deliveries] = await Promise.all([
      call('/cases', null, access), call('/localities', null, access), call('/outbox', null, access),
    ])
    const registeredDonors = await call('/donors', null, access)
    setCases(list); setLocalities(places); setOutbox(deliveries); setDonors(registeredDonors)
  }
  useEffect(() => {
    if (!key || operator) return
    let active = true
    fetch(apiUrl('/api/auth/me'), { headers: { Authorization: 'Bearer ' + key } })
      .then(async (r) => {
        const data = await r.json()
        if (!r.ok) throw new Error('Session expired')
        if (!active) return
        setOperator(data.email); setRole(data.role)
        await refresh(key)
      })
      .catch(() => {
        if (active) { window.sessionStorage.removeItem('lifeline-staff-session'); setKey('') }
      })
    return () => { active = false }
  }, [key, operator])
  useEffect(() => {
    if (!key) return
    let active = true
    const timer = setInterval(async () => {
      try {
        const [list, deliveries, selected] = await Promise.all([
          call('/cases', null, key), call('/outbox', null, key),
          selectedId ? call('/cases/' + selectedId, null, key) : Promise.resolve(null),
        ])
        if (active) {
          setCases(list); setOutbox(deliveries)
          if (selected) setDetail(selected)
        }
      } catch { /* A manual refresh can show connection errors. */ }
    }, 20000)
    return () => { active = false; clearInterval(timer) }
  }, [key, selectedId])
  useEffect(() => {
    if (!key || !voiceSession?.id || ['completed', 'ended', 'failed', 'busy', 'no-answer', 'canceled', 'ai_error'].includes(voiceSession.status)) return
    let active = true
    const timer = setInterval(async () => {
      try {
        const r = await fetch(apiUrl('/api/ops/voice-sessions/' + encodeURIComponent(voiceSession.id)), {
          headers: { Authorization: 'Bearer ' + key },
        })
        const data = await r.json()
        if (!r.ok) throw new Error(data.detail || 'Call status is unavailable')
        if (active) setVoiceSession(data)
      } catch (cause) {
        if (active) { setCallNotice(cause.message || 'Call status is unavailable'); clearInterval(timer) }
      }
    }, 2000)
    return () => { active = false; clearInterval(timer) }
  }, [key, voiceSession?.id, voiceSession?.status])
  useEffect(() => {
    if (!key || !matchId) return
    let active = true
    fetch(apiUrl('/api/ops/matches/' + encodeURIComponent(matchId)), {
      headers: { Authorization: 'Bearer ' + key },
    }).then(async (r) => {
      const data = await r.json()
      if (!r.ok) throw new Error(data.detail || 'Search context expired')
      if (active) setMatchReview(data)
    }).catch((cause) => active && setCallNotice(cause.message || 'Could not load the selected search.'))
    return () => { active = false }
  }, [key, matchId])
  async function run(action) {
    setBusy(true); setError('')
    try { await action() } catch (e) { setError(e.message || 'Request failed') } finally { setBusy(false) }
  }
  async function login(e) {
    e.preventDefault()
    await run(async () => {
      const r = await fetch(apiUrl('/api/auth/login'), { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Sign-in failed')
      await refresh(data.token)
      window.sessionStorage.setItem('lifeline-staff-session', data.token)
      setKey(data.token); setOperator(data.email); setRole(data.role); setPassword('')
      if (window.location.pathname === '/login') window.location.assign('/workspace')
    })
  }
  async function logout() {
    await run(async () => {
      try {
        await fetch(apiUrl('/api/auth/logout'), { method: 'POST', headers: { Authorization: 'Bearer ' + key } })
      } finally {
        window.sessionStorage.removeItem('lifeline-staff-session')
        setKey(''); setDetail(null); setCases([]); setOutbox([]); setOperator(''); setRole('')
        setNewUser({ email: '', password: '', role: 'coordinator' })
        setManageUser({ email: '', password: '' })
        window.location.assign('/login')
      }
    })
  }
  async function addUser(e) {
    e.preventDefault()
    await run(async () => {
      const r = await fetch(apiUrl('/api/auth/users'), { method: 'POST',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser) })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Account creation failed')
      setNewUser({ email: '', password: '', role: 'coordinator' })
    })
  }
  async function manageAccount(action) {
    if (action === 'disable' && !window.confirm('Disable this staff account and revoke its sessions?')) return
    await run(async () => {
      const suffix = action === 'disable' ? 'disable' : 'reset-password'
      const r = await fetch(apiUrl('/api/auth/users/' + encodeURIComponent(manageUser.email.trim()) + '/' + suffix), {
        method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        ...(action === 'reset' ? { body: JSON.stringify({ password: manageUser.password }) } : {}),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Account update failed')
      setManageUser({ email: '', password: '' })
      if (manageUser.email.trim().toLowerCase() === operator.toLowerCase()) {
        window.sessionStorage.removeItem('lifeline-staff-session')
        setKey(''); setDetail(null); setCases([]); setOutbox([]); setOperator(''); setRole('')
      }
    })
  }
  async function selectCase(id) {
    const data = await call('/cases/' + id)
    setDetail(data); setNote('')
  }
  async function action(path, payload, id) {
    await call(path, payload)
    await refresh()
    if (id) await selectCase(id)
  }
  function resourceChange(set, obj, resource) {
    set({ ...obj, resource, blood_group: resource === 'blood' ? 'O+' : '-' })
  }
  function resourceFields(obj, set) {
    return <>
      <label>Resource<select value={obj.resource} onChange={e => resourceChange(set, obj, e.target.value)}>
        {['blood', 'icu', 'oxygen'].map(x => <option key={x}>{x}</option>)}
      </select></label>
      {obj.resource === 'blood' && <label>Blood group<select value={obj.blood_group} onChange={e => set({ ...obj, blood_group: e.target.value })}>
        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(x => <option key={x}>{x}</option>)}
      </select></label>}
      <label>Quantity<input type="number" min={obj === facility ? 0 : 1} max={obj === facility ? 1000 : 100} required value={obj.quantity}
        onChange={e => set({ ...obj, quantity: Number(e.target.value) })} /></label>
    </>
  }
  function group(obj) { return obj.resource === 'blood' ? obj.blood_group : null }
  function addDonor(e) {
    e.preventDefault()
    run(async () => {
      await action('/donors', { ...donor, lat: Number(donor.lat), lng: Number(donor.lng) })
      setDonor({ name: '', phone: '', blood_group: 'O+', lat: '', lng: '', consent_to_contact: false })
    })
  }
  function useDeviceCoordinates(setter, current) {
    if (!navigator.geolocation) { setError('This browser does not provide location. Enter latitude and longitude manually.'); return }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setter({ ...current, lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) })
      setError('')
    }, () => setError('Location permission was declined or unavailable. Enter latitude and longitude manually.'),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 })
  }
  async function startMatchedDonorCall(record) {
    if (!window.confirm(`Place a real Twilio trial call to opted-in donor ${record.name} for this request?`)) return
    setCallNotice('')
    await run(async () => {
      const r = await fetch(apiUrl('/api/ops/matches/' + encodeURIComponent(matchReview.id) + '/donors/' + encodeURIComponent(record.id) + '/call'), {
        method: 'POST', headers: { Authorization: 'Bearer ' + key },
      })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'The call could not be started.')
      setVoiceSession({ id: data.voice_session_id, status: data.status, transcript: [] })
      setCallNotice('Call requested. The transcript and provider status will update here.')
    })
  }
  async function startWhitefieldDemoCall() {
    if (!window.confirm('Place one real Twilio trial call to the configured demo recipient about this Whitefield request?')) return
    setCallNotice('')
    await run(async () => {
      const r = await fetch(apiUrl('/api/ops/matches/' + encodeURIComponent(matchReview.id) + '/demo-call'), {
        method: 'POST', headers: { Authorization: 'Bearer ' + key },
      })
      const data = await r.json()
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'The demo call could not be started.')
      setVoiceSession({ id: data.voice_session_id, status: data.status, transcript: [] })
      setCallNotice('Call requested to the configured demo recipient. Provider status and transcript will update here.')
    })
  }
  const c = detail?.case
  const callActive = voiceSession && !['completed', 'ended', 'failed', 'busy', 'no-answer', 'canceled', 'ai_error'].includes(voiceSession.status)
  return <section id="coordinator" className="section light">
    <div className="container ops">
      <div className="sec-head"><span className="eyebrow">Protected workspace</span>
        <h2 className="sec-title">{key ? 'Coordination desk' : 'Staff sign in'}</h2>
        <p className="sec-sub">Review requests, register consenting facilities and donors, and track WhatsApp responses. A coordinator verifies every response.</p>
      </div>
      {!key ? <form onSubmit={login} className="ops-form">
        <label>Staff email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="send-btn" disabled={busy}>Sign in</button>
      </form> : !operator ? <p role="status">Checking staff session…</p> : <>
        <div className="ops-form">
          <p>Signed in as {operator} · {role}</p>
          <button disabled={busy} onClick={() => run(() => refresh())}>Refresh</button>
          <button disabled={busy} onClick={logout}>Sign out</button>
        </div>
        {role === 'admin' && <form className="ops-card ops-form" onSubmit={addUser}>
          <h3>Create staff account</h3>
          <label>Email<input type="email" required value={newUser.email} onChange={e => setNewUser({ ...newUser, email: e.target.value })} /></label>
          <label>Initial password<input type="password" autoComplete="new-password" required minLength={12} maxLength={128}
            value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} /></label>
          <label>Role<select value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
            <option value="coordinator">Coordinator</option><option value="admin">Administrator</option>
          </select></label>
          <button disabled={busy}>Create account</button>
        </form>}
        {role === 'admin' && <div className="ops-card ops-form">
          <h3>Manage staff account</h3>
          <label>Email<input type="email" value={manageUser.email} onChange={e => setManageUser({ ...manageUser, email: e.target.value })} /></label>
          <label>New password<input type="password" autoComplete="new-password" value={manageUser.password}
            onChange={e => setManageUser({ ...manageUser, password: e.target.value })} /></label>
          <button disabled={busy || !manageUser.email || manageUser.password.length < 12} onClick={() => manageAccount('reset')}>Reset password</button>
          <button disabled={busy || !manageUser.email} onClick={() => manageAccount('disable')}>Disable account</button>
        </div>}
        <div className="ops-grid">
          <form className="ops-card ops-form" onSubmit={e => { e.preventDefault(); run(() => action('/cases', { ...request, blood_group: group(request) })) }}>
            <h3>Create request</h3>
            {resourceFields(request, setRequest)}
            <label>Locality<select value={request.locality} onChange={e => setRequest({ ...request, locality: e.target.value })}>
              {localities.map(x => <option key={x}>{x}</option>)}
            </select></label>
            <label>Urgency<select value={request.urgency} onChange={e => setRequest({ ...request, urgency: e.target.value })}>
              {['routine', 'urgent', 'emergency'].map(x => <option key={x}>{x}</option>)}
            </select></label>
            <button disabled={busy || operator.trim().length < 2}>Create request</button>
          </form>
          <form className="ops-card ops-form" onSubmit={e => { e.preventDefault(); run(() => action('/facilities', {
            ...facility, blood_group: group(facility), lat: Number(facility.lat), lng: Number(facility.lng),
          })) }}>
            <h3>Register or update facility</h3>
            {['name', 'phone', 'lat', 'lng'].map(x => <label key={x}>{x === 'phone' ? 'WhatsApp number with country code' : x}
              <input required value={facility[x]} onChange={e => setFacility({ ...facility, [x]: e.target.value })} /></label>)}
            <button type="button" onClick={() => useDeviceCoordinates(setFacility, facility)}>Use this device location for facility coordinates</button>
            {resourceFields(facility, setFacility)}
            <label><input type="checkbox" checked={facility.opt_in} onChange={e => setFacility({ ...facility, opt_in: e.target.checked })} /> Facility has opted in</label>
            <button disabled={busy || operator.trim().length < 2}>Save facility</button>
          </form>
        </div>
        <div className="ops-grid">
          <form className="ops-card ops-form" onSubmit={addDonor}>
            <h3>Register an opted-in donor</h3>
            <p>Save donor contact details only with explicit consent. The public search never displays a donor's phone number.</p>
            <label>Donor name<input required minLength={2} maxLength={120} value={donor.name} onChange={e => setDonor({ ...donor, name: e.target.value })} /></label>
            <label>Phone number with country code<input required maxLength={20} placeholder="+91…" value={donor.phone} onChange={e => setDonor({ ...donor, phone: e.target.value })} /></label>
            <label>Blood group<select value={donor.blood_group} onChange={e => setDonor({ ...donor, blood_group: e.target.value })}>
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(x => <option key={x}>{x}</option>)}
            </select></label>
            <div className="donor-coordinates">
              <label>Latitude<input required type="number" step="any" value={donor.lat} onChange={e => setDonor({ ...donor, lat: e.target.value })} /></label>
              <label>Longitude<input required type="number" step="any" value={donor.lng} onChange={e => setDonor({ ...donor, lng: e.target.value })} /></label>
            </div>
            <button type="button" onClick={() => useDeviceCoordinates(setDonor, donor)}>Use this device location for donor coordinates</button>
            <label className="consent-check"><input type="checkbox" required checked={donor.consent_to_contact} onChange={e => setDonor({ ...donor, consent_to_contact: e.target.checked })} /> Donor agreed to coordinator contact for relevant requests.</label>
            <button disabled={busy || !donor.lat || !donor.lng}>Register donor</button>
          </form>
          <div className="ops-card donor-registry">
            <h3>Donor registry</h3>
            <p>Only opted-in contacts appear in matching. A match does not confirm willingness or eligibility.</p>
            {donors.length === 0 && <p>No donors registered.</p>}
            {donors.map(d => <div className="registered-donor" key={d.id}>
              <div><strong>{d.name}</strong><span>{d.blood_group} · {d.phone} · {d.opt_in ? 'Contact allowed' : 'Withdrawn'}</span></div>
              {d.opt_in && <button disabled={busy} onClick={() => run(async () => { await fetch(apiUrl('/api/ops/donors/' + d.id + '/withdraw'), { method: 'POST', headers: { Authorization: 'Bearer ' + key } }).then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.detail || 'Could not withdraw contact') }); await refresh() })}>Withdraw</button>}
            </div>)}
            <p className="call-disclaimer">A donor call is available from a matching request after staff review. Calls require explicit consent and a supported Twilio trial setup.</p>
          </div>
        </div>
        {matchReview && <div className="ops-card matched-search-review">
          <div className="review-heading"><div><span className="eyebrow">Selected location match</span><h3>{matchReview.parsed.quantity} {matchReview.parsed.blood_group} blood units · {matchReview.location.locality || 'Bengaluru'}</h3><p>{matchReview.request}</p></div><button onClick={() => { window.sessionStorage.removeItem('lifeline-pending-match-id'); setMatchId(''); setMatchReview(null) }}>Clear selection</button></div>
          <p>These donors opted in to contact and have a compatible registered blood group. Current availability, donation eligibility and response still need to be checked.</p>
          {matchReview.donors.length === 0 && <p>No current opted-in donor lead for this request.</p>}
          {matchReview.donors.map(d => <div className="registered-donor" key={d.id}>
            <div><strong>{d.name} · {d.blood_group}</strong><span>{d.simulated ? 'SIMULATED DEMO RECORD · no real donor or phone number' : `${d.phone} · ${d.distance_km} km away · availability not confirmed`}</span></div>
            {d.simulated ? <span className="simulation-badge">CALL DISABLED</span> : <button disabled={busy || callActive} onClick={() => startMatchedDonorCall(d)}>Ask AI to call</button>}
          </div>)}
          {matchReview.parsed.resource === 'blood' && (matchReview.location.locality || '').toLowerCase() === 'whitefield' && !matchReview.verified_partner_match && <div className="whitefield-call-panel">
            <strong>No live blood inventory report matched near Whitefield.</strong>
            <p>{matchReview.demo_call?.status === 'started' ? 'An automatic call request was already sent to the configured demo recipient for this search.' : 'Simulated donor records cannot be called. Staff can use the separate configured demo recipient only if automatic calling did not start.'}</p>
            {matchReview.demo_call?.status !== 'started' && <button disabled={busy || callActive || !demoCallReady} onClick={startWhitefieldDemoCall}>Call the configured demo recipient</button>}
            {!demoCallReady && <small>Phone route is not ready. It needs a public HTTPS callback, an active trial with verified recipient, and a supported caller ID.</small>}
          </div>}
        </div>}
        {callNotice && <p className="call-notice" role="status">{callNotice}</p>}
        {voiceSession && <div className="ops-card voice-session-card" aria-live="polite">
          <h3>AI phone session · {voiceSession.status}</h3>
          {!voiceSession.transcript?.length && <p>The call transcript will appear after the donor answers.</p>}
          {voiceSession.transcript?.map((line, index) => <p key={index}><strong>{line.speaker}</strong> · {line.text}</p>)}
        </div>}
        <div className="ops-card">
          <h3>Requests</h3>
          {cases.length === 0 && <p>No requests yet.</p>}
          {cases.map(x => <p key={x.id}><button disabled={busy} onClick={() => run(() => selectCase(x.id))}>{x.id}</button> {x.resource} · {x.locality} · {x.status} {x.review_due && <strong> · Review due</strong>}</p>)}
        </div>
        {c && <div className="ops-card ops-form">
          <h3>{c.id}</h3>
          <p>{c.resource} {c.blood_group || ''} · quantity {c.quantity} · {c.status}</p>
          {c.response_quantity != null && <p>Facility reported {c.response_quantity}, ETA {c.response_eta} minutes.</p>}
          {detail.candidates.map(f => <div key={f.id}>
            <p>{f.name} · {f.distance_km} km · reported {f.reported_quantity} · {f.stale ? 'stale' : 'recent'} · {f.can_message ? 'window open' : 'window closed'}</p>
            <button disabled={busy || operator.trim().length < 2 || !f.can_message || !['awaiting_review', 'response_received'].includes(c.status)}
              onClick={() => run(() => action('/cases/' + c.id + '/outreach', { facility_id: f.id }, c.id))}>Request availability</button>
          </div>)}
          <label>Review note<input value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></label>
          <p>Confirm only after independently verifying the facility response. Notes should exclude patient identifiers.</p>
          <div className="ops-form">
            {['confirmed', 'handoff'].map(decision => <button key={decision} disabled={busy || note.trim().length < 3 || operator.trim().length < 2 || ['confirmed', 'handoff'].includes(c.status)}
              onClick={() => run(() => action('/cases/' + c.id + '/decision', { decision, note }, c.id))}>{decision}</button>)}
            {c.status === 'awaiting_response' && <button disabled={busy || note.trim().length < 3 || operator.trim().length < 2}
              onClick={() => run(() => action('/cases/' + c.id + '/reset', { note }, c.id))}>Reset pending outreach</button>}
          </div>
          <details><summary>Audit history</summary>{detail.audit.map(a => <p key={a.id}>{a.action} · {new Date(a.created_at * 1000).toLocaleString()}</p>)}</details>
        </div>}
        <div className="ops-card"><h3>WhatsApp delivery queue</h3>
          <p>Sent means accepted by Meta. Delivered and read reflect webhook updates. Check Meta before retrying unknown results.</p>
          {outbox.map(x => <p key={x.id}>{x.kind} · {x.status} {x.error || ''} · {x.case_id || ''}</p>)}
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>
}
