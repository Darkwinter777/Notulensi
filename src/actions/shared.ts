import "server-only"
import type { PostgrestError } from "@supabase/supabase-js"
import type { FormState } from "@/lib/types"

export const NO_ACCESS: FormState = {
  ok: false,
  message: "Kamu tidak punya akses untuk mengubah data ini",
}

/** Ubah error Postgres/PostgREST jadi pesan yang bisa dibaca user. Detail asli dicatat di server. */
export function dbError(error: PostgrestError, context: string): FormState {
  console.error(`[${context}]`, error.code, error.message)
  switch (error.code) {
    case "42501":
      return NO_ACCESS
    case "23505":
      return { ok: false, message: "Data dengan nama yang sama sudah ada" }
    case "23503":
      return { ok: false, message: "Data ini masih dipakai di tempat lain" }
    case "23514":
      // Pesan dari trigger kita sudah ramah user; pelanggaran CHECK bawaan Postgres tidak.
      return {
        ok: false,
        message: error.message.includes("violates check constraint")
          ? "Isian melebihi batas yang diizinkan"
          : error.message,
      }
    default:
      return { ok: false, message: "Terjadi kesalahan di server. Coba lagi sebentar lagi." }
  }
}
