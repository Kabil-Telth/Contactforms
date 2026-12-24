import { NextRequest, NextResponse } from "next/server"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { generatePassword, hashPassword } from "@/lib/auth/password"
import { getUsersCollection, serializePerson, UserDoc } from "@/lib/users"
import { GROUPS, isGroup, normArea, normCities, normCity, Group } from "@/lib/roles"
import { allLocations } from "@/lib/locations"
import { validateEmail, validateName } from "@/lib/validation"

// GET  /api/users?kind=user|manager&group=cm&city=Chennai
//   admin: everyone · manager: only the users of their own group in their own cities
export async function GET(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const sp = request.nextUrl.searchParams
  const filter: Record<string, unknown> = {}

  if (p.role === "manager") {
    filter.kind = "user"
    filter.group = p.group
    filter.city = { $in: p.cities }
  } else {
    const kind = sp.get("kind")
    if (kind === "user" || kind === "manager") filter.kind = kind
    const group = sp.get("group")
    if (isGroup(group)) filter.group = group
  }
  const city = sp.get("city")
  if (city) {
    const c = normCity(city)
    if (p.role === "manager") {
      if (!p.cities.includes(c)) return NextResponse.json([])
      filter.city = c
    } else {
      filter.$or = [{ city: c }, { cities: c }]
    }
  }

  try {
    const users = await getUsersCollection()
    const docs = await users
      .find(filter, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .limit(1000)
      .toArray()
    return NextResponse.json(docs.map((u) => serializePerson(u as UserDoc)))
  } catch (err) {
    console.error("Fetch users error:", err)
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 })
  }
}

// POST /api/users  { name, email, kind?, group?, city?, cities? }
//   admin creates managers or users · manager creates users (own group, own cities)
// A password is generated and returned once; the person must change it at first login.
export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const body = await request.json().catch(() => ({}))
  const name = typeof body.name === "string" ? body.name.trim() : ""
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""

  const errors: Record<string, string> = {}
  const nameErr = validateName(name)
  if (nameErr) errors.name = nameErr
  const emailErr = validateEmail(email)
  if (emailErr) errors.email = emailErr

  let kind: "manager" | "user" = "user"
  let group: Group | null = null
  let city: string | null = null
  let area: string | null = null
  let cities: string[] = []
  const locations = await allLocations() // the admin's master list of cities and areas
  const byCity = new Map(locations.map((l) => [l.city, l.areas]))

  if (p.role === "manager") {
    group = p.group
    city = typeof body.city === "string" ? normCity(body.city) : ""
    if (!city || !p.cities.includes(city)) errors.city = "Pick one of your cities"
  } else {
    kind = body.kind === "manager" ? "manager" : "user"
    if (!isGroup(body.group)) errors.group = `Pick a group (${GROUPS.join(", ")})`
    else group = body.group
    if (kind === "manager") {
      cities = normCities(body.cities)
      if (cities.length === 0) errors.cities = "Pick at least one city"
      else if (cities.some((c) => !byCity.has(c))) errors.cities = "Cities must come from the Cities & Areas list"
    } else {
      city = typeof body.city === "string" ? normCity(body.city) : ""
      if (!city) errors.city = "City is required"
      else if (!byCity.has(city)) errors.city = "City is not on the Cities & Areas list"
    }
  }
  // user area: must be an area of their city on the master list
  if (kind === "user" && city && !errors.city) {
    area = typeof body.area === "string" && body.area.trim() ? normArea(body.area) : null
    const list = byCity.get(city) ?? []
    if (area && !list.includes(area)) errors.area = `${area} is not an area of ${city}`
    else if (!area && list.length > 0) errors.area = "Pick an area"
  }
  if (Object.keys(errors).length) {
    return NextResponse.json({ error: "Validation failed", errors }, { status: 400 })
  }
  if (email === process.env.ADMIN_EMAIL?.trim().toLowerCase()) {
    return NextResponse.json({ error: "This email cannot be used", errors: { email: "This email cannot be used" } }, { status: 409 })
  }

  try {
    const users = await getUsersCollection()
    const password = generatePassword()
    const doc: UserDoc = {
      name,
      email,
      passwordHash: await hashPassword(password),
      kind,
      group: group!,
      cities,
      city,
      area,
      disabled: false,
      mustChangePassword: true,
      createdBy: p.id,
      createdAt: new Date(),
      lastLoginAt: null,
      lastSeenNotificationsAt: null,
    }
    const { insertedId } = await users.insertOne(doc)
    return NextResponse.json(
      { user: serializePerson({ ...doc, _id: insertedId }), password }, // password is shown only this once
      { status: 201 }
    )
  } catch (err: unknown) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: "An account with this email already exists", errors: { email: "Already registered" } },
        { status: 409 }
      )
    }
    console.error("Create user error:", err)
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 })
  }
}
