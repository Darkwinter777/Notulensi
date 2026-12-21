import type { NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/middleware"

export async function middleware(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    // Semua path kecuali endpoint tanpa sesi (keepalive, cron, webhook Telegram), aset statis dan file gambar.
    "/((?!api/keepalive|api/cron/|api/telegram/|manifest.webmanifest|_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
