import { NextRequest, NextResponse } from "next/server"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { cleanUrl, getNotifs, readScope, resolveTargeting, serializeNotif } from "@/lib/library"
import { getUsersCollection } from "@/lib/users"
import { ObjectId } from "mongodb"

// GET → { items, unread }  (unread = newer than the last time this user opened the list)
export async function GET(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager", "user"])
  if (isResponse(p)) return p

  try {
    const notifs = await getNotifs()
    const scope = readScope(p)
    const items = await notifs.find(scope).sort({ createdAt: -1 }).limit(200).toArray()

    let unread = 0
    if (p.role !== "admin") {
      const users = await getUsersCollection()
      const me = await users.findOne({ _id: new ObjectId(p.id) }, { projection: { lastSeenNotificationsAt: 1 } })
      const since = me?.lastSeenNotificationsAt
      unread = since ? items.filter((n) => n.createdAt > since).length : items.length
    }
    return NextResponse.json({ items: items.map((n) => serializeNotif(n, p)), unread })
  } catch (err) {
    console.error("List notifications error:", err)
    return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 })
  }
}

// POST { title, body?, link?, groups? (admin), cities? }
export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const b = await request.json().catch(() => ({}))
  const title = typeof b.title === "string" ? b.title.trim() : ""
  const body = typeof b.body === "string" ? b.body.trim() : ""
  const errors: Record<string, string> = {}
  if (title.length < 2 || title.length > 150) errors.title = "Title must be 2–150 characters"
  if (body.length > 1000) errors.body = "Message is too long (max 1000)"
  const link = b.link ? cleanUrl(b.link) : null
  if (b.link && !link) errors.link = "Enter a valid http(s) link"
  const target = await resolveTargeting(p, b.groups, b.cities, b.areas)
  if (!target.ok) errors.groups = target.error
  if (Object.keys(errors).length || !target.ok) {
    return NextResponse.json({ error: "Validation failed", errors }, { status: 400 })
  }

  try {
    const notifs = await getNotifs()
    const now = new Date()
    const doc = {
      title, body, link, documentId: null,
      groups: target.groups, cities: target.cities, areas: target.areas,
      createdBy: p.id, createdByName: p.name, createdAt: now, updatedAt: now,
    }
    const { insertedId } = await notifs.insertOne(doc)
    return NextResponse.json(serializeNotif({ ...doc, _id: insertedId }, p), { status: 201 })
  } catch (err) {
    console.error("Create notification error:", err)
    return NextResponse.json({ error: "Failed to create notification" }, { status: 500 })
  }
}
