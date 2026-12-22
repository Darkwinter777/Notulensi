import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/data/auth"
import { getTracker, listAllFollowUps, type TrackerData } from "@/lib/data/tracker"
import {
  FU_STATE_LABEL,
  loadByCustomer,
  loadByPic,
  trackerKpis,
  weeklyDrafts,
  type FollowUp,
  type LoadRow,
} from "@/lib/tracker"
import { toXlsx, type Sheet } from "@/lib/xlsx"

const loadRows = (rows: LoadRow[]) => rows.map((r) => [r.name, r.open, r.due])

function buildSheets({ today, window, items }: TrackerData, followUps: FollowUp[]): Sheet[] {
  const k = trackerKpis(items, today, window.last)
  const byId = new Map(items.map((i) => [i.id, i]))
  return [
    {
      name: "Ringkasan",
      header: ["Metrik", "Nilai"],
      widths: [38, 18],
      rows: [
        ["Tanggal ekspor", today],
        ["Weekly terakhir", window.last],
        ["Weekly berikutnya", window.next],
        ["Item open", k.open],
        ["Perlu FU hari ini", k.due],
        ["Sudah FU hari ini", k.done],
        ["Terjadwal", k.scheduled],
        ["Coverage FU (%)", k.coverage],
        ["Item Problem yang open", k.problem],
        ["Belum pernah di-FU", k.neverFu],
        ["Terakhir FU lebih dari 3 hari", k.staleFu],
        ["Belum diisi di weekly terakhir", k.notUpdated],
        ["Status FU terakhir On Hold", k.onHold],
      ],
    },
    {
      name: "Status FU (Item Open)",
      header: ["Baris", "Customer", "Item", "Kategori", "PIC", "Tracking", "Target", "Update terakhir", "Tgl update", "FU terakhir", "Next FU", "Status FU"],
      widths: [8, 22, 44, 12, 28, 14, 18, 60, 12, 12, 12, 18],
      rows: items
        .filter((i) => i.open)
        .map((i) => [
          i.row_no, i.customer_group, i.name, i.category, i.pics.join(" / "), i.tracking, i.target,
          i.last_update, i.last_update_date, i.lastFu, i.nextFu, i.fuState ? FU_STATE_LABEL[i.fuState] : "",
        ]),
    },
    {
      name: "Log FU",
      header: ["Tanggal", "Baris", "Item", "Channel", "Di-FU ke", "Status", "Hasil", "Next action", "Next FU", "Dicatat oleh"],
      widths: [12, 8, 44, 10, 26, 14, 60, 34, 12, 24],
      rows: followUps.map((f) => [
        f.fu_date, byId.get(f.item_id)?.row_no, byId.get(f.item_id)?.name, f.channel, f.contacted,
        f.status, f.result, f.next_action, f.next_fu, f.author,
      ]),
    },
    {
      name: "Draft Weekly",
      header: ["Baris", "Item", "Draft"],
      widths: [8, 44, 90],
      rows: weeklyDrafts(items, followUps, window.since).map((d) => [d.item.row_no, d.item.name, d.text]),
    },
    {
      name: "Per Customer",
      header: ["Customer", "Item open", "Perlu FU"],
      widths: [32, 12, 12],
      rows: loadRows(loadByCustomer(items)),
    },
    {
      name: "Per PIC",
      header: ["PIC", "Item open", "Perlu FU"],
      widths: [32, 12, 12],
      rows: loadRows(loadByPic(items)),
    },
    {
      name: "Semua Item Weekly",
      header: ["Baris", "Grup customer", "Customer", "Item", "Kategori", "Pembahasan", "PIC", "Target", "Tracking", "Update terakhir", "Tgl update", "Update sebelumnya", "Tgl sebelumnya", "Jumlah update"],
      widths: [8, 22, 22, 40, 12, 50, 28, 18, 14, 60, 12, 50, 12, 14],
      rows: [...items]
        .sort((a, b) => a.row_no - b.row_no)
        .map((i) => [
          i.row_no, i.customer_group, i.customer, i.title, i.category, i.discussion, i.pics.join(" / "), i.target,
          i.tracking, i.last_update, i.last_update_date, i.prev_update, i.prev_update_date, i.update_count,
        ]),
    },
  ]
}

/** Tracker weekly dalam satu file Excel. Data dibaca lewat client ber-RLS. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user || user.profile.status !== "active") {
    return NextResponse.json({ error: "Tidak diizinkan" }, { status: 401 })
  }
  const data = await getTracker()
  if (!data) return NextResponse.json({ error: "Jalankan migration 20261222000001 terlebih dahulu" }, { status: 503 })

  const file = toXlsx(buildSheets(data, await listAllFollowUps()))
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="tracker-weekly-${data.today}.xlsx"`,
      "Cache-Control": "no-store",
    },
  })
}
