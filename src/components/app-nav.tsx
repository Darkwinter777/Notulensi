"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import {
  CalendarClock,
  ChevronsUpDown,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react"
import { signOut } from "@/actions/auth"
import { Brand } from "@/components/brand"
import { SearchTrigger } from "@/components/command-palette"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import type { Role } from "@/lib/types"
import { cn } from "@/lib/utils"

type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean }

const WORK: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tracker", label: "Tracker weekly", icon: ClipboardCheck },
  { href: "/meetings", label: "Meeting", icon: CalendarClock },
  { href: "/action-items", label: "Action item", icon: ListChecks },
]

const SETUP: NavItem[] = [
  { href: "/prokers", label: "Proker", icon: FolderKanban },
  { href: "/users", label: "Pengguna", icon: Users, adminOnly: true },
]

export type NavUser = {
  fullName: string
  email: string
  role: Role
  openCount: number
  /** Jumlah pendaftar yang menunggu persetujuan. Selalu 0 untuk member. */
  pendingCount: number
}

function badgeCount(href: string, user: NavUser): number {
  if (href === "/action-items") return user.openCount
  if (href === "/users") return user.pendingCount
  return 0
}

function NavLinks({ user, onNavigate }: { user: NavUser; onNavigate?: () => void }) {
  const pathname = usePathname()
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  const renderItem = (item: NavItem) => {
    const active = isActive(item.href)
    const Icon = item.icon
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150",
          active
            ? "bg-ink-soft font-medium text-accent-foreground"
            : "text-text-secondary hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className={cn("size-4", active ? "text-ink" : "text-muted-foreground")} strokeWidth={1.5} />
        <span className="flex-1">{item.label}</span>
        {badgeCount(item.href, user) > 0 ? (
          <span
            className={cn(
              "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular",
              active ? "bg-ink-strong text-white" : "bg-muted text-text-secondary",
            )}
          >
            {badgeCount(item.href, user)}
          </span>
        ) : null}
      </Link>
    )
  }

  return (
    <nav aria-label="Navigasi utama" className="flex flex-col">
      <div className="flex flex-col gap-1">{WORK.map(renderItem)}</div>
      <p className="mt-6 mb-2 px-2.5 text-xs font-medium text-muted-foreground">Pengaturan</p>
      <div className="flex flex-col gap-1">
        {SETUP.filter((i) => !i.adminOnly || user.role === "admin").map(renderItem)}
      </div>
    </nav>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("")
}

// id tetap: id otomatis dari useId bisa berbeda antara server dan klien saat halaman di-stream.
function UserMenu({ id, user }: { id: string; user: NavUser }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        id={id}
        render={
          <button
            type="button"
            className="flex h-12 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors duration-150 hover:bg-muted"
          />
        }
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-soft text-xs font-semibold text-accent-foreground">
          {initials(user.fullName) || "?"}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{user.fullName}</span>
          <span className="truncate text-xs text-muted-foreground">
            {user.role === "admin" ? "Admin" : "Member"}
          </span>
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <div className="px-2 py-1.5 text-xs text-muted-foreground">{user.email}</div>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/profile" />}>
          <UserRound strokeWidth={1.5} />
          Profil
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut strokeWidth={1.5} />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Sidebar({ user }: { user: NavUser }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[256px] shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
      <div className="flex h-9 items-center px-2.5">
        <Brand />
      </div>
      <SearchTrigger className="mt-5" />
      <div className="mt-4 flex-1 overflow-y-auto">
        <NavLinks user={user} />
      </div>
      <div className="border-t pt-3">
        <UserMenu id="user-menu-sidebar" user={user} />
      </div>
    </aside>
  )
}

export function MobileHeader({ user }: { user: NavUser }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur lg:hidden">
      <Brand />
      <div className="flex items-center gap-1">
      <SearchTrigger variant="icon" />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger id="mobile-menu-trigger" render={<Button variant="ghost" size="icon" aria-label="Buka menu" className="size-11" />}>
          <Menu strokeWidth={1.5} />
        </SheetTrigger>
        <SheetContent side="left" className="flex w-[280px] flex-col gap-0 bg-sidebar px-3 py-4">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="flex h-9 items-center px-2.5">
            <Brand />
          </div>
          <div className="mt-6 flex-1">
            <NavLinks user={user} onNavigate={() => setOpen(false)} />
          </div>
          <UserMenu id="user-menu-sheet" user={user} />
        </SheetContent>
      </Sheet>
      </div>
    </header>
  )
}
