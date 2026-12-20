import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

let lenis = null

export function initSmoothScroll() {
  if (lenis) return lenis
  lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.6,
  })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000)
  })
  gsap.ticker.lagSmoothing(0)
  return lenis
}

export function scrollToTarget(target, opts = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target
  if (!el) return
  if (lenis) lenis.scrollTo(el, { offset: opts.offset ?? -70, ...opts })
  else el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function refreshScroll() {
  ScrollTrigger.refresh()
}

if (typeof window !== 'undefined' && import.meta.env.DEV) {
  window.__LIFELINE__ = {
    gsap,
    ScrollTrigger,
    get lenis() {
      return lenis
    },
  }
}

export { gsap, ScrollTrigger }
