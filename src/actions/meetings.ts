"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { formToObject, invalid, meetingSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

type SupabaseClient = Awaited<ReturnType<typeof createClient>>
type MeetingInput = ReturnType<typeof meetingSchema.parse>

/** Kolom meetings dari input form. Kolom lama participants tetap diisi demi kompatibilitas. */
function meetingRow(input: MeetingInput) {
  const { title, meeting_date, agenda, discussion, decisions, external_participants } = input
  return { title, meeting_date, agenda, discussion, decisions, external_participants, participants: external_participants }
}

/** Samakan isi meeting_participants dengan pilihan di form: hapus yang dilepas, tambah yang baru. */
async function syncParticipants(supabase: SupabaseClient, meetingId: string, userIds: string[]) {
  const { data: current, error } = await supabase
    .from("meeting_participants")
    .select("user_id")
    .eq("meeting_id", meetingId)
  if (error) return error

  const existing = new Set((current ?? []).map((r) => r.user_id as string))
  const wanted = new Set(userIds)
  const toRemove = [...existing].filter((id) => !wanted.has(id))
  const toAdd = [...wanted].filter((id) => !existing.has(id))

  if (toRemove.length) {
    const { error: delError } = await supabase
      .from("meeting_participants")
      .delete()
      .eq("meeting_id", meetingId)
      .in("user_id", toRemove)
    if (delError) return delError
  }
  if (toAdd.length) {
    const { error: insError } = await supabase
      .from("meeting_participants")
      .insert(toAdd.map((user_id) => ({ meeting_id: meetingId, user_id })))
    if (insError) return insError
  }
  return null
}

export async function createMeeting(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const parsed = meetingSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .insert({ ...meetingRow(parsed.data), created_by: user.id })
    .select("id")
    .single()

  if (error) return dbError(error, "createMeeting")
  const syncError = await syncParticipants(supabase, data.id, parsed.data.participant_ids)
  if (syncError) return dbError(syncError, "createMeeting.participants")

  revalidatePath("/meetings")
  revalidatePath("/dashboard")
  redirect(`/meetings/${data.id}`)
}

export async function updateMeeting(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Meeting tidak ditemukan" }
  const parsed = meetingSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .update(meetingRow(parsed.data))
    .eq("id", id)
    .select("id")

  if (error) return dbError(error, "updateMeeting")
  if (!data?.length) return NO_ACCESS
  const syncError = await syncParticipants(supabase, id, parsed.data.participant_ids)
  if (syncError) return dbError(syncError, "updateMeeting.participants")

  revalidatePath("/meetings")
  revalidatePath(`/meetings/${id}`)
  redirect(`/meetings/${id}`)
}

export async function deleteMeeting(id: string): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Meeting tidak ditemukan" }

  const supabase = await createClient()
  const { data, error } = await supabase.from("meetings").delete().eq("id", id).select("id")

  if (error) return dbError(error, "deleteMeeting")
  if (!data?.length) return NO_ACCESS

  revalidatePath("/meetings")
  revalidatePath("/dashboard")
  revalidatePath("/action-items")
  redirect("/meetings")
}
