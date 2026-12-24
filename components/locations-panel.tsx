"use client"

import { useCallback, useEffect, useState } from "react"
import { Plus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { inputCls } from "@/components/pickers"
import { api, jsonInit } from "@/lib/client"
import { LocationItem } from "@/lib/roles"

// Admin only: the master list of cities and the areas inside each city.
export function LocationsPanel() {
  const [items, setItems] = useState<LocationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [newCity, setNewCity] = useState("")
  const [newAreas, setNewAreas] = useState("")
  const [addArea, setAddArea] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState("")

  const load = useCallback(async () => {
    const r = await api("/api/locations")
    if (!r.ok) setError("Failed to load cities")
    else {
      setItems(r.data)
      setError("")
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const createCity = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg("")
    const r = await api("/api/locations", jsonInit("POST", { city: newCity, areas: newAreas }))
    if (!r.ok) return setMsg(r.data.error || "Failed")
    setNewCity("")
    setNewAreas("")
    load()
  }

  const patch = async (id: string, body: Record<string, string>) => {
    setMsg("")
    const r = await api(`/api/locations/${id}`, jsonInit("PATCH", body))
    if (!r.ok) return setMsg(r.data.error || "Failed")
    setItems((prev) => prev.map((l) => (l._id === id ? r.data : l)))
  }

  const addAreas = async (l: LocationItem) => {
    const v = (addArea[l._id] || "").trim()
    if (!v) return
    await patch(l._id, { addAreas: v })
    setAddArea((p) => ({ ...p, [l._id]: "" }))
  }

  const removeCity = async (l: LocationItem) => {
    if (!confirm(`Remove ${l.city} and its areas from the list?`)) return
    const r = await api(`/api/locations/${l._id}`, { method: "DELETE" })
    if (!r.ok) return setMsg(r.data.error || "Failed")
    setItems((prev) => prev.filter((x) => x._id !== l._id))
  }

  return (
    <div className="space-y-4">
      <form onSubmit={createCity} className="clay rounded-2xl p-3 flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">City</label>
          <input className={`${inputCls} w-48`} value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="Chennai" required />
        </div>
        <div className="space-y-1 flex-1 min-w-56">
          <label className="text-xs text-muted-foreground">Areas (comma separated, optional)</label>
          <input className={inputCls} value={newAreas} onChange={(e) => setNewAreas(e.target.value)} placeholder="T Nagar, Anna Nagar, Velachery" />
        </div>
        <Button type="submit"><Plus className="h-4 w-4 mr-1" /> Add city</Button>
      </form>
      {msg && <p className="text-sm text-red-500">{msg}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No cities yet. Add the cities you serve first, then create managers and users.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((l) => (
            <div key={l._id} className="clay rounded-2xl p-3 space-y-2">
              <div className="flex items-center">
                <h3 className="font-medium text-sm flex-1">{l.city}</h3>
                <Button variant="ghost" size="icon" className="h-7 w-7" title="Remove city" onClick={() => removeCity(l)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {l.areas.length === 0 && <span className="text-xs text-muted-foreground">No areas yet</span>}
                {l.areas.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-muted">
                    {a}
                    <button title="Remove area" onClick={() => patch(l._id, { removeAreas: a })}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  className={inputCls}
                  placeholder="Add areas, comma separated"
                  value={addArea[l._id] || ""}
                  onChange={(e) => setAddArea((p) => ({ ...p, [l._id]: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addAreas(l))}
                />
                <Button type="button" variant="outline" onClick={() => addAreas(l)}>Add</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
