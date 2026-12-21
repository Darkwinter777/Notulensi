import { z } from "zod"
import { PRIORITIES, PROFILE_STATUSES, ROLES, STATUSES, type FormState } from "@/lib/types"

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Maksimal ${max} karakter` })
    .transform((v) => (v === "" ? null : v))

const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" || v === "none" ? null : v))
  .pipe(z.uuid({ message: "Pilihan tidak valid" }).nullable())

const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.iso.date({ message: "Tanggal tidak valid" }).nullable())

export const credentialsSchema = z.object({
  email: z.email({ message: "Email tidak valid" }).trim().toLowerCase(),
  password: z.string().min(1, { message: "Password wajib diisi" }),
})

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, { message: "Nama minimal 2 karakter" }).max(80),
  email: z.email({ message: "Email tidak valid" }).trim().toLowerCase(),
  password: z.string().min(8, { message: "Password minimal 8 karakter" }).max(72),
})

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, { message: "Nama minimal 2 karakter" }).max(80),
})

export const passwordSchema = z
  .object({
    password: z.string().min(8, { message: "Password minimal 8 karakter" }).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Konfirmasi password tidak sama",
    path: ["confirm"],
  })

const nameList = z
  .string()
  .max(2000)
  .transform((v) =>
    Array.from(
      new Set(
        v
          .split(/[\n,;]/)
          .map((p) => p.trim())
          .filter(Boolean),
      ),
    ),
  )

const uuidList = z
  .string()
  .max(20000)
  .transform((v) => Array.from(new Set(v.split(",").map((p) => p.trim()).filter(Boolean))))
  .pipe(z.array(z.uuid({ message: "Peserta tidak valid" })).max(200, { message: "Maksimal 200 peserta" }))

export const meetingSchema = z.object({
  title: z.string().trim().min(1, { message: "Judul wajib diisi" }).max(200),
  meeting_date: z.iso.date({ message: "Tanggal meeting wajib diisi" }),
  participant_ids: uuidList.default([]),
  external_participants: nameList.default([]),
  agenda: optionalText(10000),
  discussion: optionalText(20000),
  decisions: optionalText(10000),
})

export const actionItemSchema = z.object({
  title: z.string().trim().min(1, { message: "Judul wajib diisi" }).max(200),
  description: optionalText(5000),
  pic_id: optionalUuid,
  deadline: optionalDate,
  status: z.enum(STATUSES, { message: "Status tidak valid" }),
  priority: z.enum(PRIORITIES, { message: "Prioritas tidak valid" }),
  proker_id: optionalUuid,
  meeting_id: optionalUuid,
  closing_note: optionalText(2000).default(null),
  deadline_change_reason: optionalText(500).default(null),
})

export const updateNoteSchema = z.object({
  action_item_id: z.uuid(),
  content: z.string().trim().min(1, { message: "Isi update wajib diisi" }).max(4000),
  status: z
    .string()
    .transform((v) => (v === "" || v === "keep" ? null : v))
    .pipe(z.enum(STATUSES).nullable()),
})

export const prokerSchema = z.object({
  name: z.string().trim().min(1, { message: "Nama wajib diisi" }).max(60),
  description: optionalText(500),
})

/** Chat id grup Telegram, opsional. Kosong = tidak ada grup. */
export const prokerChatSchema = z.object({
  telegram_chat_id: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.string().regex(/^-?\d{1,20}$/, { message: "Chat ID berupa angka, misalnya -1001234567890" }).nullable()),
})

const optionalTime = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.slice(0, 5) : null))
  .pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Format jam HH:MM" }).nullable())

export const telegramPrefsSchema = z
  .object({
    notifications: z.literal("on").optional(),
    quiet_start: optionalTime,
    quiet_end: optionalTime,
  })
  .refine((d) => (d.quiet_start === null) === (d.quiet_end === null), {
    message: "Isi jam mulai dan selesai, atau kosongkan keduanya",
    path: ["quiet_end"],
  })

export const roleSchema = z.object({
  user_id: z.uuid(),
  role: z.enum(ROLES),
})

export const statusSchema = z.object({
  user_id: z.uuid(),
  status: z.enum(PROFILE_STATUSES),
})

/** Ubah FormData jadi objek string biasa (field kosong tetap ada sebagai ""). */
export function formToObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) out[key] = value
  }
  return out
}

export function invalid(error: z.ZodError): FormState {
  return {
    ok: false,
    message: "Periksa kembali isian yang ditandai",
    fieldErrors: z.flattenError(error).fieldErrors as FormState["fieldErrors"],
  }
}

export const prokerRequestSchema = z.object({
  name: z.string().trim().min(1, { message: "Nama wajib diisi" }).max(60),
  description: optionalText(1000),
  reason: z.string().trim().min(1, { message: "Alasan wajib diisi" }).max(1000),
})

export const prokerDecisionSchema = z.object({
  request_id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  decision_note: optionalText(500),
})
