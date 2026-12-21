import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { ActionItemTable } from "@/components/action-item-table"
import { DeadlineStrip } from "@/components/deadline-strip"
import { StatusDot } from "@/components/marks"
import { EmptyState, PageHeader } from "@/components/page-header"
import { getDashboardData } from "@/lib/data/action-items"
import { requireUser } from "@/lib/data/auth"
import { getOnTimeRate, getPicWorkload, type OnTimeRate, type PicLoad } from "@/lib/data/metrics"
import { diffDays, formatLongDate } from "@/lib/dates"
import { OPEN_STATUSES, type Status } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Dashboard" }

const DUE_SOON_DAYS = 7

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; scope?: string }>
}) {
  const { status: rawStatus, scope: rawScope } = await searchParams
  const statusFilter = OPEN_STATUSES.find((s) => s === rawStatus)
  const mine = rawScope === "mine"
  const user = await requireUser()
  const { today, counts, upcoming, horizonDays } = await getDashboardData(mine ? { picId: user.id } : {})
  const [workload, onTime] = await Promise.all([
    mine ? Promise.resolve([] as PicLoad[]) : getPicWorkload(today),
    getOnTimeRate(today, mine ? user.id : undefined),
  ])
  // Tautan ke daftar action item ikut membawa filter PIC saat mode "Milik saya".
  const listHref = (query: string) => `/action-items?${query}${mine ? `&pic=${user.id}` : ""}`

  const attention = upcoming.filter(
    (i) =>
      i.deadline &&
      diffDays(today, i.deadline) < DUE_SOON_DAYS &&
      (!statusFilter || i.status === statusFilter),
  )

  return (
    <div className="rise-in flex flex-col gap-8">
      <PageHeader
        title="Dashboard"
        description={
          <>
            {formatLongDate(today)} · <span className="tabular">{counts.open}</span> action item
            {mine ? " milikmu" : ""} masih terbuka
          </>
        }
        actions={<ScopeToggle mine={mine} status={statusFilter} />}
      />

      <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat
          label="Lewat deadline"
          value={counts.overdue}
          href={listHref("deadline=overdue")}
          tone={counts.overdue > 0 ? "negative" : undefined}
          note={counts.overdue > 0 ? "perlu ditindaklanjuti" : "semua sesuai jadwal"}
          className="col-span-2 md:col-span-1"
        />
        <Stat label="In Progress" value={counts.inProgress} href={listHref("status=In+Progress")} dot="In Progress" />
        <Stat label="On Hold" value={counts.onHold} href={listHref("status=On+Hold")} dot="On Hold" />
        <Stat label="Done" value={counts.done} href={listHref("status=Done")} dot="Done" />
        <Stat label="Total meeting" value={counts.meetings} href="/meetings" className="col-span-2 md:col-span-1" />
      </section>

      <section aria-labelledby="metrics-title" className="flex flex-col gap-3">
        <h2 id="metrics-title" className="text-base font-semibold">
          {mine ? "Ketepatan waktumu" : "Beban PIC dan ketepatan waktu"}
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          <OnTimeCard rate={onTime} className={mine ? "md:col-span-3" : undefined} />
          {mine ? null : <WorkloadList rows={workload} />}
        </div>
      </section>

      <section aria-labelledby="strip-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="strip-title" className="text-base font-semibold">
            Dua minggu ke depan
          </h2>
          <span className="text-[13px] text-muted-foreground">Action item terbuka menurut deadline</span>
        </div>
        <div className="overflow-hidden surface">
          <DeadlineStrip items={upcoming} today={today} days={horizonDays} />
        </div>
      </section>

      <section aria-labelledby="attention-title" className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="attention-title" className="text-base font-semibold">
            Overdue dan jatuh tempo 7 hari
          </h2>
          <StatusChips active={statusFilter} mine={mine} />
        </div>
        <div className="overflow-hidden surface">
          {attention.length ? (
            <>
              <ActionItemTable items={attention.slice(0, 20)} today={today} hide={["priority"]} />
              <div className="border-t px-4 py-3">
                <Link
                  href={listHref("status=open")}
                  className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary transition-colors hover:text-foreground"
                >
                  Semua action item terbuka
                  <ArrowRight className="size-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </>
          ) : (
            <EmptyState
              title={
                statusFilter
                  ? `Tidak ada item ${statusFilter} yang mendesak`
                  : mine
                    ? "Tidak ada tugasmu yang mendesak"
                    : "Tidak ada yang mendesak"
              }
              description="Belum ada action item yang lewat deadline atau jatuh tempo dalam 7 hari"
            />
          )}
        </div>
      </section>
    </div>
  )
}

