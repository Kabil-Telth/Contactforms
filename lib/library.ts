import { GridFSBucket, ObjectId } from "mongodb"
import { getDatabase } from "@/lib/mongodb"
import type { Principal } from "@/lib/auth/guard"
import { Group, GROUPS, isGroup, normAreas, normCities, DocItem, NotifItem } from "@/lib/roles"
import { allLocations } from "@/lib/locations"

// ---------------------------------------------------------------- types
export interface DocDoc {
  _id?: ObjectId
  title: string
  description: string
  category: string
  tags: string[]
  groups: Group[] // who can see it
  cities: string[] // [] = every city
  areas: string[] // [] = every area of those cities
  type: "file" | "link"
  url: string | null
  fileId: ObjectId | null
  fileName: string | null
  mimeType: string | null
  size: number | null
  published: boolean
  createdBy: string
  createdByName: string
  createdAt: Date
  updatedAt: Date
}

export interface NotifDoc {
  _id?: ObjectId
  title: string
  body: string
  link: string | null
  documentId: string | null
  groups: Group[]
  cities: string[]
  areas: string[]
  createdBy: string
  createdByName: string
  createdAt: Date
  updatedAt: Date
}

// ---------------------------------------------------------------- collections
let indexReady: Promise<unknown> | null = null

export async function getDocs() {
  const db = await getDatabase()
  const col = db.collection<DocDoc>("documents")
  // MongoDB cannot build one index over two array fields, so groups and cities get their own.
  // An index problem must never stop the library from working, hence the catch.
  indexReady ??= Promise.all([
    col.createIndex({ groups: 1, createdAt: -1 }),
    col.createIndex({ cities: 1 }),
    db.collection("notifications").createIndex({ groups: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ cities: 1 }),
  ]).catch((e) => console.error("Library index error:", e))
  await indexReady
  return col
}

export async function getNotifs() {
  await getDocs() // makes sure indexes exist
  const db = await getDatabase()
  return db.collection<NotifDoc>("notifications")
}

export async function getBucket() {
  const db = await getDatabase()
  return new GridFSBucket(db, { bucketName: "library" })
}

// ---------------------------------------------------------------- who sees / edits what
/**
 * Mongo filter for items (documents or notifications) that a person may READ.
 *  admin   → everything
 *  manager → their group, items for all cities or for at least one of their cities (areas don't restrict managers)
 *  user    → their group, items for all cities or their city, AND for all areas or their area
 */
export function readScope(p: Principal): Record<string, unknown> {
  if (p.role === "admin") return {}
  if (p.role === "manager") {
    return { groups: p.group, $or: [{ cities: { $size: 0 } }, { cities: { $in: p.cities } }] }
  }
  return {
    groups: p.group,
    $and: [
      { $or: [{ cities: { $size: 0 } }, { cities: { $in: p.city ? [p.city] : [] } }] },
      { $or: [{ areas: { $size: 0 } }, { areas: { $in: p.area ? [p.area] : [] } }] },
    ],
  }
}

/** A manager can only change items that are entirely inside their own group + cities. */
export function canEditItem(p: Principal, item: { groups: Group[]; cities: string[] }): boolean {
  if (p.role === "admin") return true
  if (p.role !== "manager") return false
  return (
    item.groups.length === 1 &&
    item.groups[0] === p.group &&
    item.cities.length > 0 &&
    item.cities.every((c) => p.cities.includes(c))
  )
}

/**
 * Works out the groups, cities and areas an admin/manager is allowed to target.
 *  admin   → any groups; cities/areas must be on the master list; no cities = all cities
 *  manager → always their own group; cities must be among theirs (none picked = all of theirs)
 *  areas   → optional; each must be an area of one of the chosen cities (empty = whole city)
 */
