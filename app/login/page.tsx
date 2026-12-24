"use client"

import { useState } from "react"
import { FileText, Bell, ShieldCheck, FolderOpen } from "lucide-react"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error || "Invalid email or password")
        setLoading(false)
        return
      }

      const data = await res.json().catch(() => ({}))
      window.location.href = data.redirect || "/"
    } catch {
      setError("Something went wrong. Try again.")
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-5">
      <div className="app-frame rounded-3xl lg:rounded-[32px] min-h-[calc(100dvh-1rem)] sm:min-h-[calc(100dvh-2rem)] lg:min-h-[calc(100dvh-2.5rem)] grid lg:grid-cols-2 overflow-hidden">
        {/* ---------- hero ---------- */}
        <div className="relative hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-[#e9e0ff] via-[#f3ecff] to-[#ffe9df] overflow-hidden">
          <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-white/50" />
          <div className="absolute -left-10 bottom-10 h-52 w-52 rounded-full bg-[#d9c9ff]/50" />
          <img src="/logo.svg" alt="Telth" className="h-9 w-auto relative self-start" />

          <div className="relative space-y-8">
            <h2 className="text-4xl xl:text-5xl font-semibold tracking-tight leading-tight">
              One place for <span className="gradient-text">forms, guides</span> and updates
            </h2>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <div className="tile-lilac rounded-2xl p-4 h-28 flex flex-col justify-between">
                <FileText className="h-5 w-5" />
                <span className="text-sm font-semibold">Documents</span>
              </div>
              <div className="tile-peach rounded-2xl p-4 h-28 flex flex-col justify-between translate-y-4">
                <Bell className="h-5 w-5" />
                <span className="text-sm font-semibold">Notifications</span>
              </div>
              <div className="tile-mint rounded-2xl p-4 h-28 flex flex-col justify-between">
                <FolderOpen className="h-5 w-5" />
                <span className="text-sm font-semibold">Categories</span>
              </div>
              <div className="tile-sky rounded-2xl p-4 h-28 flex flex-col justify-between translate-y-4">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-sm font-semibold">Secure access</span>
              </div>
            </div>
          </div>
          <p className="relative text-xs text-violet-900/60">enquiry.mytelth.com</p>
        </div>

        {/* ---------- form ---------- */}
        <div className="flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-sm space-y-6">
            <div>
              <img src="/logo.svg" alt="Telth" className="h-9 w-auto mb-6 lg:hidden" />
              <h1 className="text-3xl font-semibold tracking-tight">
                Welcome <span className="gradient-text">back</span>
              </h1>
              <p className="text-muted-foreground text-sm mt-1.5">Sign in to continue</p>
            </div>

            <form onSubmit={handleSubmit} className="clay rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="clay-input w-full text-sm"
                  placeholder="you@example.com"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="clay-input w-full text-sm"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && <p className="text-sm text-red-500 font-medium">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full clay-btn rounded-xl h-11 text-sm font-medium transition disabled:opacity-50"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
