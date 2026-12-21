import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { isUuid } from "@/lib/data/search"
import { answerCallbackQuery, editMessageReplyMarkup, escapeHtml, sendMessage } from "@/lib/telegram/client"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Chat = { id: number; type: string }
type Update = {
  message?: { text?: string; chat: Chat }
  callback_query?: {
    id: string
    data?: string
    message?: { message_id: number; chat: Chat; reply_markup?: { inline_keyboard: unknown[][] } }
  }
}

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/

const IN_PROGRESS_REPLY: Record<string, string> = {
  ok: "Status diubah menjadi In Progress",
  unchanged: "Item ini sudah In Progress",
  closed: "Item ini sudah ditutup",
  forbidden: "Kamu tidak punya akses mengubah item ini",
  not_found: "Action item tidak ditemukan",
}

function secretMatches(header: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET
  if (!expected || !header) return false
  const a = Buffer.from(header)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** "/start@NamaBot abc" → { command: "/start", arg: "abc" } */
function parseCommand(text: string): { command: string; arg: string } {
  const [head, ...rest] = text.trim().split(/\s+/)
  return { command: head.split("@")[0].toLowerCase(), arg: rest.join(" ") }
}

async function handleStart(admin: Admin, chat: Chat, token: string) {
  const chatId = String(chat.id)
  if (chat.type !== "private") {
    await sendMessage(chatId, "Hubungkan akun lewat chat pribadi dengan bot ini, bukan dari grup.")
    return
  }
  if (!token) {
    await sendMessage(
      chatId,
      "Halo. Untuk menerima notifikasi, buka halaman <b>Profil</b> di aplikasi Notulen lalu tekan <b>Hubungkan Telegram</b>.",
    )
    return
  }
  if (!TOKEN_PATTERN.test(token)) {
    await sendMessage(chatId, "Tautan tidak valid. Buat tautan baru dari halaman Profil.")
    return
  }

  const tokenHash = createHash("sha256").update(token).digest("hex")
  const { data: userId, error } = await admin.rpc("consume_telegram_link_token", {
    p_token_hash: tokenHash,
    p_chat_id: chatId,
  })
  if (error) {
    console.error("[telegram.webhook.start]", error.code, error.message)
    await sendMessage(chatId, "Gagal menghubungkan akun. Coba lagi sebentar lagi.")
    return
  }
  if (!userId) {
    await sendMessage(chatId, "Tautan sudah kedaluwarsa atau sudah dipakai. Buat tautan baru dari halaman Profil.")
    return
  }

  const { data: profile } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle()
  const name = profile?.full_name ? `, ${escapeHtml(profile.full_name)}` : ""
  await sendMessage(
    chatId,
    `Terhubung${name}. Kamu akan menerima notifikasi action item dan ringkasan harian di sini.\nKetik /stop untuk berhenti.`,
  )
}

async function handleStop(admin: Admin, chat: Chat) {
  const chatId = String(chat.id)
  const { data } = await admin.from("profiles").update({ telegram_chat_id: null }).eq("telegram_chat_id", chatId).select("id")
  await sendMessage(
    chatId,
    data?.length ? "Akun diputus. Notifikasi tidak akan dikirim lagi." : "Chat ini belum terhubung ke akun mana pun.",
  )
}

async function handleMessage(admin: Admin, message: NonNullable<Update["message"]>) {
  if (!message.text?.startsWith("/")) return
  const { command, arg } = parseCommand(message.text)
  const chatId = String(message.chat.id)
  switch (command) {
    case "/start":
      return handleStart(admin, message.chat, arg)
    case "/stop":
      return handleStop(admin, message.chat)
    case "/chatid":
      // Membantu admin mengisi chat id grup proker.
      return sendMessage(chatId, `Chat ID: <code>${escapeHtml(chatId)}</code>`)
    case "/help":
      return sendMessage(chatId, "/start — hubungkan akun\n/stop — putus akun\n/chatid — tampilkan ID chat ini")
  }
}

async function handleCallback(admin: Admin, query: NonNullable<Update["callback_query"]>) {
  const data = query.data ?? ""
  const message = query.message
  if (!data.startsWith("ip:") || !message || message.chat.type !== "private") {
    await answerCallbackQuery(query.id, "Aksi tidak dikenal")
    return
  }
  const itemId = data.slice(3)
  if (!isUuid(itemId)) {
    await answerCallbackQuery(query.id, IN_PROGRESS_REPLY.not_found)
    return
  }

  const chatId = String(message.chat.id)
  const { data: profile } = await admin
    .from("profiles")
    .select("id, status")
    .eq("telegram_chat_id", chatId)
    .maybeSingle()
  if (!profile || profile.status !== "active") {
    await answerCallbackQuery(query.id, "Chat ini tidak terhubung ke akun aktif", true)
    return
  }

  const { data: result, error } = await admin.rpc("mark_action_item_in_progress", {
    p_item_id: itemId,
    p_actor_id: profile.id,
  })
  if (error) {
    console.error("[telegram.webhook.in_progress]", error.code, error.message)
    await answerCallbackQuery(query.id, "Gagal mengubah status. Coba dari aplikasi.", true)
    return
  }
  const outcome = String(result)
  await answerCallbackQuery(query.id, IN_PROGRESS_REPLY[outcome] ?? "Selesai", outcome === "forbidden")

  if (outcome === "ok" || outcome === "unchanged" || outcome === "closed") {
    // Sisakan tombol URL saja supaya "Tandai In Progress" tidak ditekan dua kali.
    const urlRows = (message.reply_markup?.inline_keyboard ?? []).filter((row) =>
      row.every((btn) => typeof btn === "object" && btn !== null && "url" in btn),
    ) as { text: string; url: string }[][]
    await editMessageReplyMarkup(chatId, message.message_id, urlRows.length ? urlRows : undefined).catch(() => undefined)
  }
}

export async function POST(request: NextRequest) {
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_WEBHOOK_SECRET) {
    return NextResponse.json({ ok: false }, { status: 503 })
  }
  if (!secretMatches(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ ok: false }, { status: 503 })

  const update = (await request.json().catch(() => null)) as Update | null
  try {
    if (update?.message) await handleMessage(admin, update.message)
    else if (update?.callback_query) await handleCallback(admin, update.callback_query)
  } catch (err) {
    // Tetap 200 supaya Telegram tidak mengulang update yang sama terus-menerus.
    console.error("[telegram.webhook]", err instanceof Error ? err.message : err)
  }
  return NextResponse.json({ ok: true })
}
