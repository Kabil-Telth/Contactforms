import { NextRequest, NextResponse } from "next/server"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { Me } from "@/lib/roles"

export async function GET(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager", "user"], { allowMustChange: true })
  if (isResponse(p)) return p
  const me: Me = {
    role: p.role,
    email: p.email,
    name: p.name,
    group: p.group,
    cities: p.cities,
    city: p.city,
    area: p.area,
    mustChangePassword: p.mustChangePassword,
  }
  return NextResponse.json(me)
}
