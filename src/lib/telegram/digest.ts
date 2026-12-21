import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { addDays, formatDate, todayISO } from "@/lib/dates"
import { escapeHtml, sendMessage } from "./client"
import { RECIPIENT_COLUMNS, deliver, isQuietNow, type TelegramRecipient } from "./delivery"

const OPEN_STATUSES = ["Not Started", "In Progress", "On Hold"]
const LOOKAHEAD_DAYS = 3
const MAX_PER_SECTION = 10

type DigestItem = { id: string; title: string; deadline: string; pic_id: string }

type Section = { label: string; items: DigestItem[] }

export type DigestSummary = { users: number; sent: number; skipped: number; failed: number; empty: number }

function groupItems(items: DigestItem[], today: string): Section[] {
  const tomorrow = addDays(today, 1)
  const sections: Section[] = [
    { label: "Terlambat", items: items.filter((i) => i.deadline < today) },
    { label: "Hari ini", items: items.filter((i) => i.deadline === today) },
    { label: "Besok (H-1)", items: items.filter((i) => i.deadline === tomorrow) },
    { label: `Sampai H-${LOOKAHEAD_DAYS}`, items: items.filter((i) => i.deadline > tomorrow) },
  ]
  return sections.filter((s) => s.items.length > 0)
}

function renderDigest(name: string, sections: Section[], origin: string, today: string): string {
  const lines = [`<b>Ringkasan action item · ${formatDate(today)}</b>`, `Halo ${escapeHtml(name)}`]
  for (const section of sections) {
    lines.push("", `<b>${section.label} (${section.items.length})</b>`)
    for (const item of section.items.slice(0, MAX_PER_SECTION)) {
      const href = `${origin}/action-items/${item.id}`
      lines.push(`• <a href="${href}">${escapeHtml(item.title)}</a> · ${formatDate(item.deadline)}`)
    }
    const rest = section.items.length - MAX_PER_SECTION
    if (rest > 0) lines.push(`dan ${rest} lainnya`)
  }
  lines.push("", `<a href="${origin}/action-items?status=open">Lihat semua di aplikasi</a>`)
  return lines.join("\n")
}

/**
 * Satu pesan per user aktif yang terhubung: Terlambat, Hari ini, H-1, sampai H-3.
 * Menghormati mute dan jam tenang. Kegagalan satu user tidak menghentikan user lain.
 */
export async function runDigest(admin: SupabaseClient, origin: string): Promise<DigestSummary> {
  const today = todayISO()
  const summary: DigestSummary = { users: 0, sent: 0, skipped: 0, failed: 0, empty: 0 }

  const { data: users, error } = await admin
    .from("profiles")
    .select(RECIPIENT_COLUMNS)
    .eq("status", "active")
    .eq("telegram_notifications_enabled", true)
    .not("telegram_chat_id", "is", null)
  if (error) throw new Error(`Gagal memuat penerima: ${error.message}`)
  const recipients = (users ?? []) as TelegramRecipient[]
  summary.users = recipients.length
  if (recipients.length === 0) return summary

  const { data: rows, error: itemsError } = await admin
    .from("action_items")
    .select("id, title, deadline, pic_id")
    .in("pic_id", recipients.map((r) => r.id))
    .in("status", OPEN_STATUSES)
    .not("deadline", "is", null)
    .lte("deadline", addDays(today, LOOKAHEAD_DAYS))
    .order("deadline", { ascending: true })
  if (itemsError) throw new Error(`Gagal memuat action item: ${itemsError.message}`)

  const byUser = new Map<string, DigestItem[]>()
  for (const item of (rows ?? []) as DigestItem[]) {
    byUser.set(item.pic_id, [...(byUser.get(item.pic_id) ?? []), item])
  }

  for (const user of recipients) {
    try {
      const sections = groupItems(byUser.get(user.id) ?? [], today)
      if (sections.length === 0) {
        summary.empty++
        continue
      }
      // Jam tenang: lewati tanpa mencatat, supaya pemanggilan ulang di luar jam tenang masih bisa mengirim.
      if (isQuietNow(user.telegram_quiet_start, user.telegram_quiet_end)) {
        summary.skipped++
        continue
      }
      const chatId = user.telegram_chat_id as string
      const result = await deliver(
        admin,
        { key: `digest:${user.id}:${today}`, kind: "digest", userId: user.id, chatId },
        () => sendMessage(chatId, renderDigest(user.full_name, sections, origin, today)),
      )
      if (result === "sent") summary.sent++
      else if (result === "failed") summary.failed++
      else summary.skipped++
    } catch (err) {
      summary.failed++
      console.error("[telegram.digest.user]", user.id, err instanceof Error ? err.message : err)
    }
  }
  return summary
}
