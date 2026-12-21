const STEPS = [
  ['01', 'Describe the need', 'Enter the resource, amount and Bengaluru location. Exact device location is optional.'],
  ['02', 'See nearby places', 'Search nearby health facilities from OpenStreetMap and sort them by distance.'],
  ['03', 'Review real reports', 'See fresh, opted-in partner inventory separately from mapped places with unknown stock.'],
]

export default function HomePage() {
  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="home-copy">
          <div className="site-eyebrow"><i /> Bengaluru resource coordination</div>
          <h1>Find the nearest help.<br /><em>Make every signal count.</em></h1>
          <p className="home-lead">LIFELINE searches real mapped locations, compares consenting partner reports and brings a coordinator into the loop before anything is confirmed.</p>
          <div className="home-actions">
            <a className="button-primary" href="/request">Find a resource <span>↗</span></a>
            <a className="button-secondary" href="/voice">Talk with the AI <span>→</span></a>
          </div>
          <div className="home-trust"><span className="trust-dot" /> Data sources and confidence are shown with each result</div>
        </div>
        <div className="home-visual" aria-label="How a request is coordinated">
          <div className="visual-top"><span>REQUEST TRACE</span><span>HUMAN REVIEW</span></div>
          <div className="trace-line"><i /><span>Resource request received</span><b>01</b></div>
          <div className="trace-line"><i /><span>Nearby mapped locations fetched</span><b>02</b></div>
          <div className="trace-line"><i /><span>Consenting partner reports ranked</span><b>03</b></div>
          <div className="trace-line pending"><i /><span>Coordinator verifies availability</span><b>04</b></div>
          <div className="visual-note"><span>STATUS</span><strong>Nothing is confirmed until a human verifies it.</strong></div>
        </div>
      </section>

      <section className="home-method">
        <div className="section-kicker">A clear path from request to response</div>
        <h2>Specific inputs. <span>Traceable results.</span></h2>
        <div className="step-grid">
          {STEPS.map(([number, title, text]) => (
            <article className="step-card" key={number}>
              <span className="step-number">{number}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-bottom">
        <div><span className="section-kicker">For the coordination team</span><h2>Keep consent and review in view.</h2><p>Staff can sign in to register opted-in donors and facilities, review requests and track WhatsApp responses.</p></div>
        <a className="button-secondary" href="/login">Open staff workspace <span>↗</span></a>
      </section>
      <p className="scope-note">LIFELINE is a supervised demonstration. It does not provide medical advice, dispatch services or guaranteed inventory. Contact local emergency services for emergencies.</p>
    </main>
  )
}
