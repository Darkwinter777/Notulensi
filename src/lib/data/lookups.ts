import "server-only"
import { createClient } from "@/lib/supabase/server"
import { isClosed } from "@/lib/action-item-rules"
import type { PersonRef, Profile, Proker, Status } from "@/lib/types"

export async function listPeople(): Promise<PersonRef[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("status", "active")
    .order("full_name")
  if (error) throw new Error(`Gagal memuat daftar user: ${error.message}`)
  return (data ?? []) as PersonRef[]
}

export async function listProfiles(): Promise<Profile[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status, created_at")
    .order("created_at")
  if (error) throw new Error(`Gagal memuat daftar user: ${error.message}`)
  return (data ?? []) as Profile[]
}

export async function listProkers(): Promise<Proker[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("prokers")
    .select("id, name, description, created_at")
    .order("name")
  if (error) throw new Error(`Gagal memuat proker: ${error.message}`)
  return (data ?? []) as Proker[]
}

export type ProkerWithCount = Proker & { open: number; total: number }

export async function listProkersWithCounts(): Promise<ProkerWithCount[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("prokers")
    .select("id, name, description, created_at, action_items(status)")
    .order("name")
  if (error) throw new Error(`Gagal memuat proker: ${error.message}`)

  type Row = Proker & { action_items: { status: Status }[] }
  return ((data ?? []) as Row[]).map(({ action_items, ...proker }) => ({
    ...proker,
    total: action_items.length,
    open: action_items.filter((a) => !isClosed(a.status)).length,
  }))
}

export type MeetingOption = { id: string; title: string; meeting_date: string }

export async function listMeetingOptions(): Promise<MeetingOption[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .select("id, title, meeting_date")
    .order("meeting_date", { ascending: false })
    .limit(100)
  if (error) throw new Error(`Gagal memuat meeting: ${error.message}`)
  return (data ?? []) as MeetingOption[]
}

/** Id peserta internal sebuah meeting, untuk mengurutkan pilihan PIC. */
export async function listMeetingParticipantIds(meetingId: string | null): Promise<string[]> {
  if (!meetingId) return []
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meeting_participants")
    .select("user_id")
    .eq("meeting_id", meetingId)
  if (error) throw new Error(`Gagal memuat peserta meeting: ${error.message}`)
  return (data ?? []).map((r) => r.user_id as string)
}
