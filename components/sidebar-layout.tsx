"use client"

import { useState, useEffect, useCallback } from "react"
import { Menu, X, LogOut, LayoutDashboard, Globe, Users, UserCog, FileText, Bell, ChevronDown, KeyRound, MapPin } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { LocationsPanel } from "@/components/locations-panel"
import { DocumentsPanel } from "@/components/documents-panel"
import { NotificationsPanel } from "@/components/notifications-panel"
import { PeoplePanel } from "@/components/people-panel"
import { Avatar } from "@/components/ui-bits"
import { api } from "@/lib/client"
import { GROUP_LABELS, Me } from "@/lib/roles"

const SITES = [
  { value: "all",             label: "All Sites" },
  { value: "nahm-som.org",    label: "nahm-som.org" },
  { value: "medpassedu.org",  label: "medpassedu.org" },
  { value: "telth.care",      label: "telth.care" },
  { value: "telth.org",       label: "telth.org" },
  { value: "natlife.org.in",  label: "natlife.org.in" },
  { value: "telth.ai",  label: "telth.ai" },
  { value: "harleyhealthsystem.com",  label: "eterna" },
  { value: "mytelth.com",  label: "Mytelth" },
  { value: "localhost",       label: "localhost (dev)" },
]

const siteColors: Record<string, string> = {
  "nahm-som.org":   "bg-purple-500",
  "medpassedu.org": "bg-violet-500",
  "telth.care":     "bg-teal-500",
  "telth.org":      "bg-orange-500",
  "natlife.org.in": "bg-green-500",
  "localhost":      "bg-gray-400",
}

// views that are not a site
const PANEL_TITLES: Record<string, { title: string; sub: string }> = {
  docs: { title: "Documents", sub: "Library files and links for your users" },
  notifications: { title: "Notifications", sub: "Announcements shown to users" },
  locations: { title: "Cities & Areas", sub: "The cities and areas you serve. Managers and users can only use these" },
  managers: { title: "Managers", sub: "Managers of CM, CCM and Doctors, and their cities" },
  users: { title: "Users", sub: "People who can open the library" },
}

/**
 * Canonical site key from any origin string.
 *   "https://www.nahm-som.org" → "nahm-som.org", "http://localhost:8080" → "localhost" …
 */
function normalizeSite(raw: string): string {
  let s = raw.trim().toLowerCase()
  s = s.replace(/^https?:\/\//, "")
  s = s.replace(/\/$/, "")
  s = s.replace(/^www\./, "")
  s = s.replace(/:\d+$/, "")
  if (s === "127.0.0.1") s = "localhost"
  return s
}

interface SidebarLayoutProps {
  children: (siteFilter: string, refreshCounts: () => void) => React.ReactNode
}

function MenuHeader({
  icon: Icon,
  label,
  open,
  onClick,
  badge,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  open: boolean
  onClick: () => void
  badge?: number
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-left hover:bg-accent transition-colors"
      aria-expanded={open}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="flex-1">{label}</span>
      {!open && !!badge && badge > 0 && (
        <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-violet-500 text-white">{badge > 99 ? "99+" : badge}</span>
      )}
      <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
  )
}

function MenuItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`
        w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-left transition-colors
        ${active ? "nav-active" : "hover:bg-accent text-sidebar-foreground"}
      `}
    >
      {children}
    </button>
  )
}

