import { APP_TIMEZONE } from "@/lib/env"

const DAY_MS = 86_400_000

/** Tanggal hari ini (YYYY-MM-DD) di zona waktu aplikasi. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

/** Tanggal (YYYY-MM-DD) dari sebuah timestamp, dilihat di zona waktu aplikasi. */
export function dateInAppZone(ts: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof ts === "string" ? new Date(ts) : ts)
}

function toUTC(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}

export function addDays(iso: string, days: number): string {
  return new Date(toUTC(iso) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Selisih hari kalender: positif bila `to` setelah `from`. */
export function diffDays(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / DAY_MS)
}

export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

export function endOfMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

const longDateFmt = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: APP_TIMEZONE,
})

/** "7 Des 2026" untuk kolom date (tanpa jam). */
export function formatDate(iso: string | null): string {
  if (!iso) return "-"
  return dateFmt.format(new Date(toUTC(iso)))
}

/** "Senin, 7 Desember 2026". */
export function formatLongDate(iso: string): string {
  return longDateFmt.format(new Date(toUTC(iso)))
}

/** "7 Des 2026 14.05" untuk timestamptz. */
export function formatDateTime(ts: string): string {
  return dateTimeFmt.format(new Date(ts))
}

const weekdayFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" })

export function weekdayShort(iso: string): string {
  return weekdayFmt.format(new Date(toUTC(iso)))
}

export function dayOfMonth(iso: string): number {
  return Number(iso.slice(8, 10))
}
