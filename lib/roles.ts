// Shared by server and client code: no server-only imports here.

export const GROUPS = ["cm", "ccm", "doctor"] as const
export type Group = (typeof GROUPS)[number]
export const GROUP_LABELS: Record<Group, string> = { cm: "CM", ccm: "CCM", doctor: "Doctors" }

export type Role = "admin" | "manager" | "user"

export const isGroup = (v: unknown): v is Group => typeof v === "string" && (GROUPS as readonly string[]).includes(v)

export const DEFAULT_CATEGORIES = ["Consent Form", "Form 13", "Form 16", "Policy", "Guideline", "Training", "Other"]

/** "  chennai   NORTH " -> "Chennai North" so cities and areas compare with plain equality. */
export function normCity(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .slice(0, 50)
}

export const normArea = normCity

/** Accepts an array or a comma separated string. Unique, non-empty, max 30. */
export function normCities(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []
  const out = new Set<string>()
  for (const c of raw) if (typeof c === "string" && c.trim()) out.add(normCity(c))
  return [...out].slice(0, 30)
}

export const normAreas = normCities

export function normTags(v: unknown): string[] {
  const raw = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []
  const out = new Set<string>()
  for (const t of raw) {
    if (typeof t !== "string") continue
    const tag = t.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 30)
    if (tag) out.add(tag)
  }
  return [...out].slice(0, 10)
}

// ---------- shapes returned by the API ----------
export interface Me {
  role: Role
  email: string
  name: string
  group: Group | null
  cities: string[] // manager
  city: string | null // user
  area: string | null // user
  mustChangePassword: boolean
}

export interface LocationItem {
  _id: string
  city: string
  areas: string[]
}

export interface PersonItem {
  _id: string
  name: string
  email: string
  kind: "manager" | "user"
  group: Group
  cities: string[]
  city: string | null
  area: string | null
  disabled: boolean
  mustChangePassword: boolean
  createdAt: string
  lastLoginAt: string | null
}

export interface DocItem {
  _id: string
  title: string
  description: string
  category: string
  tags: string[]
  groups: Group[]
  cities: string[]
  areas: string[]
  type: "file" | "link"
  url: string | null
  fileName: string | null
  mimeType: string | null
  size: number | null
  published: boolean
  createdByName: string
  createdAt: string
  updatedAt: string
  canEdit: boolean
}

export interface NotifItem {
  _id: string
  title: string
  body: string
  link: string | null
  documentId: string | null
  groups: Group[]
  cities: string[]
  areas: string[]
  createdByName: string
  createdAt: string
  canEdit: boolean
}
