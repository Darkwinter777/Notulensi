import { timingSafeEqual } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import { getPublicEnv } from "@/lib/env"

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

  const { supabaseUrl, supabaseAnonKey } = getPublicEnv()
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // Query ringan ke database. Tanpa sesi, RLS mengembalikan nol baris, tapi
  // permintaannya tetap tercatat sebagai aktivitas project.
  const { error } = await supabase.from("prokers").select("id", { head: true, count: "exact" })

  if (error) {
    console.error("[keepalive]", error.code, error.message)
    return Response.json({ ok: false }, { status: 503 })
  }
  return Response.json({ ok: true, at: new Date().toISOString() })
}
