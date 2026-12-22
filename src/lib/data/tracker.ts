import "server-only"
import { createClient } from "@/lib/supabase/server"
import { addDays, todayISO } from "@/lib/dates"
import {
  meetingWindow,
  toTrackerItems,
  type FollowUp,
  type FollowUpStats,
  type MeetingWindow,
  type TrackerItem,
  type WeeklyItem,
} from "@/lib/tracker"

const ITEM_COLUMNS =
  "id, row_no, customer_group, customer, title, category, discussion, pics, source_pics, target, tracking, last_update, last_update_date, prev_update, prev_update_date, update_count"
const FU_COLUMNS =
  "id, item_id, fu_date, channel, contacted, status, result, next_action, next_fu, created_by, created_at, author:profiles!weekly_follow_ups_created_by_fkey(full_name)"

// Batas baris per permintaan di Supabase.
const BATCH = 1000
const ACTIVITY_DAYS = 7
const LOG_LIMIT = 50
/** Tabel atau view belum ada: migration 20261222000001 belum dijalankan. */
const MISSING_TABLE = new Set(["42P01", "PGRST205"])

export type TrackerData = {
  today: string
  window: MeetingWindow
  items: TrackerItem[]
  /** Follow up sejak periode weekly berjalan, minimal 7 hari terakhir. */
  followUps: FollowUp[]
  latest: FollowUp[]
}

type QueryError = { code?: string; message: string }
type Page = PromiseLike<{ data: unknown[] | null; error: QueryError | null }>
type FollowUpRow = Omit<FollowUp, "author"> & { author: { full_name: string } | null }

class MissingTableError extends Error {}

function check(error: QueryError | null, context: string) {
  if (!error) return
  if (error.code && MISSING_TABLE.has(error.code)) throw new MissingTableError()
  console.error(context, error.code, error.message)
  throw new Error("Gagal memuat tracker weekly")
}

async function fetchAll<T>(context: string, page: (from: number, to: number) => Page): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await page(from, from + BATCH - 1)
    check(error, context)
    rows.push(...((data ?? []) as T[]))
    if ((data?.length ?? 0) < BATCH) return rows
  }
}

const toFollowUp = (row: FollowUpRow): FollowUp => ({ ...row, author: row.author?.full_name ?? null })

/** Semua data tracker. null bila tabelnya belum dibuat di database. */
export async function getTracker(): Promise<TrackerData | null> {
  const supabase = await createClient()
  const today = todayISO()
  try {
    const [items, stats, dates, latest] = await Promise.all([
      fetchAll<WeeklyItem>("getTracker items", (from, to) =>
        supabase.from("weekly_items").select(ITEM_COLUMNS).order("row_no").range(from, to),
      ),
      fetchAll<FollowUpStats>("getTracker stats", (from, to) =>
        supabase.from("weekly_item_follow_up_stats").select("*").order("item_id").range(from, to),
      ),
      fetchAll<{ meeting_date: string }>("getTracker meetings", (from, to) =>
        supabase.from("weekly_meetings").select("meeting_date").order("meeting_date").range(from, to),
      ),
      supabase
        .from("weekly_follow_ups")
        .select(FU_COLUMNS)
        .order("fu_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(LOG_LIMIT),
    ])
    check(latest.error, "getTracker latest")

    const window = meetingWindow(
      dates.map((d) => d.meeting_date),
      today,
    )
    const weekAgo = addDays(today, -ACTIVITY_DAYS)
    const since = window.since < weekAgo ? window.since : weekAgo
    const followUps = await fetchAll<FollowUpRow>("getTracker follow ups", (from, to) =>
      supabase
        .from("weekly_follow_ups")
        .select(FU_COLUMNS)
        .gt("fu_date", since)
        .order("fu_date", { ascending: false })
        .order("id")
        .range(from, to),
    )

    return {
      today,
      window,
      items: toTrackerItems(items, stats, today),
      followUps: followUps.map(toFollowUp),
      latest: ((latest.data ?? []) as unknown as FollowUpRow[]).map(toFollowUp),
    }
  } catch (error) {
    if (error instanceof MissingTableError) return null
    throw error
  }
}

/** Seluruh log follow up, untuk ekspor Excel. */
export async function listAllFollowUps(): Promise<FollowUp[]> {
  const supabase = await createClient()
  const rows = await fetchAll<FollowUpRow>("listAllFollowUps", (from, to) =>
    supabase
      .from("weekly_follow_ups")
      .select(FU_COLUMNS)
      .order("fu_date", { ascending: false })
      .order("id")
      .range(from, to),
  )
  return rows.map(toFollowUp)
}
