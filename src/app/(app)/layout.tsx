import { MobileHeader, Sidebar, type NavUser } from "@/components/app-nav"
import { requireUser } from "@/lib/data/auth"
import { createClient } from "@/lib/supabase/server"
import { OPEN_STATUSES } from "@/lib/types"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()

  // Jumlah action item terbuka milik user, tampil di samping menu.
  const supabase = await createClient()
  const { count } = await supabase
    .from("action_items")
    .select("id", { count: "exact", head: true })
    .eq("pic_id", user.id)
    .in("status", [...OPEN_STATUSES])

  const navUser: NavUser = {
    fullName: user.profile.full_name || user.email,
    email: user.email,
    role: user.profile.role,
    openCount: count ?? 0,
  }

  return (
    <div className="flex min-h-dvh">
      <Sidebar user={navUser} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader user={navUser} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  )
}
