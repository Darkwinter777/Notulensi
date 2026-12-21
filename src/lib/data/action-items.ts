import "server-only"
import { createClient } from "@/lib/supabase/server"
import { addDays, endOfMonth, startOfMonth, todayISO } from "@/lib/dates"
import { PAGE_SIZE, isUuid, sanitizeKeyword } from "@/lib/data/search"
import { DEADLINE_FILTERS, type DeadlineFilter } from "@/lib/filters"
import {
  OPEN_STATUSES,
  STATUSES,
  type ActionItemUpdate,
  type ActionItemWithRelations,
  type Status,
} from "@/lib/types"

const ACTION_ITEM_SELECT = `
  id, meeting_id, title, description, pic_id, deadline, status, priority, proker_id,
  closing_note, created_by, created_at, updated_at,
  pic:profiles!action_items_pic_id_fkey(id, full_name),
  proker:prokers!action_items_proker_id_fkey(id, name),
  meeting:meetings!action_items_meeting_id_fkey(id, title, meeting_date),
  creator:profiles!action_items_created_by_fkey(id, full_name)
`

export type ActionItemFilters = {
  status?: Status | "open"
  pic?: string // uuid atau "none"
  proker?: string
  q?: string
  deadline?: DeadlineFilter
  page: number
}

export function parseActionItemFilters(
  sp: Record<string, string | undefined>,
  page: number,
): ActionItemFilters {
  const status =
    sp.status === "open" || STATUSES.includes(sp.status as Status)
      ? (sp.status as Status | "open")
      : undefined
  const deadline =
    sp.deadline && sp.deadline in DEADLINE_FILTERS ? (sp.deadline as DeadlineFilter) : undefined
  return {
    status,
    pic: sp.pic === "none" || isUuid(sp.pic) ? sp.pic : undefined,
    proker: isUuid(sp.proker) ? sp.proker : undefined,
    q: sp.q,
    deadline,
    page,
  }
}

export async function listActionItems(filters: ActionItemFilters) {
  const supabase = await createClient()
  const today = todayISO()
  const from = (filters.page - 1) * PAGE_SIZE

  let query = supabase
    .from("action_items")
    .select(ACTION_ITEM_SELECT, { count: "exact" })
    .order("deadline", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1)

  if (filters.status === "open") query = query.in("status", [...OPEN_STATUSES])
  else if (filters.status) query = query.eq("status", filters.status)

  if (filters.pic === "none") query = query.is("pic_id", null)
  else if (filters.pic) query = query.eq("pic_id", filters.pic)

  if (filters.proker) query = query.eq("proker_id", filters.proker)

  const keyword = sanitizeKeyword(filters.q)
  if (keyword) query = query.or(`title.ilike.%${keyword}%,description.ilike.%${keyword}%`)

  switch (filters.deadline) {
    case "overdue":
      query = query.lt("deadline", today).in("status", [...OPEN_STATUSES])
      break
    case "week":
      query = query.gte("deadline", today).lte("deadline", addDays(today, 6))
      break
    case "month":
      query = query.gte("deadline", startOfMonth(today)).lte("deadline", endOfMonth(today))
      break
    case "none":
      query = query.is("deadline", null)
      break
  }

  const { data, count, error } = await query
  if (error) throw new Error(`Gagal memuat action item: ${error.message}`)
  return {
    rows: (data ?? []) as unknown as ActionItemWithRelations[],
    total: count ?? 0,
    today,
  }
}

export async function listMeetingActionItems(meetingId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_items")
    .select(ACTION_ITEM_SELECT)
    .eq("meeting_id", meetingId)
    .order("deadline", { ascending: true, nullsFirst: false })
  if (error) throw new Error(`Gagal memuat action item: ${error.message}`)
  return (data ?? []) as unknown as ActionItemWithRelations[]
}

export async function getActionItem(id: string): Promise<ActionItemWithRelations | null> {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_items")
    .select(ACTION_ITEM_SELECT)
    .eq("id", id)
    .maybeSingle()
  if (error) throw new Error(`Gagal memuat action item: ${error.message}`)
  return data as unknown as ActionItemWithRelations | null
}

export async function listActionItemUpdates(actionItemId: string): Promise<ActionItemUpdate[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_item_updates")
    .select(
      "id, action_item_id, content, kind, updated_by, created_at, author:profiles!action_item_updates_updated_by_fkey(id, full_name)",
    )
    .eq("action_item_id", actionItemId)
    .order("created_at", { ascending: false })
  if (error) throw new Error(`Gagal memuat history: ${error.message}`)
  return (data ?? []) as unknown as ActionItemUpdate[]
}

const DASHBOARD_HORIZON_DAYS = 14

/** picId diisi untuk mode "Milik saya": metrik, strip dan daftar hanya untuk item dengan PIC tersebut. */
export async function getDashboardData(scope: { picId?: string } = {}) {
  const supabase = await createClient()
  const today = todayISO()
  const horizonEnd = addDays(today, DASHBOARD_HORIZON_DAYS - 1)

  const countWhere = () => {
    const q = supabase.from("action_items").select("id", { count: "exact", head: true })
    return scope.picId ? q.eq("pic_id", scope.picId) : q
  }
  const upcomingQuery = () => {
    const q = supabase.from("action_items").select(ACTION_ITEM_SELECT)
    return scope.picId ? q.eq("pic_id", scope.picId) : q
  }

  const [meetings, overdue, inProgress, done, onHold, open, upcoming] = await Promise.all([
    supabase.from("meetings").select("id", { count: "exact", head: true }).eq("status", "published"),
    countWhere().lt("deadline", today).in("status", [...OPEN_STATUSES]),
    countWhere().eq("status", "In Progress"),
    countWhere().eq("status", "Done"),
    countWhere().eq("status", "On Hold"),
    countWhere().in("status", [...OPEN_STATUSES]),
    upcomingQuery()
      .in("status", [...OPEN_STATUSES])
      .not("deadline", "is", null)
      .lte("deadline", horizonEnd)
      .order("deadline", { ascending: true })
      .limit(300),
  ])

  const failed = [meetings, overdue, inProgress, done, onHold, open, upcoming].find((r) => r.error)
  if (failed?.error) throw new Error(`Gagal memuat dashboard: ${failed.error.message}`)

  return {
    today,
    horizonDays: DASHBOARD_HORIZON_DAYS,
    counts: {
      meetings: meetings.count ?? 0,
      overdue: overdue.count ?? 0,
      inProgress: inProgress.count ?? 0,
      done: done.count ?? 0,
      onHold: onHold.count ?? 0,
      open: open.count ?? 0,
    },
    upcoming: (upcoming.data ?? []) as unknown as ActionItemWithRelations[],
  }
}
