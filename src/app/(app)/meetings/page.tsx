import type { Metadata } from "next"
import Link from "next/link"
import { Plus, Search } from "lucide-react"
import { EmptyState, PageHeader } from "@/components/page-header"
import { Pagination } from "@/components/pagination"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { isClosed } from "@/lib/action-item-rules"
import { requireUser } from "@/lib/data/auth"
import { listMeetings, participantNames } from "@/lib/data/meetings"
import { flattenSearchParams, parsePage } from "@/lib/data/search"
import { formatDate, weekdayShort } from "@/lib/dates"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Meeting" }

export default async function MeetingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = flattenSearchParams(await searchParams)
  const page = parsePage(sp.page)
  const mine = sp.mine === "1"
  const user = await requireUser()
  const { rows, total } = await listMeetings({ q: sp.q, page, participantId: mine ? user.id : undefined })
  const filtered = Boolean(sp.q) || mine
  const toggleHref = (on: boolean) => {
    const params = new URLSearchParams()
    if (sp.q) params.set("q", sp.q)
    if (on) params.set("mine", "1")
    const qs = params.toString()
    return qs ? `/meetings?${qs}` : "/meetings"
  }

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Meeting"
        description="Notulensi setiap rapat beserta keputusan dan action item-nya"
        actions={
          <Link href="/meetings/new" className={buttonVariants()}>
            <Plus strokeWidth={1.5} />
            Meeting baru
          </Link>
        }
      />

      <div className="overflow-hidden surface">
        <form className="flex flex-wrap items-center gap-2 border-b px-4 py-3" role="search">
          {mine ? <input type="hidden" name="mine" value="1" /> : null}
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
            <Input name="q" defaultValue={sp.q} placeholder="Cari judul atau isi" aria-label="Cari meeting" className="pl-9" />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Tampilkan">
            {[
              { on: false, label: "Semua" },
              { on: true, label: "Yang saya ikuti" },
            ].map((opt) => (
              <Link
                key={opt.label}
                href={toggleHref(opt.on)}
                aria-current={mine === opt.on ? "true" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-md px-3 text-[13px] transition-colors duration-150",
                  mine === opt.on
                    ? "bg-background font-medium text-foreground shadow-xs"
                    : "text-text-secondary hover:text-foreground",
                )}
              >
                {opt.label}
              </Link>
            ))}
          </div>
          {filtered ? (
            <Link href="/meetings" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              Reset
            </Link>
          ) : null}
        </form>

        {rows.length === 0 ? (
          <EmptyState
            title={filtered ? "Tidak ada meeting yang cocok" : "Belum ada meeting"}
            description={
              mine
                ? "Kamu belum tercatat sebagai peserta meeting mana pun"
                : sp.q
                  ? "Coba kata kunci lain"
                  : "Catat rapat pertama tim, lalu turunkan keputusannya jadi action item"
            }
            action={
              filtered ? undefined : (
                <Link href="/meetings/new" className={buttonVariants()}>
                  Catat meeting
                </Link>
              )
            }
          />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-36 pl-4">Tanggal</TableHead>
                  <TableHead>Judul</TableHead>
                  <TableHead className="hidden md:table-cell">Peserta</TableHead>
                  <TableHead className="hidden md:table-cell">Dicatat oleh</TableHead>
                  <TableHead className="pr-4 text-right">Action item</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => {
                  const open = m.action_items.filter((a) => !isClosed(a.status)).length
                  const names = participantNames(m)
                  const everyone = [...names.internal, ...names.external]
                  return (
                    <TableRow key={m.id} className="group">
                      <TableCell className="pl-4 font-mono text-xs text-text-secondary tabular">
                        <span className="text-muted-foreground">{weekdayShort(m.meeting_date)}</span>{" "}
                        {formatDate(m.meeting_date)}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Link href={`/meetings/${m.id}`} className="font-medium underline-offset-4 group-hover:underline">
                          {m.title}
                        </Link>
                        {m.status === "draft" ? (
                          <span className="ml-2 inline-flex h-5 items-center rounded-full bg-warning/10 px-2 align-middle text-[11px] font-medium text-warning">
                            Draft
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden max-w-64 truncate text-text-secondary md:table-cell">
                        {everyone.length ? everyone.join(", ") : "-"}
                      </TableCell>
                      <TableCell className="hidden text-text-secondary md:table-cell">{m.creator?.full_name ?? "-"}</TableCell>
                      <TableCell className="pr-4 text-right font-mono text-xs tabular">
                        {m.action_items.length === 0 ? (
                          <span className="text-muted-foreground">-</span>
                        ) : (
                          <span>
                            <span className={open ? "text-foreground" : "text-muted-foreground"}>{open} terbuka</span>
                            <span className="text-muted-foreground"> / {m.action_items.length}</span>
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <div className="border-t">
              <Pagination page={page} total={total} basePath="/meetings" params={sp} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
