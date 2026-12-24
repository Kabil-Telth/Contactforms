import { NextRequest, NextResponse } from "next/server"
import { getClientIp, limit } from "@/lib/auth/rate-limit"
import { withCors, preflight } from "@/lib/auth/cors"
import { rotateSession } from "@/lib/sessions"

// Body: { refreshToken }. Returns a new access + refresh token; the old refresh token stops working.
async function handle(request: NextRequest): Promise<NextResponse> {
  const limited = limit(`refresh:${getClientIp(request)}`, 60, 15 * 60 * 1000)
  if (limited) return limited

  let body: { refreshToken?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }
  const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken : ""
  if (!refreshToken || refreshToken.length > 200) {
    return NextResponse.json({ error: "Invalid refresh token" }, { status: 401 })
  }

  try {
    const tokens = await rotateSession(refreshToken)
    if (!tokens) return NextResponse.json({ error: "Invalid refresh token" }, { status: 401 })
    return NextResponse.json(tokens)
  } catch (err) {
    console.error("Refresh error:", err)
    return NextResponse.json({ error: "Refresh failed" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return withCors(request, await handle(request))
}
export async function OPTIONS(request: NextRequest) {
  return preflight(request)
}
