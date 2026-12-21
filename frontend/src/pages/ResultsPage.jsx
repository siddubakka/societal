import { useEffect, useState } from 'react'
import { apiUrl } from '../lib/api.js'

function Distance({ value }) { return Number.isFinite(value) ? `${value.toFixed(1)} km` : 'Distance unavailable' }

export default function ResultsPage({ id }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fetch(apiUrl('/api/matches/' + encodeURIComponent(id)))
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.detail || 'This search has expired.')
        if (active) setResult(data)
      })
      .catch((cause) => active && setError(cause.message || 'Could not load this search.'))
    return () => { active = false }
  }, [id])

  if (error) return <main className="inner-page"><div className="empty-state"><span className="site-eyebrow">SEARCH UNAVAILABLE</span><h1>We could not load this result.</h1><p>{error}</p><a className="button-primary" href="/request">Start a new search <span>↗</span></a></div></main>
  if (!result) return <main className="inner-page"><div className="loading-state"><span className="loading-ring" /><h1>Loading nearby results</h1><p>Getting the search record and location details…</p></div></main>

  const parsed = result.parsed
  const partners = result.partner_matches || []
  const confirmed = partners.filter((place) => place.fresh && place.adequate && !place.simulated)
  const simulatedMatch = partners.some((place) => place.simulated && place.fresh && place.adequate)
  const whitefieldBloodFallback = parsed.resource === 'blood' &&
    (result.location.locality || '').toLowerCase() === 'whitefield' && confirmed.length === 0
  const donors = result.donor_leads || []
  const places = result.nearby_places || []
  const dataAge = result.created_at ? new Date(result.created_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
  function startVoice() {
    const request = `${parsed.quantity} ${parsed.resource}${parsed.blood_group ? ` ${parsed.blood_group}` : ''} request near ${result.location.locality || 'Bengaluru'}. Ask a volunteer whether they are available and willing to help.`
    window.sessionStorage.setItem('lifeline-voice-request', request)
    window.location.assign('/voice?resource=' + encodeURIComponent(parsed.resource))
  }
  function sendToCoordinator() {
    window.sessionStorage.setItem('lifeline-pending-match-id', result.id)
    window.location.assign('/login')
  }

  return (
    <main className="inner-page results-page">
      <a className="back-link" href="/request">← New search</a>
      <div className="results-heading">
        <span className="site-eyebrow"><i /> MATCH REPORT · {result.id.slice(-8)}</span>
        <h1>{confirmed.length ? 'A partner has reported a match.' : whitefieldBloodFallback ? 'No live blood inventory report matched near Whitefield.' : simulatedMatch ? 'Demo records match this request. No real inventory is confirmed.' : 'Nearby locations found. Availability is unconfirmed.'}</h1>
        <p>{result.request}</p>
      </div>
      <div className="summary-strip">
        <div><span>RESOURCE</span><strong>{parsed.resource}{parsed.blood_group ? ` · ${parsed.blood_group}` : ''}</strong></div>
        <div><span>QUANTITY</span><strong>{parsed.quantity}</strong></div>
        <div><span>SEARCH AREA</span><strong>{result.location.locality || 'Device location'}</strong></div>
        <div><span>LOCATION SOURCE</span><strong>{result.location.source}</strong></div>
      </div>

      {whitefieldBloodFallback && <aside className="result-disclaimer whitefield-fallback">
        <strong>Whitefield donor fallback</strong>
        <p>{result.demo_call?.status === 'started' ? 'The server accepted an automatic call request to the configured demo recipient.' : result.demo_call?.status === 'not_started' ? `No call was placed: ${result.demo_call.message}` : 'Automatic demo calling is disabled on this server.'} The call asks about willingness and availability; it does not confirm blood group, eligibility or stock.</p>
        {result.demo_call?.status !== 'started' && <button className="button-secondary" type="button" onClick={sendToCoordinator}>Open staff review <span>↗</span></button>}
      </aside>}

      <section className="result-section">
        <div className="result-section-head"><div><span className="section-kicker">01 / PARTNER REPORTS AND DEMO SAMPLES</span><h2>Inventory match ranking</h2></div><span className="section-count">{partners.length} records</span></div>
        {partners.length ? <div className="result-list">{partners.map((place, index) => (
          <article className="result-card" key={place.id}>
            <div className="result-rank">{String(index + 1).padStart(2, '0')}</div>
            <div className="result-main"><h3>{place.name}</h3><p>{place.simulated ? 'SIMULATED ONLY · not a real facility report or stock' : `${place.availability} · updated ${place.age_minutes < 1 ? 'less than a minute' : `${Math.round(place.age_minutes)} min`} ago`}</p>
              <div className="result-chips"><span>{Distance({ value: place.distance_km })}</span><span>{place.reported_quantity} {place.simulated ? 'sample units' : 'reported'}</span><span className={place.simulated ? 'simulation-badge' : place.fresh && place.adequate ? 'chip-good' : 'chip-muted'}>{place.simulated ? 'DEMO DATA' : place.fresh && place.adequate ? 'Fresh report, enough quantity' : place.fresh ? 'Quantity is short' : 'Report is stale'}</span></div>
              <ul>{place.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            </div>
            <div className="result-score"><strong>{place.score.toFixed(1)}</strong><span>match score</span><a href={place.map_url} target="_blank" rel="noreferrer">Map ↗</a></div>
          </article>
        ))}</div> : <div className="empty-panel"><strong>No opted-in inventory records matched this request.</strong><p>That means no registered partner report was available in the current coordinator database. Nearby map listings below do not report stock.</p><a href="/login">Open staff workspace ↗</a></div>}
      </section>

      {donors.length > 0 && <section className="result-section donor-section">
        <div className="result-section-head"><div><span className="section-kicker">02 / CONSENTED DONOR NETWORK</span><h2>Coordinator follow-up needed</h2></div><span className="section-count">{donors.length} opted-in leads</span></div>
        <p className="section-intro">{donors.some((donor) => donor.simulated) ? 'Demo donor examples are labelled and cannot be called. Real donor availability and eligibility still require coordinator follow-up.' : 'These donors opted in to coordinator contact and have a recorded compatible blood group. Availability and donor eligibility have not been checked.'}</p>
        <div className="donor-list">{donors.map((donor, index) => <article className="donor-card" key={`${donor.blood_group}-${index}`}><span className="donor-number">{String(index + 1).padStart(2, '0')}</span><div><h3>{donor.name} · {donor.blood_group}</h3><p>{Distance({ value: donor.distance_km })} away · updated {Math.round(donor.updated_minutes_ago)} min ago</p></div><span className={donor.simulated ? 'simulation-badge' : 'review-pill'}>{donor.simulated ? 'DEMO ONLY · CANNOT CALL' : 'Needs coordinator call'}</span></article>)}</div>
        <div className="donor-next-actions"><button className="button-secondary" type="button" onClick={sendToCoordinator}>Review matched donors <span>↗</span></button><button className="button-secondary" type="button" onClick={startVoice}>Open browser AI voice <span>↗</span></button></div>
      </section>}

      <section className="result-section">
        <div className="result-section-head"><div><span className="section-kicker">03 / OPEN MAP DATA · {result.data_sources.places.replaceAll('_', ' ')}</span><h2>Nearest mapped health locations</h2></div><span className="section-count">{places.length} locations</span></div>
        <div className="map-preview"><iframe title="OpenStreetMap search area" src={result.map_embed_url} loading="lazy" referrerPolicy="no-referrer" /></div>
        {places.length ? <div className="nearby-list">{places.slice(0, 10).map((place, index) => <article className="nearby-card" key={place.id}><span className="nearby-index">{String(index + 1).padStart(2, '0')}</span><div><h3>{place.name}</h3><p>{place.kind} · {Distance({ value: place.distance_km })}</p></div><span className="unknown-tag">Stock unknown</span><a className="map-link" href={place.map_url} target="_blank" rel="noreferrer" aria-label={`Open ${place.name} in OpenStreetMap`}>↗</a></article>)}</div> : <div className="empty-panel"><strong>Map service did not return nearby locations.</strong><p>Try again later or choose another location. {result.data_sources.places === 'openstreetmap_unavailable' ? 'The public map service may be temporarily busy.' : ''}</p></div>}
      </section>

      <div className="result-disclaimer"><strong>Human verification required.</strong><p>{result.notice}</p><span>Search created at {dataAge} · Map data from OpenStreetMap</span></div>
    </main>
  )
}
