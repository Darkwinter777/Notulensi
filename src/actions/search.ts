"use server"

import { createClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/data/auth"
import { sanitizeKeyword } from "@/lib/data/search"

export type SearchHitType = "meeting" | "decision" | "action_item" | "proker"

export type SearchHit = {
  type: SearchHitType
  id: string
  title: string
  detail: string | null
  href: string
}

const PER_TYPE = 5
const SNIPPET_RADIUS = 50
const MIN_QUERY = 2

/** Potongan teks di sekitar kata kunci, untuk hasil yang cocok di kolom keputusan. */
function snippet(text: string, keyword: string): string {
  const flat = text.replace(/\s+/g, " ").trim()
  const at = flat.toLowerCase().indexOf(keyword.toLowerCase())
  if (at < 0) return flat.slice(0, SNIPPET_RADIUS * 2)
  const start = Math.max(0, at - SNIPPET_RADIUS)
  const end = Math.min(flat.length, at + keyword.length + SNIPPET_RADIUS)
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`
}

/**
 * Pencarian untuk command palette. Semua query lewat client ber-RLS,
 * jadi hasilnya hanya data yang memang boleh dilihat user (draft orang lain tidak ikut).
 */
export async function searchEverything(raw: string): Promise<SearchHit[]> {
  await requireUser()
  const q = sanitizeKeyword(raw)
  if (q.length < MIN_QUERY) return []
  const pattern = `%${q}%`

  const supabase = await createClient()
  const [meetings, decisions, items, prokers] = await Promise.all([
    supabase
      .from("meetings")
      .select("id, title, meeting_date, status")
      .ilike("title", pattern)
      .order("meeting_date", { ascending: false })
      .limit(PER_TYPE),
    supabase
      .from("meetings")
      .select("id, title, decisions")
      .ilike("decisions", pattern)
      .order("meeting_date", { ascending: false })
      .limit(PER_TYPE),
    supabase
      .from("action_items")
      .select("id, title, status, deadline")
      .ilike("title", pattern)
      .order("updated_at", { ascending: false })
      .limit(PER_TYPE),
    supabase.from("prokers").select("id, name, description").ilike("name", pattern).order("name").limit(PER_TYPE),
  ])

  const hits: SearchHit[] = []
  for (const m of meetings.data ?? []) {
    hits.push({
      type: "meeting",
      id: m.id as string,
      title: m.title as string,
      detail: m.status === "draft" ? `Draft · ${m.meeting_date}` : (m.meeting_date as string),
      href: `/meetings/${m.id}`,
    })
  }
  for (const m of decisions.data ?? []) {
    hits.push({
      type: "decision",
      id: m.id as string,
      title: snippet((m.decisions as string) ?? "", q),
      detail: m.title as string,
      href: `/meetings/${m.id}`,
    })
  }
  for (const a of items.data ?? []) {
    hits.push({
      type: "action_item",
      id: a.id as string,
      title: a.title as string,
      detail: [a.status, a.deadline].filter(Boolean).join(" · "),
      href: `/action-items/${a.id}`,
    })
  }
  for (const p of prokers.data ?? []) {
    hits.push({
      type: "proker",
      id: p.id as string,
      title: p.name as string,
      detail: (p.description as string | null) ?? null,
      href: `/action-items?proker=${p.id}&status=open`,
    })
  }

  const failed = [meetings, decisions, items, prokers].find((r) => r.error)
  if (failed?.error) console.error("searchEverything", failed.error.code, failed.error.message)
  return hits
}
