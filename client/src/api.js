const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
export const apiUrl = path => `${apiBaseUrl}${path}`

export async function api(path, { method = 'GET', body, form } = {}) {
  const h = {}, t = localStorage.getItem('token')
  if (t) h.Authorization = 'Bearer ' + t
  let b
  if (form) b = form
  else if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body) }
  const r = await fetch(apiUrl('/api' + path), { method, headers: h, body: b })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    const error = new Error(j.error || 'Something went wrong')
    error.status = r.status
    error.retryAfter = Number(j.retryAfter) || undefined
    throw error
  }
  return j
}
