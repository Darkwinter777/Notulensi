import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { formatDate, todayISO } from "@/lib/dates"
import { loadMeetingImageData, renderMeetingSlides } from "@/lib/export/meeting-image"
import { escapeHtml, sendMediaGroup, sendMessage, sendPhoto, telegramConfigured, type InlineKeyboard } from "./client"
import { RECIPIENT_COLUMNS, deliver, isQuietNow, logSkipped, type TelegramRecipient } from "./delivery"

export type AssignReason = "created" | "pic_changed" | "deadline_changed"

const REASON_TITLE: Record<AssignReason, string> = {
  created: "Action item baru untukmu",
  pic_changed: "Kamu ditunjuk sebagai PIC",
  deadline_changed: "Deadline action item berubah",
}

const STARTABLE = new Set(["Not Started", "On Hold"])

function clients() {
  if (!telegramConfigured()) return null
  return createAdminClient()
}

/** DM ke PIC saat item dibuat, PIC diganti, atau deadline berubah. Tidak dikirim bila PIC = pelaku. */
export async function notifyActionItemAssigned(input: {
  itemId: string
  actorId: string
  reason: AssignReason
  origin: string
}): Promise<void> {
  const admin = clients()
  if (!admin) return

  const { data: item, error } = await admin
    .from("action_items")
    .select("id, title, deadline, priority, status, pic_id, proker:prokers!action_items_proker_id_fkey(name), meeting:meetings!action_items_meeting_id_fkey(title)")
    .eq("id", input.itemId)
    .maybeSingle()
  if (error || !item) {
    if (error) console.error("[telegram.assign.item]", error.code, error.message)
    return
  }
  const row = item as unknown as {
    id: string
    title: string
    deadline: string | null
    priority: string
    status: string
    pic_id: string | null
    proker: { name: string } | null
    meeting: { title: string } | null
  }
  if (!row.pic_id || row.pic_id === input.actorId) return

  const [{ data: pic }, { data: actor }] = await Promise.all([
    admin.from("profiles").select(`${RECIPIENT_COLUMNS}, status`).eq("id", row.pic_id).maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", input.actorId).maybeSingle(),
  ])
  const recipient = pic as (TelegramRecipient & { status: string }) | null
  if (!recipient?.telegram_chat_id || recipient.status !== "active") return

  const target = {
    key: `pic:${row.id}:${input.reason}:${row.pic_id}:${row.deadline ?? "none"}`,
    kind: "pic_assigned" as const,
    userId: recipient.id,
    chatId: recipient.telegram_chat_id,
  }
  if (!recipient.telegram_notifications_enabled) {
    await logSkipped(admin, target, "notifikasi dimatikan user")
    return
  }

  const lines = [
    `<b>${REASON_TITLE[input.reason]}</b>`,
    escapeHtml(row.title),
    "",
    `Deadline: ${row.deadline ? formatDate(row.deadline) : "belum ditentukan"}`,
    `Prioritas: ${row.priority}`,
  ]
  if (row.proker) lines.push(`Proker: ${escapeHtml(row.proker.name)}`)
  if (row.meeting) lines.push(`Meeting: ${escapeHtml(row.meeting.title)}`)
  if (actor?.full_name) lines.push(`Oleh: ${escapeHtml(actor.full_name)}`)

  const keyboard: InlineKeyboard = [[{ text: "Buka di Aplikasi", url: `${input.origin}/action-items/${row.id}` }]]
  if (STARTABLE.has(row.status)) keyboard.push([{ text: "Tandai In Progress", callback_data: `ip:${row.id}` }])

  const silent = isQuietNow(recipient.telegram_quiet_start, recipient.telegram_quiet_end)
  await deliver(admin, target, () => sendMessage(target.chatId, lines.join("\n"), { keyboard, silent }))
}

