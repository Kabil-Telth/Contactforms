import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE, USER_AUDIENCE, verifyToken } from "@/lib/auth/jwt"
import { clearSessionCookie } from "@/lib/auth/cookies"
import { revokeSessionById } from "@/lib/sessions"

export async function POST(request: NextRequest) {
  try {
    const claims = await verifyToken(request.cookies.get(SESSION_COOKIE)?.value, USER_AUDIENCE)
    if (claims?.sid) await revokeSessionById(claims.sid) // the token dies server-side, not just in the browser
  } catch (err) {
    console.error("Logout error:", err)
  }
  const res = NextResponse.json({ success: true })
  clearSessionCookie(res, request)
  return res
}
