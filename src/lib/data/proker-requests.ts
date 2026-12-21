import "server-only"
import { createClient } from "@/lib/supabase/server"
import type { ProkerRequest } from "@/lib/types"

const COLUMNS =
  "id, name, description, reason, status, decision_note, decided_at, created_at, requester:profiles!proker_requests_requested_by_fkey(id, full_name)"

/** RLS: admin melihat semua pengajuan, anggota hanya miliknya sendiri. */
export async function listProkerRequests(limit = 30): Promise<ProkerRequest[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("proker_requests")
    .select(COLUMNS)
    .order("status", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) {
    // Migration 000006 belum dijalankan: tampilkan halaman tanpa daftar pengajuan.
    console.error("listProkerRequests", error.code, error.message)
    return []
  }
  return (data ?? []) as unknown as ProkerRequest[]
}
