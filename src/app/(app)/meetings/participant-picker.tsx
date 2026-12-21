"use client"

import { useState } from "react"
import { Check } from "lucide-react"
import type { PersonRef } from "@/lib/types"
import { cn } from "@/lib/utils"

type Props = {
  name: string
  people: PersonRef[]
  defaultSelected: string[]
  invalid?: boolean
}

/**
 * Pilih peserta internal dari user aktif. Nilainya dikirim sebagai satu field
 * berisi id dipisah koma, supaya formToObject tetap cukup membaca satu nilai per key.
 */
export function ParticipantPicker({ name, people, defaultSelected, invalid }: Props) {
  const [selected, setSelected] = useState<string[]>(() =>
    defaultSelected.filter((id) => people.some((p) => p.id === id)),
  )

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  if (people.length === 0) {
    return <p className="text-sm text-muted-foreground">Belum ada user aktif</p>
  }

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={selected.join(",")} />
      <div
        role="group"
        aria-label="Peserta internal"
        className={cn("flex flex-wrap gap-2", invalid && "rounded-lg ring-2 ring-negative/40 ring-offset-2")}
      >
        {people.map((p) => {
          const on = selected.includes(p.id)
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 sm:min-h-9",
                "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                on
                  ? "border-ink/30 bg-ink-soft font-medium text-accent-foreground"
                  : "border-border bg-background text-text-secondary hover:bg-muted hover:text-foreground",
              )}
            >
              {on ? <Check className="size-3.5" strokeWidth={2} aria-hidden /> : null}
              {p.full_name}
            </button>
          )
        })}
      </div>
      <p className="font-mono text-xs text-muted-foreground tabular">{selected.length} dipilih</p>
    </div>
  )
}
