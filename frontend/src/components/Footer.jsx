import { useEffect, useState } from 'react'

const p2 = (n) => String(n).padStart(2, '0')

export default function Footer() {
  const [clock, setClock] = useState('--:--:--')

  useEffect(() => {
    const tick = () => {
      const d = new Date()
      setClock(`${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <footer className="foot">
      <div className="container">
        <div className="foot-top">
          <div>
            <div className="foot-brand">LIFELINE</div>
            <p className="foot-tag">
              Multi-agent emergency resource swarm — blood, ICU beds and oxygen, ranked and confirmed
              in seconds.
            </p>
          </div>

          <nav className="foot-links">
            <a href="#top">Home</a>
            <a href="#console">Live demo</a>
            <a href="#escalation">Escalation</a>
            <a href="#engine">Ranking</a>
            <a href="#channels">Channels</a>
          </nav>
        </div>

        <div className="foot-bottom">
          <span>© 2026 LIFELINE — built for the night shift</span>
          <span className="foot-status">
            <span className="dot pulse" />
            Node BLR-1 · nominal · latency 41ms
          </span>
          <span>Local {clock} IST</span>
        </div>
      </div>
    </footer>
  )
}
