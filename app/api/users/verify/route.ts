import { NextRequest, NextResponse } from "next/server"
import { getClientIp, limit } from "@/lib/auth/rate-limit"
import { withCors, preflight } from "@/lib/auth/cors"
import { getPrincipal } from "@/lib/auth/guard"

// Your sites call this with `Authorization: Bearer <accessToken>` to check a token.
// Unlike checking the signature alone, this also fails right after the user/session is deleted or disabled.
async function handle(request: NextRequest): Promise<NextResponse> {
  const limited = limit(`verify:${getClientIp(request)}`, 600, 60 * 1000)
  if (limited) return limited

  try {
    const p = await getPrincipal(request)
    if (!p || p.role === "admin") return NextResponse.json({ valid: false }, { status: 401 })
    return NextResponse.json({
      valid: true,
      mustChangePassword: p.mustChangePassword,
      user: { id: p.id, name: p.name, email: p.email, role: p.role, group: p.group, city: p.city, area: p.area, cities: p.cities },
    })
  } catch (err) {
    console.error("Verify error:", err)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  return withCors(request, await handle(request))
}
export async function OPTIONS(request: NextRequest) {
  return preflight(request)
}
