"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { formToObject, invalid, passwordSchema, profileSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { dbError } from "./shared"

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const parsed = profileSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.full_name })
    .eq("id", user.id)
  if (error) return dbError(error, "updateProfile")

  revalidatePath("/", "layout")
  return { ok: true, message: "Profil disimpan" }
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser()
  const parsed = passwordSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    console.error("[changePassword]", error.code, error.message)
    return {
      ok: false,
      message:
        error.code === "same_password"
          ? "Password baru harus berbeda dari yang lama"
          : "Password gagal diganti. Coba lagi.",
    }
  }
  return { ok: true, message: "Password diganti" }
}
