"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { formToObject, invalid, prokerSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

export async function saveProker(
  id: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin()
  if (id !== null && !isUuid(id)) return { ok: false, message: "Proker tidak ditemukan" }

  const parsed = prokerSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } =
    id === null
      ? await supabase.from("prokers").insert(parsed.data).select("id")
      : await supabase.from("prokers").update(parsed.data).eq("id", id).select("id")

  if (error) return dbError(error, "saveProker")
  if (!data?.length) return NO_ACCESS

  revalidatePath("/prokers")
  revalidatePath("/action-items")
  return { ok: true, message: id === null ? "Proker ditambahkan" : "Perubahan disimpan" }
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
