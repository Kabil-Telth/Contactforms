import { NextRequest, NextResponse } from "next/server"
import { ADMIN_TTL_SECONDS, USER_TTL_SECONDS, signToken } from "@/lib/auth/jwt"
import { safeEqual } from "@/lib/auth/password"
import { getClientIp, limit } from "@/lib/auth/rate-limit"
import { setSessionCookie } from "@/lib/auth/cookies"
import { checkCredentials } from "@/lib/auth/credentials"
import { getUsersCollection } from "@/lib/users"
import { issueSession } from "@/lib/sessions"

// One login for everyone. The admin is defined by ADMIN_EMAIL / ADMIN_PASSWORD in .env;
// managers and users are looked up in the database.
export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const password = typeof body.password === "string" ? body.password : ""
  if (!email || !password || password.length > 128) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
  }

  const ip = getClientIp(request)
  const limited = limit(`login-ip:${ip}`, 20, 15 * 60 * 1000) ?? limit(`login:${ip}:${email}`, 5, 15 * 60 * 1000)
  if (limited) return limited

  try {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
    const adminPassword = process.env.ADMIN_PASSWORD

    // ----- admin -----
    if (adminEmail && adminPassword && safeEqual(email, adminEmail)) {
      if (!safeEqual(password, adminPassword)) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
      }
      const token = await signToken({ sub: "admin", email: adminEmail, role: "admin" }, ADMIN_TTL_SECONDS)
      const res = NextResponse.json({ success: true, role: "admin", redirect: "/" })
      setSessionCookie(res, request, token, ADMIN_TTL_SECONDS)
      return res
    }

    // ----- manager / user -----
    const result = await checkCredentials(email, password)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason === "disabled" ? "This account is disabled. Contact your manager." : "Invalid email or password" },
        { status: result.reason === "disabled" ? 403 : 401 }
      )
    }
    const user = result.user

    const users = await getUsersCollection()
    await users.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })

    const tokens = await issueSession(user)
    const redirect = user.mustChangePassword ? "/change-password" : user.kind === "user" ? "/library" : "/"
    const res = NextResponse.json({ success: true, role: user.kind, redirect })
    setSessionCookie(res, request, tokens.accessToken, USER_TTL_SECONDS)
    return res
  } catch (err) {
    console.error("Login error:", err)
    return NextResponse.json({ error: "Login failed" }, { status: 500 })
  }
}
