import { NextRequest, NextResponse } from "next/server"
import { getClientIp, limit } from "@/lib/auth/rate-limit"
import { withCors, preflight } from "@/lib/auth/cors"
import { checkCredentials } from "@/lib/auth/credentials"
import { getUsersCollection } from "@/lib/users"
import { issueSession } from "@/lib/sessions"

// Token login for your other sites: returns an access token (1 day) + refresh token (30 days).
async function handle(request: NextRequest): Promise<NextResponse> {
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
  const limited =
    limit(`user-login-ip:${ip}`, 20, 15 * 60 * 1000) ?? limit(`user-login:${ip}:${email}`, 5, 15 * 60 * 1000)
  if (limited) return limited

  try {
    const result = await checkCredentials(email, password)
    if (!result.ok) {
      return NextResponse.json(
        { error: result.reason === "disabled" ? "This account is disabled" : "Invalid email or password" },
        { status: result.reason === "disabled" ? 403 : 401 }
      )
    }
    const user = result.user

    const users = await getUsersCollection()
    await users.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })

    const tokens = await issueSession(user)
    return NextResponse.json({
      ...tokens,
      mustChangePassword: user.mustChangePassword,
      user: {
        id: user._id!.toString(),
        name: user.name,
        email,
        role: user.kind,
        group: user.group,
        city: user.city,
        area: user.area,
        cities: user.cities,
      },
    })
  } catch (err) {
    console.error("User login error:", err)
    return NextResponse.json({ error: "Login failed" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return withCors(request, await handle(request))
}
export async function OPTIONS(request: NextRequest) {
  return preflight(request)
}
