import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { normTags } from "@/lib/roles"
import { DocDoc, canEditItem, cleanUrl, deleteFile, getDocs, getNotifs, resolveTargeting, serializeDoc } from "@/lib/library"

type Ctx = { params: Promise<{ id: string }> }

// PATCH (JSON) { title?, description?, category?, tags?, groups?, cities?, url?, published? }
//   admin: any document · manager: only documents fully inside their own group + cities
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })
  const body = await request.json().catch(() => ({}))

  try {
    const docs = await getDocs()
    const doc = await docs.findOne({ _id: new ObjectId(id) })
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 })
    if (!canEditItem(p, doc)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

    const set: Partial<DocDoc> = {}
    const errors: Record<string, string> = {}

    if (typeof body.title === "string") {
      const t = body.title.trim()
      if (t.length < 2 || t.length > 150) errors.title = "Title must be 2–150 characters"
      else set.title = t
    }
    if (typeof body.description === "string") {
      if (body.description.length > 2000) errors.description = "Description is too long (max 2000)"
      else set.description = body.description.trim()
    }
    if (typeof body.category === "string") {
      const c = body.category.trim()
      if (!c || c.length > 50) errors.category = "Category is required (max 50 characters)"
      else set.category = c
    }
    if (body.tags !== undefined) set.tags = normTags(body.tags)
    if (typeof body.published === "boolean") set.published = body.published
    if (body.url !== undefined && doc.type === "link") {
      const u = cleanUrl(body.url)
      if (!u) errors.url = "Enter a valid http(s) link"
      else set.url = u
    }
    if (body.groups !== undefined || body.cities !== undefined || body.areas !== undefined) {
      const t = await resolveTargeting(p, body.groups ?? doc.groups, body.cities ?? doc.cities, body.areas ?? doc.areas ?? [])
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
    await docs.updateOne({ _id: doc._id }, { $set: set })
    const updated = await docs.findOne({ _id: doc._id })
    return NextResponse.json(serializeDoc(updated!, p))
  } catch (err) {
    console.error("Update document error:", err)
    return NextResponse.json({ error: "Failed to update document" }, { status: 500 })
  }
}

// Only the admin can delete.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  try {
    const docs = await getDocs()
    const doc = await docs.findOneAndDelete({ _id: new ObjectId(id) })
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 })
    await deleteFile(doc.fileId)
    const notifs = await getNotifs()
    await notifs.deleteMany({ documentId: id }) // its "new release" notification goes too
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("Delete document error:", err)
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 })
  }
}
