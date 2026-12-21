/* Thin API layer. Everything degrades gracefully when the backend is absent. */

export const apiUrl = (path) => (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '') + path

export async function checkHealth(timeout = 1600) {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), timeout)
    const res = await fetch(apiUrl('/api/health'), { signal: ctrl.signal, headers: { Accept: 'application/json' } })
    clearTimeout(t)
    if (!res.ok) throw new Error('health ' + res.status)
    return await res.json()
  } catch {
    return null
  }
}

export async function createCase(input, channel = 'web', mode = 'simulated') {
  const res = await fetch(apiUrl('/api/cases'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ input, channel, mode }),
  })
  if (!res.ok) throw new Error('create_case_failed')
  return await res.json()
}

export async function startScenario(key) {
  const res = await fetch(apiUrl(`/api/scenarios/${key}`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  })
  if (!res.ok) throw new Error('scenario_failed')
  return await res.json()
}

/**
 * SSE wrapper. Returns a close() function.
 * onEvent(event) receives parsed contract events.
 * onFatal() fires if the stream is unusable (caller may fall back to demo mode).
 */
export function openEventStream(caseId, { onEvent, onFatal }) {
  const url = apiUrl(`/api/cases/${caseId}/events`)
  let es
  try {
    es = new EventSource(url)
  } catch {
    onFatal?.()
    return () => {}
  }
  let sawOpen = false
  let errors = 0
  es.onopen = () => {
    sawOpen = true
    errors = 0
  }
  es.onmessage = (msg) => {
    try {
      const data = JSON.parse(msg.data)
      if (data && data.type) onEvent(data)
    } catch {
      /* ignore malformed frame */
    }
  }
  es.onerror = () => {
    if (!sawOpen) {
      // never connected — the backend is not there; let the caller fall back
      try {
        es.close()
      } catch {}
      onFatal?.()
      return
    }
    // connected before: the stream closed (usually after `done`). Stop retrying
    // after a couple of attempts so the log is not replayed forever.
    errors += 1
    if (errors > 2) {
      try {
        es.close()
      } catch {}
    }
  }
  return () => {
    try {
      es.close()
    } catch {}
  }
}
