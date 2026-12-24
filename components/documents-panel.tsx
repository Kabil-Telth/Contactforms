"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Download, ExternalLink, Eye, Pencil, Plus, Search, Trash2, FileText, CheckCircle2, FilePen, Tags } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FancySelect } from "@/components/fancy-select"
import { StatTile, StatusText, tileFor } from "@/components/ui-bits"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { AreaChecks, Chips, CityChecks, FieldError, GroupChecks, inputCls } from "@/components/pickers"
import { api, jsonInit, fmtDate, fmtSize } from "@/lib/client"
import { DEFAULT_CATEGORIES, DocItem, GROUP_LABELS, Group, LocationItem, Me } from "@/lib/roles"

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"

export function DocumentsPanel({ me }: { me: Me }) {
  const isAdmin = me.role === "admin"

  const [docs, setDocs] = useState<DocItem[]>([])
  const [locations, setLocations] = useState<LocationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [q, setQ] = useState("")
  const [category, setCategory] = useState("")

  const [dialog, setDialog] = useState<null | { mode: "create" } | { mode: "edit"; doc: DocItem }>(null)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [cat, setCat] = useState("")
  const [addingCat, setAddingCat] = useState(false)
  const [tags, setTags] = useState("")
  const [type, setType] = useState<"file" | "link">("file")
  const [url, setUrl] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [selCities, setSelCities] = useState<string[]>([])
  const [selAreas, setSelAreas] = useState<string[]>([])
  const [published, setPublished] = useState(true)
  const [notify, setNotify] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")

  const load = useCallback(async () => {
    const qs = new URLSearchParams()
    if (q.trim()) qs.set("q", q.trim())
    if (category) qs.set("category", category)
    const [r, c] = await Promise.all([api(`/api/documents?${qs}`), api("/api/locations")])
    if (!r.ok) setError("Failed to load documents")
    else {
      setDocs(r.data)
      setError("")
    }
    if (c.ok) setLocations(c.data)
    setLoading(false)
  }, [q, category])

  useEffect(() => {
    const t = setTimeout(load, 250) // small delay while typing in the search box
    return () => clearTimeout(t)
  }, [load])

  const categories = useMemo(() => [...new Set([...DEFAULT_CATEGORIES, ...docs.map((d) => d.category)])].sort(), [docs])

  const reset = () => {
    setTitle("")
    setDescription("")
    setCat("")
    setAddingCat(false)
    setTags("")
    setType("file")
    setUrl("")
    setFile(null)
    setGroups([])
    setSelCities([])
    setSelAreas([])
    setPublished(true)
    setNotify(true)
    setErrors({})
    setFormError("")
  }

  const openCreate = () => {
    reset()
    setDialog({ mode: "create" })
  }

  const openEdit = (d: DocItem) => {
    reset()
    setTitle(d.title)
    setDescription(d.description)
    setCat(d.category)
    setTags(d.tags.join(", "))
    setType(d.type)
    setUrl(d.url ?? "")
    setGroups(d.groups)
    setSelCities(d.cities)
    setSelAreas(d.areas)
    setPublished(d.published)
    setDialog({ mode: "edit", doc: d })
  }

  // a typed category that already exists (any letter case) reuses the existing spelling
  const finalCategory = () => {
    const typed = cat.trim()
    return categories.find((c) => c.toLowerCase() === typed.toLowerCase()) ?? typed
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dialog) return
    setSaving(true)
    setErrors({})
    setFormError("")
    try {
      let r
      if (dialog.mode === "create") {
        const fd = new FormData()
        fd.set("title", title)
        fd.set("description", description)
        fd.set("category", finalCategory())
        fd.set("tags", tags)
        fd.set("type", type)
        fd.set("cities", selCities.join(","))
        fd.set("areas", selAreas.join(","))
        fd.set("published", String(published))
        fd.set("notify", String(notify))
        if (isAdmin) fd.set("groups", groups.join(","))
        if (type === "link") fd.set("url", url)
        else if (file) fd.set("file", file)
        r = await api("/api/documents", { method: "POST", body: fd })
      } else {
        const body: Record<string, unknown> = { title, description, category: finalCategory(), tags, cities: selCities, areas: selAreas, published }
        if (isAdmin) body.groups = groups
        if (dialog.doc.type === "link") body.url = url
        r = await api(`/api/documents/${dialog.doc._id}`, jsonInit("PATCH", body))
      }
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

  const remove = async (d: DocItem) => {
    if (!confirm(`Delete "${d.title}" for everyone? This cannot be undone.`)) return
    const r = await api(`/api/documents/${d._id}`, { method: "DELETE" })
    if (r.ok) setDocs((prev) => prev.filter((x) => x._id !== d._id))
    else alert(r.data.error || "Failed")
  }

  const togglePublished = async (d: DocItem) => {
    const r = await api(`/api/documents/${d._id}`, jsonInit("PATCH", { published: !d.published }))
    if (r.ok) load()
    else alert(r.data.error || "Failed")
  }

  const statusToggle = (d: DocItem) => (
    <button
      disabled={!d.canEdit}
      onClick={() => togglePublished(d)}
      title={d.canEdit ? "Click to toggle" : ""}
      className="disabled:cursor-default"
    >
      {d.published ? <StatusText tone="green">Published</StatusText> : <StatusText tone="gray">Draft</StatusText>}
    </button>
  )

  const renderActions = (d: DocItem) => (
    <>{d.type === "link" ? (
                      <a href={d.url!} target="_blank" rel="noopener noreferrer">
                        <Button variant="ghost" size="icon" className="h-7 w-7" title="Open link">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    ) : (
                      <>
                        <a href={`/api/documents/${d._id}/file?view=1`} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="View">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </a>
                        <a href={`/api/documents/${d._id}/file`}>
                          <Button variant="ghost" size="icon" className="h-7 w-7" title="Download">
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                        </a>
                      </>
                    )}
                    {d.canEdit && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Edit" onClick={() => openEdit(d)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {isAdmin && (
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="Delete" onClick={() => remove(d)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}</>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Documents" value={docs.length} tone="tile-lilac" icon={<FileText className="h-4 w-4" />} />
        <StatTile label="Published" value={docs.filter((d) => d.published).length} tone="tile-mint" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatTile label="Drafts" value={docs.filter((d) => !d.published).length} tone="tile-peach" icon={<FilePen className="h-4 w-4" />} />
        <StatTile label="Categories" value={new Set(docs.map((d) => d.category)).size} tone="tile-sky" icon={<Tags className="h-4 w-4" />} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
          <input
            className={`${inputCls} pl-8 w-56`}
            placeholder="Search title, tag, category…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <FancySelect className="w-52" value={category} onChange={setCategory} placeholder="All categories" options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c, label: c }))]} />
        <div className="flex-1" />
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-1" /> Add document
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : docs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No documents yet.</p>
      ) : (
        <>
        <div className="clay rounded-2xl overflow-x-auto hidden md:block">
          <table className="tbl">
            <thead>
              <tr>
                <th>Document</th>
                <th>Category</th>
                <th>For</th>
                <th>Status</th>
                <th>Added</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d._id} className="border-t align-top">
                  <td className="max-w-xs">
                    <div className="font-semibold">{d.title}</div>
                    {d.description && <div className="text-xs text-muted-foreground line-clamp-2">{d.description}</div>}
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {d.type === "file" ? `${d.fileName} · ${fmtSize(d.size)}` : "Link"}
                    </div>
                    <div className="mt-1">
                      <Chips items={d.tags} />
                    </div>
                  </td>
                  <td>
                    <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-full ${tileFor(d.category)}`}>{d.category}</span>
                  </td>
                  <td>
                    <div className="text-xs">{d.groups.map((g) => GROUP_LABELS[g]).join(", ")}</div>
                    <div className="text-xs text-muted-foreground">
                      {d.cities.length ? d.cities.join(", ") : "All cities"}
                      {d.areas.length ? ` · ${d.areas.join(", ")}` : ""}
                    </div>
                  </td>
                  <td>
                    {statusToggle(d)}
                  </td>
                  <td className="whitespace-nowrap text-xs">
                    {fmtDate(d.createdAt)}
                    <div className="text-muted-foreground">{d.createdByName}</div>
                  </td>
                  <td className="whitespace-nowrap text-right">{renderActions(d)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="md:hidden space-y-3">
          {docs.map((d) => (
            <div key={d._id} className="clay rounded-2xl p-4 space-y-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">{d.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {d.category} · {d.type === "file" ? `${d.fileName} · ${fmtSize(d.size)}` : "Link"}
                  </div>
                </div>
                {statusToggle(d)}
              </div>
              {d.description && <p className="text-sm text-muted-foreground">{d.description}</p>}
              <Chips items={d.tags} />
              <div className="text-xs text-muted-foreground">
                {d.groups.map((g) => GROUP_LABELS[g]).join(", ")} · {d.cities.length ? d.cities.join(", ") : "All cities"}
                {d.areas.length ? ` · ${d.areas.join(", ")}` : ""}
              </div>
              <div className="text-xs text-muted-foreground">{fmtDate(d.createdAt)} · {d.createdByName}</div>
              <div className="flex justify-end -mr-2">{renderActions(d)}</div>
            </div>
          ))}
        </div>
        </>
      )}

      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dialog?.mode === "edit" ? "Edit document" : "Add document"}</DialogTitle>
            <DialogDescription>
              {isAdmin
                ? "Choose which groups and cities can see it."
                : `Visible to ${me.group ? GROUP_LABELS[me.group] : ""} users in the cities you choose.`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="text-sm font-medium">Title</label>
              <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required />
              <FieldError msg={errors.title} />
            </div>
            <div>
              <label className="text-sm font-medium">Description</label>
              <textarea
                className={inputCls}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <FieldError msg={errors.description} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Category</label>
                <FancySelect
                  value={addingCat ? "__new__" : cat}
                  placeholder="Select a category…"
                  onChange={(v) => {
                    if (v === "__new__") {
                      setAddingCat(true)
                      setCat("")
                    } else {
                      setAddingCat(false)
                      setCat(v)
                    }
                  }}
                  options={[
                    ...[...new Set([...categories, ...(cat && !addingCat ? [cat] : [])])].sort().map((c) => ({ value: c, label: c })),
                    { value: "__new__", label: "+ Add new category…" },
                  ]}
                />
                {addingCat && (
                  <div className="flex gap-2 mt-2">
                    <input
                      autoFocus
                      className={inputCls}
                      placeholder="New category name"
                      value={cat}
                      maxLength={50}
                      onChange={(e) => setCat(e.target.value)}
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setAddingCat(false)
                        setCat("")
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
                <FieldError msg={errors.category} />
              </div>
              <div>
                <label className="text-sm font-medium">Tags (comma separated)</label>
                <input
                  className={inputCls}
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="consent, 2026"
                />
              </div>
            </div>

            {dialog?.mode === "create" && (
              <div className="space-y-2">
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-1.5">
                    <input type="radio" checked={type === "file"} onChange={() => setType("file")} /> Upload a file
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" checked={type === "link"} onChange={() => setType("link")} /> Link
                  </label>
                </div>
                {type === "file" ? (
                  <div>
                    <input
                      type="file"
                      accept={ACCEPT}
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="text-sm"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      PDF, images, Word, Excel, PowerPoint or text. Max 4 MB.
                    </p>
                    <FieldError msg={errors.file} />
                  </div>
                ) : (
                  <div>
                    <input
                      className={inputCls}
                      placeholder="https://…"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                    <FieldError msg={errors.url} />
                  </div>
                )}
              </div>
            )}
            {dialog?.mode === "edit" && dialog.doc.type === "link" && (
              <div>
                <label className="text-sm font-medium">Link</label>
                <input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} />
                <FieldError msg={errors.url} />
              </div>
            )}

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
                {isAdmin ? "Leave all unticked for every city." : "Leave all unticked for all of your cities."}
              </p>
              <CityChecks options={locations.map((l) => l.city)} value={selCities} onChange={setSelCities} />
              {!isAdmin && <FieldError msg={errors.groups} />}
            </div>
            <div>
              <label className="text-sm font-medium">Areas (optional)</label>
              <p className="text-xs text-muted-foreground mb-1">Tick areas to narrow it down. None ticked = the whole city.</p>
              <AreaChecks locations={locations} cities={selCities} value={selAreas} onChange={setSelAreas} />
            </div>

            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />{" "}
                Published
              </label>
              {dialog?.mode === "create" && (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Send a "new
                  release" notification
                </label>
              )}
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
