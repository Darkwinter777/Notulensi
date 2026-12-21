import { MobileHeader, Sidebar, type NavUser } from "@/components/app-nav"
import { BottomNav } from "@/components/bottom-nav"
import { CommandPalette } from "@/components/command-palette"
import { getSessionClaims, requireUser } from "@/lib/data/auth"
import { createClient } from "@/lib/supabase/server"
import { OPEN_STATUSES } from "@/lib/types"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Profil dan jumlah action item terbuka diambil bersamaan, bukan berurutan.
  const session = await getSessionClaims()
  const supabase = await createClient()
  const [user, { count }, { count: pendingCount }] = await Promise.all([
    requireUser(),
    supabase
      .from("action_items")
      .select("id", { count: "exact", head: true })
      .eq("pic_id", session?.userId ?? "")
      .in("status", [...OPEN_STATUSES]),
    // Hanya ditampilkan untuk admin, tapi diambil bersamaan supaya tidak menambah waktu tunggu.
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ])

  const navUser: NavUser = {
    fullName: user.profile.full_name || user.email,
    email: user.email,
    role: user.profile.role,
    openCount: count ?? 0,
    pendingCount: user.profile.role === "admin" ? (pendingCount ?? 0) : 0,
  }

  return (
    <div className="flex min-h-dvh">
      <Sidebar user={navUser} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader user={navUser} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-bottom-nav sm:px-8 sm:pt-8 md:pb-8">{children}</main>
      </div>
      <BottomNav user={navUser} />
      <CommandPalette />
    </div>
  )
}
