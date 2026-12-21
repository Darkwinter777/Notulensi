import Link from "next/link"
import { addDays, dayOfMonth, diffDays, weekdayShort } from "@/lib/dates"
import { StatusDot } from "@/components/marks"
import { SnapScroller } from "@/components/snap-scroller"
import type { ActionItemWithRelations } from "@/lib/types"
import { cn } from "@/lib/utils"

const MAX_PER_DAY = 4

/**
 * Dua minggu ke depan dalam satu lembar, seperti sheet tracking mingguan.
 * Kolom pertama mengumpulkan semua yang lewat deadline.
 */
export function DeadlineStrip({
  items,
  today,
  days,
}: {
  items: ActionItemWithRelations[]
  today: string
  days: number
}) {
  const overdue = items.filter((i) => i.deadline && diffDays(today, i.deadline) < 0)
  const dates = Array.from({ length: days }, (_, n) => addDays(today, n))
  const byDate = new Map<string, ActionItemWithRelations[]>(dates.map((d) => [d, []]))
  items.forEach((i) => {
    if (i.deadline && byDate.has(i.deadline)) byDate.get(i.deadline)!.push(i)
  })

  return (
    <SnapScroller label="Deadline dua minggu ke depan">
      <div
        className="grid w-max min-w-full"
        style={{ gridTemplateColumns: `132px repeat(${days}, minmax(132px, 1fr))` }}
      >
        <Column
          header={
            <>
              <span className="text-xs text-negative">Lewat</span>
              <span className="font-mono text-[22px] leading-none text-negative tabular">{overdue.length}</span>
            </>
          }
          items={overdue}
          className="bg-negative/[0.03]"
          showDue
          today={today}
        />
        {dates.map((date, n) => {
          const weekend = ["Sab", "Min"].includes(weekdayShort(date))
          const isToday = n === 0
          return (
            <Column
              key={date}
              header={
                <>
                  <span className={cn("text-xs", isToday ? "text-ink" : "text-muted-foreground")}>
                    {isToday ? "Hari ini" : weekdayShort(date)}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[22px] leading-none tabular",
                      isToday ? "text-ink" : weekend ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    {dayOfMonth(date)}
                  </span>
                </>
              }
              items={byDate.get(date) ?? []}
              focus={isToday}
              className={cn(weekend && "bg-foreground/[0.02]", isToday && "bg-ink-soft/60 shadow-[inset_0_3px_0_var(--ink)]")}
              today={today}
            />
          )
        })}
      </div>
    </SnapScroller>
  )
}

function Column({
  header,
  items,
  className,
  showDue,
  today,
  focus,
}: {
  focus?: boolean
  header: React.ReactNode
  items: ActionItemWithRelations[]
  className?: string
  showDue?: boolean
  today: string
}) {
  const visible = items.slice(0, MAX_PER_DAY)
  const hidden = items.length - visible.length
  return (
    <div
      data-snap-focus={focus || undefined}
      className={cn("flex min-h-[208px] snap-start flex-col border-r last:border-r-0", className)}
    >
      <div className="flex h-16 flex-col justify-between border-b px-3 py-2.5">{header}</div>
      <ul className="flex flex-col gap-1 p-1.5">
        {visible.map((item) => (
          <li key={item.id}>
            <Link
              href={`/action-items/${item.id}`}
              title={`${item.title}${item.pic ? ` · ${item.pic.full_name}` : ""}`}
              className="flex flex-col gap-1 rounded-lg bg-card px-2 py-1.5 shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(28_25_23/0.04)] transition-shadow duration-150 hover:shadow-[0_0_0_1px_var(--ink-line),var(--shadow-card)]"
            >
              <span className="line-clamp-2 text-xs leading-4">{item.title}</span>
              <span className="flex items-center gap-1.5 text-[11px] leading-3 text-muted-foreground">
                <StatusDot status={item.status} className="size-1.5" />
                <span className="truncate">{item.pic?.full_name.split(" ")[0] ?? "Tanpa PIC"}</span>
                {showDue && item.deadline ? (
                  <span className="ml-auto font-mono text-negative tabular">H+{-diffDays(today, item.deadline)}</span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
        {hidden > 0 ? (
          <li className="px-2 py-1 font-mono text-[11px] text-muted-foreground">+{hidden} lagi</li>
        ) : null}
      </ul>
    </div>
  )
}
