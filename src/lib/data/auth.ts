import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import type { CurrentUser, Profile } from "@/lib/types"

/** User yang sedang login beserta profilnya. Di-cache per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .eq("id", user.id)
    .single()

  if (error || !profile) {
    console.error("Profil tidak ditemukan untuk user", user.id, error?.message)
    return null
  }

  return { id: user.id, email: user.email ?? "", profile: profile as Profile }
})

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) redirect("/login")
  return user
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser()
  if (user.profile.role !== "admin") redirect("/dashboard")
  return user
}
