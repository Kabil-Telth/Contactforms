import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { generatePassword, hashPassword } from "@/lib/auth/password"
import { getUsersCollection, serializePerson, UserDoc } from "@/lib/users"
import { revokeUserSessions } from "@/lib/sessions"
import { isGroup, normArea, normCities, normCity } from "@/lib/roles"
import { allLocations } from "@/lib/locations"
import { validateName } from "@/lib/validation"

type Ctx = { params: Promise<{ id: string }> }

// PATCH  { name?, city?, cities?, group?, disabled?, resetPassword? }
//   admin: anyone · manager: only users of their own group in their own cities (cannot change group)
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin", "manager"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  const body = await request.json().catch(() => ({}))

  try {
    const users = await getUsersCollection()
    const target = await users.findOne({ _id: new ObjectId(id) })
    if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 })

    if (p.role === "manager") {
      const inScope = target.kind === "user" && target.group === p.group && !!target.city && p.cities.includes(target.city)
      if (!inScope) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const set: Partial<UserDoc> = {}
    const errors: Record<string, string> = {}

    if (typeof body.name === "string") {
      const err = validateName(body.name.trim())
      if (err) errors.name = err
      else set.name = body.name.trim()
    }

    const byCity = new Map((await allLocations()).map((l) => [l.city, l.areas]))

    if ((body.city !== undefined || body.area !== undefined) && target.kind === "user") {
      const city = body.city !== undefined ? (typeof body.city === "string" ? normCity(body.city) : "") : target.city ?? ""
      if (!city) errors.city = "City is required"
      else if (p.role === "manager" && !p.cities.includes(city)) errors.city = "Pick one of your cities"
      else if (!byCity.has(city)) errors.city = "City is not on the Cities & Areas list"
      else {
        const list = byCity.get(city) ?? []
        // keep the current area only if it still belongs to the (possibly new) city
        const wanted = body.area !== undefined ? (typeof body.area === "string" && body.area.trim() ? normArea(body.area) : null) : target.area
        const area = wanted && list.includes(wanted) ? wanted : null
        if (body.area !== undefined && wanted && !list.includes(wanted)) errors.area = `${wanted} is not an area of ${city}`
        else if (!area && list.length > 0) errors.area = "Pick an area"
        else {
          set.city = city
          set.area = area
        }
      }
    }

    if (p.role === "admin") {
      if (body.cities !== undefined && target.kind === "manager") {
        const cities = normCities(body.cities)
        if (cities.length === 0) errors.cities = "Pick at least one city"
        else if (cities.some((c) => !byCity.has(c))) errors.cities = "Cities must come from the Cities & Areas list"
        else set.cities = cities
      }
      if (body.group !== undefined) {
        if (!isGroup(body.group)) errors.group = "Invalid group"
        else set.group = body.group
      }
    }

    if (Object.keys(errors).length) {
      return NextResponse.json({ error: "Validation failed", errors }, { status: 400 })
    }

    if (typeof body.disabled === "boolean") set.disabled = body.disabled

    let newPassword: string | undefined
    if (body.resetPassword === true) {
      newPassword = generatePassword()
      set.passwordHash = await hashPassword(newPassword)
      set.mustChangePassword = true
    }

    if (Object.keys(set).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 })

    await users.updateOne({ _id: target._id }, { $set: set })

    // disabling or resetting a password kills their current tokens right away
    // (city/area/group changes need no revoke: permissions are read from the database on every request)
    if (set.disabled || set.passwordHash) {
      await revokeUserSessions(id)
    }

    const updated = await users.findOne({ _id: target._id })
    return NextResponse.json({ user: serializePerson(updated!), password: newPassword })
  } catch (err) {
    console.error("Update user error:", err)
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 })
  }
}

// Only the admin can delete.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  try {
    const users = await getUsersCollection()
    const result = await users.deleteOne({ _id: new ObjectId(id) })
    await revokeUserSessions(id) // kill every token of this person right now
    if (result.deletedCount === 0) return NextResponse.json({ error: "User not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("Delete user error:", err)
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 })
  }
}
