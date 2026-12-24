"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { KeyRound, Pencil, Plus, Trash2, Ban, CheckCircle2, Search, Users as UsersIcon, ShieldCheck, Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FancySelect } from "@/components/fancy-select"
import { Avatar, StatTile, StatusText } from "@/components/ui-bits"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { CityChecks, FieldError, inputCls } from "@/components/pickers"
import { api, jsonInit, fmtDate } from "@/lib/client"
import { copyText } from "@/lib/copy-text"
import { GROUPS, GROUP_LABELS, Group, LocationItem, Me, PersonItem } from "@/lib/roles"

interface Props {
  kind: "user" | "manager"
  me: Me
}

export function PeoplePanel({ kind, me }: Props) {
  const isAdmin = me.role === "admin"
  const label = kind === "manager" ? "manager" : "user"

  const [people, setPeople] = useState<PersonItem[]>([])
  const [locations, setLocations] = useState<LocationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [groupFilter, setGroupFilter] = useState<"" | Group>("")
  const [cityFilter, setCityFilter] = useState("")
  const [search, setSearch] = useState("")

  // create / edit dialog
  const [dialog, setDialog] = useState<null | { mode: "create" } | { mode: "edit"; person: PersonItem }>(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [group, setGroup] = useState<Group>(me.group ?? "cm")
  const [city, setCity] = useState("")
  const [area, setArea] = useState("")
  const [selCities, setSelCities] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")

  // the one-time password box
  const [secret, setSecret] = useState<null | { who: string; email: string; password: string }>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ kind })
    if (isAdmin && groupFilter) qs.set("group", groupFilter)
    if (cityFilter) qs.set("city", cityFilter)
    const [r, c] = await Promise.all([api(`/api/users?${qs}`), api("/api/locations")])
    if (!r.ok) setError("Failed to load " + label + "s")
    else {
      setPeople(r.data)
      setError("")
    }
    if (c.ok) setLocations(c.data)
    setLoading(false)
  }, [kind, isAdmin, groupFilter, cityFilter, label])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  const cityOptions = useMemo(() => locations.map((l) => l.city), [locations])
  const areaOptions = useMemo(() => locations.find((l) => l.city === city)?.areas ?? [], [locations, city])

  const openCreate = () => {
    setName("")
    setEmail("")
    setGroup(me.group ?? "cm")
    setCity("")
    setArea("")
    setSelCities([])
    setErrors({})
    setFormError("")
    setDialog({ mode: "create" })
  }

  const openEdit = (p: PersonItem) => {
    setName(p.name)
    setGroup(p.group)
    setCity(p.city ?? "")
    setArea(p.area ?? "")
    setSelCities(p.cities)
    setErrors({})
    setFormError("")
    setDialog({ mode: "edit", person: p })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return
    setSaving(true)
    setErrors({})
    setFormError("")
    try {
      if (dialog.mode === "create") {
        const body =
          kind === "manager" ? { name, email, kind, group, cities: selCities } : { name, email, kind, group, city, area }
        const r = await api("/api/users", jsonInit("POST", body))
        if (!r.ok) {
          setErrors(r.data.errors || {})
          setFormError(r.data.errors ? "" : r.data.error || "Failed")
          return
        }
        setSecret({ who: r.data.user.name, email: r.data.user.email, password: r.data.password })
      } else {
        const body: Record<string, unknown> = { name }
        if (kind === "user") {
          body.city = city
          body.area = area
        }
        if (kind === "manager") body.cities = selCities
        if (isAdmin) body.group = group
        const r = await api(`/api/users/${dialog.person._id}`, jsonInit("PATCH", body))
        if (!r.ok) {
          setErrors(r.data.errors || {})
          setFormError(r.data.errors ? "" : r.data.error || "Failed")
          return
        }
      }
      setDialog(null)
      load()
    } finally {
      setSaving(false)
    }
  }

  const resetPassword = async (p: PersonItem) => {
    if (!confirm(`Generate a new password for ${p.email}? Their current tokens stop working immediately.`)) return
    const r = await api(`/api/users/${p._id}`, jsonInit("PATCH", { resetPassword: true }))
    if (r.ok) {
      setSecret({ who: p.name, email: p.email, password: r.data.password })
      load()
    } else alert(r.data.error || "Failed")
  }

  const toggleDisabled = async (p: PersonItem) => {
    const r = await api(`/api/users/${p._id}`, jsonInit("PATCH", { disabled: !p.disabled }))
    if (r.ok) load()
    else alert(r.data.error || "Failed")
  }

  const remove = async (p: PersonItem) => {
    if (!confirm(`Delete ${p.email}? All of their tokens stop working immediately. This cannot be undone.`)) return
    const r = await api(`/api/users/${p._id}`, { method: "DELETE" })
    if (r.ok) setPeople((prev) => prev.filter((x) => x._id !== p._id))
    else alert(r.data.error || "Failed")
  }

  const copyPw = async () => {
    if (secret && (await copyText(secret.password))) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    }
  }

  const needle = search.trim().toLowerCase()
  const shown = needle
    ? people.filter((p) => p.name.toLowerCase().includes(needle) || p.email.toLowerCase().includes(needle))
    : people
  const stats = {
    total: people.length,
    active: people.filter((p) => !p.disabled && !p.mustChangePassword).length,
    temp: people.filter((p) => !p.disabled && p.mustChangePassword).length,
    off: people.filter((p) => p.disabled).length,
  }

  const statusPill = (p: PersonItem) =>
    p.disabled ? (
      <StatusText tone="red">Disabled</StatusText>
    ) : p.mustChangePassword ? (
      <StatusText tone="amber">Temp password</StatusText>
    ) : (
      <StatusText tone="green">Active</StatusText>
    )

  const renderActions = (p: PersonItem) => (
    <><Button variant="ghost" size="icon" className="h-7 w-7" title="Edit" onClick={() => openEdit(p)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title="Reset password"
                      onClick={() => resetPassword(p)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      title={p.disabled ? "Enable" : "Disable"}
                      onClick={() => toggleDisabled(p)}
                    >
                      {p.disabled ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                    </Button>
                    {isAdmin && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete" onClick={() => remove(p)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}</>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label={`Total ${label}s`} value={stats.total} tone="tile-lilac" icon={<UsersIcon className="h-4 w-4" />} />
        <StatTile label="Active" value={stats.active} tone="tile-mint" icon={<ShieldCheck className="h-4 w-4" />} />
        <StatTile label="Temp password" value={stats.temp} tone="tile-peach" icon={<Clock className="h-4 w-4" />} />
        <StatTile label="Disabled" value={stats.off} tone="tile-rose" icon={<Ban className="h-4 w-4" />} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
          <input className="clay-input w-full text-sm pl-9" placeholder={`Search ${label}s by name or email…`} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {isAdmin && (
          <FancySelect className="w-44" value={groupFilter} onChange={(v) => setGroupFilter(v as "" | Group)} placeholder="All groups" options={[{ value: "", label: "All groups" }, ...GROUPS.map((g) => ({ value: g, label: GROUP_LABELS[g] }))]} />
        )}
        <FancySelect className="w-48" value={cityFilter} onChange={setCityFilter} placeholder="All cities" options={[{ value: "", label: "All cities" }, ...cityOptions.map((c) => ({ value: c, label: c }))]} />
        <div className="flex-1" />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" /> Add {label}
        </Button>
      </div>

      {secret && (
        <div className="border border-amber-300/70 bg-amber-50 rounded-2xl p-3 space-y-2">
          <p className="text-sm font-medium">Password for {secret.who} — shown only once</p>
          <p className="text-xs text-muted-foreground">
            Share it securely. They must choose a new password when they first log in.
          </p>
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-sm">{secret.email}</span>
            <code className="text-sm font-mono bg-background border rounded px-2 py-1">{secret.password}</code>
            <Button type="button" size="sm" variant="outline" onClick={copyPw}>
              {copied ? "Copied!" : "Copy"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSecret(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : people.length === 0 ? (
        <p className="text-sm text-muted-foreground">No {label}s yet.</p>
      ) : (
        <>
        <div className="clay rounded-2xl overflow-x-auto hidden md:block">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Group</th>
                <th>{kind === "manager" ? "Cities" : "City / Area"}</th>
                <th>Status</th>
                <th>Last login</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p._id} className="border-t">
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={p.name} />
                      <span className="font-semibold">{p.name}</span>
                    </div>
                  </td>
                  <td className="text-muted-foreground">{p.email}</td>
                  <td>{GROUP_LABELS[p.group]}</td>
                  <td>{kind === "manager" ? p.cities.join(", ") : `${p.city ?? ""}${p.area ? ` · ${p.area}` : ""}`}</td>
                  <td className="whitespace-nowrap">{statusPill(p)}</td>
                  <td className="whitespace-nowrap text-muted-foreground">{fmtDate(p.lastLoginAt)}</td>
                  <td className="whitespace-nowrap text-right">{renderActions(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="md:hidden space-y-3">
          {shown.map((p) => (
            <div key={p._id} className="clay rounded-2xl p-4 space-y-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">{p.name}</div>
                  <div className="text-xs text-muted-foreground break-all">{p.email}</div>
                </div>
                {statusPill(p)}
              </div>
              <div className="text-xs text-muted-foreground">
                {GROUP_LABELS[p.group]} · {kind === "manager" ? p.cities.join(", ") : `${p.city ?? ""}${p.area ? ` · ${p.area}` : ""}`}
              </div>
              <div className="text-xs text-muted-foreground">Last login: {fmtDate(p.lastLoginAt)}</div>
              <div className="flex justify-end -mr-2">{renderActions(p)}</div>
            </div>
          ))}
        </div>
        </>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? `Edit ${label}` : `Add ${label}`}</DialogTitle>
            <DialogDescription>
              {dialog?.mode === "create"
                ? "A password is generated for them and shown once after you save."
                : "Changes apply immediately."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="text-sm font-medium">Name</label>
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
              <FieldError msg={errors.name} />
            </div>
            {dialog?.mode === "create" && (
              <div>
                <label className="text-sm font-medium">Email</label>
                <input
                  type="email"
                  className={inputCls}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <FieldError msg={errors.email} />
              </div>
            )}
            {isAdmin && (
              <div>
                <label className="text-sm font-medium">Group</label>
                <FancySelect value={group} onChange={(v) => setGroup(v as Group)} options={GROUPS.map((g) => ({ value: g, label: GROUP_LABELS[g] }))} />
                <FieldError msg={errors.group} />
              </div>
            )}
            {kind === "user" ? (
              <>
                <div>
                  <label className="text-sm font-medium">City</label>
                  <FancySelect
                    value={city}
                    placeholder="Select a city…"
                    onChange={(v) => {
                      setCity(v)
                      setArea("")
                    }}
                    options={cityOptions.map((c) => ({ value: c, label: c }))}
                  />
                  <FieldError msg={errors.city} />
                </div>
                <div>
                  <label className="text-sm font-medium">Area</label>
                  <FancySelect value={area} onChange={setArea} disabled={!city || areaOptions.length === 0} placeholder={!city ? "Select a city first" : areaOptions.length === 0 ? "No areas for this city" : "Select an area…"} options={areaOptions.map((a) => ({ value: a, label: a }))} />
                  <FieldError msg={errors.area} />
                </div>
              </>
            ) : (
              <div>
                <label className="text-sm font-medium">Cities this manager looks after</label>
                <div className="mt-1">
                  <CityChecks options={cityOptions} value={selCities} onChange={setSelCities} />
                </div>
                <FieldError msg={errors.cities} />
              </div>
            )}
            {formError && <p className="text-sm text-red-500">{formError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDialog(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
