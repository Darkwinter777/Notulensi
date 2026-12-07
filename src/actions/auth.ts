"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { credentialsSchema, formToObject, invalid, registerSchema } from "@/lib/validation"
import type { FormState } from "@/lib/types"

function safeNext(raw: FormDataEntryValue | null): string {
  const value = typeof raw === "string" ? raw : ""
  // Hanya path internal, cegah open redirect ke domain lain.
  // Browser memperlakukan "/\evil.com" seperti "//evil.com", jadi backslash juga ditolak.
  return /^\/(?![/\\])/.test(value) && !value.includes("\\") ? value : "/dashboard"
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = credentialsSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)

  if (error) {
    if (error.code === "email_not_confirmed") {
      return { ok: false, message: "Email belum dikonfirmasi. Cek kotak masuk email kamu." }
    }
    return { ok: false, message: "Email atau password salah" }
  }

  redirect(safeNext(formData.get("next")))
}

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")
  return `${proto}://${host}`
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(formToObject(formData))
  if (!parsed.success) return invalid(parsed.error)

  const { email, password, full_name } = parsed.data
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name },
      emailRedirectTo: `${await siteOrigin()}/auth/confirm`,
    },
  })

  if (error) {
    if (error.code === "user_already_exists") {
      return { ok: false, message: "Email ini sudah terdaftar. Silakan masuk." }
    }
    if (error.code === "weak_password") {
      return { ok: false, message: "Password terlalu lemah. Gunakan kombinasi yang lebih panjang." }
    }
    console.error("[signUp]", error.code, error.message)
    return { ok: false, message: "Pendaftaran gagal. Coba lagi sebentar lagi." }
  }

  // Bila konfirmasi email dimatikan di Supabase, sesi langsung aktif.
  if (data.session) redirect("/dashboard")

  return {
    ok: true,
    message: `Link konfirmasi sudah dikirim ke ${email}. Buka link itu lalu masuk.`,
  }
}

export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}
