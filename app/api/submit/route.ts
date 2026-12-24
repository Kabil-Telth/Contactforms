import { NextRequest, NextResponse } from "next/server"
import { getDatabase } from "@/lib/mongodb"
import { FormSubmission } from "@/lib/types"
import { checkRateLimit } from "@/lib/checkRateLimit"
import { validateSubmission } from "@/lib/validation"
import { ALLOWED_ORIGINS } from "@/lib/origins"


const MAX_BODY_BYTES = 20 * 1024 // 20 KB is plenty for a contact form

function getCorsHeaders(origin: string) {
  const allowed = ALLOWED_ORIGINS.includes(origin)
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin") || ""
  const corsHeaders = getCorsHeaders(origin)

  // 1. Origin must be one of our sites (also prevents new URL("") crash)
  if (!ALLOWED_ORIGINS.includes(origin)) {
    return NextResponse.json({ success: false, error: "Origin not allowed" }, { status: 403 })
  }

  // 2. Rate limit
  const rateLimitResponse = await checkRateLimit(request)
  if (rateLimitResponse) {
    return new NextResponse(rateLimitResponse.body, {
      status: 429,
      headers: { ...Object.fromEntries(rateLimitResponse.headers), ...corsHeaders },
    })
  }

  try {
    // 3. Body size + valid JSON
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json(
        { success: false, error: "Request too large" },
        { status: 413, headers: corsHeaders }
      )
    }

    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON" },
        { status: 400, headers: corsHeaders }
      )
    }

    const site = new URL(origin).hostname // e.g. "nahm-som.org"

    // 4. Validate email, phone, name, message, lengths, HTML, etc.
    const result = validateSubmission(body, site)

    // Bot filled the hidden honeypot field: pretend success, store nothing
    if (result.isBot) {
      return NextResponse.json({ success: true }, { status: 201, headers: corsHeaders })
    }

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: "Validation failed", errors: result.errors },
        { status: 400, headers: corsHeaders }
      )
    }

    // 5. Save cleaned data
    const db = await getDatabase()
    const collection = db.collection<FormSubmission>("submissions")

    const submission: FormSubmission = {
      site,
      data: result.data,
      status: "new",
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    const inserted = await collection.insertOne(submission)

    return NextResponse.json(
      { success: true, id: inserted.insertedId },
      { status: 201, headers: corsHeaders }
    )
  } catch (error) {
    console.error("Submission error:", error)
    return NextResponse.json(
      { success: false, error: "Failed to save submission" },
      { status: 500, headers: corsHeaders }
    )
  }
}

export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get("origin") || ""
  return new NextResponse(null, {
    status: 204,
    headers: { ...getCorsHeaders(origin), "Access-Control-Max-Age": "86400" },
  })
}

// NOTE: the old public GET() that returned ADMIN_EMAIL and the stray `GET()` call at the
// bottom of the file were removed - they leaked config info to anyone who opened /api/submit.