import { NextResponse, type NextRequest } from "next/server"
import { getCurrentUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { toCsv, type CsvDelimiter } from "@/lib/csv"
import { addDays, dateInAppZone, endOfMonth } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const ROW_LIMIT = 5000

const HEADER = [
  "Proker",
  "Judul",
  "PIC",
  "Status",
  "Prioritas",
  "Deadline",
  "Dibuat",
  "Ditutup",
  "Tepat waktu",
  "Meeting",
  "Catatan penutup",
]

type Row = {
  title: string
  status: string
  priority: string
  deadline: string | null
  created_at: string
  closed_at: string | null
  closing_note: string | null
  pic: { full_name: string } | null
  proker: { name: string } | null
  meeting: { title: string } | null
}

function onTimeLabel(row: Row): string {
  if (row.status !== "Done" || !row.deadline || !row.closed_at) return ""
  return dateInAppZone(row.closed_at) <= row.deadline ? "Ya" : "Tidak"
}

/**
 * Rekap bulanan per proker dalam CSV. Item masuk rekap bila dibuat, jatuh tempo
 * atau ditutup pada bulan itu. Data dibaca lewat client ber-RLS.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user || user.profile.status !== "active") {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 })
  }

  const params = request.nextUrl.searchParams
  const month = params.get("month") ?? ""
  const proker = params.get("proker") ?? "all"
  if (!MONTH_RE.test(month)) return NextResponse.json({ error: "Format bulan harus YYYY-MM" }, { status: 400 })
  if (proker !== "all" && !isUuid(proker)) return NextResponse.json({ error: "Proker tidak valid" }, { status: 400 })
  const delimiter: CsvDelimiter = params.get("sep") === "comma" ? "," : ";"

  const first = `${month}-01`
  const last = endOfMonth(first)
  const next = addDays(last, 1)
  // Batas timestamp dalam UTC; sedikit selisih zona waktu di tepi bulan dapat diterima untuk rekap.
  const range = (col: string) => `and(${col}.gte.${first},${col}.lt.${next})`

  const supabase = await createClient()
  let query = supabase
    .from("action_items")
    .select(
      "title, status, priority, deadline, created_at, closed_at, closing_note, pic:profiles!action_items_pic_id_fkey(full_name), proker:prokers!action_items_proker_id_fkey(name), meeting:meetings!action_items_meeting_id_fkey(title)",
    )
    .or([range("created_at"), `and(deadline.gte.${first},deadline.lte.${last})`, range("closed_at")].join(","))
    .order("deadline", { ascending: true, nullsFirst: false })
    .limit(ROW_LIMIT)
  if (proker !== "all") query = query.eq("proker_id", proker)

  const { data, error } = await query
  if (error) {
    console.error("export csv", error.code, error.message)
    const hint = error.code === "42703" ? "Jalankan migration 000006 terlebih dahulu" : "Gagal memuat data"
    return NextResponse.json({ error: hint }, { status: 500 })
  }

  const rows = ((data ?? []) as unknown as Row[])
    .sort((a, b) => (a.proker?.name ?? "~").localeCompare(b.proker?.name ?? "~"))
    .map((r) => [
      r.proker?.name ?? "Tanpa proker",
      r.title,
      r.pic?.full_name ?? "",
      r.status,
      r.priority,
      r.deadline ?? "",
      dateInAppZone(r.created_at),
      r.closed_at ? dateInAppZone(r.closed_at) : "",
      onTimeLabel(r),
      r.meeting?.title ?? "",
      r.closing_note ?? "",
    ])

  const filename = `rekap-${proker === "all" ? "semua-proker" : "proker"}-${month}.csv`
  return new NextResponse(toCsv([HEADER, ...rows], delimiter), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}
