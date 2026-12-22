import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import type { CurrentUser, Profile } from "@/lib/types"

type SessionClaims = { userId: string; email: string }

/**
 * Identitas dari JWT sesi, di-cache per request.
 * getClaims memverifikasi JWT. Dengan signing key asimetris tanpa panggilan jaringan,
 * dengan secret lama ia jatuh balik ke getUser. Middleware sudah menyegarkan sesi.
 */
export const getSessionClaims = cache(async (): Promise<SessionClaims | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const userId = data?.claims.sub
  if (error || !userId) return null
  return { userId, email: data.claims.email ?? "" }
})

/** User yang sedang login beserta profilnya. Di-cache per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSessionClaims()
  if (!session) return null
  const { userId } = session
  const supabase = await createClient()

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, status, created_at")
    .eq("id", userId)
    .single()

  if (error || !profile) {
    console.error("Profil tidak ditemukan untuk user", userId, error?.message)
    return null
  }

  return { id: userId, email: session.email || profile.email || "", profile: profile as Profile }
})

/** User yang login, apa pun statusnya. Dipakai halaman /pending. */
export async function requireSignedIn(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (user) return user
  // Sesi sah tapi profil gagal dibaca: jangan ke /login, karena middleware akan
  // mengembalikannya ke /dashboard dan halaman berputar tanpa henti.
  if (await getSessionClaims()) throw new Error("Profil akun tidak bisa dibaca")
  redirect("/login")
}

/** User aktif. Pending atau ditolak diarahkan ke /pending. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await requireSignedIn()
  if (user.profile.status !== "active") redirect("/pending")
  return user
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser()
  if (user.profile.role !== "admin") redirect("/dashboard")
  return user
}
