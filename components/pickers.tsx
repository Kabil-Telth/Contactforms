"use client"

import { GROUPS, GROUP_LABELS, Group, LocationItem } from "@/lib/roles"

export const inputCls = "clay-input w-full text-sm"

export function FieldError({ msg }: { msg?: string }) {
  return msg ? <p className="text-xs text-red-500 mt-1">{msg}</p> : null
}

export function GroupChecks({ value, onChange }: { value: Group[]; onChange: (v: Group[]) => void }) {
  return (
    <div className="flex flex-wrap gap-3">
      {GROUPS.map((g) => (
        <label key={g} className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={value.includes(g)}
            onChange={(e) => onChange(e.target.checked ? [...value, g] : value.filter((x) => x !== g))}
          />
          {GROUP_LABELS[g]}
        </label>
      ))}
    </div>
  )
}

/** Nothing ticked = every city (admin) or all of the manager's cities. */
export function CityChecks({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  if (options.length === 0) {
    return <p className="text-xs text-muted-foreground">No cities yet. Add them under People → Cities & Areas first.</p>
  }
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {options.map((c) => (
        <label key={c} className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={value.includes(c)}
            onChange={(e) => onChange(e.target.checked ? [...value, c] : value.filter((x) => x !== c))}
          />
          {c}
        </label>
      ))}
    </div>
  )
}

export function Chips({ items, empty }: { items: string[]; empty?: string }) {
  if (items.length === 0) return empty ? <span className="text-xs text-muted-foreground">{empty}</span> : null
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((i) => (
        <span key={i} className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
          {i}
        </span>
      ))}
    </div>
  )
}

/** Areas inside the chosen cities (all cities when none chosen). Nothing ticked = whole city. */
export function AreaChecks({
  locations,
  cities,
  value,
  onChange,
}: {
  locations: LocationItem[]
  cities: string[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  const pool = locations
    .filter((l) => cities.length === 0 || cities.includes(l.city))
    .flatMap((l) => l.areas.map((a) => ({ area: a, city: l.city })))
  if (pool.length === 0) return <p className="text-xs text-muted-foreground">No areas on the list for these cities.</p>
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {pool.map(({ area, city }) => (
        <label key={`${city}|${area}`} className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={value.includes(area)}
            onChange={(e) => onChange(e.target.checked ? [...value, area] : value.filter((x) => x !== area))}
          />
          {area}
          <span className="text-xs text-muted-foreground">({city})</span>
        </label>
      ))}
    </div>
  )
}