/** Saat meeting berpindah draft → published: kirim ringkasan PNG ke peserta yang terhubung dan grup proker. */
export async function notifyMeetingPublished(input: { meetingId: string; actorId: string; origin: string }): Promise<void> {
  const admin = clients()
  if (!admin) return

  const { data: meeting } = await admin
    .from("meetings")
    .select("id, title, meeting_date, status")
    .eq("id", input.meetingId)
    .maybeSingle()
  if (!meeting || meeting.status !== "published") return

  const [participantsRes, prokersRes] = await Promise.all([
    admin
      .from("meeting_participants")
      .select(`user:profiles(${RECIPIENT_COLUMNS}, status)`)
      .eq("meeting_id", input.meetingId),
    admin.from("action_items").select("proker:prokers!action_items_proker_id_fkey(id, telegram_chat_id)").eq("meeting_id", input.meetingId),
  ])

  type Member = TelegramRecipient & { status: string }
  const members = ((participantsRes.data ?? []) as unknown as { user: Member | null }[])
    .flatMap((r) => (r.user ? [r.user] : []))
    .filter((u) => u.status === "active" && u.telegram_chat_id && u.id !== input.actorId)

  const groups = new Map<string, string>()
  for (const r of (prokersRes.data ?? []) as unknown as { proker: { id: string; telegram_chat_id: string | null } | null }[]) {
    if (r.proker?.telegram_chat_id) groups.set(r.proker.id, r.proker.telegram_chat_id)
  }
  if (members.length === 0 && groups.size === 0) return

  const data = await loadMeetingImageData(admin, input.meetingId, todayISO())
  if (!data) return
  const slides = await renderMeetingSlides(data)
  const link = `${input.origin}/meetings/${input.meetingId}`
  const caption = [
    `<b>Notulen: ${escapeHtml(data.title)}</b>`,
    `${formatDate(data.meetingDate)} · ${data.items.length} action item`,
    ...(slides.length > 1 ? [`Buka di aplikasi: ${link}`] : []),
  ].join("\n")
  const keyboard: InlineKeyboard = [[{ text: "Buka di Aplikasi", url: link }]]

  const send = (chatId: string, silent: boolean) =>
    slides.length === 1
      ? sendPhoto(chatId, slides[0], caption, { keyboard, silent })
      : sendMediaGroup(chatId, slides, caption, { silent })

  const jobs: Promise<unknown>[] = []
  for (const m of members) {
    const target = { key: `meeting:${input.meetingId}:user:${m.id}`, kind: "meeting_published" as const, userId: m.id, chatId: m.telegram_chat_id! }
    jobs.push(
      m.telegram_notifications_enabled
        ? deliver(admin, target, () => send(target.chatId, isQuietNow(m.telegram_quiet_start, m.telegram_quiet_end)))
        : logSkipped(admin, target, "notifikasi dimatikan user"),
    )
  }
  for (const [prokerId, chatId] of groups) {
    const target = { key: `meeting:${input.meetingId}:proker:${prokerId}`, kind: "meeting_published" as const, userId: null, chatId }
    jobs.push(deliver(admin, target, () => send(chatId, false)))
  }
  await Promise.allSettled(jobs)
}

/** Jalankan notifikasi tanpa menghalangi respons; galat hanya dicatat. */
export async function safely(label: string, task: () => Promise<void>): Promise<void> {
  try {
    await task()
  } catch (err) {
    console.error(`[telegram.${label}]`, err instanceof Error ? err.message : err)
  }
}

/** DM ke semua admin aktif yang terhubung saat anggota mengajukan proker baru. */
export async function notifyProkerRequest(input: { requestId: string; origin: string }): Promise<void> {
  const admin = clients()
  if (!admin) return

  const { data: request } = await admin
    .from("proker_requests")
    .select("id, name, reason, status, requester:profiles!proker_requests_requested_by_fkey(full_name)")
    .eq("id", input.requestId)
    .maybeSingle()
  const row = request as unknown as { id: string; name: string; reason: string; status: string; requester: { full_name: string } | null } | null
  if (!row || row.status !== "pending") return

  const { data: admins } = await admin
    .from("profiles")
    .select(RECIPIENT_COLUMNS)
    .eq("role", "admin")
    .eq("status", "active")
    .not("telegram_chat_id", "is", null)

  const text = [
    "<b>Pengajuan proker baru</b>",
    escapeHtml(row.name),
    "",
    `Alasan: ${escapeHtml(row.reason)}`,
    ...(row.requester ? [`Oleh: ${escapeHtml(row.requester.full_name)}`] : []),
  ].join("\n")
  const keyboard: InlineKeyboard = [[{ text: "Tinjau di Aplikasi", url: `${input.origin}/prokers#pengajuan` }]]

  const jobs = ((admins ?? []) as TelegramRecipient[]).map((a) => {
    const target = { key: `proker_request:${row.id}:${a.id}`, kind: "proker_request" as const, userId: a.id, chatId: a.telegram_chat_id! }
    return a.telegram_notifications_enabled
      ? deliver(admin, target, () => sendMessage(target.chatId, text, { keyboard, silent: isQuietNow(a.telegram_quiet_start, a.telegram_quiet_end) }))
      : logSkipped(admin, target, "notifikasi dimatikan user")
  })
  await Promise.allSettled(jobs)
}
