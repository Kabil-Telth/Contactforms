// lib/validation.ts
// Generic validation for contact forms coming from many different sites.
// It does NOT need to know each form's field names: it detects email / phone /
// name / message fields by key name and applies sensible rules to everything.

export type FieldErrors = Record<string, string>

export interface ValidationResult {
  ok: boolean
  errors: FieldErrors
  data: Record<string, unknown> // cleaned (trimmed, control chars removed)
  isBot: boolean // honeypot was filled
}

// ---------- config ----------
const MAX_FIELDS = 30
const MAX_KEY_LENGTH = 60
const MAX_SHORT_VALUE = 500
const MAX_LONG_VALUE = 5000 // for message / comment style fields

// Sites that should only accept Indian mobile numbers (10 digits, starts 6-9).
// Every other site accepts any international number (7-15 digits).
const INDIA_ONLY_SITES = ["natlife.org.in", "nahm-som.org", "medpassedu.org"]

// Hidden "trap" fields. Real users never fill them; bots do.
const HONEYPOT_KEYS = ["_gotcha", "_honey", "honeypot", "botcheck", "bot_field"]

// ---------- helpers ----------
const norm = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, "")

const isEmailKey = (k: string) => norm(k).includes("email") || norm(k) === "mail"
const isPhoneKey = (k: string) => {
  const n = norm(k)
  return (
    n === "tel" ||
    ["phone", "mobile", "whatsapp", "telephone", "contactno", "contactnumber", "cell"].some((w) =>
      n.includes(w)
    )
  )
}
const isNameKey = (k: string) =>
  ["name", "fullname", "yourname", "firstname", "lastname", "firstName", "surname"]
    .map(norm)
    .includes(norm(k))
const isMessageKey = (k: string) =>
  ["message", "msg", "comment", "comments", "query", "enquiry", "inquiry", "description", "details", "notes"].includes(
    norm(k)
  )

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
const HTML_TAG = /<\s*\/?\s*[a-z!][^>]*>/i
const SCRIPT_LIKE = /(javascript:|data:text\/html|on\w+\s*=)/i

// ---------- individual validators (exported so you can reuse them) ----------
export function validateEmail(value: string): string | null {
  const email = value.trim()
  if (email.length > 254) return "Email is too long"
  // simple + strict enough: local@domain.tld, no spaces, no double dots
  const re = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/
  if (!re.test(email)) return "Enter a valid email address"
  const [local, domain] = email.split("@")
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || email.includes("..")) {
    return "Enter a valid email address"
  }
  if (domain.includes("..")) return "Enter a valid email address"
  return null
}

export function validatePhone(value: string, indiaOnly = false): string | null {
  const raw = value.trim()
  if (!/^\+?[\d\s\-().]+$/.test(raw)) return "Phone number can only contain digits, spaces, + - ( )"
  const hasPlus = raw.startsWith("+")
  let digits = raw.replace(/\D/g, "")

  if (digits.length < 7) return "Phone number is too short"
  if (digits.length > 15) return "Phone number is too long"
  if (/^(\d)\1+$/.test(digits)) return "Enter a valid phone number" // 0000000000, 9999999999

  // Indian number normalisation: +91XXXXXXXXXX / 91XXXXXXXXXX / 0XXXXXXXXXX
  let indian = false
  if (hasPlus && digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2)
    indian = true
  } else if (!hasPlus && digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2)
    indian = true
  } else if (!hasPlus && digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1)
    indian = true
  } else if (!hasPlus && digits.length === 10 && indiaOnly) {
    indian = true
  }

  if (indiaOnly) {
    if (!indian && !(digits.length === 10)) return "Enter a valid 10-digit mobile number"
    if (!/^[6-9]\d{9}$/.test(digits)) return "Enter a valid 10-digit Indian mobile number"
    return null
  }
  if (indian && !/^[6-9]\d{9}$/.test(digits)) return "Enter a valid Indian mobile number"
  return null
}

export function validateName(value: string): string | null {
  const v = value.trim()
  if (v.length < 2) return "Name must be at least 2 characters"
  if (v.length > 100) return "Name is too long"
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'\-]*$/u.test(v)) return "Name can only contain letters, spaces, . ' -"
  return null
}

