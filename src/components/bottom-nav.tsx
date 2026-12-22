"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  CalendarClock,
  CalendarPlus,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  ListPlus,
  PhoneCall,
  Plus,
  type LucideIcon,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { NavUser } from "@/components/app-nav"
import { cn } from "@/lib/utils"

type Tab = { href: string; label: string; icon: LucideIcon }

const LEFT: Tab[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tracker", label: "Tracker", icon: ClipboardCheck },
  { href: "/meetings", label: "Meeting", icon: CalendarClock },
]
const RIGHT: Tab[] = [
  { href: "/action-items", label: "Action", icon: ListChecks },
  { href: "/prokers", label: "Proker", icon: FolderKanban },
]

/** Navigasi bawah untuk layar di bawah md. Profil ada di menu header. Target sentuh minimal 44x44. */
export function BottomNav({ user }: { user: NavUser }) {
  const pathname = usePathname()
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  const renderTab = (tab: Tab) => {
    const active = isActive(tab.href)
    const Icon = tab.icon
    const badge = tab.href === "/action-items" ? user.openCount : 0
    return (
      <li key={tab.href} className="flex-1">
        <Link
          href={tab.href}
          aria-current={active ? "page" : undefined}
          aria-label={badge > 0 ? `${tab.label}, ${badge} terbuka` : undefined}
          className={cn(
            "flex h-full min-h-11 flex-col items-center justify-center gap-1 text-[11px] leading-none transition-colors duration-150",
            active ? "font-medium text-ink" : "text-muted-foreground",
          )}
        >
          <span className="relative">
            <Icon className="size-5" strokeWidth={1.5} aria-hidden />
            {badge > 0 ? (
              <span
                aria-hidden
                className="absolute -top-1.5 left-3 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink-strong px-1 text-[10px] font-semibold text-white tabular"
              >
                {badge > 99 ? "99+" : badge}
              </span>
            ) : null}
          </span>
          {tab.label}
        </Link>
      </li>
    )
  }

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="flex h-[var(--bottom-nav-h)] items-stretch px-1">
        {LEFT.map(renderTab)}
        <li className="flex flex-1 items-center justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Buat baru"
              className="flex size-11 items-center justify-center rounded-full bg-ink-strong text-white shadow-[var(--shadow-lift)] transition-transform duration-150 active:scale-95"
            >
              <Plus className="size-5" strokeWidth={2} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" className="w-52">
              <DropdownMenuItem render={<Link href="/meetings/new" />} className="min-h-11">
                <CalendarPlus strokeWidth={1.5} />
                Meeting baru
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/action-items?new=1" />} className="min-h-11">
                <ListPlus strokeWidth={1.5} />
                Action item baru
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/tracker?fu=1" />} className="min-h-11">
                <PhoneCall strokeWidth={1.5} />
                Catat follow up
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
        {RIGHT.map(renderTab)}
      </ul>
    </nav>
  )
}
