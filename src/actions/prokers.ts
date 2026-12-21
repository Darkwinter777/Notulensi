"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { formToObject, invalid, prokerChatSchema, prokerSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

export async function saveProker(
  id: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin()
  if (id !== null && !isUuid(id)) return { ok: false, message: "Proker tidak ditemukan" }

  const raw = formToObject(formData)
  const parsed = prokerSchema.safeParse(raw)
  if (!parsed.success) return invalid(parsed.error)
  const chat = prokerChatSchema.safeParse(raw)
  if (!chat.success) return invalid(chat.error)

  const supabase = await createClient()
  const { data, error } =
    id === null
      ? await supabase.from("prokers").insert(parsed.data).select("id")
      : await supabase.from("prokers").update(parsed.data).eq("id", id).select("id")

  if (error) return dbError(error, "saveProker")
  if (!data?.length) return NO_ACCESS

  const chatMessage = await saveProkerChatId(data[0].id as string, chat.data.telegram_chat_id ?? null, id === null)
  if (chatMessage) return { ok: false, message: chatMessage }

  revalidatePath("/prokers")
  revalidatePath("/action-items")
  return { ok: true, message: id === null ? "Proker ditambahkan" : "Perubahan disimpan" }
}

/**
 * telegram_chat_id tidak bisa ditulis lewat client (column grant), jadi disimpan
 * dengan service role setelah requireAdmin. Mengembalikan pesan bila gagal.
 */
async function saveProkerChatId(prokerId: string, chatId: string | null, isNew: boolean): Promise<string | null> {
  const admin = createAdminClient()
  if (!admin) {
    return chatId === null ? null : "Proker disimpan, tapi Chat ID butuh SUPABASE_SERVICE_ROLE_KEY di server"
  }
  if (isNew && chatId === null) return null
  const { error } = await admin.from("prokers").update({ telegram_chat_id: chatId }).eq("id", prokerId)
  if (error) {
    console.error("saveProkerChatId", error.message)
    return "Proker disimpan, tapi Chat ID gagal disimpan"
  }
  return null
}

export async function deleteProker(id: string): Promise<FormState> {
  await requireAdmin()
  if (!isUuid(id)) return { ok: false, message: "Proker tidak ditemukan" }

  const supabase = await createClient()
  const { data, error } = await supabase.from("prokers").delete().eq("id", id).select("id")
  if (error) return dbError(error, "deleteProker")
  if (!data?.length) return NO_ACCESS

  revalidatePath("/prokers")
  revalidatePath("/action-items")
  return { ok: true, message: "Proker dihapus" }
}
