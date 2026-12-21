import { isCronAuthorized } from "@/lib/cron-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { telegramConfigured } from "@/lib/telegram/client"
import { runDigest } from "@/lib/telegram/digest"

// Dipanggil pg_cron (lihat docs/sql/pg_cron_telegram_digest.example.sql) atau scheduler lain.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

function origin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL
  return configured ? configured.replace(/\/$/, "") : new URL(request.url).origin
}

export async function POST(request: Request) {
  if (!isCronAuthorized(request)) {
    return Response.json({ ok: false }, { status: 401 })
  }
  const admin = createAdminClient()
  if (!admin || !telegramConfigured()) {
    console.error("[telegram-digest] SUPABASE_SERVICE_ROLE_KEY atau TELEGRAM_BOT_TOKEN belum diisi")
    return Response.json({ ok: false }, { status: 503 })
  }

  try {
    const summary = await runDigest(admin, origin(request))
    return Response.json({ ok: true, ...summary })
  } catch (err) {
    console.error("[telegram-digest]", err instanceof Error ? err.message : err)
    return Response.json({ ok: false }, { status: 500 })
  }
}
