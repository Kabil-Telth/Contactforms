import { NextRequest, NextResponse } from "next/server"
import { ALLOWED_ORIGINS } from "@/lib/origins"

// Lets the browser frontends of your sites call the user-token endpoints.
// Server-to-server callers send no Origin header, so CORS never affects them.
export function withCors(request: NextRequest, res: NextResponse): NextResponse {
  const origin = request.headers.get("origin") || ""
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.headers.set("Access-Control-Allow-Origin", origin)
  }
  res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization")
  res.headers.set("Vary", "Origin")
  res.headers.set("Cache-Control", "no-store")
  return res
}

export function preflight(request: NextRequest): NextResponse {
  const res = withCors(request, new NextResponse(null, { status: 204 }))
  res.headers.set("Access-Control-Max-Age", "86400")
  return res
}
