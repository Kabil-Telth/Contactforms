import { DUMMY_HASH, verifyPassword } from "./password"
import { getUsersCollection, UserDoc } from "@/lib/users"

export type CredentialResult =
  | { ok: true; user: UserDoc }
  | { ok: false; reason: "invalid" | "disabled" }

/** Checks a manager/user email + password. Unknown emails take as long as known ones. */
export async function checkCredentials(email: string, password: string): Promise<CredentialResult> {
  const users = await getUsersCollection()
  const user = await users.findOne({ email })
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !ok || !user.kind || !user.group) return { ok: false, reason: "invalid" }
  if (user.disabled) return { ok: false, reason: "disabled" }
  return { ok: true, user }
}
