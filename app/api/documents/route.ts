import { NextRequest, NextResponse } from "next/server"
import { Filter } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { normTags } from "@/lib/roles"
import {
  DocDoc, FILE_TYPES, ALLOWED_EXTENSIONS, MAX_FILE_BYTES, cleanUrl, escapeRegex, extOf, getDocs, getNotifs,
  readScope, resolveTargeting, safeFileName, serializeDoc, storeFile, deleteFile,
} from "@/lib/library"

// GET /api/documents?q=&category=&tag=
//   everyone logged in: the documents they are allowed to see (users never see unpublished ones)
export async function GET(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager", "user"])
  if (isResponse(p)) return p

  const sp = request.nextUrl.searchParams
  const and: Filter<DocDoc>[] = [readScope(p) as Filter<DocDoc>]
  if (p.role === "user") and.push({ published: true })

  const q = (sp.get("q") || "").trim().slice(0, 100)
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i")
    and.push({ $or: [{ title: rx }, { description: rx }, { category: rx }, { tags: rx }] })
  }
  const category = sp.get("category")
  if (category) and.push({ category })
  const tag = sp.get("tag")
  if (tag) and.push({ tags: tag.toLowerCase() })

  try {
    const docs = await getDocs()
    const items = await docs.find({ $and: and }).sort({ createdAt: -1 }).limit(500).toArray()
    return NextResponse.json(items.map((d) => serializeDoc(d, p)))
  } catch (err) {
    console.error("List documents error:", err)
    return NextResponse.json({ error: "Failed to load documents" }, { status: 500 })
  }
}

// POST multipart/form-data: title, description, category, tags, groups (admin), cities, type=file|link,
// file | url, published, notify
export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 })
  }

  const str = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string).trim() : "")
  const title = str("title")
  const description = str("description")
  const category = str("category")
  const type = str("type") === "link" ? "link" : "file"

  const errors: Record<string, string> = {}
  if (title.length < 2 || title.length > 150) errors.title = "Title must be 2–150 characters"
  if (description.length > 2000) errors.description = "Description is too long (max 2000)"
  if (!category || category.length > 50) errors.category = "Pick or type a category (max 50 characters)"

  const target = await resolveTargeting(p, str("groups"), str("cities"), str("areas"))
  if (!target.ok) errors.groups = target.error

  let url: string | null = null
  let file: File | null = null
  let ext = ""
  if (type === "link") {
    url = cleanUrl(form.get("url"))
    if (!url) errors.url = "Enter a valid http(s) link"
  } else {
    const f = form.get("file")
    if (!(f instanceof File) || f.size === 0) errors.file = "Choose a file"
    else {
      file = f
      ext = extOf(f.name)
      if (!FILE_TYPES[ext]) errors.file = `Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`
      else if (f.size > MAX_FILE_BYTES) errors.file = `File is too large (max ${MAX_FILE_BYTES / 1024 / 1024} MB)`
    }
  }
  if (Object.keys(errors).length || !target.ok) {
    return NextResponse.json({ error: "Validation failed", errors }, { status: 400 })
  }

  try {
    const docs = await getDocs() // first, so an index/db problem cannot leave an orphan file behind
    let fileId = null
    let fileName: string | null = null
    let mimeType: string | null = null
    let size: number | null = null

    if (file) {
      const buf = Buffer.from(await file.arrayBuffer())
      if (!FILE_TYPES[ext].check(buf)) {
        return NextResponse.json({ error: "Validation failed", errors: { file: `This is not a real .${ext} file` } }, { status: 400 })
      }
      fileName = safeFileName(file.name)
      mimeType = FILE_TYPES[ext].mime
      size = buf.length
      fileId = await storeFile(buf, fileName, mimeType)
    }

    const now = new Date()
    const published = str("published") !== "false"
    const doc: DocDoc = {
      title,
      description,
      category,
      tags: normTags(str("tags")),
      groups: target.groups,
      cities: target.cities,
      areas: target.areas,
      type,
      url,
      fileId,
      fileName,
      mimeType,
      size,
      published,
      createdBy: p.id,
      createdByName: p.name,
      createdAt: now,
      updatedAt: now,
    }

    let insertedId
    try {
      ;({ insertedId } = await docs.insertOne(doc))
    } catch (e) {
      await deleteFile(fileId) // don't leave an orphan file behind
      throw e
    }

    // "new release" notification shown to the targeted users
    if (published && str("notify") !== "false") {
      const notifs = await getNotifs()
      await notifs.insertOne({
        title: `New: ${title}`,
        body: description.slice(0, 300) || category,
        link: null,
        documentId: insertedId.toString(),
        groups: target.groups,
        cities: target.cities,
        areas: target.areas,
        createdBy: p.id,
        createdByName: p.name,
        createdAt: now,
        updatedAt: now,
      })
    }

    return NextResponse.json(serializeDoc({ ...doc, _id: insertedId }, p), { status: 201 })
  } catch (err) {
    console.error("Create document error:", err)
    return NextResponse.json({ error: "Failed to save document" }, { status: 500 })
  }
}
