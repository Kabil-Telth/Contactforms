import { NextRequest, NextResponse } from "next/server"

// In-memory (per server instance). Fine for a single server; use Redis if you scale out.
const hits = new Map<string, { count: number; resetAt: number }>()

export function getClientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown"
}

/** Returns a 429 response when the key exceeded `max` hits inside `windowMs`, otherwise null. */
export function limit(key: string, max: number, windowMs: number): NextResponse | null {
  const now = Date.now()

  if (hits.size > 5000) {
    for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k)
  }

  const rec = hits.get(key)
  if (!rec || now > rec.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs })
    return null
  }
  rec.count++
  if (rec.count > max) {
    const retryAfter = Math.ceil((rec.resetAt - now) / 1000)
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${retryAfter}s` },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    )
  }
  return null
}
