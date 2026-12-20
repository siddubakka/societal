import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../lib/lenis'

const STEPS = [
  {
    n: '01',
    cls: 'c1',
    tier: 'Tier 1 · 0–60s',
    title: 'Inventory sweep',
    body: 'Hospitals, blood banks and O₂ suppliers inside the first radius — scored live on stock, freshness and compatibility.',
    stat: 'Radius 25 km · median 4.1s',
  },
  {
    n: '02',
    cls: 'c2',
    tier: 'Tier 2 · 60–180s',
    title: 'Donor network',
    body: 'Nothing on the shelf? Registered voluntary donors get paged — eligibility checked, ranked by response history, routed to the nearest centre.',
    stat: 'Radius 75 km · 14 nodes paged',
  },
  {
    n: '03',
    cls: 'c3',
    tier: 'Tier 3 · 3–6 min',
    title: 'Widen + NGOs',
    body: 'District stock, rare-group registries and NGO chains across the state. Inter-facility transfer quoted with courier ETA.',
    stat: 'Radius 250 km · 6 registries',
  },
  {
    n: '04',
    cls: 'c4',
    tier: 'Tier 4 · human handoff',
    title: 'A person on the line',
    body: 'Still nothing? A human coordinator takes the case with the full transcript, the ranked list and every number already on screen.',
    stat: 'Medic on call · 24×7',
  },
]

export default function Escalation() {
  const rootRef = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.esc-line i',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.esc-track',
            start: 'top 78%',
            end: 'top 30%',
            scrub: 0.5,
          },
        }
      )

      gsap.fromTo(
        '.esc-card',
        { opacity: 0, y: 46 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          ease: 'power3.out',
          stagger: 0.12,
          scrollTrigger: { trigger: '.esc-grid', start: 'top 82%', once: true },
        }
      )
    }, rootRef)

    return () => ctx.revert()
  }, [])

  return (
    <section className="section dark" id="escalation" ref={rootRef}>
      <span className="glow blue" style={{ width: 560, height: 560, top: -180, left: -140 }} aria-hidden="true" />
      <span className="glow red" style={{ width: 480, height: 480, bottom: -200, right: -120 }} aria-hidden="true" />

      <div className="container">
        <div className="sec-head center">
          <span className="eyebrow">The ladder · four tiers</span>
          <h2 className="sec-title">
            No case is ever <span className="red">dropped.</span>
          </h2>
          <p className="sec-sub">
            When the shelf is empty, the swarm climbs — inventory, donors, registries, and finally a
            human who picks up the phone.
          </p>
        </div>

        <div className="esc-track">
          <div className="esc-line" aria-hidden="true">
            <i />
          </div>

          <div className="esc-grid">
            {STEPS.map((s) => (
              <div className={`esc-card ${s.cls}`} key={s.n}>
                <div className="esc-num">{s.n}</div>
                <div className="esc-tier">{s.tier}</div>
                <h3 className="esc-title">{s.title}</h3>
                <p className="esc-body">{s.body}</p>
                <span className="esc-stat">{s.stat}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
