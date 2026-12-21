"use client"

import { useCallback, useEffect, useRef, useState, useTransition, type KeyboardEvent } from "react"
import { useRouter } from "next/navigation"
import { CalendarDays, FolderKanban, Gavel, ListChecks, Loader2, Search } from "lucide-react"
import { searchEverything, type SearchHit, type SearchHitType } from "@/actions/search"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const OPEN_EVENT = "command-palette:open"
const DEBOUNCE_MS = 200

const GROUPS: { type: SearchHitType; label: string; icon: typeof Search }[] = [
  { type: "meeting", label: "Meeting", icon: CalendarDays },
  { type: "decision", label: "Keputusan", icon: Gavel },
  { type: "action_item", label: "Action item", icon: ListChecks },
  { type: "proker", label: "Proker", icon: FolderKanban },
]

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

/** Tombol pembuka palette. Varian icon untuk header mobile, varian bar untuk sidebar. */
export function SearchTrigger({ variant = "bar", className }: { variant?: "bar" | "icon"; className?: string }) {
  if (variant === "icon") {
    return (
      <Button variant="ghost" size="icon" aria-label="Cari" className={cn("size-11", className)} onClick={openCommandPalette}>
        <Search strokeWidth={1.5} />
      </Button>
    )
  }
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      className={cn(
        "flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-[13px] text-muted-foreground ring-1 ring-foreground/8 transition-colors hover:bg-foreground/4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <Search className="size-4" strokeWidth={1.5} />
      <span className="flex-1 text-left">Cari</span>
      <kbd className="rounded border bg-background px-1.5 font-mono text-[11px] leading-5">Ctrl K</kbd>
    </button>
  )
}

/** Dipasang sekali di layout. Buka dengan Ctrl/Cmd+K atau lewat SearchTrigger. */
export function CommandPalette() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener("keydown", onKey)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener(OPEN_EVENT, onOpen)
    }
  }, [])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="top-4 translate-y-0 gap-0 overflow-hidden p-0 sm:top-[15vh] sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Cari</DialogTitle>
        {open ? <PaletteBody onClose={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<SearchHit[]>([])
  const [active, setActive] = useState(0)
  const [pending, startTransition] = useTransition()
  const latest = useRef("")

  useEffect(() => {
    const q = query.trim()
    latest.current = q
    if (q.length < 2) {
      setHits([])
      return
    }
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await searchEverything(q)
        if (latest.current !== q) return
        setHits(result)
        setActive(0)
      })
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query])

  // Urutan tampilan mengikuti GROUPS, jadi indeks keyboard memakai urutan yang sama.
  const ordered = GROUPS.flatMap((g) => hits.filter((h) => h.type === g.type))

  const go = useCallback(
    (hit: SearchHit | undefined) => {
      if (!hit) return
      onClose()
      router.push(hit.href)
    },
    [onClose, router],
  )

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, ordered.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      go(ordered[active])
    }
  }

  const q = query.trim()

  return (
    <div className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-h-[70vh]">
      <div className="flex items-center gap-2 border-b px-4">
        {pending ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
        )}
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Cari meeting, keputusan, action item, proker"
          aria-label="Kata kunci"
          role="combobox"
          aria-expanded={ordered.length > 0}
          aria-controls="palette-results"
          aria-activedescendant={ordered[active] ? `palette-${active}` : undefined}
          maxLength={80}
          className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
        <kbd className="hidden rounded border px-1.5 font-mono text-[11px] leading-5 text-muted-foreground sm:inline">Esc</kbd>
      </div>
      <div id="palette-results" role="listbox" className="overflow-y-auto overscroll-contain p-2">
        {q.length < 2 ? (
          <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">Ketik minimal 2 huruf</p>
        ) : ordered.length === 0 && !pending ? (
          <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">Tidak ada hasil untuk “{q}”</p>
        ) : (
          GROUPS.map((group) => {
            const groupHits = ordered.filter((h) => h.type === group.type)
            if (!groupHits.length) return null
            const Icon = group.icon
            return (
              <div key={group.type} role="group" aria-label={group.label} className="pb-2">
                <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground">{group.label}</p>
                {groupHits.map((hit) => {
                  const i = ordered.indexOf(hit)
                  return (
                    <button
                      key={`${hit.type}-${hit.id}`}
                      id={`palette-${i}`}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      onMouseMove={() => setActive(i)}
                      onClick={() => go(hit)}
                      className={cn(
                        "flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left",
                        i === active ? "bg-foreground/5" : "",
                      )}
                    >
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-[13px] text-foreground">{hit.title}</span>
                        {hit.detail ? (
                          <span className="truncate font-mono text-xs text-muted-foreground tabular">{hit.detail}</span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
