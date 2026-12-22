"use client"

import { useMemo, useState } from "react"
import { Copy, MessageCircle, MoreHorizontal, Pencil, PhoneCall, Search, Trash2, UserRound } from "lucide-react"
import { deleteWeeklyItem } from "@/actions/tracker"
import { ConfirmDelete } from "@/components/confirm-delete"
import { FormSelect } from "@/components/forms"
import { EmptyState } from "@/components/page-header"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { diffDays, formatDate } from "@/lib/dates"
import {
  CATEGORIES,
  compareGroups,
  followUpMessage,
  FU_STATE_LABEL,
  FU_STATES,
  samePics,
  whatsappUrl,
  type FuState,
  type TrackerItem,
} from "@/lib/tracker"
import { cn } from "@/lib/utils"
import { copyText } from "./copy"

const ALL = "all"
const CLOSED = "closed"
const EVERYTHING = "everything"
const NO_PIC = "Tanpa PIC"

type Filters = { state: string; customer: string; pic: string; category: string; q: string }
const NO_FILTERS: Filters = { state: ALL, customer: ALL, pic: ALL, category: ALL, q: "" }

function matches(item: TrackerItem, f: Filters): boolean {
  if (f.state === CLOSED && item.open) return false
  if (f.state !== CLOSED && f.state !== EVERYTHING && !item.open) return false
  if ((FU_STATES as readonly string[]).includes(f.state) && item.fuState !== f.state) return false
  if (f.customer !== ALL && item.customer_group !== f.customer) return false
  if (f.pic !== ALL && !(f.pic === NO_PIC ? item.pics.length === 0 : item.pics.includes(f.pic))) return false
  if (f.category !== ALL && item.category !== f.category) return false
  const q = f.q.trim().toLowerCase()
  if (!q) return true
  const haystack = [item.customer_group, item.name, item.discussion, item.last_update, ...item.pics].join(" ")
  return haystack.toLowerCase().includes(q)
}

type RowActions = {
  onFollowUp: (item: TrackerItem) => void
  onEdit: (item: TrackerItem) => void
  onEditPics: (item: TrackerItem) => void
}

