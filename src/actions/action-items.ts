"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { after } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { ATTACHMENT_BUCKET } from "@/lib/attachments"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { actionItemSchema, formToObject, invalid, updateNoteSchema } from "@/lib/validation"
import { isClosed, needsClosingNote, needsDeadlineReason } from "@/lib/action-item-rules"
import type { FormState, Status } from "@/lib/types"
import { siteOrigin } from "@/lib/site-url"
import { notifyActionItemAssigned, safely, type AssignReason } from "@/lib/telegram/notify"
import { NO_ACCESS, dbError } from "./shared"

const CLOSING_NOTE_REQUIRED = "Catatan penutup wajib diisi saat status menjadi Done atau Cancelled"
const DEADLINE_REASON_REQUIRED = "Alasan perubahan deadline wajib diisi"

/** Validasi aturan alur yang butuh nilai lama. Trigger database memeriksa hal yang sama. */
function flowErrors(
  prev: { status: Status; deadline: string | null } | null,
  next: { status: Status; deadline: string | null; closing_note: string | null; deadline_change_reason: string | null },
): FormState | null {
  const fieldErrors: Record<string, string[]> = {}
  if (needsClosingNote(prev?.status ?? null, next.status) && !next.closing_note) {
    fieldErrors.closing_note = [CLOSING_NOTE_REQUIRED]
  }
  if (prev && needsDeadlineReason(prev.deadline, next.deadline) && !next.deadline_change_reason) {
    fieldErrors.deadline_change_reason = [DEADLINE_REASON_REQUIRED]
  }
  if (!Object.keys(fieldErrors).length) return null
  return { ok: false, message: "Periksa kembali isian yang ditandai", fieldErrors }
}

/** DM Telegram ke PIC setelah respons terkirim, supaya simpan tidak menunggu Telegram. */
async function schedulePicNotice(itemId: string, actorId: string, reason: AssignReason) {
  const origin = await siteOrigin()
  after(() => safely("assign", () => notifyActionItemAssigned({ itemId, actorId, reason, origin })))
}

function revalidateActionItem(id?: string, meetingId?: string | null) {
  revalidatePath("/action-items")
  revalidatePath("/dashboard")
  if (id) revalidatePath(`/action-items/${id}`)
  if (meetingId) revalidatePath(`/meetings/${meetingId}`)
}

/** Buat (id = null) atau ubah action item. */
export async function saveActionItem(
  id: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser()
  if (id !== null && !isUuid(id)) return { ok: false, message: "Action item tidak ditemukan" }

  const parsed = actionItemSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { deadline_change_reason, closing_note, ...fields } = parsed.data

  if (id === null) {
    const flow = flowErrors(null, parsed.data)
    if (flow) return flow
    const { data, error } = await supabase
      .from("action_items")
      .insert({ ...fields, closing_note: isClosed(fields.status) ? closing_note : null, created_by: user.id })
      .select("id")
      .single()
    if (error) return dbError(error, "createActionItem")
    revalidateActionItem(data.id, parsed.data.meeting_id)
    if (fields.pic_id) await schedulePicNotice(data.id, user.id, "created")
    return { ok: true, message: "Action item ditambahkan" }
  }

  const { data: current, error: readError } = await supabase
    .from("action_items")
    .select("status, deadline, pic_id")
    .eq("id", id)
    .maybeSingle()
  if (readError) return dbError(readError, "updateActionItem.read")
  if (!current) return NO_ACCESS

  const flow = flowErrors(current as { status: Status; deadline: string | null }, parsed.data)
  if (flow) return flow

  // closing_note hanya dikirim saat menutup item, supaya catatan lama tidak tertimpa kosong.
  const closing = needsClosingNote(current.status as Status, fields.status)
  const { data, error } = await supabase
    .from("action_items")
    .update({
      ...fields,
      ...(closing ? { closing_note } : {}),
      ...(deadline_change_reason ? { deadline_change_reason } : {}),
    })
    .eq("id", id)
    .select("id")
  if (error) return dbError(error, "updateActionItem")
  if (!data?.length) return NO_ACCESS

  revalidateActionItem(id, parsed.data.meeting_id)
  if (fields.pic_id && fields.pic_id !== current.pic_id) {
    await schedulePicNotice(id, user.id, "pic_changed")
  } else if (fields.pic_id && (fields.deadline ?? null) !== (current.deadline ?? null)) {
    await schedulePicNotice(id, user.id, "deadline_changed")
  }
  return { ok: true, message: "Perubahan disimpan" }
}

