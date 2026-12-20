import { timingSafeEqual } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"

// Dipanggil Vercel Cron sekali sehari supaya project Supabase (paket gratis)
// tidak di-pause karena tidak ada aktivitas selama 7 hari.
export const dynamic = "force-dynamic"

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false }, { status: 401 })
  }

  // Role anon tidak punya akses ke tabel, jadi pakai service role (server saja).
  // Hanya menghitung baris, tidak ada data yang dikembalikan ke pemanggil.
  const supabase = createAdminClient()
  if (!supabase) {
    console.error("[keepalive] SUPABASE_SERVICE_ROLE_KEY belum diisi")
    return Response.json({ ok: false }, { status: 500 })
  }

  const { error } = await supabase.from("prokers").select("id", { head: true, count: "exact" })

  if (error) {
    console.error("[keepalive]", error.code, error.message, error.details)
    return Response.json({ ok: false }, { status: 503 })
  }
  return Response.json({ ok: true, at: new Date().toISOString() })
}
