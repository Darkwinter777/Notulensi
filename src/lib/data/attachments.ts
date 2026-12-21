import "server-only"
import type { Attachment } from "@/lib/attachments"
import { createClient } from "@/lib/supabase/server"

export async function listAttachments(actionItemId: string): Promise<Attachment[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("attachments")
    .select(
      "id, action_item_id, purpose, file_name, mime_type, size_bytes, uploaded_by, created_at, uploader:profiles!attachments_uploaded_by_fkey(id, full_name)",
    )
    .eq("action_item_id", actionItemId)
    .order("created_at", { ascending: true })
  if (error) {
    console.error("listAttachments", error.message)
    return []
  }
  return (data ?? []) as unknown as Attachment[]
}
