import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

/**
 * Tujuan link konfirmasi email. Mendukung dua format:
 * - ?code=...                     (template email bawaan Supabase, alur PKCE)
 * - ?token_hash=...&type=signup   (template email kustom)
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type") as EmailOtpType | null

  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}/dashboard`)
    console.error("[auth/confirm] exchangeCodeForSession", error.message)
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) return NextResponse.redirect(`${origin}/dashboard`)
    console.error("[auth/confirm] verifyOtp", error.message)
  }

  return NextResponse.redirect(`${origin}/login?error=confirm`)
}
