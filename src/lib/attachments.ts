/** Aturan lampiran yang dipakai bersama oleh client dan server. Harus sama dengan migration 000006. */
export const ATTACHMENT_BUCKET = "attachments"
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_ITEM = 20

/** Ekstensi yang diizinkan beserta MIME resminya. MIME ditentukan dari ekstensi, bukan dari browser. */
export const ATTACHMENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
}

/** MIME lain yang kadang dikirim browser untuk ekstensi yang sama (misalnya CSV di Windows). */
const MIME_ALIASES: Record<string, string[]> = {
  csv: ["application/vnd.ms-excel", "text/plain"],
  jpg: ["image/pjpeg"],
  jpeg: ["image/pjpeg"],
}

export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES)
  .map((ext) => `.${ext}`)
  .join(",")

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".")
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase()
}

/** Kembalikan MIME resmi bila file diizinkan, atau pesan error. */
export function checkAttachment(file: { name: string; size: number; type: string }): { mime: string } | { error: string } {
  const ext = extensionOf(file.name)
  const mime = ATTACHMENT_TYPES[ext]
  if (!mime) return { error: "Jenis file tidak didukung. Pakai gambar, PDF, dokumen Office, TXT atau CSV" }
  if (file.type && file.type !== mime && !(MIME_ALIASES[ext] ?? []).includes(file.type)) {
    return { error: "Isi file tidak cocok dengan ekstensinya" }
  }
  if (file.size <= 0) return { error: "File kosong" }
  if (file.size > MAX_ATTACHMENT_BYTES) return { error: "Ukuran file maksimal 10 MB" }
  return { mime }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export type Attachment = {
  id: string
  action_item_id: string
  purpose: "general" | "closing"
  file_name: string
  mime_type: string
  size_bytes: number
  uploaded_by: string
  created_at: string
  uploader: { id: string; full_name: string } | null
}
