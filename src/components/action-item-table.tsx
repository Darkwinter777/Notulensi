import Link from "next/link"
import { DeadlineTag, PriorityLabel, StatusLabel } from "@/components/marks"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate } from "@/lib/dates"
import type { ActionItemWithRelations } from "@/lib/types"

type Column = "meeting" | "proker" | "priority"

/** Tabel action item yang dipakai di halaman daftar, dashboard dan detail meeting. */
export function ActionItemTable({
  items,
  today,
  hide = [],
}: {
  items: ActionItemWithRelations[]
  today: string
  hide?: Column[]
}) {
  const show = (c: Column) => !hide.includes(c)
  return (
    <>
      <ActionItemCards items={items} today={today} show={show} />
      <div className="hidden md:block">
        <ActionItemRows items={items} today={today} show={show} />
      </div>
    </>
  )
}

type Part = { items: ActionItemWithRelations[]; today: string; show: (c: Column) => boolean }

/** Mobile: satu kartu per item, seluruh kartu bisa diketuk. */
function ActionItemCards({ items, today, show }: Part) {
  return (
    <ul className="divide-y md:hidden">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/action-items/${item.id}`}
            className="flex flex-col gap-2 px-4 py-3.5 transition-colors duration-150 active:bg-muted"
          >
            <span className="flex items-start justify-between gap-3">
              <span className="min-w-0 font-medium leading-snug">{item.title}</span>
              <DeadlineTag deadline={item.deadline} status={item.status} today={today} />
            </span>
            {show("meeting") && item.meeting ? (
              <span className="truncate text-[13px] text-muted-foreground">{item.meeting.title}</span>
            ) : null}
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-text-secondary">
              <StatusLabel status={item.status} />
              {show("priority") ? <PriorityLabel priority={item.priority} /> : null}
              <span className="truncate">{item.pic?.full_name ?? "Tanpa PIC"}</span>
              <span className="ml-auto font-mono text-xs text-muted-foreground tabular">{formatDate(item.deadline)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function ActionItemRows({ items, today, show }: Part) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[38%] min-w-64 pl-4">Action item</TableHead>
          <TableHead>PIC</TableHead>
          <TableHead>Status</TableHead>
          {show("priority") ? <TableHead>Prioritas</TableHead> : null}
          {show("proker") ? <TableHead>Proker</TableHead> : null}
          <TableHead className="pr-4 text-right">Deadline</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id} className="group">
            <TableCell className="pl-4 whitespace-normal">
              <Link
                href={`/action-items/${item.id}`}
                className="font-medium text-foreground underline-offset-4 group-hover:underline"
              >
                {item.title}
              </Link>
              {show("meeting") && item.meeting ? (
                <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                  {item.meeting.title} · {formatDate(item.meeting.meeting_date)}
                </p>
              ) : null}
            </TableCell>
            <TableCell className="text-text-secondary">
              {item.pic?.full_name ?? <span className="text-muted-foreground">Belum ada</span>}
            </TableCell>
            <TableCell>
              <StatusLabel status={item.status} />
            </TableCell>
            {show("priority") ? (
              <TableCell>
                <PriorityLabel priority={item.priority} />
              </TableCell>
            ) : null}
            {show("proker") ? (
              <TableCell className="font-mono text-xs text-text-secondary">{item.proker?.name ?? "-"}</TableCell>
            ) : null}
            <TableCell className="pr-4 text-right">
              <span className="inline-flex items-center gap-3">
                <span className="font-mono text-xs text-muted-foreground tabular">{formatDate(item.deadline)}</span>
                <DeadlineTag deadline={item.deadline} status={item.status} today={today} />
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
