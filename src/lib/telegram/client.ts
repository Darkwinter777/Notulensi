import "server-only"

const API_TIMEOUT_MS = 15_000
const CAPTION_LIMIT = 1024
const MESSAGE_LIMIT = 4096

export type InlineButton = { text: string; url: string } | { text: string; callback_data: string }
export type InlineKeyboard = InlineButton[][]

type SendOptions = {
  silent?: boolean
  keyboard?: InlineKeyboard
}

type TelegramResponse<T> = { ok: true; result: T } | { ok: false; description?: string; error_code?: number }

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message)
    this.name = "TelegramError"
  }
}

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN)
}

export function botUsername(): string | null {
  const name = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "")
  return name || null
}

/** Escape untuk parse_mode HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function truncate(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`
}

async function call<T>(method: string, body: Record<string, unknown> | FormData): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!token) throw new TelegramError("TELEGRAM_BOT_TOKEN belum diisi")

  const isForm = body instanceof FormData
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
    cache: "no-store",
  })
  const json = (await res.json().catch(() => null)) as TelegramResponse<T> | null
  if (!json) throw new TelegramError(`Telegram ${method}: HTTP ${res.status}`, res.status)
  if (!json.ok) throw new TelegramError(`Telegram ${method}: ${json.description ?? "gagal"}`, json.error_code)
  return json.result
}

function markup(keyboard?: InlineKeyboard) {
  return keyboard ? { inline_keyboard: keyboard } : undefined
}

export function sendMessage(chatId: string, html: string, opts: SendOptions = {}) {
  return call("sendMessage", {
    chat_id: chatId,
    text: truncate(html, MESSAGE_LIMIT),
    parse_mode: "HTML",
    disable_notification: opts.silent ?? false,
    link_preview_options: { is_disabled: true },
    reply_markup: markup(opts.keyboard),
  })
}

function pngBlob(png: Buffer): Blob {
  return new Blob([new Uint8Array(png)], { type: "image/png" })
}

export function sendPhoto(chatId: string, png: Buffer, captionHtml: string, opts: SendOptions = {}) {
  const form = new FormData()
  form.set("chat_id", chatId)
  form.set("photo", pngBlob(png), "notulen.png")
  form.set("caption", truncate(captionHtml, CAPTION_LIMIT))
  form.set("parse_mode", "HTML")
  form.set("disable_notification", String(opts.silent ?? false))
  const reply = markup(opts.keyboard)
  if (reply) form.set("reply_markup", JSON.stringify(reply))
  return call("sendPhoto", form)
}

/** Album 2–10 gambar. Caption hanya di gambar pertama; album tidak mendukung tombol. */
export function sendMediaGroup(chatId: string, pngs: Buffer[], captionHtml: string, opts: SendOptions = {}) {
  const form = new FormData()
  form.set("chat_id", chatId)
  form.set("disable_notification", String(opts.silent ?? false))
  const media = pngs.slice(0, 10).map((png, i) => {
    form.set(`slide${i}`, pngBlob(png), `notulen-${i + 1}.png`)
    return i === 0
      ? { type: "photo", media: `attach://slide${i}`, caption: truncate(captionHtml, CAPTION_LIMIT), parse_mode: "HTML" }
      : { type: "photo", media: `attach://slide${i}` }
  })
  form.set("media", JSON.stringify(media))
  return call("sendMediaGroup", form)
}

export function answerCallbackQuery(id: string, text: string, showAlert = false) {
  return call("answerCallbackQuery", { callback_query_id: id, text: truncate(text, 200), show_alert: showAlert })
}

export function editMessageReplyMarkup(chatId: string, messageId: number, keyboard?: InlineKeyboard) {
  return call("editMessageReplyMarkup", {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: markup(keyboard) ?? { inline_keyboard: [] },
  })
}
