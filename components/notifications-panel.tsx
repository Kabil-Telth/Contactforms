"use client"

import { useCallback, useEffect, useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AreaChecks, CityChecks, FieldError, GroupChecks, inputCls } from "@/components/pickers"
import { api, jsonInit, fmtDate } from "@/lib/client"
import { GROUP_LABELS, Group, LocationItem, Me, NotifItem } from "@/lib/roles"

export function NotificationsPanel({ me }: { me: Me }) {
  const isAdmin = me.role === "admin"
  const [items, setItems] = useState<NotifItem[]>([])
  const [locations, setLocations] = useState<LocationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [dialog, setDialog] = useState<null | { mode: "create" } | { mode: "edit"; item: NotifItem }>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [link, setLink] = useState("")
  const [groups, setGroups] = useState<Group[]>([])
  const [selCities, setSelCities] = useState<string[]>([])
  const [selAreas, setSelAreas] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")

  const load = useCallback(async () => {
    const [r, c] = await Promise.all([api("/api/notifications"), api("/api/locations")])
    if (!r.ok) setError("Failed to load notifications")
    else {
      setItems(r.data.items)
      setError("")
    }
    if (c.ok) setLocations(c.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const open = (item?: NotifItem) => {
    setTitle(item?.title ?? "")
    setBody(item?.body ?? "")
    setLink(item?.link ?? "")
    setGroups(item?.groups ?? [])
    setSelCities(item?.cities ?? [])
    setSelAreas(item?.areas ?? [])
    setErrors({})
    setFormError("")
    setDialog(item ? { mode: "edit", item } : { mode: "create" })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return
    setSaving(true)
    setErrors({})
    setFormError("")
    try {
      const payload: Record<string, unknown> = { title, body, link, cities: selCities, areas: selAreas }
      if (isAdmin) payload.groups = groups
      const r =
        dialog.mode === "create"
          ? await api("/api/notifications", jsonInit("POST", payload))
          : await api(`/api/notifications/${dialog.item._id}`, jsonInit("PATCH", payload))
      if (!r.ok) {
        setErrors(r.data.errors || {})
        setFormError(r.data.errors ? "" : r.data.error || "Failed")
        return
      }
      setDialog(null)
      load()
    } finally {
      setSaving(false)
    }
  }

  const remove = async (n: NotifItem) => {
    if (!confirm(`Delete "${n.title}"?`)) return
    const r = await api(`/api/notifications/${n._id}`, { method: "DELETE" })
    if (r.ok) setItems((prev) => prev.filter((x) => x._id !== n._id))
    else alert(r.data.error || "Failed")
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="text-sm text-muted-foreground flex-1">
          Shown to users on their library page. Uploading a document with "new release" ticked adds one automatically.
        </p>
        <Button onClick={() => open()}>
          <Plus className="h-4 w-4 mr-1" /> New notification
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notifications yet.</p>
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div key={n._id} className="clay rounded-2xl p-4 flex gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{n.title}</div>
                {n.body && <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>}
                {n.link && (
                  <a href={n.link} target="_blank" rel="noopener noreferrer" className="text-xs underline">
                    {n.link}
                  </a>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  {n.groups.map((g) => GROUP_LABELS[g]).join(", ")} · {n.cities.length ? n.cities.join(", ") : "All cities"}{n.areas.length ? ` (${n.areas.join(", ")})` : ""}{" "}
                  · {fmtDate(n.createdAt)} · {n.createdByName}
                </p>
              </div>
              <div className="shrink-0">
                {n.canEdit && !n.documentId && (
                  <Button variant="ghost" size="icon" className="h-7 w-7" title="Edit" onClick={() => open(n)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
                {isAdmin && (
                  <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete" onClick={() => remove(n)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? "Edit notification" : "New notification"}</DialogTitle>
            <DialogDescription>Appears in the notification list of the people you choose.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="text-sm font-medium">Title</label>
              <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required />
              <FieldError msg={errors.title} />
            </div>
            <div>
              <label className="text-sm font-medium">Message</label>
              <textarea className={inputCls} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
              <FieldError msg={errors.body} />
            </div>
            <div>
              <label className="text-sm font-medium">Link (optional)</label>
              <input
                className={inputCls}
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://…"
              />
              <FieldError msg={errors.link} />
            </div>
            {isAdmin && (
              <div>
                <label className="text-sm font-medium">Groups</label>
                <GroupChecks value={groups} onChange={setGroups} />
                <FieldError msg={errors.groups} />
              </div>
            )}
            <div>
              <label className="text-sm font-medium">Cities</label>
              <p className="text-xs text-muted-foreground mb-1">
                Leave all unticked for {isAdmin ? "every city" : "all of your cities"}.
              </p>
              <CityChecks options={locations.map((l) => l.city)} value={selCities} onChange={setSelCities} />
              {!isAdmin && <FieldError msg={errors.groups} />}
            </div>
            <div>
              <label className="text-sm font-medium">Areas (optional)</label>
              <p className="text-xs text-muted-foreground mb-1">None ticked = the whole city.</p>
              <AreaChecks locations={locations} cities={selCities} value={selAreas} onChange={setSelAreas} />
            </div>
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
