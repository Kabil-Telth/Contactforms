import { NextRequest, NextResponse } from "next/server"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { hashPassword, validatePassword, verifyPassword } from "@/lib/auth/password"
import { limit } from "@/lib/auth/rate-limit"
import { setSessionCookie } from "@/lib/auth/cookies"
import { USER_TTL_SECONDS } from "@/lib/auth/jwt"
import { getUsersCollection } from "@/lib/users"
import { issueSession, revokeUserSessions } from "@/lib/sessions"
import { ObjectId } from "mongodb"

export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["manager", "user"], { allowMustChange: true })
  if (isResponse(p)) return p

  const limited = limit(`change-pw:${p.id}`, 10, 15 * 60 * 1000)
  if (limited) return limited

  const body = await request.json().catch(() => ({}))
  const current = typeof body.currentPassword === "string" ? body.currentPassword : ""
  const next = body.newPassword

  const passErr = validatePassword(next)
  if (passErr) return NextResponse.json({ error: passErr }, { status: 400 })
  if (next === current) return NextResponse.json({ error: "New password must be different" }, { status: 400 })

  try {
    const users = await getUsersCollection()
    const user = await users.findOne({ _id: new ObjectId(p.id) })
    if (!user || !(await verifyPassword(current, user.passwordHash))) {
      return NextResponse.json({ error: "Current password is wrong" }, { status: 401 })
    }

    const passwordHash = await hashPassword(next)
    await users.updateOne({ _id: user._id }, { $set: { passwordHash, mustChangePassword: false } })

    // every old token stops working; this browser gets a fresh one
    await revokeUserSessions(p.id)
    const fresh = await issueSession({ ...user, mustChangePassword: false })

    const res = NextResponse.json({ success: true, redirect: user.kind === "user" ? "/library" : "/" })
    setSessionCookie(res, request, fresh.accessToken, USER_TTL_SECONDS)
    return res
  } catch (err) {
    console.error("Change password error:", err)
    return NextResponse.json({ error: "Failed to change password" }, { status: 500 })
  }
}
