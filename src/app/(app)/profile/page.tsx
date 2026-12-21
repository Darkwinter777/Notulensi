import type { Metadata } from "next"
import type { ReactNode } from "react"
import { PageHeader } from "@/components/page-header"
import { requireUser } from "@/lib/data/auth"
import { createClient } from "@/lib/supabase/server"
import { botUsername, telegramConfigured } from "@/lib/telegram/client"
import { PasswordForm, ProfileForm } from "./profile-forms"
import { TelegramPanel, type TelegramSettings } from "./telegram-panel"

export const metadata: Metadata = { title: "Profil" }

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t pt-6 md:grid-cols-[240px_1fr] md:gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-[15px] font-medium">{title}</h2>
        <p className="text-sm text-text-secondary">{description}</p>
      </div>
      <div className="rounded-xl bg-card p-5 ring-1 ring-foreground/8 sm:p-6">{children}</div>
    </section>
  )
}

async function loadTelegramSettings(userId: string): Promise<TelegramSettings> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("profiles")
    .select("telegram_linked, telegram_notifications_enabled, telegram_quiet_start, telegram_quiet_end")
    .eq("id", userId)
    .maybeSingle()
  return {
    configured: telegramConfigured() && botUsername() !== null,
    linked: Boolean(data?.telegram_linked),
    enabled: data?.telegram_notifications_enabled ?? true,
    quietStart: data?.telegram_quiet_start ?? null,
    quietEnd: data?.telegram_quiet_end ?? null,
  }
}

export default async function ProfilePage() {
  const user = await requireUser()
  const telegram = await loadTelegramSettings(user.id)
  return (
    <div className="rise-in mx-auto flex w-full max-w-4xl flex-col gap-8">
      <PageHeader
        title="Profil"
        description={
          <span>
            Masuk sebagai <span className="text-foreground">{user.email}</span>
            <span className="ml-2 font-mono text-xs text-muted-foreground">{user.profile.role}</span>
          </span>
        }
      />
      <Panel title="Data diri" description="Nama ini muncul sebagai PIC dan penulis update">
        <ProfileForm fullName={user.profile.full_name} email={user.email} />
      </Panel>
      <Panel title="Password" description="Ganti password untuk akun ini">
        <PasswordForm />
      </Panel>
      <Panel title="Telegram" description="Notifikasi action item dan ringkasan harian lewat bot">
        <TelegramPanel settings={telegram} />
      </Panel>
    </div>
  )
}
