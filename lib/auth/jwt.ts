import { SignJWT, jwtVerify } from "jose"
import { randomUUID } from "node:crypto"
import { Role, Group, isGroup } from "@/lib/roles"

export type { Role }

const ISSUER = "contactforms"

// Separate audiences: the admin cookie token can never be mixed up with a manager/user token.
export const ADMIN_AUDIENCE = "admin-dashboard"
export const USER_AUDIENCE = "api-user"

export const SESSION_COOKIE = "session"
export const ADMIN_TTL_SECONDS = 60 * 60 * 8 // 8 hours
export const USER_TTL_SECONDS = 60 * 60 * 24 // access token: 1 day
export const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30 // refresh token: 30 days

export interface TokenClaims {
  sub: string
  email: string
  role: Role
  sid?: string // session id (manager/user tokens): lets us revoke a token instantly
  group?: Group
  mcp?: boolean // must change password first
}

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set in .env and be at least 32 characters long")
  }
  return new TextEncoder().encode(secret)
}

export async function signToken(claims: TokenClaims, ttlSeconds: number): Promise<string> {
  return new SignJWT({
    email: claims.email,
    role: claims.role,
    sid: claims.sid,
    group: claims.group,
    mcp: claims.mcp ? true : undefined,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(claims.role === "admin" ? ADMIN_AUDIENCE : USER_AUDIENCE)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getSecret())
}

/** Returns the claims if the token is valid for the given audience, otherwise null. */
export async function verifyToken(token: string | undefined, audience: string): Promise<TokenClaims | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      issuer: ISSUER,
      audience,
      algorithms: ["HS256"], // never accept "none" or other algorithms
    })
    if (!payload.sub || typeof payload.email !== "string") return null
    if (payload.role !== "admin" && payload.role !== "manager" && payload.role !== "user") return null
    if ((payload.role === "admin") !== (audience === ADMIN_AUDIENCE)) return null
    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      sid: typeof payload.sid === "string" ? payload.sid : undefined,
      group: isGroup(payload.group) ? payload.group : undefined,
      mcp: payload.mcp === true,
    }
  } catch {
    return null
  }
}

/** Verify a token that may be an admin token or a manager/user token. */
export async function verifyAnyToken(token: string | undefined): Promise<TokenClaims | null> {
  return (await verifyToken(token, ADMIN_AUDIENCE)) ?? (await verifyToken(token, USER_AUDIENCE))
}
