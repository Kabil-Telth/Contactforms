import { NextRequest, NextResponse } from "next/server"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { allLocations, getLocations, serializeLocation } from "@/lib/locations"
import { normAreas, normCity } from "@/lib/roles"

// GET → [{ _id, city, areas }]
//   admin: the whole master list · manager: only the cities they are assigned to
export async function GET(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p
  try {
    const all = await allLocations()
    const list = p.role === "manager" ? all.filter((l) => p.cities.includes(l.city)) : all
    return NextResponse.json(list.map(serializeLocation))
  } catch (err) {
    console.error("List locations error:", err)
    return NextResponse.json({ error: "Failed to load cities" }, { status: 500 })
  }
}

// POST { city, areas? }  — admin only
export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const b = await request.json().catch(() => ({}))
  const city = typeof b.city === "string" ? normCity(b.city) : ""
  if (!city) return NextResponse.json({ error: "City name is required", errors: { city: "City name is required" } }, { status: 400 })
  const areas = normAreas(b.areas)

  try {
    const col = await getLocations()
    const doc = { city, areas, createdAt: new Date() }
    const { insertedId } = await col.insertOne(doc)
    return NextResponse.json(serializeLocation({ ...doc, _id: insertedId }), { status: 201 })
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json({ error: "This city already exists", errors: { city: "Already exists" } }, { status: 409 })
    }
    console.error("Create location error:", err)
    return NextResponse.json({ error: "Failed to add city" }, { status: 500 })
  }
}
