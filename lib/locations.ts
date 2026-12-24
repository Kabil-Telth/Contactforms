import { ObjectId } from "mongodb"
import { getDatabase } from "@/lib/mongodb"

// The admin keeps the master list: each city and the areas inside it.
// Managers, users, documents and notifications can only use what is on this list.
export interface LocationDoc {
  _id?: ObjectId
  city: string // normalised, unique
  areas: string[] // normalised
  createdAt: Date
}

let indexReady: Promise<unknown> | null = null

export async function getLocations() {
  const db = await getDatabase()
  const col = db.collection<LocationDoc>("locations")
  indexReady ??= col.createIndex({ city: 1 }, { unique: true }).catch((e) => console.error("Locations index error:", e))
  await indexReady
  return col
}

export async function allLocations(): Promise<LocationDoc[]> {
  const col = await getLocations()
  return col.find({}).sort({ city: 1 }).toArray()
}

export const serializeLocation = (l: LocationDoc) => ({ _id: l._id!.toString(), city: l.city, areas: l.areas })

/** Is `area` an area of `city` on the master list? */
export async function areaBelongsToCity(city: string, area: string): Promise<boolean> {
  const col = await getLocations()
  return !!(await col.findOne({ city, areas: area }, { projection: { _id: 1 } }))
}
