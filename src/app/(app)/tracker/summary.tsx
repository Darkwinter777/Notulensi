import { formatDate, weekdayShort } from "@/lib/dates"
import {
  dailyActivity,
  loadByCustomer,
  loadByPic,
  STALE_DAYS,
  type FollowUp,
  type LoadRow,
  type TrackerItem,
  type TrackerKpis,
} from "@/lib/tracker"
import { cn } from "@/lib/utils"

export function TrackerKpiGrid({ kpis }: { kpis: TrackerKpis }) {
  const main = [
    { label: "Item open", value: String(kpis.open) },
    { label: "Perlu FU hari ini", value: String(kpis.due), accent: kpis.due > 0 },
    { label: "Sudah FU hari ini", value: String(kpis.done) },
    { label: "Coverage", value: `${kpis.coverage}%`, note: `${kpis.scheduled} terjadwal` },
  ]
  const attention = [
    ["Item Problem yang open", kpis.problem],
    ["Belum pernah di-FU", kpis.neverFu],
    [`FU terakhir lebih dari ${STALE_DAYS} hari`, kpis.staleFu],
    ["Belum diisi di weekly terakhir", kpis.notUpdated],
    ["Status FU On Hold", kpis.onHold],
  ] as const

  return (
    <section aria-label="Ringkasan hari ini" className="overflow-hidden surface">
      <dl className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
        {main.map((k) => (
          <div key={k.label} className="flex flex-col gap-1 bg-card px-4 py-4">
            <dt className="text-[13px] text-text-secondary">{k.label}</dt>
            <dd className="flex items-baseline gap-2">
              <span className={cn("text-[28px] leading-none font-semibold tabular", k.accent && "text-ink")}>{k.value}</span>
              {k.note ? <span className="text-xs text-muted-foreground tabular">{k.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="flex flex-col gap-x-6 gap-y-1.5 border-t px-4 py-3 text-[13px] sm:flex-row sm:flex-wrap">
        {attention.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-2 sm:justify-start">
            <dt className="text-text-secondary">{label}</dt>
            <dd className="font-semibold tabular">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function TrackerSummary({
  items,
  followUps,
  today,
}: {
  items: TrackerItem[]
  followUps: FollowUp[]
  today: string
}) {
  const activity = dailyActivity(followUps, today)
  const max = Math.max(1, ...activity.map((a) => a.count))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <LoadPanel title="Item open per customer" rows={loadByCustomer(items)} />
      <LoadPanel title="Item open per PIC" note="Item dengan dua PIC dihitung untuk keduanya" rows={loadByPic(items)} />
      <section aria-label="Follow up 7 hari terakhir" className="flex flex-col gap-4 px-4 py-4 surface lg:col-span-2">
        <h2 className="text-[15px] font-semibold">Follow up 7 hari terakhir</h2>
        <ol className="grid grid-cols-7 gap-2">
          {activity.map((a) => (
            <li key={a.date} className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground tabular">{a.count}</span>
              <span aria-hidden className="flex h-24 w-full max-w-12 items-end border-b">
                <span
                  className={cn("w-full rounded-t-[4px]", a.date === today ? "bg-ink-strong" : "bg-secondary")}
                  style={{ height: `${(a.count / max) * 100}%` }}
                />
              </span>
              <span title={formatDate(a.date)} className={a.date === today ? "font-medium text-ink" : undefined}>
                {weekdayShort(a.date)} {Number(a.date.slice(8))}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function LoadPanel({ title, note, rows }: { title: string; note?: string; rows: LoadRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.open))
  return (
    <section aria-label={title} className="flex flex-col gap-4 px-4 py-4 surface">
      <header className="flex flex-col gap-1">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full bg-ink-strong" />
            Perlu FU
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full bg-secondary" />
            Open lainnya
          </span>
          {note ? <span>{note}</span> : null}
        </p>
      </header>
      {rows.length === 0 ? <p className="text-sm text-text-secondary">Tidak ada item open</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.name} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{r.name}</span>
              <span className="shrink-0 text-[13px] text-text-secondary tabular">
                {r.open} open, {r.due} perlu FU
              </span>
            </div>
            <div aria-hidden className="flex h-2 gap-0.5">
              {r.due > 0 ? <span className="rounded-full bg-ink-strong" style={{ width: `${(r.due / max) * 100}%` }} /> : null}
              {r.open > r.due ? (
                <span className="rounded-full bg-secondary" style={{ width: `${((r.open - r.due) / max) * 100}%` }} />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

const GUIDE = [
  "Buka tab Follow up. Item yang perlu FU ada paling atas di tiap customer",
  "Klik WA untuk membuka pesan yang sudah terisi, atau salin pesannya dari menu titik tiga",
  "Setelah dibalas, klik Catat FU. Satu catatan sama dengan satu follow up",
  "Isi Next FU bila sudah janjian. Item berstatus Terjadwal sampai tanggal itu tiba",
  "Sebelum weekly, buka Draft weekly lalu salin, atau pakai draft lewat Ubah atau isi weekly",
  "Item keluar dari daftar follow up setelah Tracking diubah menjadi Done atau Cancelled",
]

export function TrackerGuide() {
  return (
    <details className="px-4 py-1 text-sm surface">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">Cara pakai dan aturan</summary>
      <ol className="flex list-decimal flex-col gap-1.5 pb-4 pl-5 leading-relaxed text-text-secondary">
        {GUIDE.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ol>
    </details>
  )
}
