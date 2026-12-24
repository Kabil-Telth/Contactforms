import { NextRequest, NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { Readable } from "node:stream"
import { requireRole, isResponse } from "@/lib/auth/guard"
import { FILE_TYPES, extOf, getBucket, getDocs, readScope } from "@/lib/library"

type Ctx = { params: Promise<{ id: string }> }

// GET /api/documents/:id/file            → download
// GET /api/documents/:id/file?view=1     → open in the browser (pdf / images only)
export async function GET(request: NextRequest, { params }: Ctx) {
  const p = await requireRole(request, ["admin", "manager", "user"])
  if (isResponse(p)) return p

  const { id } = await params
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 })

  try {
    const docs = await getDocs()
    const filter: Record<string, unknown> = { _id: new ObjectId(id), type: "file", ...readScope(p) }
    if (p.role === "user") filter.published = true
    const doc = await docs.findOne(filter)
    if (!doc || !doc.fileId || !doc.fileName) return NextResponse.json({ error: "Not found" }, { status: 404 })

    const type = FILE_TYPES[extOf(doc.fileName)]
    const inline = request.nextUrl.searchParams.get("view") === "1" && !!type?.inline

    const bucket = await getBucket()
    const stream = bucket.openDownloadStream(doc.fileId)
    stream.on("error", () => stream.destroy())

    return new NextResponse(Readable.toWeb(stream) as unknown as ReadableStream, {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${doc.fileName}"`,
        ...(doc.size ? { "Content-Length": String(doc.size) } : {}),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        "Cache-Control": "private, no-store",
      },
    })
  } catch (err) {
    console.error("Download error:", err)
    return NextResponse.json({ error: "Failed to download" }, { status: 500 })
  }
}
