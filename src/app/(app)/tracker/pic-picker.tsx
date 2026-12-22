"use client"

import { useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** Pilih satu atau beberapa PIC. Terkirim di FormData sebagai `pics`, satu nama per baris. */
export function PicPicker({ id, names, defaultValue }: { id: string; names: string[]; defaultValue: string[] }) {
  const [selected, setSelected] = useState(defaultValue)
  const [extra, setExtra] = useState<string[]>([])
  const [draft, setDraft] = useState("")
  const options = [...new Set([...names, ...extra, ...defaultValue])]

  const toggle = (name: string) =>
    setSelected((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]))

  function add() {
    const name = draft.trim()
    if (!name) return
    const existing = options.find((o) => o.toLowerCase() === name.toLowerCase()) ?? name
    if (!options.includes(existing)) setExtra((e) => [...e, existing])
    setSelected((s) => (s.includes(existing) ? s : [...s, existing]))
    setDraft("")
  }

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="pics" value={selected.join("\n")} />
      <div role="group" aria-label="Pilih PIC" className="flex flex-wrap gap-1.5">
        {options.map((name) => {
          const on = selected.includes(name)
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(name)}
              className={cn(
                "min-h-11 rounded-full border px-3 text-[13px] transition-colors duration-150 md:min-h-8",
                on ? "border-ink-strong bg-ink-soft font-medium text-accent-foreground" : "text-text-secondary hover:bg-muted",
              )}
            >
              {name}
            </button>
          )
        })}
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          maxLength={120}
          placeholder="Nama lain"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            e.preventDefault()
            add()
          }}
        />
        <Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}>
          <Plus strokeWidth={1.5} />
          Tambah
        </Button>
      </div>
    </div>
  )
}
