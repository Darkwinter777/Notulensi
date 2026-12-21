import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
import { APP_TIMEZONE } from "@/lib/env"

export type NotificationKind = "pic_assigned" | "meeting_published" | "digest" | "proker_request"

export type TelegramRecipient = {
  id: string
  full_name: string
  telegram_chat_id: string | null
  telegram_notifications_enabled: boolean
  telegram_quiet_start: string | null
  telegram_quiet_end: string | null
}

export const RECIPIENT_COLUMNS =
  "id, full_name, telegram_chat_id, telegram_notifications_enabled, telegram_quiet_start, telegram_quiet_end"

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

function nowMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return get("hour") * 60 + get("minute")
}

/** Jam tenang dalam zona waktu aplikasi. Mendukung rentang lewat tengah malam (22:00–06:00). */
export function isQuietNow(start: string | null, end: string | null, now = new Date()): boolean {
  if (!start || !end) return false
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (s === e) return false
  const n = nowMinutes(now)
  return s < e ? n >= s && n < e : n >= s || n < e
}

type LogTarget = {
  key: string
  kind: NotificationKind
  userId: string | null
  chatId: string
}

export type DeliveryResult = "sent" | "failed" | "duplicate" | "skipped"

/**
 * Klaim kunci idempotensi, jalankan pengiriman, lalu catat hasilnya.
 * Kunci yang sudah terkirim tidak dikirim ulang; kunci yang gagal boleh dicoba lagi.
 */
export async function deliver(
  admin: SupabaseClient,
  target: LogTarget,
  send: () => Promise<unknown>,
): Promise<DeliveryResult> {
  const row = { idempotency_key: target.key, kind: target.kind, user_id: target.userId, chat_id: target.chatId }
  const { data: claimed, error } = await admin
    .from("notification_logs")
    .upsert(row, { onConflict: "idempotency_key", ignoreDuplicates: true })
    .select("id")
  if (error) {
    console.error("[telegram.deliver.claim]", error.code, error.message)
    return "failed"
  }

  if (!claimed?.length) {
    // Sudah pernah diklaim. Ambil alih hanya bila percobaan sebelumnya gagal.
    const { data: retry } = await admin
      .from("notification_logs")
      .update({ status: "pending", error: null })
      .eq("idempotency_key", target.key)
      .eq("status", "failed")
      .select("id")
    if (!retry?.length) return "duplicate"
  }

  try {
    await send()
    await admin
      .from("notification_logs")
      .update({ status: "sent", sent_at: new Date().toISOString(), error: null })
      .eq("idempotency_key", target.key)
    return "sent"
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error("[telegram.deliver.send]", target.kind, message)
    await admin
      .from("notification_logs")
      .update({ status: "failed", error: message.slice(0, 500) })
      .eq("idempotency_key", target.key)
    return "failed"
  }
}

/** Catat notifikasi yang sengaja tidak dikirim (misalnya user mematikan notifikasi). */
export async function logSkipped(admin: SupabaseClient, target: LogTarget, reason: string): Promise<DeliveryResult> {
  await admin
    .from("notification_logs")
    .upsert(
      { idempotency_key: target.key, kind: target.kind, user_id: target.userId, chat_id: target.chatId, status: "skipped", error: reason },
      { onConflict: "idempotency_key", ignoreDuplicates: true },
    )
  return "skipped"
}
