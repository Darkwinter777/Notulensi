import "server-only"
import { createClient } from "@/lib/supabase/server"
import { PAGE_SIZE, isUuid, sanitizeKeyword } from "@/lib/data/search"
import type { MeetingListItem, MeetingWithMeta } from "@/lib/types"

const MEMBERS = "members:meeting_participants(user:profiles(id, full_name))"

export async function listMeetings(params: { q?: string; page: number; participantId?: string }) {
  const supabase = await createClient()
  const from = (params.page - 1) * PAGE_SIZE

  let query = supabase
    .from("meetings")
    .select(
      [
        "id, title, meeting_date, participants, external_participants, created_by, status",
        "creator:profiles!meetings_created_by_fkey(id, full_name)",
        "action_items(status)",
        MEMBERS,
        // Join inner terpisah hanya untuk filter "Meeting yang saya ikuti".
        params.participantId ? "mine:meeting_participants!inner(user_id)" : null,
      ]
        .filter(Boolean)
        .join(", "),
      { count: "exact" },
    )
    .order("meeting_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1)

  if (params.participantId) query = query.eq("mine.user_id", params.participantId)

  const keyword = sanitizeKeyword(params.q)
  if (keyword) {
    query = query.or(
      `title.ilike.%${keyword}%,agenda.ilike.%${keyword}%,discussion.ilike.%${keyword}%,decisions.ilike.%${keyword}%`,
    )
  }

  const { data, count, error } = await query
  if (error) throw new Error(`Gagal memuat meeting: ${error.message}`)
  return { rows: (data ?? []) as unknown as MeetingListItem[], total: count ?? 0 }
}

export async function getMeeting(id: string): Promise<MeetingWithMeta | null> {
  if (!isUuid(id)) return null
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .select(`*, creator:profiles!meetings_created_by_fkey(id, full_name), ${MEMBERS}`)
    .eq("id", id)
    .maybeSingle()
  if (error) throw new Error(`Gagal memuat meeting: ${error.message}`)
  return data as MeetingWithMeta | null
}

/** Nama peserta internal lalu tamu, untuk ditampilkan. */
export function participantNames(m: Pick<MeetingWithMeta, "members" | "external_participants">) {
  const internal = (m.members ?? []).flatMap((x) => (x.user ? [x.user.full_name] : []))
  return { internal, external: m.external_participants ?? [] }
}
