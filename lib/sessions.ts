import { ObjectId } from "mongodb"
import { createHash, randomBytes } from "node:crypto"
import { getDatabase } from "@/lib/mongodb"
import { getUsersCollection, UserDoc } from "@/lib/users"
import { REFRESH_TTL_SECONDS, USER_TTL_SECONDS, signToken } from "@/lib/auth/jwt"

export interface SessionDoc {
  _id?: ObjectId // this is the "sid" inside the access token
  userId: string
  refreshHash: string
  prevRefreshHash: string | null // previous refresh token, used to detect a stolen/replayed token
  createdAt: Date
  expiresAt: Date
}

export interface TokenPair {
  accessToken: string
  refreshToken: string
  tokenType: "Bearer"
  expiresIn: number
  refreshExpiresIn: number
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex")
const newRefreshToken = () => randomBytes(32).toString("base64url")

let indexReady: Promise<unknown> | null = null

async function getSessions() {
  const db = await getDatabase()
  const col = db.collection<SessionDoc>("sessions")
  // MongoDB removes expired sessions automatically
  indexReady ??= Promise.all([
    col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    col.createIndex({ refreshHash: 1 }),
    col.createIndex({ userId: 1 }),
  ])
  await indexReady
  return col
}

async function buildPair(user: UserDoc, sid: string, refreshToken: string): Promise<TokenPair> {
  const accessToken = await signToken(
    {
      sub: user._id!.toString(),
      email: user.email,
      role: user.kind,
      sid,
      group: user.group,
      mcp: user.mustChangePassword,
    },
    USER_TTL_SECONDS
  )
  return { accessToken, refreshToken, tokenType: "Bearer", expiresIn: USER_TTL_SECONDS, refreshExpiresIn: REFRESH_TTL_SECONDS }
}

/** New login → new session + token pair. */
export async function issueSession(user: UserDoc): Promise<TokenPair> {
  const sessions = await getSessions()
  const refreshToken = newRefreshToken()
  const now = new Date()
  const { insertedId } = await sessions.insertOne({
    userId: user._id!.toString(),
    refreshHash: sha(refreshToken),
    prevRefreshHash: null,
    createdAt: now,
    expiresAt: new Date(now.getTime() + REFRESH_TTL_SECONDS * 1000),
  })
  return buildPair(user, insertedId.toString(), refreshToken)
}

/** Exchange a refresh token for a new pair (the old refresh token stops working). */
export async function rotateSession(refreshToken: string): Promise<TokenPair | null> {
  const sessions = await getSessions()
  const hash = sha(refreshToken)

  const session = await sessions.findOne({ refreshHash: hash, expiresAt: { $gt: new Date() } })
  if (!session) {
    // an already-used refresh token was presented again → assume theft, kill that session
    await sessions.deleteOne({ prevRefreshHash: hash })
    return null
  }

  const users = await getUsersCollection()
  const user = await users.findOne({ _id: new ObjectId(session.userId) })
  if (!user || user.disabled) {
    await sessions.deleteMany({ userId: session.userId })
    return null
  }

  const next = newRefreshToken()
  const res = await sessions.updateOne(
    { _id: session._id, refreshHash: hash }, // guards against two simultaneous refreshes
    { $set: { refreshHash: sha(next), prevRefreshHash: hash } }
  )
  if (res.matchedCount === 0) return null

  return buildPair(user, session._id!.toString(), next)
}

/** True only while the session exists — deleting it kills the access token immediately. */
export async function isSessionActive(sid: string, userId: string): Promise<boolean> {
  if (!ObjectId.isValid(sid)) return false
  const sessions = await getSessions()
  const s = await sessions.findOne({ _id: new ObjectId(sid), userId, expiresAt: { $gt: new Date() } }, { projection: { _id: 1 } })
  return !!s
}

export async function revokeSessionById(sid: string) {
  if (!ObjectId.isValid(sid)) return
  const sessions = await getSessions()
  await sessions.deleteOne({ _id: new ObjectId(sid) })
}

export async function revokeSessionByRefresh(refreshToken: string) {
  const sessions = await getSessions()
  await sessions.deleteOne({ refreshHash: sha(refreshToken) })
}

export async function revokeUserSessions(userId: string) {
  const sessions = await getSessions()
  await sessions.deleteMany({ userId })
}
