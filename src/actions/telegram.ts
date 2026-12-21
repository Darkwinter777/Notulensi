"use server"

import { createHash, randomBytes } from "node:crypto"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { botUsername } from "@/lib/telegram/client"
import { formToObject, invalid, telegramPrefsSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"
import { dbError } from "./shared"

export type TelegramLinkResult = { ok: true; url: string } | { ok: false; message: string }

/** Buat token sekali pakai (15 menit) lalu kembalikan deep link t.me/<bot>?start=<token>. */
export async function createTelegramLink(): Promise<TelegramLinkResult> {
  const user = await requireUser()
  const bot = botUsername()
  if (!bot || !process.env.TELEGRAM_BOT_TOKEN) {
    return { ok: false, message: "Bot Telegram belum dikonfigurasi oleh admin" }
  }

  const token = randomBytes(32).toString("base64url")
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const supabase = await createClient()

  // Token lama milik user dibuang supaya hanya tautan terbaru yang berlaku.
  const { error: clearError } = await supabase.from("telegram_link_tokens").delete().eq("user_id", user.id)
  if (clearError) return { ok: false, message: dbError(clearError, "createTelegramLink.clear").message ?? "Gagal" }

  const { error } = await supabase.from("telegram_link_tokens").insert({ token_hash: tokenHash, user_id: user.id })
  if (error) return { ok: false, message: dbError(error, "createTelegramLink").message ?? "Gagal" }

  return { ok: true, url: `https://t.me/${bot}?start=${token}` }
}

export async function disconnectTelegram(): Promise<FormState> {
  await requireUser()
  const supabase = await createClient()
  const { error } = await supabase.rpc("disconnect_telegram")
  if (error) return dbError(error, "disconnectTelegram")
  revalidatePath("/profile")
  return { ok: true, message: "Telegram diputus" }
}

export async function saveTelegramPrefs(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser()
  const parsed = telegramPrefsSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase
    .from("profiles")
    .update({
      telegram_notifications_enabled: parsed.data.notifications === "on",
      telegram_quiet_start: parsed.data.quiet_start,
      telegram_quiet_end: parsed.data.quiet_end,
    })
    .eq("id", user.id)
  if (error) return dbError(error, "saveTelegramPrefs")

  revalidatePath("/profile")
  return { ok: true, message: "Pengaturan notifikasi disimpan" }
}
