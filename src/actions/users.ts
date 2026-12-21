"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin } from "@/lib/data/auth"
import { roleSchema, statusSchema } from "@/lib/validation"
import type { FormState, ProfileStatus, Role } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

export async function changeUserRole(userId: string, role: Role): Promise<FormState> {
  const admin = await requireAdmin()
  const parsed = roleSchema.safeParse({ user_id: userId, role })
  if (!parsed.success) return { ok: false, message: "Data tidak valid" }

  if (parsed.data.user_id === admin.id && parsed.data.role !== "admin") {
    return { ok: false, message: "Kamu tidak bisa mencabut role admin milikmu sendiri" }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.user_id)
    .select("id")

  if (error) return dbError(error, "changeUserRole")
  if (!data?.length) return NO_ACCESS

  revalidatePath("/users")
  return { ok: true, message: "Role diperbarui" }
}

const STATUS_MESSAGE: Record<ProfileStatus, string> = {
  active: "Akun disetujui",
  rejected: "Pendaftaran ditolak",
  pending: "Akun dikembalikan ke antrean",
}

/** Setujui atau tolak pendaftar. Hanya admin aktif (dicek lagi oleh RLS dan guard_profile_update). */
export async function setUserStatus(userId: string, status: ProfileStatus): Promise<FormState> {
  const admin = await requireAdmin()
  const parsed = statusSchema.safeParse({ user_id: userId, status })
  if (!parsed.success) return { ok: false, message: "Data tidak valid" }
  if (parsed.data.user_id === admin.id) {
    return { ok: false, message: "Kamu tidak bisa mengubah status akunmu sendiri" }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("profiles")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.user_id)
    .select("id")

  if (error) return dbError(error, "setUserStatus")
  if (!data?.length) return NO_ACCESS

  revalidatePath("/users")
  revalidatePath("/", "layout")
  return { ok: true, message: STATUS_MESSAGE[parsed.data.status] }
}