export function ItemList({
  items,
  today,
  isAdmin,
  picNames,
  ...actions
}: RowActions & { items: TrackerItem[]; today: string; isAdmin: boolean; picNames: string[] }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

  const groups = useMemo(() => {
    const byGroup = new Map<string, TrackerItem[]>()
    for (const item of items) {
      if (matches(item, filters)) byGroup.set(item.customer_group, [...(byGroup.get(item.customer_group) ?? []), item])
    }
    return [...byGroup.entries()].sort(([a], [b]) => compareGroups(a, b))
  }, [items, filters])

  const customers = useMemo(() => [...new Set(items.map((i) => i.customer_group))].sort(compareGroups), [items])
  const shown = groups.reduce((n, [, rows]) => n + rows.length, 0)
  const plain = (values: readonly string[]) => values.map((v) => ({ value: v, label: v }))
  const active = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(200px,1fr)_repeat(4,minmax(0,168px))]">
        <div className="relative col-span-2 lg:col-span-1">
          <Search
            aria-hidden
            strokeWidth={1.5}
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Cari item"
            placeholder="Cari"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            className="h-11 pl-9 md:h-9"
          />
        </div>
        <FormSelect
          id="tracker-filter-state"
          aria-label="Filter status FU"
          value={filters.state}
          onValueChange={(state) => set({ state })}
          options={[
            { value: ALL, label: "Semua item open" },
            ...FU_STATES.map((s: FuState) => ({ value: s, label: FU_STATE_LABEL[s] })),
            { value: CLOSED, label: "Selesai atau batal" },
            { value: EVERYTHING, label: "Open dan selesai" },
          ]}
          className="min-w-0 data-[size=default]:h-11 md:data-[size=default]:h-9"
        />
        <FormSelect
          id="tracker-filter-customer"
          aria-label="Filter customer"
          value={filters.customer}
          onValueChange={(customer) => set({ customer })}
          options={[{ value: ALL, label: "Semua customer" }, ...plain(customers)]}
          className="min-w-0 data-[size=default]:h-11 md:data-[size=default]:h-9"
        />
        <FormSelect
          id="tracker-filter-pic"
          aria-label="Filter PIC"
          value={filters.pic}
          onValueChange={(pic) => set({ pic })}
          options={[{ value: ALL, label: "Semua PIC" }, ...plain(picNames), { value: NO_PIC, label: NO_PIC }]}
          className="min-w-0 data-[size=default]:h-11 md:data-[size=default]:h-9"
        />
        <FormSelect
          id="tracker-filter-category"
          aria-label="Filter kategori"
          value={filters.category}
          onValueChange={(category) => set({ category })}
          options={[{ value: ALL, label: "Semua kategori" }, ...plain(CATEGORIES)]}
          className="min-w-0 data-[size=default]:h-11 md:data-[size=default]:h-9"
        />
      </div>

      <div className="flex min-h-8 items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span aria-live="polite" className="tabular">
          {shown} item, {groups.length} customer
        </span>
        {active ? (
          <Button variant="ghost" size="sm" className="h-11 md:h-8" onClick={() => setFilters(NO_FILTERS)}>
            Reset filter
          </Button>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <div className="surface">
          <EmptyState
            title={items.length === 0 ? "Belum ada item weekly" : "Tidak ada yang cocok"}
            description={items.length === 0 ? "Tambahkan item pertama lewat tombol Item baru" : "Longgarkan filter atau coba kata kunci lain"}
          />
        </div>
      ) : (
        groups.map(([group, rows]) => {
          const due = rows.filter((r) => r.fuState === "due").length
          return (
            <section key={group} aria-label={group} className="overflow-hidden surface">
              <header className="flex items-baseline justify-between gap-3 border-b bg-muted/50 px-4 py-2.5">
                <h2 className="min-w-0 text-[15px] font-semibold break-words">{group}</h2>
                <span className="shrink-0 text-xs text-text-secondary tabular">
                  {rows.length} item{due > 0 ? `, ${due} perlu FU` : ""}
                </span>
              </header>
              <ul className="divide-y">
                {rows.map((item) => (
                  <ItemRow key={item.id} item={item} today={today} isAdmin={isAdmin} {...actions} />
                ))}
              </ul>
            </section>
          )
        })
      )}
    </div>
  )
}

const STATE_PILL: Record<FuState, string> = {
  due: "bg-negative/8 text-negative",
  scheduled: "bg-warning/10 text-warning",
  done: "bg-positive-soft/45 text-positive",
}

function lastFuLabel(item: TrackerItem, today: string): string {
  if (!item.lastFu) return "Belum pernah di-FU"
  const days = diffDays(item.lastFu, today)
  const ago = days <= 0 ? "hari ini" : `${days} hari lalu`
  return `FU terakhir ${ago}, ${item.fuCount} kali`
}