export async function deleteActionItem(id: string, redirectTo?: string): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Action item tidak ditemukan" }

  const supabase = await createClient()
  const { data: files } = await supabase.from("attachments").select("storage_path").eq("action_item_id", id)
  const { data, error } = await supabase
    .from("action_items")
    .delete()
    .eq("id", id)
    .select("id, meeting_id")
  if (error) return dbError(error, "deleteActionItem")
  if (!data?.length) return NO_ACCESS

  const paths = (files ?? []).map((f) => f.storage_path as string)
  if (paths.length) {
    // Baris lampiran ikut terhapus (cascade); file di Storage dibersihkan terpisah.
    const storage = (createAdminClient() ?? supabase).storage.from(ATTACHMENT_BUCKET)
    after(() =>
      safely("deleteActionItem:storage", async () => {
        const { error: removeError } = await storage.remove(paths)
        if (removeError) throw removeError
      }),
    )
  }

  revalidateActionItem(undefined, data[0].meeting_id as string | null)
  if (redirectTo?.startsWith("/")) redirect(redirectTo)
  return { ok: true, message: "Action item dihapus" }
}

/** Tambah catatan progress, sekaligus ubah status bila dipilih. */
export async function addActionItemUpdate(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const parsed = updateNoteSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const { action_item_id, content, status } = parsed.data
  const supabase = await createClient()

  if (status) {
    const { data: current, error: readError } = await supabase
      .from("action_items")
      .select("status")
      .eq("id", action_item_id)
      .maybeSingle()
    if (readError) return dbError(readError, "addActionItemUpdate.read")
    if (!current) return NO_ACCESS

    // Saat menutup item, isi update menjadi catatan penutup. Trigger mencatatnya ke history
    // sebagai baris change, jadi tidak perlu baris note terpisah yang isinya sama.
    if (needsClosingNote(current.status as Status, status)) {
      const { data, error } = await supabase
        .from("action_items")
        .update({ status, closing_note: content })
        .eq("id", action_item_id)
        .select("id")
      if (error) return dbError(error, "addActionItemUpdate.close")
      if (!data?.length) return NO_ACCESS
      revalidateActionItem(action_item_id)
      return { ok: true, message: "Action item ditutup" }
    }
  }

  const { error } = await supabase
    .from("action_item_updates")
    .insert({ action_item_id, content, kind: "note", updated_by: user.id })
  if (error) return dbError(error, "addActionItemUpdate")

  if (status) {
    // Perubahan status dicatat otomatis oleh trigger audit_action_item_change.
    const { error: statusError } = await supabase
      .from("action_items")
      .update({ status })
      .eq("id", action_item_id)
    if (statusError) return dbError(statusError, "addActionItemUpdate.status")
  }

  revalidateActionItem(action_item_id)
  return { ok: true, message: "Update dicatat" }
}

export async function deleteActionItemUpdate(id: string, actionItemId: string): Promise<FormState> {
  await requireUser()
  if (!isUuid(id) || !isUuid(actionItemId)) return { ok: false, message: "Update tidak ditemukan" }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_item_updates")
    .delete()
    .eq("id", id)
    .select("id")
  if (error) return dbError(error, "deleteActionItemUpdate")
  if (!data?.length) return NO_ACCESS

  revalidatePath(`/action-items/${actionItemId}`)
  return { ok: true, message: "Update dihapus" }
}