function Stat({
  label,
  value,
  href,
  tone,
  dot,
  note,
  className,
}: {
  label: string
  value: number
  href: string
  tone?: "negative"
  dot?: Status
  note?: string
  className?: string
}) {
  const alert = tone === "negative"
  return (
    <Link
      href={href}
      className={cn(
        "surface flex flex-col gap-3 px-5 py-4 transition-[box-shadow,transform] duration-200 ease-out-soft hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_var(--border),var(--shadow-lift)] motion-reduce:hover:translate-y-0",
        alert && "bg-negative/[0.04] shadow-[0_0_0_1px_rgb(185_28_28/0.16),var(--shadow-card)]",
        className,
      )}
    >
      <span className={cn("flex items-center gap-2 text-[13px] font-medium", alert ? "text-negative" : "text-text-secondary")}>
        {dot ? <StatusDot status={dot} /> : null}
        {label}
      </span>
      <span className={cn("text-[32px] leading-none font-semibold tracking-[-0.02em] tabular", alert && "text-negative")}>
        {value}
      </span>
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </Link>
  )
}

function OnTimeCard({ rate, className }: { rate: OnTimeRate | null; className?: string }) {
  return (
    <div className={cn("surface flex flex-col gap-3 px-5 py-4", className)}>
      <span className="text-[13px] font-medium text-text-secondary">On-Time Rate</span>
      {rate && rate.rate !== null ? (
        <>
          <span className="text-[32px] leading-none font-semibold tracking-[-0.02em] tabular">{rate.rate}%</span>
          <span className="text-xs text-muted-foreground tabular">
            {rate.onTime} dari {rate.total} item Done selesai sebelum deadline, {rate.days} hari terakhir
          </span>
        </>
      ) : (
        <span className="text-[13px] text-muted-foreground">
          {rate ? "Belum ada item Done dengan deadline dalam 90 hari terakhir" : "Belum tersedia"}
        </span>
      )}
    </div>
  )
}

const WORKLOAD_ROWS = 8

function WorkloadList({ rows }: { rows: PicLoad[] }) {
  const shown = rows.slice(0, WORKLOAD_ROWS)
  const max = Math.max(1, ...shown.map((r) => r.open))
  return (
    <div className="surface flex flex-col gap-3 px-5 py-4 md:col-span-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-text-secondary">Beban PIC</span>
        <span className="text-xs text-muted-foreground">terbuka · lewat deadline</span>
      </div>
      {shown.length ? (
        <ul className="flex flex-col gap-2.5">
          {shown.map((r) => (
            <li key={r.picId ?? "none"} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
              <Link
                href={r.picId ? `/action-items?pic=${r.picId}&status=open` : "/action-items?status=open"}
                className="truncate text-[13px] underline-offset-4 hover:underline"
              >
                {r.name}
              </Link>
              <span className="font-mono text-xs tabular">
                {r.open}
                <span className={r.overdue ? "text-negative" : "text-muted-foreground"}> · {r.overdue}</span>
              </span>
              <span aria-hidden className="col-span-2 h-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-ink" style={{ width: `${(r.open / max) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-[13px] text-muted-foreground">Tidak ada action item terbuka</span>
      )}
    </div>
  )
}

function dashboardHref(params: { status?: Status; mine: boolean }) {
  const q = new URLSearchParams()
  if (params.mine) q.set("scope", "mine")
  if (params.status) q.set("status", params.status)
  const qs = q.toString()
  return qs ? `/dashboard?${qs}` : "/dashboard"
}

/** Semua / Milik saya: mengubah metrik, strip deadline dan daftar mendesak. */
function ScopeToggle({ mine, status }: { mine: boolean; status?: Status }) {
  const options = [
    { label: "Semua", value: false },
    { label: "Milik saya", value: true },
  ]
  return (
    <div role="group" aria-label="Cakupan dashboard" className="inline-flex items-center gap-1 rounded-full bg-muted p-1">
      {options.map((o) => {
        const selected = o.value === mine
        return (
          <Link
            key={o.label}
            href={dashboardHref({ status, mine: o.value })}
            scroll={false}
            aria-pressed={selected}
            className={cn(
              "inline-flex h-9 items-center rounded-full px-4 text-[13px] transition-colors duration-150 sm:h-8",
              selected
                ? "bg-card font-medium text-foreground shadow-[var(--shadow-card)]"
                : "text-text-secondary hover:text-foreground",
            )}
          >
            {o.label}
          </Link>
        )
      })}
    </div>
  )
}

function StatusChips({ active, mine }: { active?: Status; mine: boolean }) {
  const chips: { label: string; value?: Status }[] = [
    { label: "Semua" },
    ...OPEN_STATUSES.map((s) => ({ label: s, value: s })),
  ]
  return (
    <div role="group" aria-label="Filter status" className="flex flex-wrap items-center gap-1 rounded-full bg-muted p-1">
      {chips.map((chip) => {
        const selected = chip.value === active
        return (
          <Link
            key={chip.label}
            href={dashboardHref({ status: chip.value, mine })}
            scroll={false}
            aria-pressed={selected}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors duration-150",
              selected
                ? "bg-card font-medium text-foreground shadow-[var(--shadow-card)]"
                : "text-text-secondary hover:text-foreground",
            )}
          >
            {chip.value ? <StatusDot status={chip.value} /> : null}
            {chip.label}
          </Link>
        )
      })}
    </div>
  )
}
