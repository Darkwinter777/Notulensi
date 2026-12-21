"use server"

import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { requireAdmin, requireUser } from "@/lib/data/auth"
import { siteOrigin } from "@/lib/site-url"
import { notifyProkerRequest, safely } from "@/lib/telegram/notify"
import { formToObject, invalid, prokerDecisionSchema, prokerRequestSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

export async function submitProkerRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser()
  const parsed = prokerRequestSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { data, error } = await supabase.from("proker_requests").insert(parsed.data).select("id")
  if (error) {
    if (error.code === "23505") return { ok: false, fieldErrors: { name: ["Sudah ada pengajuan dengan nama ini yang menunggu keputusan"] } }
    return dbError(error, "submitProkerRequest")
  }
  if (!data?.length) return NO_ACCESS

  const requestId = data[0].id as string
  const origin = await siteOrigin()
  after(() => safely("proker_request", () => notifyProkerRequest({ requestId, origin })))

  revalidatePath("/prokers")
  return { ok: true, message: "Pengajuan terkirim ke admin" }
}

export async function decideProkerRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin()
  const parsed = prokerDecisionSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const { request_id, decision, decision_note } = parsed.data
  const supabase = await createClient()
  const { error } = await supabase.rpc("decide_proker_request", {
    p_request_id: request_id,
    p_approve: decision === "approve",
    p_note: decision_note ?? null,
  })
  if (error) {
    if (error.code === "P0002") return { ok: false, message: "Pengajuan tidak ditemukan" }
    if (error.code === "23505") return { ok: false, message: "Proker dengan nama ini sudah ada" }
    return dbError(error, "decideProkerRequest")
  }

  revalidatePath("/prokers")
  revalidatePath("/action-items")
  return { ok: true, message: decision === "approve" ? "Pengajuan disetujui, proker dibuat" : "Pengajuan ditolak" }
}
