"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { formToObject, invalid, meetingSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

export async function createMeeting(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const parsed = meetingSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("meetings")
    .insert({ ...parsed.data, created_by: user.id })
    .select("id")
    .single()

  if (error) return dbError(error, "createMeeting")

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
    .update(parsed.data)
    .eq("id", id)
    .select("id")

  if (error) return dbError(error, "updateMeeting")
  if (!data?.length) return NO_ACCESS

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
