import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto"
import { promisify } from "node:util"

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

const KEY_LEN = 64

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scryptAsync(password, salt, KEY_LEN)
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split("$")
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false
  const expected = Buffer.from(keyB64, "base64")
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length)
  return timingSafeEqual(actual, expected)
}

// Used so a login for an unknown email takes as long as one for a known email.
export const DUMMY_HASH =
  "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(KEY_LEN).toString("base64")

/** Constant-time string comparison (hashes first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest()
  const hb = createHash("sha256").update(b).digest()
  return timingSafeEqual(ha, hb)
}

export function validatePassword(password: unknown): string | null {
  if (typeof password !== "string") return "Password is required"
  if (password.length < 10) return "Password must be at least 10 characters"
  if (password.length > 128) return "Password is too long (max 128)"
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Password needs upper case, lower case and a number"
  }
  return null
}

/** Random 14 character password that satisfies validatePassword(). */
export function generatePassword(): string {
  const lower = "abcdefghijkmnopqrstuvwxyz"
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
  const digits = "23456789"
  const all = lower + upper + digits
  const pick = (set: string) => set[randomBytes(1)[0] % set.length]
  const chars = [pick(lower), pick(upper), pick(digits)]
  while (chars.length < 14) chars.push(pick(all))
  // shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBytes(1)[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join("")
}
