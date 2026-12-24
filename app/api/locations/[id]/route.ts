import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { getLocations, serializeLocation } from "@/lib/locations"
import { getUsersCollection } from "@/lib/users"
import { normAreas } from "@/lib/roles"

type Ctx = { params: Promise<{ id: string }> }

// PATCH { addAreas?, removeAreas? }  — admin only. An area that people still belong to cannot be removed.
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })
  const b = await request.json().catch(() => ({}))

  try {
    const col = await getLocations()
    const loc = await col.findOne({ _id: new ObjectId(id) })
    if (!loc) return NextResponse.json({ error: "City not found" }, { status: 404 })

    const remove = normAreas(b.removeAreas)
    if (remove.length) {
      const users = await getUsersCollection()
      const inUse = await users.countDocuments({ kind: "user", city: loc.city, area: { $in: remove } })
      if (inUse > 0) {
        return NextResponse.json({ error: `${inUse} user(s) still belong to ${remove.join(", ")}. Move them first.` }, { status: 409 })
      }
    }

    const areas = [...new Set([...loc.areas.filter((a) => !remove.includes(a)), ...normAreas(b.addAreas)])].sort()
    await col.updateOne({ _id: loc._id }, { $set: { areas } })
    return NextResponse.json(serializeLocation({ ...loc, areas }))
  } catch (err) {
    console.error("Update location error:", err)
    return NextResponse.json({ error: "Failed to update city" }, { status: 500 })
  }
}

// DELETE — admin only, and only when no manager or user is attached to the city.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  try {
    const col = await getLocations()
    const loc = await col.findOne({ _id: new ObjectId(id) })
    if (!loc) return NextResponse.json({ error: "City not found" }, { status: 404 })

    const users = await getUsersCollection()
    const inUse = await users.countDocuments({ $or: [{ city: loc.city }, { cities: loc.city }] })
    if (inUse > 0) {
      return NextResponse.json({ error: `${inUse} manager(s)/user(s) still use ${loc.city}. Move or delete them first.` }, { status: 409 })
    }
    await col.deleteOne({ _id: loc._id })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("Delete location error:", err)
    return NextResponse.json({ error: "Failed to delete city" }, { status: 500 })
  }
}