function ItemRow({
  item,
  today,
  isAdmin,
  onFollowUp,
  onEdit,
  onEditPics,
}: RowActions & { item: TrackerItem; today: string; isAdmin: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const picsChanged = !samePics(item.pics, item.source_pics)
  const hasMore = Boolean(item.discussion || item.prev_update || (item.last_update?.length ?? 0) > 140)
  const detailsId = `item-details-${item.id}`

  return (
    <li className="flex flex-col gap-3 px-4 py-4 lg:flex-row lg:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-mono tabular">{item.row_no}</span>
          {item.category ? (
            <span className={item.category === "Problem" ? "font-medium text-warning" : undefined}>{item.category}</span>
          ) : null}
          <span>{item.tracking}</span>
          {item.target ? <span>Target {item.target}</span> : null}
        </div>
        <h3 className="text-[15px] leading-snug font-medium break-words">{item.name}</h3>
        {item.last_update ? (
          <p
            className={cn(
              "text-sm leading-relaxed break-words whitespace-pre-line text-text-secondary",
              !expanded && "line-clamp-2",
            )}
          >
            {item.last_update_date ? (
              <span className="mr-1.5 font-mono text-xs text-muted-foreground tabular">{formatDate(item.last_update_date)}</span>
            ) : null}
            {item.last_update}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada update weekly</p>
        )}
        {expanded ? (
          <dl id={detailsId} className="flex flex-col gap-3 text-sm">
            {item.discussion ? <Detail label="Pembahasan" text={item.discussion} /> : null}
            {item.prev_update ? (
              <Detail
                label={`Update sebelumnya${item.prev_update_date ? `, ${formatDate(item.prev_update_date)}` : ""}`}
                text={item.prev_update}
              />
            ) : null}
          </dl>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
          <button
            type="button"
            onClick={() => onEditPics(item)}
            aria-label={`Ubah PIC ${item.name}`}
            className="inline-flex min-h-11 items-center gap-1.5 text-left text-text-secondary hover:text-ink md:min-h-7"
          >
            <UserRound className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
            <span>
              {item.pics.join(", ") || NO_PIC}
              {picsChanged ? (
                <span className="text-muted-foreground">
                  {" "}
                  (diubah, di weekly: {item.source_pics.join(", ") || "kosong"})
                </span>
              ) : null}
            </span>
          </button>
          {hasMore ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={expanded ? detailsId : undefined}
              onClick={() => setExpanded((v) => !v)}
              className="min-h-11 text-ink hover:underline md:min-h-7"
            >
              {expanded ? "Tutup detail" : "Lihat detail"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:w-[300px] lg:shrink-0 lg:items-end">
        {item.fuState ? (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium", STATE_PILL[item.fuState])}>
              {FU_STATE_LABEL[item.fuState]}
              {item.fuState === "scheduled" ? ` ${formatDate(item.nextFu)}` : ""}
            </span>
            <span className="text-xs text-muted-foreground tabular">{lastFuLabel(item, today)}</span>
          </div>
        ) : null}
        <RowButtons item={item} isAdmin={isAdmin} onFollowUp={onFollowUp} onEdit={onEdit} />
      </div>
    </li>
  )
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="leading-relaxed break-words whitespace-pre-line text-text-secondary">{text}</dd>
    </div>
  )
}

function RowButtons({
  item,
  isAdmin,
  onFollowUp,
  onEdit,
}: Pick<RowActions, "onFollowUp" | "onEdit"> & { item: TrackerItem; isAdmin: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {item.open ? (
        <>
          <Button variant="outline" size="sm" className="h-11 flex-1 md:h-8 md:flex-none" onClick={() => onFollowUp(item)}>
            <PhoneCall strokeWidth={1.5} />
            Catat FU
          </Button>
          <a
            href={whatsappUrl(followUpMessage(item))}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Kirim pesan WhatsApp untuk ${item.name}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-11 flex-1 md:h-8 md:flex-none")}
          >
            <MessageCircle strokeWidth={1.5} />
            WA
          </a>
        </>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          id={`item-menu-${item.id}`}
          render={<Button variant="ghost" size="icon-sm" className="size-11 md:size-8" aria-label={`Aksi lain untuk ${item.name}`} />}
        >
          <MoreHorizontal strokeWidth={1.5} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={() => void copyText(followUpMessage(item), "Pesan disalin")}>
            <Copy strokeWidth={1.5} />
            Salin pesan
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={() => onEdit(item)}>
            <Pencil strokeWidth={1.5} />
            Ubah atau isi weekly
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {isAdmin ? (
        <ConfirmDelete
          trigger={
            <Button variant="ghost" size="icon-sm" className="size-11 text-muted-foreground md:size-8" aria-label={`Hapus ${item.name}`}>
              <Trash2 strokeWidth={1.5} />
            </Button>
          }
          title="Hapus item ini?"
          description={`${item.name} beserta seluruh log follow up-nya akan dihapus permanen.`}
          action={deleteWeeklyItem.bind(null, item.id)}
        />
      ) : null}
    </div>
  )
}
