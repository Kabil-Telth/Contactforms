import { NextRequest, NextResponse } from "next/server"
import { USER_AUDIENCE, verifyToken } from "@/lib/auth/jwt"
import { withCors, preflight } from "@/lib/auth/cors"
import { revokeSessionByRefresh, revokeSessionById } from "@/lib/sessions"

// Revokes the session instantly. Send the access token (Authorization: Bearer) and/or { refreshToken }.
async function handle(request: NextRequest): Promise<NextResponse> {
  try {
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    const claims = await verifyToken(bearer, USER_AUDIENCE)
    if (claims?.sid) await revokeSessionById(claims.sid)

    const body = await request.json().catch(() => ({}))
    if (typeof body?.refreshToken === "string" && body.refreshToken.length <= 200) {
      await revokeSessionByRefresh(body.refreshToken)
    }
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("User logout error:", err)
    return NextResponse.json({ error: "Logout failed" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return withCors(request, await handle(request))
}
export async function OPTIONS(request: NextRequest) {
  return preflight(request)
}
