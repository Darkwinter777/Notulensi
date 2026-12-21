"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { after } from "next/server"
import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { formToObject, invalid, meetingSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { siteOrigin } from "@/lib/site-url"
import { todayISO } from "@/lib/dates"
import { notifyMeetingPublished, safely } from "@/lib/telegram/notify"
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

/** Hasil autosave: dipakai form untuk menampilkan status penyimpanan, tanpa toast. */
export type AutosaveResult =
  | { ok: true; id: string; savedAt: string }
  | { ok: false; message: string }

/** Insert atau update baris meeting beserta pesertanya. Tidak me-redirect. */
async function persistMeeting(
  supabase: SupabaseClient,
  userId: string,
  id: string | null,
  input: MeetingInput,
  publish: boolean,
): Promise<{ id: string } | FormState> {
  const row = meetingRow(input)
  if (id) {
    const patch = publish ? { ...row, status: "published" as const } : row
    const { data, error } = await supabase.from("meetings").update(patch).eq("id", id).select("id")
    if (error) return dbError(error, "saveMeeting")
    if (!data?.length) return NO_ACCESS
  } else {
    const { data, error } = await supabase
      .from("meetings")
      .insert({ ...row, created_by: userId, status: publish ? "published" : "draft" })
      .select("id")
      .single()
    if (error) return dbError(error, "saveMeeting")
    id = data.id as string
  }
  const syncError = await syncParticipants(supabase, id, input.participant_ids)
  if (syncError) return dbError(syncError, "saveMeeting.participants")
  return { id }
}

/** Kirim ringkasan ke Telegram setelah respons, hanya untuk transisi draft → published. */
async function schedulePublishNotice(meetingId: string, actorId: string) {
  const origin = await siteOrigin()
  after(() => safely("publish", () => notifyMeetingPublished({ meetingId, actorId, origin })))
}

function meetingIdFrom(formData: FormData): string | null | undefined {
  const raw = String(formData.get("meeting_id") ?? "").trim()
  if (!raw) return null
  return isUuid(raw) ? raw : undefined
}

/**
 * Simpan dari tombol form. intent=publish mempublikasikan draft;
 * tanpa intent, meeting baru tersimpan sebagai draft dan meeting lama tetap pada statusnya.
 */
export async function saveMeeting(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const id = meetingIdFrom(formData)
  if (id === undefined) return { ok: false, message: "Meeting tidak ditemukan" }
  const parsed = meetingSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const publish = formData.get("intent") === "publish"
  const supabase = await createClient()
  let wasDraft = id === null
  if (publish && id) {
    const { data: current } = await supabase.from("meetings").select("status").eq("id", id).maybeSingle()
    wasDraft = current?.status === "draft"
  }
  const result = await persistMeeting(supabase, user.id, id, parsed.data, publish)
  if (!("id" in result)) return result
  if (publish && wasDraft) await schedulePublishNotice(result.id, user.id)

  revalidatePath("/meetings")
  revalidatePath(`/meetings/${result.id}`)
  revalidatePath("/dashboard")
  redirect(`/meetings/${result.id}`)
}

/** Autosave draft. Meeting yang sudah dipublikasikan tidak di-autosave supaya editan setengah jadi tidak tampil. */
export async function autosaveMeeting(formData: FormData): Promise<AutosaveResult> {
  const user = await requireUser()
  const id = meetingIdFrom(formData)
  if (id === undefined) return { ok: false, message: "Meeting tidak ditemukan" }
  const parsed = meetingSchema.safeParse(formToObject(formData))
  if (!parsed.success) {
    const first = (Object.values(z.flattenError(parsed.error).fieldErrors) as (string[] | undefined)[])[0]?.[0]
    return { ok: false, message: first ?? "Isian belum lengkap" }
  }

  const supabase = await createClient()
  if (id) {
    const { data: current } = await supabase.from("meetings").select("status").eq("id", id).maybeSingle()
    if (!current) return { ok: false, message: "Meeting tidak ditemukan" }
    if (current.status !== "draft") return { ok: false, message: "Meeting sudah dipublikasikan" }
  }
  const result = await persistMeeting(supabase, user.id, id, parsed.data, false)
  if (!("id" in result)) return { ok: false, message: result.message ?? "Gagal menyimpan" }

  revalidatePath("/meetings")
  return { ok: true, id: result.id, savedAt: new Date().toISOString() }
}

/** Publikasikan draft dari halaman detail. */
export async function publishMeeting(id: string): Promise<FormState> {
  const user = await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Meeting tidak ditemukan" }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .update({ status: "published" })
    .eq("id", id)
    .eq("status", "draft")
    .select("id")
  if (error) return dbError(error, "publishMeeting")
  if (!data?.length) return { ok: false, message: "Meeting sudah dipublikasikan atau kamu tidak punya akses" }
  await schedulePublishNotice(id, user.id)

  revalidatePath("/meetings")
  revalidatePath(`/meetings/${id}`)
  revalidatePath("/dashboard")
  return { ok: true, message: "Meeting dipublikasikan" }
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

const COPY_PREFIX = "Salinan: "
const TITLE_MAX = 200

/**
 * Duplikat meeting jadi draft baru bertanggal hari ini. Judul, agenda dan peserta disalin;
 * pembahasan dan keputusan dikosongkan karena milik meeting asal. Action item tidak ikut.
 */
export async function duplicateMeeting(id: string): Promise<FormState> {
  const user = await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Meeting tidak ditemukan" }

  const supabase = await createClient()
  const [{ data: source, error: readError }, { data: members }] = await Promise.all([
    supabase.from("meetings").select("title, agenda, external_participants").eq("id", id).maybeSingle(),
    supabase.from("meeting_participants").select("user_id").eq("meeting_id", id),
  ])
  if (readError) return dbError(readError, "duplicateMeeting.read")
  if (!source) return { ok: false, message: "Meeting tidak ditemukan" }

  const external = (source.external_participants as string[] | null) ?? []
  const { data: created, error } = await supabase
    .from("meetings")
    .insert({
      title: `${COPY_PREFIX}${source.title as string}`.slice(0, TITLE_MAX),
      meeting_date: todayISO(),
      agenda: source.agenda,
      discussion: null,
      decisions: null,
      external_participants: external,
      participants: external,
      created_by: user.id,
      status: "draft",
    })
    .select("id")
    .single()
  if (error) return dbError(error, "duplicateMeeting")

  const newId = created.id as string
  const userIds = (members ?? []).map((m) => m.user_id as string)
  if (userIds.length) {
    const syncError = await syncParticipants(supabase, newId, userIds)
    if (syncError) return dbError(syncError, "duplicateMeeting.participants")
  }

  revalidatePath("/meetings")
  redirect(`/meetings/${newId}/edit`)
}
