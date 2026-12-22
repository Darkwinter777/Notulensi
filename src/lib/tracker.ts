import { addDays, diffDays, formatDate } from "@/lib/dates"

// Aturan tracker weekly. Dipakai di server (data, ekspor) dan klien, jadi tanpa "server-only".

export const TRACKINGS = ["In Progress", "On Hold", "Pending", "Done", "Cancelled"] as const
export type Tracking = (typeof TRACKINGS)[number]

export const CATEGORIES = ["Problem", "Informasi"] as const
export type Category = (typeof CATEGORIES)[number]

export const FU_CHANNELS = ["WA", "Email", "Call", "Teams", "Meet", "Offline"] as const
export type FuChannel = (typeof FU_CHANNELS)[number]

export const FU_RESULTS = ["On Progress", "Waiting", "On Hold", "Done"] as const
export type FuResult = (typeof FU_RESULTS)[number]

export const FU_STATES = ["due", "scheduled", "done"] as const
export type FuState = (typeof FU_STATES)[number]
export const FU_STATE_LABEL: Record<FuState, string> = {
  due: "Perlu FU",
  scheduled: "Terjadwal",
  done: "Sudah FU hari ini",
}

const WEEK_DAYS = 7
/** Item yang terakhir di-FU lebih lama dari ini dianggap terlalu lama didiamkan. */
export const STALE_DAYS = 3
const MESSAGE_UPDATE_MAX = 220

export type WeeklyItem = {
  id: string
  row_no: number
  customer_group: string
  customer: string
  title: string
  category: Category | null
  discussion: string | null
  pics: string[]
  source_pics: string[]
  target: string | null
  tracking: Tracking
  last_update: string | null
  last_update_date: string | null
  prev_update: string | null
  prev_update_date: string | null
  update_count: number
}

export type FollowUp = {
  id: string
  item_id: string
  fu_date: string
  channel: FuChannel
  contacted: string | null
  status: FuResult
  result: string
  next_action: string | null
  next_fu: string | null
  created_by: string
  created_at: string
  author: string | null
}

export type FollowUpStats = {
  item_id: string
  fu_count: number
  last_fu: string | null
  next_fu: string | null
  last_status: FuResult | null
}

export type TrackerItem = WeeklyItem & {
  name: string
  open: boolean
  /** null untuk item yang sudah selesai atau dibatalkan. */
  fuState: FuState | null
  fuCount: number
  lastFu: string | null
  nextFu: string | null
  lastFuStatus: FuResult | null
}

export function isOpenTracking(tracking: Tracking): boolean {
  return tracking !== "Done" && tracking !== "Cancelled"
}

/** Nama lengkap item: "Customer – Judul", tanpa mengulang bila customer kosong. */
export function itemName(item: Pick<WeeklyItem, "customer" | "title">): string {
  return item.customer ? `${item.customer} – ${item.title}` : item.title
}

export function fuStateOf(lastFu: string | null, nextFu: string | null, today: string): FuState {
  if (lastFu === today) return "done"
  if (nextFu && nextFu > today) return "scheduled"
  return "due"
}

const GROUP_RANK: Record<string, number> = { "Multi customer": 1, "Internal IMSO": 2, Lainnya: 3 }
const STATE_RANK: Record<FuState, number> = { due: 0, scheduled: 1, done: 2 }

export function compareGroups(a: string, b: string): number {
  return (GROUP_RANK[a] ?? 0) - (GROUP_RANK[b] ?? 0) || a.localeCompare(b, "id")
}

/** Per customer, lalu yang perlu FU dulu, lalu yang paling lama (atau belum pernah) di-FU. */
export function compareItems(a: TrackerItem, b: TrackerItem): number {
  return (
    compareGroups(a.customer_group, b.customer_group) ||
    Number(b.open) - Number(a.open) ||
    (a.fuState && b.fuState ? STATE_RANK[a.fuState] - STATE_RANK[b.fuState] : 0) ||
    (a.lastFu ?? "").localeCompare(b.lastFu ?? "") ||
    a.row_no - b.row_no
  )
}

export function toTrackerItems(items: WeeklyItem[], stats: FollowUpStats[], today: string): TrackerItem[] {
  const byItem = new Map(stats.map((s) => [s.item_id, s]))
  return items
    .map((item) => {
      const s = byItem.get(item.id)
      const open = isOpenTracking(item.tracking)
      return {
        ...item,
        name: itemName(item),
        open,
        fuState: open ? fuStateOf(s?.last_fu ?? null, s?.next_fu ?? null, today) : null,
        fuCount: s?.fu_count ?? 0,
        lastFu: s?.last_fu ?? null,
        nextFu: s?.next_fu ?? null,
        lastFuStatus: s?.last_status ?? null,
      }
    })
    .sort(compareItems)
}

export type MeetingWindow = {
  /** Weekly terakhir yang sudah lewat atau hari ini. */
  last: string | null
  /** Follow up setelah tanggal ini masuk draft weekly berikutnya. */
  since: string
  next: string
}

/**
 * Periode weekly berjalan. Bila tanggal yang tercatat habis, jadwal diteruskan
 * tiap 7 hari dari tanggal terakhir supaya draft tidak menumpuk tanpa batas.
 */
