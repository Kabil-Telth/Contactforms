import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE } from "./jwt"

/** Secure cookies are dropped by browsers on plain http (e.g. http://192.168.x.x), so only set it on https. */
export function isHttps(request: NextRequest): boolean {
  return (request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "")) === "https"
}

export function setSessionCookie(res: NextResponse, request: NextRequest, token: string, maxAge: number) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps(request),
    sameSite: "strict",
    path: "/",
    maxAge,
  })
}

export function clearSessionCookie(res: NextResponse, request: NextRequest) {
  setSessionCookie(res, request, "", 0)
}