export async function resolveTargeting(
  p: Principal,
  groupsIn: unknown,
  citiesIn: unknown,
  areasIn: unknown
): Promise<{ ok: true; groups: Group[]; cities: string[]; areas: string[] } | { ok: false; error: string }> {
  const locations = await allLocations()
  const byCity = new Map(locations.map((l) => [l.city, l.areas]))

  let cities = normCities(citiesIn)
  let groups: Group[]
  if (p.role === "manager") {
    if (cities.some((c) => !p.cities.includes(c))) return { ok: false, error: "You can only pick your own cities" }
    if (cities.length === 0) cities = [...p.cities]
    groups = [p.group!]
  } else {
    if (cities.some((c) => !byCity.has(c))) return { ok: false, error: "Cities must come from the Cities & Areas list" }
    const raw = Array.isArray(groupsIn) ? groupsIn : typeof groupsIn === "string" ? groupsIn.split(",") : []
    const wanted = raw.map((x) => (typeof x === "string" ? x.trim() : x))
    groups = GROUPS.filter((g) => wanted.includes(g)).filter(isGroup)
    if (groups.length === 0) return { ok: false, error: "Pick at least one group" }
  }

  const areas = normAreas(areasIn)
  const pool = new Set((cities.length ? cities : [...byCity.keys()]).flatMap((c) => byCity.get(c) ?? []))
  const bad = areas.find((a) => !pool.has(a))
  if (bad) return { ok: false, error: `${bad} is not an area of the chosen cities` }

  return { ok: true, groups, cities, areas }
}

// ---------------------------------------------------------------- serializers
export function serializeDoc(d: DocDoc, p: Principal): DocItem {
  return {
    _id: d._id!.toString(),
    title: d.title,
    description: d.description,
    category: d.category,
    tags: d.tags,
    groups: d.groups,
    cities: d.cities,
    areas: d.areas ?? [],
    type: d.type,
    url: d.type === "link" ? d.url : null,
    fileName: d.fileName,
    mimeType: d.mimeType,
    size: d.size,
    published: d.published,
    createdByName: d.createdByName,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    canEdit: canEditItem(p, d),
  }
}

export function serializeNotif(n: NotifDoc, p: Principal): NotifItem {
  return {
    _id: n._id!.toString(),
    title: n.title,
    body: n.body,
    link: n.link,
    documentId: n.documentId,
    groups: n.groups,
    cities: n.cities,
    areas: n.areas ?? [],
    createdByName: n.createdByName,
    createdAt: n.createdAt.toISOString(),
    canEdit: canEditItem(p, n),
  }
}

// ---------------------------------------------------------------- files
export const MAX_FILE_BYTES = 4 * 1024 * 1024 // 4 MB — Vercel functions reject larger request bodies

const startsWith = (b: Buffer, bytes: number[]) => bytes.every((x, i) => b[i] === x)
const OLE = [0xd0, 0xcf, 0x11, 0xe0]
const ZIP = [0x50, 0x4b, 0x03, 0x04]

// extension → mime + content check (never trust the file name alone)
export const FILE_TYPES: Record<string, { mime: string; inline: boolean; check: (b: Buffer) => boolean }> = {
  pdf: { mime: "application/pdf", inline: true, check: (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]) },
  png: { mime: "image/png", inline: true, check: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]) },
  jpg: { mime: "image/jpeg", inline: true, check: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  jpeg: { mime: "image/jpeg", inline: true, check: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  doc: { mime: "application/msword", inline: false, check: (b) => startsWith(b, OLE) },
  xls: { mime: "application/vnd.ms-excel", inline: false, check: (b) => startsWith(b, OLE) },
  ppt: { mime: "application/vnd.ms-powerpoint", inline: false, check: (b) => startsWith(b, OLE) },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", inline: false, check: (b) => startsWith(b, ZIP) },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", inline: false, check: (b) => startsWith(b, ZIP) },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", inline: false, check: (b) => startsWith(b, ZIP) },
  txt: { mime: "text/plain; charset=utf-8", inline: false, check: (b) => !b.subarray(0, 2000).includes(0) },
}

export const ALLOWED_EXTENSIONS = Object.keys(FILE_TYPES)

export const extOf = (name: string) => (name.split(".").pop() || "").toLowerCase()

export const safeFileName = (name: string) =>
  name.replace(/[/\\]/g, "_").replace(/[^A-Za-z0-9._ \-()]/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "file"

export async function storeFile(buf: Buffer, filename: string, mime: string): Promise<ObjectId> {
  const bucket = await getBucket()
  return new Promise((resolve, reject) => {
    const up = bucket.openUploadStream(filename, { metadata: { mime } })
    up.on("error", reject)
    up.on("finish", () => resolve(up.id as ObjectId))
    up.end(buf)
  })
}

export async function deleteFile(id: ObjectId | null) {
  if (!id) return
  try {
    const bucket = await getBucket()
    await bucket.delete(id)
  } catch {
    // file already gone — nothing to do
  }
}

export function cleanUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim() || v.length > 2000) return null
  try {
    const u = new URL(v.trim())
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null
  } catch {
    return null
  }
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