export function SidebarLayout({ children }: SidebarLayoutProps) {
  const [me, setMe] = useState<Me | null>(null)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState("all")
  const [sitesOpen, setSitesOpen] = useState(true)
  const [libraryOpen, setLibraryOpen] = useState(true)
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [newCounts, setNewCounts] = useState<Record<string, number>>({})

  const isAdmin = me?.role === "admin"

  // who is logged in decides which menus exist
  useEffect(() => {
    api("/api/auth/me").then((r) => {
      if (!r.ok) return
      setMe(r.data)
      setSelected(r.data.role === "admin" ? "all" : "docs")
    })
  }, [])

  const fetchCounts = useCallback(async () => {
    if (!isAdmin) return // submissions belong to the admin only
    try {
      const res = await fetch("/api/submissions?status=new")
      const data = await res.json()
      if (!Array.isArray(data)) return

      const counts: Record<string, number> = { all: data.length }
      for (const sub of data) {
        const key = normalizeSite(sub.site)
        counts[key] = (counts[key] || 0) + 1
      }
      setNewCounts(counts)
    } catch (e) {
      console.error("Failed to fetch counts:", e)
    }
  }, [isAdmin])

  useEffect(() => {
    fetchCounts()
    const interval = setInterval(fetchCounts, 60000)
    return () => clearInterval(interval)
  }, [fetchCounts])

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/login"
  }

  const handleSelect = (value: string) => {
    setSelected(value)
    setOpen(false)
  }

  if (!me) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading…</div>
  }

  const totalNew = newCounts["all"] || 0
  const isSite = SITES.some((s) => s.value === selected)
  const panel = PANEL_TITLES[selected]
  const title = isSite ? SITES.find((s) => s.value === selected)?.label : panel?.title
  const subtitle = isSite ? "Form submissions dashboard" : panel?.sub

  return (
    <div className="min-h-screen p-2 sm:p-4 lg:p-5">
    <div className="app-frame rounded-3xl lg:rounded-[32px] flex min-h-[calc(100dvh-1rem)] sm:min-h-[calc(100dvh-2rem)] lg:min-h-[calc(100dvh-2.5rem)] overflow-hidden">

      {open && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside className={`
        fixed top-0 left-0 z-30 h-dvh w-60 bg-white border-r border-[#f0ebfa] flex flex-col
        transform transition-transform duration-200
        ${open ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0 lg:static lg:h-auto lg:z-auto shrink-0
      `}>
        <div className="flex items-center justify-between pl-8 pr-4 pt-7 pb-5 border-b">
          <div className="min-w-0">
            <img src="/logo.svg" alt="Telth" className="h-7 w-auto mb-1.5" />
            <span className="font-semibold text-xs tracking-tight block text-violet-700">{isAdmin ? "Admin" : "Manager"}</span>
            <span className="text-xs text-muted-foreground truncate block">
              {isAdmin ? me.email : `${me.name} · ${me.group ? GROUP_LABELS[me.group] : ""}`}
            </span>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden h-7 w-7" onClick={() => setOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          {/* ---------- Sites menu: admin only ---------- */}
          {isAdmin && (
            <>
              <MenuHeader icon={Globe} label="Sites" open={sitesOpen} onClick={() => setSitesOpen((o) => !o)} badge={totalNew} />
              {sitesOpen && (
                <div className="ml-3 pl-2 border-l border-[#e8e1f9] space-y-0.5">
                  {SITES.map((site) => {
                    const count = newCounts[site.value] || 0
                    const isActive = selected === site.value
                    return (
                      <MenuItem key={site.value} active={isActive} onClick={() => handleSelect(site.value)}>
                        {site.value === "all" ? (
                          <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <span className={`h-2 w-2 rounded-full shrink-0 ${siteColors[site.value] || "bg-gray-400"}`} />
                        )}
                        <span className="truncate flex-1">{site.label}</span>
                        {count > 0 && (
                          <span className={`
                            text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center
                            ${isActive ? "bg-white/20 text-white" : "bg-violet-500 text-white"}
                          `}>
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </MenuItem>
                    )
                  })}
                </div>
              )}
            </>
          )}

          {/* ---------- Library menu ---------- */}
          <MenuHeader icon={FileText} label="Library" open={libraryOpen} onClick={() => setLibraryOpen((o) => !o)} />
          {libraryOpen && (
            <div className="ml-3 pl-2 border-l border-[#e8e1f9] space-y-0.5">
              <MenuItem active={selected === "docs"} onClick={() => handleSelect("docs")}>
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">Documents</span>
              </MenuItem>
              <MenuItem active={selected === "notifications"} onClick={() => handleSelect("notifications")}>
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">Notifications</span>
              </MenuItem>
            </div>
          )}

          {/* ---------- People menu ---------- */}
          <MenuHeader icon={Users} label="People" open={peopleOpen} onClick={() => setPeopleOpen((o) => !o)} />
          {peopleOpen && (
            <div className="ml-3 pl-2 border-l border-[#e8e1f9] space-y-0.5">
              {isAdmin && (
                <MenuItem active={selected === "locations"} onClick={() => handleSelect("locations")}>
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">Cities &amp; Areas</span>
                </MenuItem>
              )}
              {isAdmin && (
                <MenuItem active={selected === "managers"} onClick={() => handleSelect("managers")}>
                  <UserCog className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">Managers</span>
                </MenuItem>
              )}
              <MenuItem active={selected === "users"} onClick={() => handleSelect("users")}>
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">Users</span>
              </MenuItem>
            </div>
          )}
        </nav>

        <div className="border-t px-2 py-3 space-y-0.5 mt-auto">
          {!isAdmin && (
            <Link
              href="/change-password"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-left hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              Change password
            </Link>
          )}
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-left hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-10 flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-[#f0ebfa] bg-white/70 backdrop-blur-xl">
          <Button variant="ghost" size="icon" className="lg:hidden h-8 w-8" onClick={() => setOpen(true)}>
            <Menu className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-semibold leading-tight">{title}</h1>
            <p className="text-xs text-muted-foreground hidden sm:block">{subtitle}</p>
          </div>
          <div className="ml-auto flex items-center gap-2.5">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold leading-tight">{me.name}</div>
              <div className="text-xs text-muted-foreground leading-tight">{isAdmin ? "Administrator" : `Manager · ${me.group ? GROUP_LABELS[me.group] : ""}`}</div>
            </div>
            <Avatar name={me.name} className="h-9 w-9" />
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-x-hidden">
          <div className="mx-auto w-full max-w-[1500px]">
          {isSite && isAdmin && children(selected, fetchCounts)}
          {selected === "docs" && <DocumentsPanel me={me} />}
          {selected === "notifications" && <NotificationsPanel me={me} />}
          {selected === "locations" && isAdmin && <LocationsPanel />}
          {selected === "managers" && isAdmin && <PeoplePanel kind="manager" me={me} />}
          {selected === "users" && <PeoplePanel kind="user" me={me} />}
          </div>
        </main>
      </div>
    </div>
    </div>
  )
}
