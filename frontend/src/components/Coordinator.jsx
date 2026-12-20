import { useEffect, useState } from 'react'
import { apiUrl } from '../lib/api'
import './Coordinator.css'

export default function Coordinator() {
  const [key, setKey] = useState('')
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
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [request, setRequest] = useState({ resource: 'blood', blood_group: 'O+', quantity: 1, locality: 'jayanagar', urgency: 'urgent' })
  const [facility, setFacility] = useState({ name: '', phone: '', resource: 'blood', blood_group: 'O+', quantity: 0, lat: '', lng: '', opt_in: false })
  const selectedId = detail?.case?.id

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
    setCases(list); setLocalities(places); setOutbox(deliveries)
  }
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
      setKey(data.token); setOperator(data.email); setRole(data.role); setPassword('')
    })
  }
  async function logout() {
    await run(async () => {
      try {
        await fetch(apiUrl('/api/auth/logout'), { method: 'POST', headers: { Authorization: 'Bearer ' + key } })
      } finally {
        setKey(''); setDetail(null); setCases([]); setOutbox([]); setOperator(''); setRole('')
        setNewUser({ email: '', password: '', role: 'coordinator' })
        setManageUser({ email: '', password: '' })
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
  const c = detail?.case
  return <section id="coordinator" className="section light">
    <div className="container ops">
      <div className="sec-head"><span className="eyebrow">Protected workspace</span>
        <h2 className="sec-title">Coordinator console</h2>
        <p className="sec-sub">Review requests, register consenting facilities and track WhatsApp responses. This pilot does not dispatch resources automatically.</p>
      </div>
      {!key ? <form onSubmit={login} className="ops-form">
        <label>Staff email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="send-btn" disabled={busy}>Sign in</button>
      </form> : <>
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
            {resourceFields(facility, setFacility)}
            <label><input type="checkbox" checked={facility.opt_in} onChange={e => setFacility({ ...facility, opt_in: e.target.checked })} /> Facility has opted in</label>
            <button disabled={busy || operator.trim().length < 2}>Save facility</button>
          </form>
        </div>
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
