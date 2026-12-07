"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTransition, type FormEvent } from "react"
import { Loader2, Search } from "lucide-react"
import { FormSelect, type Option } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DEADLINE_FILTERS } from "@/lib/filters"
import { STATUSES, type PersonRef } from "@/lib/types"

const ALL = "all"
const FILTER_KEYS = ["status", "pic", "proker", "deadline", "q"] as const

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

  return (
    <div className="flex flex-col gap-2 border-b px-4 py-3 lg:flex-row lg:items-center">
      <form onSubmit={onSearch} role="search" className="relative w-full lg:max-w-xs">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1.5}
        />
        <Input
          key={params.get("q") ?? ""}
          name="q"
          defaultValue={params.get("q") ?? ""}
          placeholder="Cari judul atau deskripsi"
          aria-label="Cari action item"
          className="pl-9"
        />
      </form>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-1 lg:items-center">
        <FormSelect
          aria-label="Filter status"
          options={statusOptions}
          value={params.get("status") ?? ALL}
          onValueChange={(v) => apply("status", v)}
          className="lg:w-40"
        />
        <FormSelect
          aria-label="Filter PIC"
          options={picOptions}
          value={params.get("pic") ?? ALL}
          onValueChange={(v) => apply("pic", v)}
          className="lg:w-40"
        />
        <FormSelect
          aria-label="Filter proker"
          options={prokerOptions}
          value={params.get("proker") ?? ALL}
          onValueChange={(v) => apply("proker", v)}
          className="lg:w-36"
        />
        <FormSelect
          aria-label="Filter deadline"
          options={deadlineOptions}
          value={params.get("deadline") ?? ALL}
          onValueChange={(v) => apply("deadline", v)}
          className="lg:w-40"
        />
      </div>
      <div className="flex h-9 items-center gap-2">
        {pending ? <Loader2 className="size-4 animate-spin text-muted-foreground" strokeWidth={1.5} /> : null}
        {active ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => startTransition(() => router.replace(pathname, { scroll: false }))}
          >
            Reset
          </Button>
        ) : null}
      </div>
    </div>
  )
}
