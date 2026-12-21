import { useState } from 'react'
import { apiUrl } from '../lib/api.js'

const AREAS = ['Jayanagar', 'Indiranagar', 'Koramangala', 'Whitefield', 'HSR Layout', 'Malleshwaram',
  'Majestic', 'Banashankari', 'Rajajinagar', 'BTM Layout', 'Hebbal', 'Electronic City', 'Yelahanka',
  'KR Puram', 'Seshadripuram']
const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

export default function RequestPage() {
  const [request, setRequest] = useState('')
  const [resource, setResource] = useState('')
  const [group, setGroup] = useState('')
  const [quantity, setQuantity] = useState('')
  const [locality, setLocality] = useState('')
  const [coordinates, setCoordinates] = useState(null)
  const [locationError, setLocationError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function useLocation() {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('This browser does not provide device location. Choose a Bengaluru area instead.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({ latitude: coords.latitude, longitude: coords.longitude })
        setLocality('')
      },
      () => setLocationError('Location was unavailable or permission was declined. Choose a Bengaluru area instead.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const payload = { request: request.trim() }
      if (resource) payload.resource = resource
      if (group) payload.blood_group = group
      if (quantity) payload.quantity = Number(quantity)
      if (coordinates) Object.assign(payload, coordinates)
      else if (locality.trim()) payload.locality = locality.trim()
      const response = await fetch(apiUrl('/api/matches'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'The search could not be completed.')
      window.location.assign('/results/' + encodeURIComponent(data.id))
    } catch (cause) {
      setError(cause.message || 'The service could not be reached. Check your connection and retry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="inner-page request-page">
      <div className="page-heading">
        <span className="site-eyebrow"><i /> NEW RESOURCE SEARCH</span>
        <h1>Tell us what is needed.</h1>
        <p>Each search uses your request and selected location. Nearby map locations and reported inventory appear as separate sources.</p>
      </div>
      <form className="request-card" onSubmit={submit}>
        <label className="field-label" htmlFor="request-text">Request details</label>
        <textarea id="request-text" value={request} onChange={(event) => setRequest(event.target.value)}
          placeholder="For example, 2 units of O positive blood needed near Jayanagar" minLength={5} maxLength={500} required rows={4} />
        <div className="field-help">Please leave out patient names and other identifying details.</div>

        <div className="request-fields">
          <label><span className="field-label">Resource <small>auto-detected if blank</small></span>
            <select value={resource} onChange={(event) => setResource(event.target.value)}>
              <option value="">Read from request</option><option value="blood">Blood</option><option value="icu">ICU bed</option><option value="oxygen">Oxygen</option>
            </select>
          </label>
          <label><span className="field-label">Blood group <small>for blood requests</small></span>
            <select value={group} onChange={(event) => setGroup(event.target.value)}>
              <option value="">Read from request</option>{GROUPS.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label><span className="field-label">Quantity <small>units, if known</small></span>
            <input inputMode="numeric" type="number" min="1" max="100" value={quantity}
              onChange={(event) => setQuantity(event.target.value)} placeholder="Read from request" />
          </label>
        </div>

        <div className="location-panel">
          <div><span className="field-label">Search location</span>
            <p>{coordinates ? 'Using your device location for this search.' : 'Choose a Bengaluru area, or use device location for a more precise nearby search.'}</p>
          </div>
          <button className="button-secondary location-button" type="button" onClick={useLocation}>
            {coordinates ? 'Use location again' : 'Use my location'}
          </button>
        </div>
        {!coordinates && <label className="area-field"><span className="field-label">Bengaluru area</span>
          <select value={locality} onChange={(event) => setLocality(event.target.value)}>
            <option value="">Read from request</option>{AREAS.map((area) => <option key={area} value={area}>{area}</option>)}
          </select>
        </label>}
        {locationError && <p className="inline-error" role="status">{locationError}</p>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="request-submit-row">
          <p>Submitting shares the location and request details with the LIFELINE matching service.</p>
          <button className="button-primary" disabled={busy || request.trim().length < 5}>
            {busy ? 'Searching nearby…' : 'Find nearby resources'} <span>↗</span>
          </button>
        </div>
      </form>
      <aside className="data-honesty"><span className="honesty-icon">i</span><p><strong>About results</strong> Map listings show where a facility is. Only fresh reports from opted-in partners are shown as reported inventory. Every response needs coordinator verification.</p></aside>
    </main>
  )
}
