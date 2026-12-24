"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { api, jsonInit } from "@/lib/client"
import { Me } from "@/lib/roles"

const inputCls = "clay-input w-full text-sm"

export default function ChangePasswordPage() {
  const [me, setMe] = useState<Me | null>(null)
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirmPw, setConfirmPw] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api("/api/auth/me").then((r) => r.ok && setMe(r.data))
  }, [])

  const forced = me?.mustChangePassword
  const back = me?.role === "user" ? "/library" : "/"

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (next !== confirmPw) {
      setError("The new passwords do not match")
      return
    }
    setLoading(true)
    const r = await api("/api/auth/change-password", jsonInit("POST", { currentPassword: current, newPassword: next }))
    if (!r.ok) {
      setError(r.data.error || "Failed to change password")
      setLoading(false)
      return
    }
    window.location.href = r.data.redirect || "/"
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm clay rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <img src="/logo.svg" alt="Telth" className="h-10 w-auto mb-5" />
          <h1 className="text-2xl font-bold tracking-tight">Change password</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {forced ? "You are using a temporary password. Choose your own to continue." : "Choose a new password."}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">{forced ? "Temporary password" : "Current password"}</label>
            <input type="password" className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">New password</label>
            <input type="password" className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
            <p className="text-xs text-muted-foreground">Min 10 characters with upper case, lower case and a number</p>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Confirm new password</label>
            <input type="password" className={inputCls} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" required />
          </div>

          {error && <p className="text-sm text-red-500 font-medium">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full clay-btn rounded-xl py-2.5 text-sm font-medium transition disabled:opacity-50"
          >
            {loading ? "Saving..." : "Change password"}
          </button>
        </form>

        {!forced && (
          <p className="text-xs text-center">
            <Link href={back} className="underline text-muted-foreground hover:text-foreground">Back</Link>
          </p>
        )}
      </div>
    </div>
  )
}
