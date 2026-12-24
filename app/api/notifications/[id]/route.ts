import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { NotifDoc, canEditItem, cleanUrl, getNotifs, resolveTargeting, serializeNotif } from "@/lib/library"

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })
  const b = await request.json().catch(() => ({}))

  try {
    const notifs = await getNotifs()
    const n = await notifs.findOne({ _id: new ObjectId(id) })
    if (!n) return NextResponse.json({ error: "Notification not found" }, { status: 404 })
    if (!canEditItem(p, n)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

    const set: Partial<NotifDoc> = {}
    const errors: Record<string, string> = {}
    if (typeof b.title === "string") {
      const t = b.title.trim()
      if (t.length < 2 || t.length > 150) errors.title = "Title must be 2–150 characters"
      else set.title = t
    }
    if (typeof b.body === "string") {
      if (b.body.length > 1000) errors.body = "Message is too long (max 1000)"
      else set.body = b.body.trim()
    }
    if (b.link !== undefined) {
      const l = b.link ? cleanUrl(b.link) : null
      if (b.link && !l) errors.link = "Enter a valid http(s) link"
      else set.link = l
    }
    if (b.groups !== undefined || b.cities !== undefined || b.areas !== undefined) {
      const t = await resolveTargeting(p, b.groups ?? n.groups, b.cities ?? n.cities, b.areas ?? n.areas ?? [])
      if (!t.ok) errors.groups = t.error
      else {
        set.groups = t.groups
        set.cities = t.cities
        set.areas = t.areas
      }
    }
    if (Object.keys(errors).length) return NextResponse.json({ error: "Validation failed", errors }, { status: 400 })
    if (Object.keys(set).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 })

    set.updatedAt = new Date()
    await notifs.updateOne({ _id: n._id }, { $set: set })
    const updated = await notifs.findOne({ _id: n._id })
    return NextResponse.json(serializeNotif(updated!, p))
  } catch (err) {
    console.error("Update notification error:", err)
    return NextResponse.json({ error: "Failed to update notification" }, { status: 500 })
  }
}

// Only the admin can delete.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  try {
    const notifs = await getNotifs()
    const r = await notifs.deleteOne({ _id: new ObjectId(id) })
    if (r.deletedCount === 0) return NextResponse.json({ error: "Notification not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("Delete notification error:", err)
    return NextResponse.json({ error: "Failed to delete notification" }, { status: 500 })
  }
}
