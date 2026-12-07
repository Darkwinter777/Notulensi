"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { actionItemSchema, formToObject, invalid, updateNoteSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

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

  if (id === null) {
    const { data, error } = await supabase
      .from("action_items")
      .insert({ ...parsed.data, created_by: user.id })
      .select("id")
      .single()
    if (error) return dbError(error, "createActionItem")
    revalidateActionItem(data.id, parsed.data.meeting_id)
    return { ok: true, message: "Action item ditambahkan" }
  }

  const { data, error } = await supabase
    .from("action_items")
    .update(parsed.data)
    .eq("id", id)
    .select("id")
  if (error) return dbError(error, "updateActionItem")
  if (!data?.length) return NO_ACCESS

  revalidateActionItem(id, parsed.data.meeting_id)
  return { ok: true, message: "Perubahan disimpan" }
}

export async function deleteActionItem(id: string, redirectTo?: string): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Action item tidak ditemukan" }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("action_items")
    .delete()
    .eq("id", id)
    .select("id, meeting_id")
  if (error) return dbError(error, "deleteActionItem")
  if (!data?.length) return NO_ACCESS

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

  const { error } = await supabase
    .from("action_item_updates")
    .insert({ action_item_id, content, kind: "note", updated_by: user.id })
  if (error) return dbError(error, "addActionItemUpdate")

  if (status) {
    // Perubahan status dicatat otomatis oleh trigger log_action_item_change.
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
