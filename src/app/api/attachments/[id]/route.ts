import { NextResponse, type NextRequest } from "next/server"
import { ATTACHMENT_BUCKET } from "@/lib/attachments"
import { getCurrentUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

/** Signed URL berumur pendek supaya tautan lama di riwayat browser cepat kedaluwarsa. */
const SIGNED_URL_SECONDS = 60

/** Buka atau unduh lampiran. Akses dicek RLS (user aktif), lalu dialihkan ke signed URL. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getCurrentUser()
  if (!user || user.profile.status !== "active") return new NextResponse("Unauthorized", { status: 401 })
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 })

  const supabase = await createClient()
  const { data: row } = await supabase
    .from("attachments")
    .select("storage_path, file_name")
    .eq("id", id)
    .maybeSingle()
  if (!row) return new NextResponse("Not found", { status: 404 })

  const download = request.nextUrl.searchParams.get("download") === "1"
  const { data, error } = await supabase.storage
    .from(ATTACHMENT_BUCKET)
    .createSignedUrl(row.storage_path as string, SIGNED_URL_SECONDS, download ? { download: row.file_name as string } : undefined)
  if (error || !data) {
    console.error("attachment signed url", error?.message)
    return new NextResponse("Gagal membuka lampiran", { status: 502 })
  }

  const response = NextResponse.redirect(data.signedUrl, 302)
  response.headers.set("Cache-Control", "no-store")
  return response
}
