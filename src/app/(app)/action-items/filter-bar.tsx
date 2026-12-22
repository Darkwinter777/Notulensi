"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState, useTransition, type FormEvent } from "react"
import { Loader2, Search, SlidersHorizontal } from "lucide-react"
import { FormSelect, type Option } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { DEADLINE_FILTERS } from "@/lib/filters"
import { STATUSES, type PersonRef } from "@/lib/types"

const ALL = "all"
const FILTER_KEYS = ["status", "pic", "proker", "deadline", "q"] as const
const SELECT_KEYS = ["status", "pic", "proker", "deadline"] as const

export function FilterBar({
  people,
  prokers,
}: {
  people: PersonRef[]
  prokers: { id: string; name: string }[]
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [sheetOpen, setSheetOpen] = useState(false)

  function apply(key: string, value: string) {
    const next = new URLSearchParams(params.toString())
    if (!value || value === ALL) next.delete(key)
    else next.set(key, value)
    next.delete("page")
    const qs = next.toString()
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))
  }

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    apply("q", String(new FormData(e.currentTarget).get("q") ?? "").trim())
  }

  const active = FILTER_KEYS.some((k) => params.get(k))
  const selectCount = SELECT_KEYS.filter((k) => params.get(k)).length
  const reset = () => startTransition(() => router.replace(pathname, { scroll: false }))

  const statusOptions: Option[] = [
    { value: ALL, label: "Semua status" },
    { value: "open", label: "Belum selesai" },
    ...STATUSES.map((s) => ({ value: s, label: s })),
  ]
  const picOptions: Option[] = [
    { value: ALL, label: "Semua PIC" },
    { value: "none", label: "Tanpa PIC" },
    ...people.map((p) => ({ value: p.id, label: p.full_name })),
  ]
  const prokerOptions: Option[] = [
    { value: ALL, label: "Semua proker" },
    ...prokers.map((p) => ({ value: p.id, label: p.name })),
  ]
  const deadlineOptions: Option[] = [
    { value: ALL, label: "Semua deadline" },
    ...Object.entries(DEADLINE_FILTERS).map(([value, label]) => ({ value, label })),
  ]

  const selects = (layout: "inline" | "sheet") => {
    const w = (cls: string) => (layout === "inline" ? cls : "w-full")
    return (
      <>
        <FormSelect
          aria-label="Filter status"
          options={statusOptions}
          value={params.get("status") ?? ALL}
          onValueChange={(v) => apply("status", v)}
          className={w("xl:w-40")}
        />
        <FormSelect
          aria-label="Filter PIC"
          options={picOptions}
          value={params.get("pic") ?? ALL}
          onValueChange={(v) => apply("pic", v)}
          className={w("xl:w-40")}
        />
        <FormSelect
          aria-label="Filter proker"
          options={prokerOptions}
          value={params.get("proker") ?? ALL}
          onValueChange={(v) => apply("proker", v)}
          className={w("xl:w-36")}
        />
        <FormSelect
          aria-label="Filter deadline"
          options={deadlineOptions}
          value={params.get("deadline") ?? ALL}
          onValueChange={(v) => apply("deadline", v)}
          className={w("xl:w-40")}
        />
      </>
    )
  }

  return (
    <div className="flex flex-col gap-2 border-b px-4 py-3 xl:flex-row xl:items-center">
      <div className="flex items-center gap-2 xl:contents">
        <form onSubmit={onSearch} role="search" className="relative w-full min-w-0 xl:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.5}
          />
          <Input
            key={params.get("q") ?? ""}
            name="q"
            type="search"
            defaultValue={params.get("q") ?? ""}
            placeholder="Cari judul atau deskripsi"
            aria-label="Cari action item"
            className="h-11 pl-9 md:h-9"
          />
        </form>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger
            render={
              <Button
                variant="outline"
                className="relative h-11 shrink-0 md:hidden"
                aria-label={selectCount ? `Filter, ${selectCount} aktif` : "Filter"}
              />
            }
          >
            <SlidersHorizontal strokeWidth={1.5} />
            Filter
            {selectCount ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink-strong px-1.5 text-[11px] font-semibold text-white tabular">
                {selectCount}
              </span>
            ) : null}
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-0 rounded-t-2xl pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <div className="flex flex-col gap-1 px-4 pt-4">
              <SheetTitle>Filter action item</SheetTitle>
              <SheetDescription>Pilihan langsung diterapkan ke daftar</SheetDescription>
            </div>
            <div className="flex flex-col gap-3 px-4 py-4 [&_[data-slot=select-trigger]]:h-11">{selects("sheet")}</div>
            <div className="flex gap-2 px-4">
              <Button variant="outline" className="h-11 flex-1" disabled={!active} onClick={reset}>
                Reset
              </Button>
              <Button className="h-11 flex-1" onClick={() => setSheetOpen(false)}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Lihat hasil
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
      <div className="hidden grid-cols-4 gap-2 md:grid xl:flex xl:shrink-0 xl:grow xl:items-center">{selects("inline")}</div>
      <div className="hidden h-9 items-center gap-2 empty:hidden md:flex">
        {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" strokeWidth={1.5} /> : null}
        {active ? (
          <Button variant="ghost" size="sm" onClick={reset}>
            Reset
          </Button>
        ) : null}
      </div>
    </div>
  )
}
