import { useLayoutEffect, useRef } from 'react'
import { gsap, scrollToTarget } from '../lib/lenis'
import EcgLine from './EcgLine.jsx'
import HeartPlate from './HeartPlate.jsx'

const MATCH_ROWS = [
  { a: 'a1', i: 'RB', name: 'Rotaract Blood Bank', meta: 'O+ · 3.2 km · 4 min fresh', s: '95.5' },
  { a: 'a2', i: 'NH', name: 'NIMHANS Blood Centre', meta: 'O+ · 6.8 km · 6 min fresh', s: '92.9' },
  { a: 'a3', i: 'RC', name: 'Indian Red Cross', meta: 'O+ · 5.4 km · 11 min fresh', s: '91.9' },
]

export default function Hero() {
  const rootRef = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const boot = gsap.timeline({ defaults: { ease: 'power3.out' } })
      boot
        .from('.hero-kicker', { opacity: 0, y: 14, duration: 0.7 }, 0.15)
        .from('.hero-title .word', { yPercent: 118, duration: 1.05, stagger: 0.07 }, 0.25)
        .from('.hero-sub', { opacity: 0, y: 20, duration: 0.85 }, 0.75)
        .from('.hero-cta .btn', { opacity: 0, y: 16, duration: 0.7, stagger: 0.09 }, 0.9)
        .from('.hero-stats > div', { opacity: 0, y: 18, duration: 0.7, stagger: 0.08 }, 1.05)
        .from('.hero-visual', { opacity: 0, scale: 0.94, filter: 'blur(14px)', duration: 1.2 }, 0.5)
        .from('.hero-glow-a, .hero-glow-b, .hero-glow-c', { opacity: 0, duration: 1.6, stagger: 0.15 }, 0)

      /* count-up stats */
      document.querySelectorAll('[data-count]').forEach((el) => {
        const target = parseFloat(el.dataset.count)
        const dec = (el.dataset.dec || '0') === '1'
        const o = { v: 0 }
        gsap.to(o, {
          v: target,
          duration: 1.8,
          delay: 1.15,
          ease: 'power2.out',
          onUpdate: () => {
            el.textContent = dec ? o.v.toFixed(1) : Math.round(o.v)
          },
        })
      })

      /* plate breathes — slow drift so the engraving feels alive */
      gsap.to('.hero-plate', {
        y: -12,
        duration: 4.2,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      })
      gsap.to('.hero-plate', {
        rotate: 1.2,
        duration: 7,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      })

      /* scroll: visual drifts, stats fade, headline eases up */
      gsap.timeline({
        scrollTrigger: {
          trigger: rootRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.6,
        },
      })
        .to('.hero-visual', { yPercent: -7, ease: 'none' }, 0)
        .to('.hero-copy', { y: -36, opacity: 0.5, ease: 'none' }, 0)
        .to('.hero-stats', { opacity: 0.25, ease: 'none' }, 0)

      gsap.refresh()
    }, rootRef)

    return () => ctx.revert()
  }, [])

  return (
    <section className="hero" id="top" ref={rootRef}>
      <span className="glow glow-blue hero-glow-a" aria-hidden="true" />
      <span className="glow red hero-glow-b" aria-hidden="true" />
      <span className="glow blue hero-glow-c" aria-hidden="true" />

      <div className="container">
        <div className="hero-grid">
          <div className="hero-copy">
            <span className="hero-kicker">
              <span className="dot pulse" />
              Multi-agent emergency swarm · Bengaluru
            </span>

            <h1 className="hero-title">
              <span className="line">
                <span className="word">Speak</span> <span className="word">once.</span>
              </span>
              <span className="line">
                <span className="word">We</span> <span className="word">find</span>{' '}
                <span className="word red">everything.</span>
              </span>
            </h1>

            <p className="hero-sub">
              One sentence in — text or voice. Nine agents triage it, fence the city, score every
              candidate on seven factors, pick up the phone, and come back with a confirmed quote
              and an ETA.
            </p>

            <div className="hero-cta">
              <button className="btn btn-primary" onClick={() => scrollToTarget('#console')}>
                Run the live demo
              </button>
              <button className="btn btn-glass" onClick={() => scrollToTarget('#engine')}>
                How the score works
              </button>
            </div>

            <div className="hero-stats">
              <div>
                <div className="stat-num">
                  <span data-count="14">0</span>
                </div>
                <div className="stat-label">Facilities ranked live</div>
              </div>
              <div>
                <div className="stat-num">
                  <span data-count="7.4" data-dec="1">0</span>
                  <span className="unit">s</span>
                </div>
                <div className="stat-label">Median to confirmation</div>
              </div>
              <div>
                <div className="stat-num">
                  <span data-count="4">0</span>
                </div>
                <div className="stat-label">Escalation tiers</div>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <span className="visual-aura" aria-hidden="true" />
            <span className="visual-aura blue" aria-hidden="true" />
            <div className="hero-plate" aria-hidden="true">
              <HeartPlate />
            </div>
            <EcgLine />

            <div className="match-card">
              <div className="mc-head">
                <span className="mc-title">
                  <span className="dot pulse" />
                  Live match · case 2471
                </span>
                <span className="mc-timer">00:07.4</span>
              </div>

              {MATCH_ROWS.map((r, i) => (
                <div className="mc-row" key={r.name}>
                  <span className={`mc-avatar ${r.a}`}>{r.i}</span>
                  <span className="mc-info">
                    <span className="mc-name">{r.name}</span>
                    <span className="mc-meta">{r.meta}</span>
                  </span>
                  <span className="mc-score">{r.s}</span>
                </div>
              ))}

              <div className="mc-foot">
                <span className="mc-foot-note">Rank 01 · confirmed by phone</span>
                <button className="mc-cta" onClick={() => scrollToTarget('#console')}>
                  Open console →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
