import { useEffect } from 'react'
import HomePage from './pages/HomePage.jsx'
import RequestPage from './pages/RequestPage.jsx'
import ResultsPage from './pages/ResultsPage.jsx'
import VoicePage from './pages/VoicePage.jsx'
import Coordinator from './components/Coordinator.jsx'
import './pages/site.css'

function Header({ path }) {
  return (
    <header className="site-header">
      <a className="site-brand" href="/" aria-label="LIFELINE home">
        <span className="site-brand-mark">L</span>
        <span>LIFELINE</span>
      </a>
      <nav className="site-nav" aria-label="Main navigation">
        <a className={path === '/request' || path.startsWith('/results/') ? 'active' : ''} href="/request">Find resources</a>
        <a className={path === '/voice' ? 'active' : ''} href="/voice">Voice assistant</a>
        <a className={path === '/workspace' || path === '/login' ? 'active' : ''} href="/login">Staff sign in</a>
      </nav>
      <a className="site-header-cta" href="/request">Start a search <span aria-hidden="true">↗</span></a>
    </header>
  )
}

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const routeMeta = path.startsWith('/results/')
    ? { title: 'Match results | LIFELINE', description: 'Nearby map locations and coordinator-reviewed partner reports for this LIFELINE search.', robots: 'noindex,nofollow' }
    : path === '/request'
      ? { title: 'Find nearby resources | LIFELINE', description: 'Search Bengaluru health locations and opted-in resource reports with LIFELINE.', robots: 'index,follow' }
      : path === '/voice'
        ? { title: 'AI voice coordinator | LIFELINE', description: 'Try a request-specific LIFELINE AI voice conversation in your browser.', robots: 'index,follow' }
        : path === '/login' || path === '/workspace'
          ? { title: 'Staff workspace | LIFELINE', description: 'Protected LIFELINE staff coordination workspace.', robots: 'noindex,nofollow' }
          : { title: 'LIFELINE | Bengaluru resource coordination', description: 'Search nearby Bengaluru health locations and review opted-in resource reports with a human coordinator.', robots: 'index,follow' }

  useEffect(() => {
    document.title = routeMeta.title
    const description = document.querySelector('meta[name="description"]')
    if (description) description.setAttribute('content', routeMeta.description)
    const socialTitle = document.querySelector('meta[property="og:title"]')
    if (socialTitle) socialTitle.setAttribute('content', routeMeta.title)
    const socialDescription = document.querySelector('meta[property="og:description"]')
    if (socialDescription) socialDescription.setAttribute('content', routeMeta.description)
    let robots = document.querySelector('meta[name="robots"]')
    if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.appendChild(robots) }
    robots.content = routeMeta.robots
  }, [routeMeta.title, routeMeta.description, routeMeta.robots])
  let page
  if (path === '/request') page = <RequestPage />
  else if (path.startsWith('/results/')) page = <ResultsPage id={decodeURIComponent(path.slice('/results/'.length))} />
  else if (path === '/voice') page = <VoicePage />
  else if (path === '/login' || path === '/workspace') page = <Coordinator />
  else page = <HomePage />

  return (
    <div className="site-app">
      <Header path={path} />
      {page}
      <footer className="site-footer">
        <a className="site-brand" href="/"><span className="site-brand-mark">L</span><span>LIFELINE</span></a>
        <p>Location-aware coordination with human review at every step.</p>
        <span>Independent verification required before any action.</span>
      </footer>
    </div>
  )
}
