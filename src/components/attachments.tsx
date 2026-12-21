"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Download, FileText, ImageIcon, Loader2, Paperclip, X } from "lucide-react"
import { deleteAttachment, prepareAttachmentUpload, recordAttachment } from "@/actions/attachments"
import { ConfirmDelete } from "@/components/confirm-delete"
import { Button } from "@/components/ui/button"
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_BUCKET,
  checkAttachment,
  formatBytes,
  type Attachment,
} from "@/lib/attachments"
import { formatDateTime } from "@/lib/dates"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

type Purpose = "general" | "closing"

async function uploadOne(actionItemId: string, file: File, purpose: Purpose): Promise<string | null> {
  const local = checkAttachment(file)
  if ("error" in local) return `${file.name}: ${local.error}`

  const prep = await prepareAttachmentUpload(actionItemId, { name: file.name, size: file.size, type: file.type })
  if (!prep.ok) return `${file.name}: ${prep.message}`

  const { error } = await createClient()
    .storage.from(ATTACHMENT_BUCKET)
    .uploadToSignedUrl(prep.path, prep.token, file, { contentType: prep.contentType })
  if (error) return `${file.name}: unggahan gagal`

  const saved = await recordAttachment({ actionItemId, path: prep.path, fileName: file.name, purpose })
  return saved.ok ? null : `${file.name}: ${saved.message ?? "gagal disimpan"}`
}

/** Tombol pilih file. File langsung diunggah ke Storage lewat signed URL, tidak lewat server aplikasi. */
export function AttachmentUploader({
  actionItemId,
  purpose = "general",
  label = "Lampirkan file",
  className,
}: {
  actionItemId: string
  purpose?: Purpose
  label?: string
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function handleFiles(list: FileList | null) {
    const files = Array.from(list ?? [])
    if (!files.length) return
    setBusy(true)
    const errors: string[] = []
    for (const file of files) {
      const err = await uploadOne(actionItemId, file, purpose).catch(() => `${file.name}: unggahan gagal`)
      if (err) errors.push(err)
    }
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ""
    errors.forEach((e) => toast.error(e))
    const uploaded = files.length - errors.length
    if (uploaded > 0) {
      toast.success(uploaded === 1 ? "Lampiran ditambahkan" : `${uploaded} lampiran ditambahkan`)
      router.refresh()
    }
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => handleFiles(e.target.files)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-11 self-start md:h-8"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Paperclip strokeWidth={1.5} />}
        {busy ? "Mengunggah" : label}
      </Button>
      <p className="text-xs text-muted-foreground">Gambar, PDF, dokumen Office, TXT atau CSV. Maksimal 10 MB per file</p>
    </div>
  )
}

export function AttachmentList({
  attachments,
  userId,
  isAdmin,
}: {
  attachments: Attachment[]
  userId: string
  isAdmin: boolean
}) {
  if (!attachments.length) return <p className="text-sm text-muted-foreground">Belum ada lampiran</p>
  return (
    <ul className="flex flex-col divide-y">
      {attachments.map((a) => {
        const Icon = a.mime_type.startsWith("image/") ? ImageIcon : FileText
        const removable = a.uploaded_by === userId || isAdmin
        return (
          <li key={a.id} className="flex items-center gap-3 py-2.5">
            <Icon className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              <a
                href={`/api/attachments/${a.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-sm text-foreground underline-offset-4 hover:underline"
              >
                {a.file_name}
              </a>
              <span className="truncate font-mono text-xs text-muted-foreground tabular">
                {formatBytes(a.size_bytes)} · {a.uploader?.full_name ?? "Pengguna dihapus"} · {formatDateTime(a.created_at)}
                {a.purpose === "closing" ? " · bukti penutupan" : ""}
              </span>
            </div>
            <a
              href={`/api/attachments/${a.id}?download=1`}
              aria-label={`Unduh ${a.file_name}`}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:size-8"
            >
              <Download className="size-4" strokeWidth={1.5} />
            </a>
            {removable ? (
              <ConfirmDelete
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Hapus ${a.file_name}`} className="size-11 md:size-8">
                    <X strokeWidth={1.5} />
                  </Button>
                }
                title="Hapus lampiran ini?"
                description="File akan dihapus permanen dari penyimpanan."
                action={deleteAttachment.bind(null, a.id)}
              />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
