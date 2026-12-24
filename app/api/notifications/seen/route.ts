import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { getUsersCollection } from "@/lib/users"

// Marks everything as read for the caller.
export async function POST(request: NextRequest) {
  const p = await requireRole(request, ["manager", "user"])
  if (isResponse(p)) return p
  const users = await getUsersCollection()
  await users.updateOne({ _id: new ObjectId(p.id) }, { $set: { lastSeenNotificationsAt: new Date() } })
  return NextResponse.json({ success: true })
}