// ---------- main entry ----------
export function validateSubmission(body: unknown, site: string): ValidationResult {
  const errors: FieldErrors = {}
  const data: Record<string, unknown> = {}
  let isBot = false

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, errors: { _form: "Invalid request body" }, data, isBot }
  }

  const entries = Object.entries(body as Record<string, unknown>)
  if (entries.length === 0) return { ok: false, errors: { _form: "Form is empty" }, data, isBot }
  if (entries.length > MAX_FIELDS) {
    return { ok: false, errors: { _form: `Too many fields (max ${MAX_FIELDS})` }, data, isBot }
  }

  const indiaOnly = INDIA_ONLY_SITES.includes(site.replace(/^www\./, ""))
  let hasEmailField = false
  let hasPhoneField = false
  let emailFilled = false
  let phoneFilled = false
  let anyFilled = false

  for (const [key, rawValue] of entries) {
    if (key.length === 0 || key.length > MAX_KEY_LENGTH || /[$.\0]/.test(key)) {
      // "$" and "." in keys are dangerous for MongoDB
      errors[key.slice(0, MAX_KEY_LENGTH) || "_form"] = "Invalid field name"
      continue
    }

    // honeypot
    if (HONEYPOT_KEYS.includes(key.toLowerCase())) {
      if (typeof rawValue === "string" && rawValue.trim() !== "") isBot = true
      continue // never store honeypot fields
    }

    // ----- non-string values: numbers, booleans, arrays of strings (checkboxes) -----
    if (typeof rawValue === "number") {
      if (!Number.isFinite(rawValue)) errors[key] = "Invalid number"
      else {
        data[key] = rawValue
        anyFilled = true
      }
      continue
    }
    if (typeof rawValue === "boolean") {
      data[key] = rawValue
      continue
    }
    if (rawValue === null || rawValue === undefined) {
      data[key] = ""
      continue
    }
    if (Array.isArray(rawValue)) {
      if (rawValue.length > 50 || !rawValue.every((v) => typeof v === "string" && v.length <= MAX_SHORT_VALUE)) {
        errors[key] = "Invalid value"
      } else {
        const cleaned = rawValue.map((v) => (v as string).replace(CONTROL_CHARS, "").trim())
        if (cleaned.some((v) => HTML_TAG.test(v))) errors[key] = "HTML is not allowed"
        else {
          data[key] = cleaned
          if (cleaned.length) anyFilled = true
        }
      }
      continue
    }
    if (typeof rawValue !== "string") {
      errors[key] = "Invalid value" // nested objects are not allowed (also blocks NoSQL operator injection)
      continue
    }

    // ----- strings -----
    const value = rawValue.replace(CONTROL_CHARS, "").trim()
    const limit = isMessageKey(key) ? MAX_LONG_VALUE : MAX_SHORT_VALUE
    if (value.length > limit) {
      errors[key] = `Too long (max ${limit} characters)`
      continue
    }
    if (HTML_TAG.test(value) || SCRIPT_LIKE.test(value)) {
      errors[key] = "HTML or script content is not allowed"
      continue
    }

    data[key] = value
    if (value !== "") anyFilled = true

    if (isEmailKey(key)) {
      hasEmailField = true
      if (value !== "") {
        const err = validateEmail(value)
        if (err) errors[key] = err
        else {
          emailFilled = true
          data[key] = value.toLowerCase()
        }
      }
    } else if (isPhoneKey(key)) {
      hasPhoneField = true
      if (value !== "") {
        const err = validatePhone(value, indiaOnly)
        if (err) errors[key] = err
        else phoneFilled = true
      }
    } else if (isNameKey(key)) {
      if (value !== "") {
        const err = validateName(value)
        if (err) errors[key] = err
      }
    } else if (isMessageKey(key)) {
      if (value !== "" && value.length < 2) errors[key] = "Message is too short"
    }
  }

  if (!anyFilled) errors._form = "Please fill in the form"

  // At least one way to contact the person must be filled (if the form has such fields)
  if ((hasEmailField || hasPhoneField) && !emailFilled && !phoneFilled && !errors._form) {
    const f = hasEmailField && hasPhoneField ? "email or phone number" : hasEmailField ? "email" : "phone number"
    const firstKey = entries.find(([k]) => isEmailKey(k) || isPhoneKey(k))?.[0] ?? "_form"
    if (!errors[firstKey]) errors[firstKey] = `Please enter a valid ${f}`
  }

  return { ok: Object.keys(errors).length === 0, errors, data, isBot }
}