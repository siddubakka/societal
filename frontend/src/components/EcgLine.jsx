import { useEffect, useRef } from 'react'

/* PQRST waveform, p in [0,1) */
function beat(p) {
  const g = (c, a, w) => a * Math.exp(-((p - c) * (p - c)) / (2 * w * w))
  return (
    g(0.16, 0.11, 0.028) + // P
    g(0.285, -0.14, 0.01) + // Q
    g(0.315, 1.0, 0.011) + // R
    g(0.348, -0.3, 0.014) + // S
    g(0.52, 0.26, 0.045) // T
  )
}

const GREEN = [125, 249, 166]
const RED = [230, 57, 70]

export default function EcgLine() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf = 0
    let last = performance.now()
    let phase = 0 // px of horizontal scroll
    let burst = 0

    const onSpike = () => {
      burst = 1
    }
    window.addEventListener('lifeline:spike', onSpike)

    let w = 0
    let h = 0
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = Math.max(1, r.width)
      h = Math.max(1, r.height)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const pxPerBeat = 210
    const beatMs = 1150

    const draw = (now) => {
      const dt = Math.min(64, now - last)
      last = now
      phase = (phase + (dt / beatMs) * pxPerBeat) % pxPerBeat
      if (burst > 0) burst = Math.max(0, burst - dt / 2600)

      ctx.clearRect(0, 0, w, h)

      const mid = h * 0.56
      const half = h * 0.38
      const amp = half * (0.34 + 0.66 * burst)
      const t = Math.min(1, burst * 1.5)
      const col = GREEN.map((g, i) => Math.round(g + (RED[i] - g) * t))

      // baseline + monitor ticks
      ctx.strokeStyle = 'rgba(232,228,217,0.10)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, mid)
      ctx.lineTo(w, mid)
      ctx.stroke()
      ctx.fillStyle = 'rgba(232,228,217,0.16)'
      for (let x = 0; x < w; x += 44) ctx.fillRect(x, mid - 3, 1, 6)

      // waveform
      const path = new Path2D()
      let started = false
      for (let x = 0; x <= w; x += 1.4) {
        const p = (((x + phase) % pxPerBeat) + pxPerBeat) % pxPerBeat
        const v = beat(p / pxPerBeat)
        const y = mid - v * amp
        if (!started) {
          path.moveTo(x, y)
          started = true
        } else path.lineTo(x, y)
      }

      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      if (burst > 0.05) {
        ctx.save()
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},${0.85 * burst})`
        ctx.shadowBlur = 14 * burst
        ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},0.95)`
        ctx.lineWidth = 1.6 + burst
        ctx.stroke(path)
        ctx.restore()
      } else {
        ctx.strokeStyle = 'rgba(125,249,166,0.92)'
        ctx.lineWidth = 1.5
        ctx.stroke(path)
        // soft echo
        ctx.strokeStyle = 'rgba(125,249,166,0.16)'
        ctx.lineWidth = 4
        ctx.stroke(path)
      }

      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('lifeline:spike', onSpike)
    }
  }, [])

  return <canvas ref={canvasRef} className="hero-ecg" aria-hidden="true" />
}
