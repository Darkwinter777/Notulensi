"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import {
  ATTACHMENT_BUCKET,
  MAX_ATTACHMENTS_PER_ITEM,
  ATTACHMENT_TYPES,
  checkAttachment,
  extensionOf,
} from "@/lib/attachments"
import { canEditActionItem } from "@/lib/action-item-rules"
import { requireUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { createClient } from "@/lib/supabase/server"
import type { ActionItem, FormState } from "@/lib/types"
import { NO_ACCESS, dbError } from "./shared"

type PrepareResult = { ok: true; path: string; token: string; contentType: string } | { ok: false; message: string }

const fileMetaSchema = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().nonnegative(),
  type: z.string().max(200),
})

const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.([a-z]{3,4})$/

/** Langkah 1: cek izin dan file, lalu buat signed upload URL. File dikirim browser langsung ke Storage. */
export async function prepareAttachmentUpload(actionItemId: string, meta: unknown): Promise<PrepareResult> {
  const user = await requireUser()
  if (!isUuid(actionItemId)) return { ok: false, message: "Action item tidak ditemukan" }
  const parsed = fileMetaSchema.safeParse(meta)
  if (!parsed.success) return { ok: false, message: "Data file tidak valid" }
  const check = checkAttachment(parsed.data)
  if ("error" in check) return { ok: false, message: check.error }

  const supabase = await createClient()
  const { data: item } = await supabase
    .from("action_items")
    .select("id, created_by, pic_id")
    .eq("id", actionItemId)
    .maybeSingle()
  if (!item) return { ok: false, message: "Action item tidak ditemukan" }
  if (!canEditActionItem(item as Pick<ActionItem, "created_by" | "pic_id">, user)) return { ok: false, message: NO_ACCESS.message! }

  const { count } = await supabase
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("action_item_id", actionItemId)
  if ((count ?? 0) >= MAX_ATTACHMENTS_PER_ITEM) {
    return { ok: false, message: `Maksimal ${MAX_ATTACHMENTS_PER_ITEM} lampiran per action item` }
  }

  const path = `${actionItemId}/${randomUUID()}.${extensionOf(parsed.data.name)}`
  const { data, error } = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUploadUrl(path)
  if (error || !data) {
    console.error("prepareAttachmentUpload", error?.message)
    return { ok: false, message: "Gagal menyiapkan unggahan. Coba lagi" }
  }
  return { ok: true, path: data.path, token: data.token, contentType: check.mime }
}

const recordSchema = z.object({
  actionItemId: z.uuid(),
  path: z.string().regex(PATH_RE),
  fileName: z.string().trim().min(1).max(200),
  purpose: z.enum(["general", "closing"]),
})

/** Langkah 2: setelah unggahan selesai, cek objek yang benar-benar tersimpan lalu catat di tabel. */
export async function recordAttachment(input: unknown): Promise<FormState> {
  await requireUser()
  const parsed = recordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Data lampiran tidak valid" }
  const { actionItemId, path, fileName, purpose } = parsed.data
  if (!path.startsWith(`${actionItemId}/`)) return { ok: false, message: "Data lampiran tidak valid" }

  const supabase = await createClient()
  const storage = supabase.storage.from(ATTACHMENT_BUCKET)
  const objectName = path.slice(actionItemId.length + 1)
  const { data: listed } = await storage.list(actionItemId, { search: objectName, limit: 1 })
  const object = listed?.find((o) => o.name === objectName)
  const size = Number(object?.metadata?.size ?? 0)
  const ext = extensionOf(path)
  const mime = ATTACHMENT_TYPES[ext]
  const check = checkAttachment({ name: fileName, size, type: String(object?.metadata?.mimetype ?? "") })

  // Nama asli harus berekstensi sama dengan objek yang diunggah.
  if (!object || !mime || "error" in check || check.mime !== mime) {
    await storage.remove([path])
    return { ok: false, message: "error" in check ? check.error : "File tidak ditemukan setelah diunggah" }
  }

  const { error } = await supabase.from("attachments").insert({
    action_item_id: actionItemId,
    purpose,
    storage_path: path,
    file_name: fileName,
    mime_type: mime,
    size_bytes: size,
  })
  if (error) {
    await storage.remove([path])
    return dbError(error, "recordAttachment")
  }

  revalidatePath(`/action-items/${actionItemId}`)
  return { ok: true, message: "Lampiran ditambahkan" }
}

export async function deleteAttachment(id: string): Promise<FormState> {
  const user = await requireUser()
  if (!isUuid(id)) return { ok: false, message: "Lampiran tidak ditemukan" }

  const supabase = await createClient()
  const { data: row } = await supabase
    .from("attachments")
    .select("id, action_item_id, storage_path, uploaded_by")
    .eq("id", id)
    .maybeSingle()
  if (!row) return { ok: false, message: "Lampiran tidak ditemukan" }
  if (row.uploaded_by !== user.id && user.profile.role !== "admin") return NO_ACCESS

  const { error: storageError } = await supabase.storage.from(ATTACHMENT_BUCKET).remove([row.storage_path as string])
  if (storageError) {
    console.error("deleteAttachment storage", storageError.message)
    return { ok: false, message: "Gagal menghapus file. Coba lagi" }
  }
  const { data, error } = await supabase.from("attachments").delete().eq("id", id).select("id")
  if (error) return dbError(error, "deleteAttachment")
  if (!data?.length) return NO_ACCESS

  revalidatePath(`/action-items/${row.action_item_id}`)
  return { ok: true, message: "Lampiran dihapus" }
}
