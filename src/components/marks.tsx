import { diffDays } from "@/lib/dates"
import { isClosed } from "@/lib/action-item-rules"
import { PRIORITY_LABEL, type Priority, type Status } from "@/lib/types"
import { cn } from "@/lib/utils"

const STATUS_DOT: Record<Status, string> = {
  "Not Started": "bg-transparent ring-1 ring-inset ring-neutral-400",
  "In Progress": "bg-ink",
  "On Hold": "bg-warning",
  Done: "bg-positive",
  Cancelled: "bg-neutral-300",
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", STATUS_DOT[status], className)} />
}

export function StatusLabel({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm whitespace-nowrap",
        status === "Cancelled" ? "text-muted-foreground line-through decoration-neutral-300" : "text-foreground",
      )}
    >
      <StatusDot status={status} />
      {status}
    </span>
  )
}

const PRIORITY_BARS: Record<Priority, number> = { Low: 1, Medium: 2, High: 3 }

/** Tiga batang kecil seperti indikator sinyal: makin tinggi makin penting. */
export function PriorityLabel({ priority }: { priority: Priority }) {
  const level = PRIORITY_BARS[priority]
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap text-text-secondary">
      <span aria-hidden className="flex h-3 items-end gap-[2px]">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn(
              "w-[3px] rounded-[1px]",
              n === 1 ? "h-1" : n === 2 ? "h-2" : "h-3",
              n <= level ? (priority === "High" ? "bg-foreground" : "bg-neutral-500") : "bg-neutral-200",
            )}
          />
        ))}
      </span>
      {PRIORITY_LABEL[priority]}
    </span>
  )
}

/**
 * Tanda khas aplikasi: hitung mundur deadline gaya "H-3".
 * H-0 = hari ini, H+2 = lewat 2 hari. Item selesai tidak dihitung.
 */
export function DeadlineTag({
  deadline,
  status,
  today,
  className,
}: {
  deadline: string | null
  status: Status
  today: string
  className?: string
}) {
  if (!deadline) return <span className={cn("font-mono text-xs text-muted-foreground", className)}>-</span>

  if (isClosed(status)) {
    return <span className={cn("font-mono text-xs text-muted-foreground tabular", className)}>selesai</span>
  }

  const days = diffDays(today, deadline)
  const label = days === 0 ? "H-0" : days > 0 ? `H-${days}` : `H+${-days}`
  const tone =
    days < 0
      ? "bg-negative/8 text-negative"
      : days <= 2
        ? "bg-warning/10 text-warning"
        : "bg-muted text-text-secondary"

  return (
    <span
      title={days < 0 ? `Lewat ${-days} hari` : days === 0 ? "Hari ini" : `${days} hari lagi`}
      className={cn(
        "inline-flex h-5 min-w-10 items-center justify-center rounded-[5px] px-1.5 font-mono text-xs tabular",
        tone,
        className,
      )}
    >
      {label}
    </span>
  )
}
