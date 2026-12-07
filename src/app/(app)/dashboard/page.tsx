import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { ActionItemTable } from "@/components/action-item-table"
import { DeadlineStrip } from "@/components/deadline-strip"
import { StatusDot } from "@/components/marks"
import { EmptyState, PageHeader } from "@/components/page-header"
import { getDashboardData } from "@/lib/data/action-items"
import { diffDays, formatLongDate } from "@/lib/dates"
import { OPEN_STATUSES, type Status } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Dashboard" }

const DUE_SOON_DAYS = 7

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const { status: rawStatus } = await searchParams
  const statusFilter = OPEN_STATUSES.find((s) => s === rawStatus)
  const { today, counts, upcoming, horizonDays } = await getDashboardData()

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
            {formatLongDate(today)} · <span className="tabular">{counts.open}</span> action item masih terbuka
          </>
        }
      />

      <section aria-label="Ringkasan" className="grid grid-cols-2 overflow-hidden rounded-xl bg-card ring-1 ring-foreground/8 md:grid-cols-5">
        <Stat
          label="Lewat deadline"
          value={counts.overdue}
          href="/action-items?deadline=overdue"
          tone={counts.overdue > 0 ? "negative" : undefined}
          note={counts.overdue > 0 ? "perlu ditindaklanjuti" : "semua sesuai jadwal"}
          className="col-span-2 md:col-span-1"
        />
        <Stat label="In Progress" value={counts.inProgress} href="/action-items?status=In+Progress" dot="In Progress" />
        <Stat label="On Hold" value={counts.onHold} href="/action-items?status=On+Hold" dot="On Hold" />
        <Stat label="Done" value={counts.done} href="/action-items?status=Done" dot="Done" />
        <Stat label="Total meeting" value={counts.meetings} href="/meetings" className="col-span-2 md:col-span-1" />
      </section>

      <section aria-labelledby="strip-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="strip-title" className="text-[15px] font-medium">
            Dua minggu ke depan
          </h2>
          <span className="text-[13px] text-muted-foreground">Action item terbuka menurut deadline</span>
        </div>
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/8">
          <DeadlineStrip items={upcoming} today={today} days={horizonDays} />
        </div>
      </section>

      <section aria-labelledby="attention-title" className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="attention-title" className="text-[15px] font-medium">
            Overdue dan jatuh tempo 7 hari
          </h2>
          <StatusChips active={statusFilter} />
        </div>
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/8">
          {attention.length ? (
            <>
              <ActionItemTable items={attention.slice(0, 20)} today={today} hide={["priority"]} />
              <div className="border-t px-4 py-3">
                <Link
                  href="/action-items?status=open"
                  className="inline-flex items-center gap-1.5 text-[13px] text-text-secondary transition-colors hover:text-foreground"
                >
                  Semua action item terbuka
                  <ArrowRight className="size-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </>
          ) : (
            <EmptyState
              title={statusFilter ? `Tidak ada item ${statusFilter} yang mendesak` : "Tidak ada yang mendesak"}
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
  return (
    <Link
      href={href}
      className={cn(
        "flex flex-col gap-3 border-b border-r px-5 py-4 transition-colors duration-150 last:border-r-0 hover:bg-foreground/[0.02] md:border-b-0",
        className,
      )}
    >
      <span className="flex items-center gap-2 text-[13px] text-text-secondary">
        {dot ? <StatusDot status={dot} /> : null}
        {label}
      </span>
      <span className={cn("text-[32px] leading-none font-medium tabular", tone === "negative" && "text-negative")}>
        {value}
      </span>
      {note ? <span className="text-xs text-muted-foreground">{note}</span> : null}
    </Link>
  )
}

function StatusChips({ active }: { active?: Status }) {
  const chips: { label: string; value?: Status }[] = [
    { label: "Semua" },
    ...OPEN_STATUSES.map((s) => ({ label: s, value: s })),
  ]
  return (
    <div role="group" aria-label="Filter status" className="flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1">
      {chips.map((chip) => {
        const selected = chip.value === active
        return (
          <Link
            key={chip.label}
            href={chip.value ? `/dashboard?status=${encodeURIComponent(chip.value)}` : "/dashboard"}
            scroll={false}
            aria-pressed={selected}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] transition-colors duration-150",
              selected
                ? "bg-card font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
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
