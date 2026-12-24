// Small fetch helper for the dashboard / library pages.
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ApiResult<T = any> {
  ok: boolean
  status: number
  data: T
}

export async function api<T = any>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  const res = await fetch(url, init)
  if (res.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.href = "/login" // session ended (expired, logged out, or removed by an admin)
  }
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

export const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
})

export const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—")
export const fmtSize = (n: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`
