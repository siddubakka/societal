import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../lib/lenis'

const ICONS = {
  web: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8 20.5h8M12 17v3.5" />
    </svg>
  ),
  wa: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="#fff">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.28-1.38a9.9 9.9 0 0 0 4.76 1.21h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm5.8 14.13c-.24.68-1.42 1.3-1.96 1.35-.5.05-.98.23-3.3-.69-2.78-1.1-4.55-3.94-4.69-4.13-.14-.19-1.12-1.49-1.12-2.84 0-1.35.71-2.01.96-2.29.25-.28.55-.35.73-.35.18 0 .37 0 .53.01.17.01.4-.06.62.48.24.57.8 1.97.87 2.11.07.14.12.31.02.5-.09.19-.14.31-.28.47-.14.16-.29.36-.42.48-.14.14-.28.29-.12.57.16.28.72 1.18 1.54 1.91 1.06.94 1.95 1.23 2.23 1.37.28.14.44.12.6-.07.16-.19.69-.8.87-1.08.18-.28.37-.23.62-.14.25.09 1.58.75 1.86.88.28.14.46.21.53.32.07.12.07.66-.17 1.34z" />
    </svg>
  ),
  phone: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  ),
}

const ITEMS = [
  {
    cls: 'web',
    h: 'Web console',
    p: 'The full instrument panel: voice in, agent pipeline on the left, ranked candidates and live call transcripts on the right. Built for the duty desk that already has nine tabs open.',
    meta: ['SSE stream', 'Voice + text', 'No login'],
  },
  {
    cls: 'wa',
    h: 'WhatsApp',
    p: 'One message to the LIFELINE number. Back comes a ranked card, a distance and a confirm button — because at 3am nobody opens a laptop.',
    meta: ['1.2s median reply', 'Ranked card', 'Tap to confirm'],
  },
  {
    cls: 'phone',
    h: 'Phone call',
    p: 'Outbound. The agent dials the facility, speaks the requirement, reads back the quote and hangs up with the stock confirmed. If nobody answers, the ladder climbs on its own.',
    meta: ['Agent-placed', 'Live transcript', 'Human handoff'],
    tel: '+91 80 4000 1100',
  },
]

export default function Channels() {
  const rootRef = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.chan-card',
        { opacity: 0, y: 44 },
        {
          opacity: 1,
          y: 0,
          duration: 1,
          ease: 'power3.out',
          stagger: 0.13,
          scrollTrigger: { trigger: '.chan-grid', start: 'top 82%', once: true },
        }
      )
    }, rootRef)

    return () => ctx.revert()
  }, [])

  return (
    <section className="section dark" id="channels" ref={rootRef}>
      <span className="glow warm" style={{ width: 520, height: 520, top: -160, right: -140 }} aria-hidden="true" />

      <div className="container">
        <div className="sec-head center">
          <span className="eyebrow">Three ways in</span>
          <h2 className="sec-title">
            Same swarm. <span className="red">Different door.</span>
          </h2>
          <p className="sec-sub">
            Whether you are at a desk, in an ambulance or on a ward phone — the ranking and the
            escalation ladder are identical.
          </p>
        </div>

        <div className="chan-grid">
          {ITEMS.map((c) => (
            <div className={`chan-card ${c.cls}`} key={c.cls}>
              <span className="chan-icon">{ICONS[c.cls]}</span>
              <h3 className="chan-h">{c.h}</h3>
              <p className="chan-p">{c.p}</p>
              {c.tel && (
                <a className="chan-tel" href={`tel:${c.tel.replace(/\s/g, '')}`}>
                  {c.tel}
                </a>
              )}
              <div className="chan-chips">
                {c.meta.map((m) => (
                  <span className="chip" key={m}>{m}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
