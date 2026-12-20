import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../lib/lenis'

const STEPS = [
  {
    n: '01',
    cls: 'c1',
    tier: 'Tier 1 · 0–60s',
    title: 'Inventory sweep',
    body: 'The demo searches seeded hospitals, blood banks and oxygen suppliers within the first radius.',
    stat: 'Demo radius 25 km',
  },
  {
    n: '02',
    cls: 'c2',
    tier: 'Tier 2 · 60–180s',
    title: 'Donor network',
    body: 'The demo can include fictional donor records for blood requests. Real donor eligibility requires clinical assessment.',
    stat: 'Demo escalation',
  },
  {
    n: '03',
    cls: 'c3',
    tier: 'Tier 3 · 3–6 min',
    title: 'Widen + NGOs',
    body: 'The demo expands its search radius and repeats the matching process.',
    stat: 'Expanded demo search',
  },
  {
    n: '04',
    cls: 'c4',
    tier: 'Tier 4 · human handoff',
    title: 'A person on the line',
    body: 'The demo records a handoff. The coordinator workspace supports a documented human decision.',
    stat: 'Manual review',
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
            The demo escalation <span className="red">ladder.</span>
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
