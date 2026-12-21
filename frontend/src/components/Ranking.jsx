import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../lib/lenis'

const FACTORS = [
  { k: 'stockFit', w: 0.22, d: 'The demo compares requested quantity with seeded stock or capacity.' },
  { k: 'proximity', w: 0.18, d: 'The demo uses straight-line distance from the locality.' },
  { k: 'compatibility', w: 0.16, d: 'The demo uses resource and blood-group matching rules.' },
  { k: 'freshness', w: 0.12, d: 'Age of the last inventory sync. Stale stock is not stock.' },
  { k: 'trust', w: 0.12, d: 'Licence, registry verification and how long they have been reliable.' },
  { k: 'responseHistory', w: 0.1, d: 'A seeded estimate of how often a facility answers.' },
  { k: 'capacityFit', w: 0.1, d: 'A demo score based on the available resource capacity.' },
]

const TINTS = [
  'linear-gradient(135deg,#0a84ff,#64d2ff)',
  'linear-gradient(135deg,#30d158,#00c2a8)',
  'linear-gradient(135deg,#ff9f0a,#ffd60a)',
  'linear-gradient(135deg,#ff3b30,#ff6b3d)',
  'linear-gradient(135deg,#5e5ce6,#0a84ff)',
  'linear-gradient(135deg,#64d2ff,#30d158)',
  'linear-gradient(135deg,#ff375f,#ff9f0a)',
]

export default function Ranking() {
  const rootRef = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.stack-seg',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'power3.out',
          duration: 1,
          stagger: 0.07,
          transformOrigin: 'left center',
          scrollTrigger: { trigger: '.stack-bar', start: 'top 85%', once: true },
        }
      )

      gsap.fromTo(
        '.factor-card',
        { opacity: 0, y: 30 },
        {
          opacity: 1,
          y: 0,
          ease: 'power3.out',
          duration: 0.8,
          stagger: 0.08,
          scrollTrigger: { trigger: '.factors', start: 'top 85%', once: true },
        }
      )

      gsap.fromTo(
        '.factor-fill',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'power3.out',
          duration: 1.1,
          stagger: 0.08,
          scrollTrigger: { trigger: '.factors', start: 'top 85%', once: true },
        }
      )
    }, rootRef)

    return () => ctx.revert()
  }, [])

  return (
    <section className="section light" id="engine" ref={rootRef}>
      <div className="container">
        <div className="sec-head center">
          <span className="eyebrow">The ranking engine</span>
          <h2 className="sec-title">
            Seven factors in the <span className="red">demo.</span>
          </h2>
          <p className="sec-sub">
            The simulated pipeline displays its weighted factors. The coordinator workspace
            ranks registered facilities using reported quantity, freshness and distance.
          </p>
        </div>

        <div className="stack-bar" aria-hidden="true">
          {FACTORS.map((f, i) => (
            <div className="stack-seg" key={f.k} style={{ flexGrow: f.w, background: TINTS[i] }}>
              <span>
                {f.k} {Math.round(f.w * 100)}%
              </span>
            </div>
          ))}
        </div>
        <div className="stack-legend">
          {FACTORS.map((f, i) => (
            <span className="legend-item" key={f.k}>
              <span className="legend-swatch" style={{ background: TINTS[i] }} />
              {f.k} ×{f.w.toFixed(2)}
            </span>
          ))}
        </div>

        <div className="factors">
          {FACTORS.map((f, i) => (
            <div className="factor-card" key={f.k}>
              <div className="factor-top">
                <span className="factor-name">
                  <span className="factor-i" style={{ background: TINTS[i] }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {f.k}
                </span>
                <span className="factor-w">×{f.w.toFixed(2)}</span>
              </div>
              <p className="factor-desc">{f.d}</p>
              <span className="factor-track">
                <span
                  className="factor-fill"
                  style={{ background: TINTS[i], width: `${(f.w / 0.22) * 100}%` }}
                />
              </span>
            </div>
          ))}
        </div>

        <div className="formula">
          <span>
            Score = <b>Σ (value × weight) × 100</b>
          </span>
          <span>
            Factor values range from <b>0–1</b>
          </span>
          <span>
            Demo candidates are sorted by <b>score</b>
          </span>
        </div>
      </div>
    </section>
  )
}
