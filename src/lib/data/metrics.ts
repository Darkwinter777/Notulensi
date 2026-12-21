import "server-only"
import { createClient } from "@/lib/supabase/server"
import { addDays, dateInAppZone } from "@/lib/dates"
import { OPEN_STATUSES } from "@/lib/types"

export type PicLoad = { picId: string | null; name: string; open: number; overdue: number }

export type OnTimeRate = { onTime: number; total: number; rate: number | null; days: number }

const ROW_LIMIT = 2000
export const ON_TIME_WINDOW_DAYS = 90

/** Action item terbuka per PIC, diurutkan dari yang paling banyak. RLS tetap berlaku. */
export async function getPicWorkload(today: string): Promise<PicLoad[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_items")
    .select("pic_id, deadline, pic:profiles!action_items_pic_id_fkey(full_name)")
    .in("status", [...OPEN_STATUSES])
    .limit(ROW_LIMIT)
  if (error) {
    console.error("getPicWorkload", error.code, error.message)
    return []
  }

  const byPic = new Map<string, PicLoad>()
  for (const row of (data ?? []) as unknown as { pic_id: string | null; deadline: string | null; pic: { full_name: string } | null }[]) {
    const key = row.pic_id ?? "none"
    const entry = byPic.get(key) ?? { picId: row.pic_id, name: row.pic?.full_name ?? "Tanpa PIC", open: 0, overdue: 0 }
    byPic.set(key, {
      ...entry,
      open: entry.open + 1,
      overdue: entry.overdue + (row.deadline && row.deadline < today ? 1 : 0),
    })
  }
  return [...byPic.values()].sort((a, b) => b.open - a.open || b.overdue - a.overdue || a.name.localeCompare(b.name))
}

/**
 * On-Time Rate: dari item Done yang punya deadline dan ditutup dalam N hari terakhir,
 * berapa persen ditutup (closed_at, diisi trigger) paling lambat pada tanggal deadline.
 * Mengembalikan null bila kolom closed_at belum ada (migration 000006 belum dijalankan).
 */
export async function getOnTimeRate(today: string, picId?: string): Promise<OnTimeRate | null> {
  const since = addDays(today, -ON_TIME_WINDOW_DAYS)
  const supabase = await createClient()
  let query = supabase
    .from("action_items")
    .select("deadline, closed_at")
    .eq("status", "Done")
    .not("deadline", "is", null)
    .gte("closed_at", `${since}T00:00:00Z`)
    .limit(ROW_LIMIT)
  if (picId) query = query.eq("pic_id", picId)
  const { data, error } = await query
  if (error) {
    console.error("getOnTimeRate", error.code, error.message)
    return null
  }

  const rows = (data ?? []) as { deadline: string; closed_at: string | null }[]
  const closed = rows.filter((r) => r.closed_at)
  const onTime = closed.filter((r) => dateInAppZone(r.closed_at!) <= r.deadline).length
  return {
    onTime,
    total: closed.length,
    rate: closed.length ? Math.round((onTime / closed.length) * 100) : null,
    days: ON_TIME_WINDOW_DAYS,
  }
}