export function meetingWindow(dates: string[], today: string): MeetingWindow {
  const sorted = [...dates].sort()
  const recorded = sorted.filter((d) => d <= today).at(-1)
  const future = sorted.find((d) => d > today)
  if (!recorded) return { last: null, since: addDays(today, -WEEK_DAYS), next: future ?? addDays(today, WEEK_DAYS) }

  const skipped = future ? 0 : Math.floor(diffDays(recorded, today) / WEEK_DAYS)
  const last = addDays(recorded, skipped * WEEK_DAYS)
  const previous = skipped > 0 ? addDays(last, -WEEK_DAYS) : sorted.filter((d) => d < last).at(-1)
  return {
    last,
    since: today > last ? last : (previous ?? addDays(last, -WEEK_DAYS)),
    next: future ?? addDays(last, WEEK_DAYS),
  }
}

export type TrackerKpis = {
  open: number
  due: number
  done: number
  scheduled: number
  /** Persen item open yang sudah di-FU hari ini atau sudah terjadwal. */
  coverage: number
  problem: number
  neverFu: number
  staleFu: number
  notUpdated: number
  onHold: number
}

export function trackerKpis(items: TrackerItem[], today: string, lastMeeting: string | null): TrackerKpis {
  const open = items.filter((i) => i.open)
  const count = (test: (i: TrackerItem) => boolean) => open.filter(test).length
  const done = count((i) => i.fuState === "done")
  const scheduled = count((i) => i.fuState === "scheduled")
  return {
    open: open.length,
    due: count((i) => i.fuState === "due"),
    done,
    scheduled,
    coverage: open.length ? Math.round(((done + scheduled) / open.length) * 100) : 0,
    problem: count((i) => i.category === "Problem"),
    neverFu: count((i) => !i.lastFu),
    staleFu: count((i) => Boolean(i.lastFu) && diffDays(i.lastFu as string, today) > STALE_DAYS),
    notUpdated: count((i) => lastMeeting !== null && (i.last_update_date ?? "") < lastMeeting),
    onHold: count((i) => i.lastFuStatus === "On Hold"),
  }
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

/** Teks pesan WhatsApp untuk menagih update ke PIC. */
export function followUpMessage(item: TrackerItem): string {
  const lines = [`Halo ${item.pics.join(" / ") || "Mas/Mba"}, izin follow up terkait *${item.name}*.`]
  if (item.last_update) {
    const when = item.last_update_date ? ` (${formatDate(item.last_update_date)})` : ""
    lines.push(`Update terakhir${when}: ${clip(item.last_update, MESSAGE_UPDATE_MAX)}`)
  }
  lines.push("Boleh minta update progress terbaru & estimasi target selesainya? Terima kasih 🙏")
  return lines.join("\n")
}

export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

export type DraftEntry = { item: TrackerItem; text: string }

/** Draft isian weekly per item, dari follow up setelah `since` (urut tanggal). */
export function weeklyDrafts(items: TrackerItem[], followUps: FollowUp[], since: string): DraftEntry[] {
  const byItem = new Map<string, FollowUp[]>()
  for (const f of followUps) {
    if (f.fu_date > since) byItem.set(f.item_id, [...(byItem.get(f.item_id) ?? []), f])
  }
  return items.flatMap((item) => {
    const entries = byItem.get(item.id)
    if (!entries) return []
    const text = [...entries]
      .sort((a, b) => a.fu_date.localeCompare(b.fu_date) || a.created_at.localeCompare(b.created_at))
      .map((f) => {
        const next = f.next_action ? ` (next: ${f.next_action})` : ""
        return `- ${f.result}${next} [${f.fu_date.slice(8, 10)}/${f.fu_date.slice(5, 7)}]`
      })
      .join("\n")
    return [{ item, text }]
  })
}

export function draftBlock({ item, text }: DraftEntry): string {
  return `[Baris ${item.row_no}] ${item.name}\n${text}`
}

export type LoadRow = { name: string; open: number; due: number }

function sortLoad(map: Map<string, LoadRow>): LoadRow[] {
  return [...map.values()].sort((a, b) => b.open - a.open || b.due - a.due || a.name.localeCompare(b.name, "id"))
}

/** Beban item open menurut kunci. Item dengan dua PIC dihitung untuk keduanya. */
export function loadBy(items: TrackerItem[], keysOf: (item: TrackerItem) => string[]): LoadRow[] {
  const map = new Map<string, LoadRow>()
  for (const item of items.filter((i) => i.open)) {
    for (const name of new Set(keysOf(item))) {
      const row = map.get(name) ?? { name, open: 0, due: 0 }
      map.set(name, { name, open: row.open + 1, due: row.due + (item.fuState === "due" ? 1 : 0) })
    }
  }
  return sortLoad(map)
}

export const loadByCustomer = (items: TrackerItem[]) => loadBy(items, (i) => [i.customer_group])
export const loadByPic = (items: TrackerItem[]) => loadBy(items, (i) => (i.pics.length ? i.pics : ["Tanpa PIC"]))

/** Jumlah follow up per hari untuk `days` hari terakhir, termasuk hari ini. */
export function dailyActivity(followUps: FollowUp[], today: string, days = WEEK_DAYS): { date: string; count: number }[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i - days + 1)).map((date) => ({
    date,
    count: followUps.filter((f) => f.fu_date === date).length,
  }))
}

export function samePics(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name) => b.includes(name))
}
