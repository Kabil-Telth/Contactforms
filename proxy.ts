import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE, verifyAnyToken } from "@/lib/auth/jwt"

// Reachable without logging in.
const PUBLIC_PATHS = [
  "/login",
  "/api/submit", // public form intake (has its own origin check + rate limit)
  "/api/auth/login",
  "/api/users/login", // token API for your other sites
  "/api/users/refresh",
  "/api/users/logout",
  "/api/users/verify",
]

// Allowed while the person still has a temporary password.
const MUST_CHANGE_ALLOWED = ["/change-password", "/api/auth/change-password", "/api/auth/logout", "/api/auth/me"]

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  const isApi = path.startsWith("/api/")
  const isPublic = PUBLIC_PATHS.includes(path)

  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  const claims = await verifyAnyToken((isApi ? bearer : undefined) || req.cookies.get(SESSION_COOKIE)?.value)
  const home = !claims ? "/login" : claims.mcp ? "/change-password" : claims.role === "user" ? "/library" : "/"

  if (isPublic) {
    // already signed in → no need to see the login page again
    if (claims && path === "/login") return NextResponse.redirect(new URL(home, req.url))
    return NextResponse.next()
  }

  if (!claims) {
    if (isApi) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    return NextResponse.redirect(new URL("/login", req.url))
  }

  if (claims.mcp && !MUST_CHANGE_ALLOWED.includes(path)) {
    if (isApi) return NextResponse.json({ error: "Change your password first", mustChangePassword: true }, { status: 403 })
    return NextResponse.redirect(new URL("/change-password", req.url))
  }

  if (!isApi) {
    // dashboard is for admin + managers, the library is for users
    if (claims.role === "user" && path === "/") return NextResponse.redirect(new URL("/library", req.url))
    if (claims.role !== "user" && path.startsWith("/library")) return NextResponse.redirect(new URL("/", req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.*|logo.*|apple-icon).*)"],
}
