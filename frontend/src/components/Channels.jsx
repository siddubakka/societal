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
    p: 'The public console streams the simulated agent pipeline. The protected coordinator workspace manages actual requests and facility responses.',
    meta: ['SSE demo', 'Coordinator access'],
  },
  {
    cls: 'wa',
    h: 'WhatsApp',
    p: 'Send a structured request to the configured WhatsApp business number. Coordinators review requests and can ask opted-in facilities for availability.',
    meta: ['Cloud API', 'Human review'],
  },
  {
    cls: 'phone',
    h: 'Phone call',
    p: 'The opt-in phone demo calls the configured test number through Twilio when an eligible trial is available. OpenRouter generates replies during the conversation.',
    meta: ['Trial required', 'AI dialogue'],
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
          <span className="eyebrow">Communication channels</span>
          <h2 className="sec-title">
            Same swarm. <span className="red">Different door.</span>
          </h2>
          <p className="sec-sub">
            The demo, coordinator workspace and optional phone call have separate safeguards.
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
