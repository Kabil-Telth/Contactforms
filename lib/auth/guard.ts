import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { ADMIN_AUDIENCE, USER_AUDIENCE, SESSION_COOKIE, verifyToken, Role } from "./jwt"
import { Group } from "@/lib/roles"
import { getUsersCollection } from "@/lib/users"
import { isSessionActive } from "@/lib/sessions"

export interface Principal {
  role: Role
  id: string
  email: string
  name: string
  group: Group | null
  cities: string[] // manager
  city: string | null // user
  area: string | null // user
  mustChangePassword: boolean
  sid?: string
}

export function readToken(request: NextRequest): string | undefined {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  return bearer || request.cookies.get(SESSION_COOKIE)?.value
}

/** Who is calling? Manager/user permissions are re-read from the database on every request. */
export async function getPrincipal(request: NextRequest): Promise<Principal | null> {
  const token = readToken(request)
  if (!token) return null

  const admin = await verifyToken(token, ADMIN_AUDIENCE)
  if (admin) {
    return { role: "admin", id: "admin", email: admin.email, name: "Admin", group: null, cities: [], city: null, area: null, mustChangePassword: false }
  }

  const c = await verifyToken(token, USER_AUDIENCE)
  if (!c || !c.sid || !ObjectId.isValid(c.sub)) return null
  if (!(await isSessionActive(c.sid, c.sub))) return null

  const users = await getUsersCollection()
  const u = await users.findOne({ _id: new ObjectId(c.sub) })
  if (!u || u.disabled) return null

  return {
    role: u.kind,
    id: u._id!.toString(),
    email: u.email,
    name: u.name,
    group: u.group,
    cities: u.cities ?? [],
    city: u.city ?? null,
    area: u.area ?? null,
    mustChangePassword: !!u.mustChangePassword,
    sid: c.sid,
  }
}

/**
 * Call at the top of every API handler. Returns the caller, or a 401/403 response to return immediately.
 * People who still have a temporary password are blocked until they change it.
 */
export async function requireRole(
  request: NextRequest,
  roles: Role[],
  opts: { allowMustChange?: boolean } = {}
): Promise<Principal | NextResponse> {
  const p = await getPrincipal(request)
  if (!p) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!roles.includes(p.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  if (p.mustChangePassword && !opts.allowMustChange) {
    return NextResponse.json({ error: "Change your password first", mustChangePassword: true }, { status: 403 })
  }
  return p
}

export const requireAdmin = (request: NextRequest) => requireRole(request, ["admin"])

export function isResponse(v: Principal | NextResponse): v is NextResponse {
  return v instanceof NextResponse
}
