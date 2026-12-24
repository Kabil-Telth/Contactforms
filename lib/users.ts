import { ObjectId } from "mongodb"
import { getDatabase } from "@/lib/mongodb"
import { Group } from "@/lib/roles"

export interface UserDoc {
  _id?: ObjectId
  name: string
  email: string // always lower-case
  passwordHash: string
  kind: "manager" | "user"
  group: Group
  cities: string[] // managers: the cities they look after
  city: string | null // users: their city
  area: string | null // users: their area inside the city (label + used to narrow documents)
  disabled: boolean
  mustChangePassword: boolean
  createdBy: string // "admin" or a manager id
  createdAt: Date
  lastLoginAt: Date | null
  lastSeenNotificationsAt: Date | null
}

let indexReady: Promise<unknown> | null = null

export async function getUsersCollection() {
  const db = await getDatabase()
  const col = db.collection<UserDoc>("users")
  indexReady ??= Promise.all([
    col.createIndex({ email: 1 }, { unique: true }),
    col.createIndex({ kind: 1, group: 1 }),
  ])
  await indexReady
  return col
}

export function serializePerson(u: UserDoc) {
  return {
    _id: u._id!.toString(),
    name: u.name,
    email: u.email,
    kind: u.kind,
    group: u.group,
    cities: u.cities ?? [],
    city: u.city ?? null,
    area: u.area ?? null,
    disabled: !!u.disabled,
    mustChangePassword: !!u.mustChangePassword,
    createdAt: u.createdAt.toISOString(),
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
  }
}
