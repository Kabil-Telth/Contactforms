"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowUpRight, Bell, Download, ExternalLink, Eye, FileText, KeyRound, LogOut, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FancySelect } from "@/components/fancy-select"
import { Chips } from "@/components/pickers"
import { Avatar, tileFor } from "@/components/ui-bits"
import { api, fmtDate, fmtSize } from "@/lib/client"
import { DocItem, GROUP_LABELS, Me, NotifItem } from "@/lib/roles"

export function LibraryView() {
  const [me, setMe] = useState<Me | null>(null)
  const [tab, setTab] = useState<"docs" | "notifications">("docs")
  const [docs, setDocs] = useState<DocItem[]>([])
  const [notifs, setNotifs] = useState<NotifItem[]>([])
  const [unread, setUnread] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [q, setQ] = useState("")
  const [category, setCategory] = useState("")
  const [tag, setTag] = useState("")
  const [highlight, setHighlight] = useState<string | null>(null)

  const loadDocs = useCallback(async () => {
    const r = await api("/api/documents")
    if (r.ok) {
      setDocs(r.data)
      setError("")
    } else setError("Failed to load documents")
  }, [])

  const loadNotifs = useCallback(async () => {
    const r = await api("/api/notifications")
    if (r.ok) {
      setNotifs(r.data.items)
      setUnread(r.data.unread)
    }
  }, [])

  useEffect(() => {
    api("/api/auth/me").then((r) => r.ok && setMe(r.data))
    Promise.all([loadDocs(), loadNotifs()]).finally(() => setLoading(false))
  }, [loadDocs, loadNotifs])

  const openNotifications = async () => {
    setTab("notifications")
    if (unread > 0) {
      await api("/api/notifications/seen", { method: "POST" })
      setUnread(0)
    }
  }

  const goToDoc = (id: string) => {
    setTab("docs")
    setQ("")
    setCategory("")
    setTag("")
    setHighlight(id)
    setTimeout(() => document.getElementById(`doc-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100)
    setTimeout(() => setHighlight(null), 3000)
  }

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/login"
  }

  const categories = useMemo(() => [...new Set(docs.map((d) => d.category))].sort(), [docs])
  const allTags = useMemo(() => [...new Set(docs.flatMap((d) => d.tags))].sort(), [docs])
  const countByCategory = useMemo(() => {
    const m: Record<string, number> = {}
    for (const d of docs) m[d.category] = (m[d.category] || 0) + 1
    return m
  }, [docs])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return docs.filter(
      (d) =>
        (!category || d.category === category) &&
        (!tag || d.tags.includes(tag)) &&
        (!needle ||
          d.title.toLowerCase().includes(needle) ||
          d.description.toLowerCase().includes(needle) ||
          d.category.toLowerCase().includes(needle) ||
          d.tags.some((t) => t.includes(needle)))
    )
  }, [docs, q, category, tag])

  const where = me ? [me.city, me.area].filter(Boolean).join(", ") : ""

  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-5">
      <div className="app-frame rounded-3xl lg:rounded-[32px] min-h-[calc(100dvh-1rem)] sm:min-h-[calc(100dvh-2rem)] lg:min-h-[calc(100dvh-2.5rem)] overflow-hidden">
        {/* ---------- top bar ---------- */}
        <header className="sticky top-0 z-10 border-b border-[#f0ebfa] bg-white/70 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto flex items-center gap-3 px-4 sm:px-6 py-3.5">
            <img src="/logo.svg" alt="Telth" className="h-8 w-auto" />
            <div className="flex-1" />
            {me && (
              <div className="flex items-center gap-2.5 mr-1">
                <div className="text-right hidden sm:block">
                  <div className="text-sm font-semibold leading-tight">{me.name}</div>
                  <div className="text-xs text-muted-foreground leading-tight">
                    {me.group ? GROUP_LABELS[me.group] : ""}
                    {where ? ` · ${where}` : ""}
                  </div>
                </div>
                <Avatar name={me.name} className="h-9 w-9" />
              </div>
            )}
            <Link href="/change-password">
              <Button variant="outline" size="sm" title="Change password">
                <KeyRound className="h-4 w-4" />
                <span className="hidden md:inline">Password</span>
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={signOut} title="Sign out">
              <LogOut className="h-4 w-4" />
              <span className="hidden md:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* ---------- hero ---------- */}
          <section className="rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-[#e9e0ff] via-[#f3ecff] to-[#ffe9df] relative overflow-hidden">
            <div className="absolute -right-10 -top-10 h-52 w-52 rounded-full bg-white/50" />
            <div className="absolute right-24 -bottom-16 h-40 w-40 rounded-full bg-[#d9c9ff]/60" />
            <div className="relative max-w-xl">
              <p className="text-sm text-violet-700 font-medium">{me ? `Welcome back, ${me.name.split(" ")[0]}` : "Welcome"}</p>
              <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight mt-1 leading-tight">
                Your <span className="gradient-text">library</span> of forms, guides and updates
              </h1>
              <div className="flex gap-2 mt-5 flex-wrap">
                <button
                  onClick={() => setTab("docs")}
                  className={`${tab === "docs" ? "clay-btn" : "clay-soft"} rounded-xl px-4 h-10 text-sm font-medium inline-flex items-center gap-2`}
                >
                  <FileText className="h-4 w-4" /> Documents
                  <span className="text-xs opacity-80">{docs.length}</span>
                </button>
                <button
                  onClick={openNotifications}
                  className={`${tab === "notifications" ? "clay-btn" : "clay-soft"} rounded-xl px-4 h-10 text-sm font-medium inline-flex items-center gap-2`}
                >
                  <Bell className="h-4 w-4" /> Notifications
                  {unread > 0 && (
                    <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-white text-violet-700 min-w-5 text-center">{unread > 99 ? "99+" : unread}</span>
                  )}
                </button>
              </div>
            </div>
          </section>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : error ? (
            <p className="text-sm text-red-500">{error}</p>
          ) : tab === "docs" ? (
            <>
              {/* ---------- category tiles ---------- */}
              {categories.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold">Browse by category</h2>
                  <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
                    {categories.map((c) => {
                      const active = category === c
                      return (
                        <button
                          key={c}
                          onClick={() => setCategory(active ? "" : c)}
                          className={`${tileFor(c)} rounded-2xl p-4 text-left min-w-40 w-40 shrink-0 flex flex-col justify-between h-28 transition-transform hover:-translate-y-0.5 ${active ? "ring-2 ring-violet-500 ring-offset-2" : ""}`}
                        >
                          <span className="font-semibold text-sm leading-snug">{c}</span>
                          <span className="flex items-end justify-between">
                            <span className="text-xs opacity-80">{countByCategory[c]} file{countByCategory[c] > 1 ? "s" : ""}</span>
                            <span className="h-7 w-7 rounded-full bg-white/70 flex items-center justify-center">
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* ---------- filters ---------- */}
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-full sm:min-w-56">
                  <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                  <input className="clay-input w-full text-sm pl-9" placeholder="Search documents…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <FancySelect className="w-48" value={category} onChange={setCategory} placeholder="All categories" options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c, label: c }))]} />
                {allTags.length > 0 && (
                  <FancySelect className="w-40" value={tag} onChange={setTag} placeholder="All tags" options={[{ value: "", label: "All tags" }, ...allTags.map((t) => ({ value: t, label: t }))]} />
                )}
              </div>

              {/* ---------- documents ---------- */}
              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {docs.length === 0 ? "No documents have been shared with you yet." : "No documents match your search."}
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filtered.map((d) => (
                    <article
                      key={d._id}
                      id={`doc-${d._id}`}
                      className={`clay rounded-3xl p-5 flex flex-col gap-3 transition-transform hover:-translate-y-0.5 ${highlight === d._id ? "ring-4 ring-violet-300/70" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${tileFor(d.category)}`}>{d.category}</span>
                        <span className="text-xs text-muted-foreground">{fmtDate(d.createdAt).split(",")[0]}</span>
                      </div>
                      <div>
                        <h3 className="font-semibold leading-snug">{d.title}</h3>
                        {d.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-3">{d.description}</p>}
                      </div>
                      <Chips items={d.tags} />
                      <div className="flex items-center gap-2 mt-auto pt-2">
                        {d.type === "link" ? (
                          <a href={d.url!} target="_blank" rel="noopener noreferrer">
                            <Button size="sm"><ExternalLink className="h-3.5 w-3.5" />Open link</Button>
                          </a>
                        ) : (
                          <>
                            <a href={`/api/documents/${d._id}/file`}>
                              <Button size="sm"><Download className="h-3.5 w-3.5" />Download</Button>
                            </a>
                            {(d.mimeType === "application/pdf" || d.mimeType?.startsWith("image/")) && (
                              <a href={`/api/documents/${d._id}/file?view=1`} target="_blank" rel="noopener noreferrer">
                                <Button size="sm" variant="outline"><Eye className="h-3.5 w-3.5" />View</Button>
                              </a>
                            )}
                            <span className="text-xs text-muted-foreground ml-auto">{fmtSize(d.size)}</span>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          ) : notifs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            <div className="space-y-3">
              {notifs.map((n) => (
                <div key={n._id} className="clay rounded-2xl p-4 flex items-start gap-3">
                  <span className="h-10 w-10 rounded-xl tile-lilac flex items-center justify-center shrink-0">
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm">{n.title}</div>
                    {n.body && <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>}
                    <p className="text-xs text-muted-foreground mt-1">{fmtDate(n.createdAt)}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                    {n.documentId && docs.some((d) => d._id === n.documentId) && (
                      <Button size="sm" variant="outline" onClick={() => goToDoc(n.documentId!)}>View in library</Button>
                    )}
                    {n.link && (
                      <a href={n.link} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline"><ExternalLink className="h-3.5 w-3.5" />Open</Button>
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
