import { NextResponse, type NextRequest } from "next/server"
import { getCurrentUser } from "@/lib/data/auth"
import { isUuid } from "@/lib/data/search"
import { todayISO } from "@/lib/dates"
import { countMeetingSlides, loadMeetingImageData, renderMeetingSlide } from "@/lib/export/meeting-image"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function fail(status: number, message: string) {
  return NextResponse.json({ ok: false, message }, { status, headers: { "Cache-Control": "no-store" } })
}

/**
 * PNG ringkasan meeting. ?slide=N (mulai 1). Header X-Slide-Count berisi jumlah slide.
 * Data dibaca dengan sesi user, jadi RLS menentukan meeting mana yang boleh diekspor.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user) return fail(401, "Silakan login terlebih dahulu")
  if (user.profile.status !== "active") return fail(403, "Akun belum aktif")

  const { id } = await params
  if (!isUuid(id)) return fail(404, "Meeting tidak ditemukan")

  const slideParam = Number(request.nextUrl.searchParams.get("slide") ?? "1")
  if (!Number.isInteger(slideParam) || slideParam < 1) return fail(400, "Nomor slide tidak valid")

  try {
    const supabase = await createClient()
    const data = await loadMeetingImageData(supabase, id, todayISO())
    if (!data) return fail(404, "Meeting tidak ditemukan")

    const total = countMeetingSlides(data)
    if (slideParam > total) return fail(404, "Slide tidak ditemukan")

    const png = await renderMeetingSlide(data, slideParam - 1)
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
        "X-Slide-Count": String(total),
        "Content-Disposition": `inline; filename="meeting-${id.slice(0, 8)}-${slideParam}.png"`,
      },
    })
  } catch (err) {
    console.error("Ekspor gambar meeting gagal", id, err)
    return fail(500, "Gagal membuat gambar")
  }
}
