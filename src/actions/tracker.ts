"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin, requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { todayISO } from "@/lib/dates"
import { followUpSchema, formToObject, invalid, weeklyItemSchema, weeklyPicsSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

const ITEM_NOT_FOUND: FormState = { ok: false, message: "Item tidak ditemukan" }
const PATH = "/tracker"

export async function saveFollowUp(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser()
  if (id !== null && !isUuid(id)) return { ok: false, message: "Follow up tidak ditemukan" }
  const parsed = followUpSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)
  if (parsed.data.fu_date > todayISO()) {
    return {
      ok: false,
      message: "Periksa kembali isian yang ditandai",
      fieldErrors: { fu_date: ["Tanggal FU tidak boleh di masa depan"] },
    }
  }

  const supabase = await createClient()
  const { data, error } =
    id === null
      ? await supabase.from("weekly_follow_ups").insert(parsed.data).select("id")
      : await supabase.from("weekly_follow_ups").update(parsed.data).eq("id", id).select("id")
  if (error) return dbError(error, "saveFollowUp")
  if (!data?.length) return NO_ACCESS

  revalidatePath(PATH)
  return { ok: true, message: id === null ? "Follow up dicatat" : "Perubahan disimpan" }
}

export async function deleteFollowUp(id: string): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Follow up tidak ditemukan" }
  const supabase = await createClient()
  const { data, error } = await supabase.from("weekly_follow_ups").delete().eq("id", id).select("id")
  if (error) return dbError(error, "deleteFollowUp")
  if (!data?.length) return NO_ACCESS

  revalidatePath(PATH)
  return { ok: true, message: "Follow up dihapus" }
}

export async function saveWeeklyItem(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser()
  if (id !== null && !isUuid(id)) return ITEM_NOT_FOUND
  const parsed = weeklyItemSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const values = parsed.data
  const { data, error } =
    id === null
      ? await supabase
          .from("weekly_items")
          .insert({ ...values, source_pics: values.pics, update_count: values.last_update ? 1 : 0 })
          .select("id")
      : await supabase.from("weekly_items").update(values).eq("id", id).select("id")
  if (error) return dbError(error, "saveWeeklyItem")
  if (!data?.length) return NO_ACCESS

  revalidatePath(PATH)
  return { ok: true, message: id === null ? "Item ditambahkan" : "Perubahan disimpan" }
}

export async function saveWeeklyPics(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser()
  if (!isUuid(id)) return ITEM_NOT_FOUND
  const parsed = weeklyPicsSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase.from("weekly_items").update(parsed.data).eq("id", id).select("id")
  if (error) return dbError(error, "saveWeeklyPics")
  if (!data?.length) return NO_ACCESS

  revalidatePath(PATH)
  return { ok: true, message: "PIC diperbarui" }
}

export async function deleteWeeklyItem(id: string): Promise<FormState> {
  await requireAdmin()
  if (!isUuid(id)) return ITEM_NOT_FOUND
  const supabase = await createClient()
  const { data, error } = await supabase.from("weekly_items").delete().eq("id", id).select("id")
  if (error) return dbError(error, "deleteWeeklyItem")
  if (!data?.length) return NO_ACCESS

  revalidatePath(PATH)
  return { ok: true, message: "Item dihapus" }
}
