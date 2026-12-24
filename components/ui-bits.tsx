import { cn } from "@/lib/utils"

const TILES = ["tile-lilac", "tile-mint", "tile-peach", "tile-sky", "tile-sand", "tile-rose"]

/** Same text always gets the same pastel colour. */
export function tileFor(key: string): string {
  let h = 0
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TILES[h % TILES.length]
}

/** Small summary box with a pastel background. */
export function StatTile({
  label,
  value,
  tone,
  icon,
}: {
  label: string
  value: number | string
  tone: string
  icon?: React.ReactNode
}) {
  return (
    <div className={cn("rounded-2xl px-4 py-3 flex items-center gap-3", tone)}>
      {icon && <div className="h-9 w-9 rounded-xl bg-white/70 flex items-center justify-center shrink-0">{icon}</div>}
      <div className="min-w-0">
        <div className="text-2xl font-semibold leading-none tabular-nums">{value}</div>
        <div className="text-xs mt-1 opacity-80 truncate">{label}</div>
      </div>
    </div>
  )
}

const DOT: Record<string, string> = {
  green: "text-emerald-600 [&>i]:bg-emerald-500",
  amber: "text-amber-600 [&>i]:bg-amber-500",
  red: "text-red-500 [&>i]:bg-red-500",
  gray: "text-slate-500 [&>i]:bg-slate-400",
  violet: "text-violet-600 [&>i]:bg-violet-500",
}

/** Coloured text with a dot, like the status column in the reference table. */
export function StatusText({ tone, children }: { tone: keyof typeof DOT; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", DOT[tone])}>
      <i className="h-1.5 w-1.5 rounded-full inline-block" />
      {children}
    </span>
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full text-xs font-semibold text-white h-8 w-8 shrink-0",
        "bg-gradient-to-br from-violet-500 to-fuchsia-400",
        className
      )}
    >
      {initials || "?"}
    </span>
  )
}
