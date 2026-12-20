import { useEffect, useState } from 'react'
import { initSmoothScroll, scrollToTarget, refreshScroll } from './lib/lenis'
import Hero from './components/Hero.jsx'
import Console from './components/Console.jsx'
import Escalation from './components/Escalation.jsx'
import Ranking from './components/Ranking.jsx'
import Channels from './components/Channels.jsx'
import VoiceDemo from './components/VoiceDemo.jsx'
import Coordinator from './components/Coordinator.jsx'
import Footer from './components/Footer.jsx'

const LINKS = [
  ['Live demo', '#console'],
  ['Escalation', '#escalation'],
  ['Ranking', '#engine'],
  ['Channels', '#channels'],
  ['Phone demo', '#phone-demo'],
  ['Coordinator', '#coordinator'],
]

export default function App() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    initSmoothScroll()
    const t = setTimeout(() => refreshScroll(), 400)

    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const go = (e, href) => {
    e.preventDefault()
    scrollToTarget(href)
  }

  return (
    <>
      <header className={`nav ${scrolled ? 'scrolled' : 'on-dark'}`}>
        <div className="nav-inner">
          <a className="nav-brand" href="#top" onClick={(e) => go(e, '#top')}>
            <span className="nav-mark">L</span>
            LIFELINE
          </a>

          <nav className="nav-links">
            {LINKS.map(([label, href]) => (
              <a key={href} href={href} onClick={(e) => go(e, href)}>
                {label}
              </a>
            ))}
          </nav>

          <button className="nav-cta" onClick={() => scrollToTarget('#console')}>
            Run live demo
          </button>
        </div>
      </header>

      <main>
        <Hero />
        <Console />
        <VoiceDemo />
        <Escalation />
        <Ranking />
        <Channels />
        <Coordinator />
        <Footer />
      </main>
    </>
  )
}
