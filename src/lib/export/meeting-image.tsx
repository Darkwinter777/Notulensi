import "server-only"
import { readFile } from "node:fs/promises"
import path from "node:path"
import satori from "satori"
import { Resvg } from "@resvg/resvg-js"
import type { SupabaseClient } from "@supabase/supabase-js"
import { formatDate, formatLongDate } from "@/lib/dates"
import { PRIORITY_LABEL, type Priority, type Status } from "@/lib/types"

/** Lebar kartu ekspor. Tinggi mengikuti isi. */
export const SLIDE_WIDTH = 1080
/** Baris action item per slide. Lebih dari ini dipecah ke slide berikutnya. */
export const ITEMS_PER_SLIDE = 7
const DECISIONS_MAX_CHARS = 700
const TITLE_MAX_CHARS = 140

const C = {
  bg: "#FFF8F9",
  card: "#FFFFFF",
  soft: "#FFF0F3",
  line: "#F0E6E8",
  text: "#4A3F41",
  secondary: "#8D7B7E",
  accent: "#C2185B",
  accentSoft: "#FCE4EC",
  negative: "#B3261E",
  success: "#2E7D4F",
} as const

export type MeetingImageItem = {
  title: string
  pic: string | null
  priority: Priority
  deadline: string | null
  status: Status
}

export type MeetingImageData = {
  title: string
  meetingDate: string
  prokers: string[]
  participants: string[]
  decisions: string | null
  items: MeetingImageItem[]
  today: string
}

type FontWeight = 400 | 500 | 600
let fontsPromise: Promise<{ name: string; data: Buffer; weight: FontWeight; style: "normal" }[]> | null = null

function loadFonts() {
  fontsPromise ??= Promise.all(
    ([400, 500, 600] as const).map(async (weight) => ({
      name: "Jakarta",
      weight,
      style: "normal" as const,
      data: await readFile(
        path.join(process.cwd(), "assets", "fonts", `plus-jakarta-sans-latin-${weight}-normal.woff`),
      ),
    })),
  ).catch((err: unknown) => {
    fontsPromise = null
    throw err
  })
  return fontsPromise
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+\n/g, "\n").trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/** Ambil data meeting untuk ekspor dengan client yang diberikan (RLS user, atau admin untuk Telegram). */
export async function loadMeetingImageData(
  supabase: SupabaseClient,
  meetingId: string,
  today: string,
): Promise<MeetingImageData | null> {
  const [meetingRes, itemsRes] = await Promise.all([
    supabase
      .from("meetings")
      .select("title, meeting_date, decisions, external_participants, members:meeting_participants(user:profiles(full_name))")
      .eq("id", meetingId)
      .maybeSingle(),
    supabase
      .from("action_items")
      .select("title, priority, deadline, status, pic:profiles!action_items_pic_id_fkey(full_name), proker:prokers!action_items_proker_id_fkey(name)")
      .eq("meeting_id", meetingId)
      .order("deadline", { ascending: true, nullsFirst: false }),
  ])
  if (meetingRes.error) throw new Error(`Gagal memuat meeting: ${meetingRes.error.message}`)
  if (itemsRes.error) throw new Error(`Gagal memuat action item: ${itemsRes.error.message}`)
  const meeting = meetingRes.data as unknown as {
    title: string
    meeting_date: string
    decisions: string | null
    external_participants: string[] | null
    members: { user: { full_name: string } | null }[] | null
  } | null
  if (!meeting) return null

  const rows = (itemsRes.data ?? []) as unknown as {
    title: string
    priority: Priority
    deadline: string | null
    status: Status
    pic: { full_name: string } | null
    proker: { name: string } | null
  }[]

  const internal = (meeting.members ?? []).flatMap((m) => (m.user ? [m.user.full_name] : []))
  return {
    title: meeting.title,
    meetingDate: meeting.meeting_date,
    decisions: meeting.decisions,
    participants: [...internal, ...(meeting.external_participants ?? [])],
    prokers: [...new Set(rows.flatMap((r) => (r.proker ? [r.proker.name] : [])))],
    items: rows.map((r) => ({
      title: r.title,
      pic: r.pic?.full_name ?? null,
      priority: r.priority,
      deadline: r.deadline,
      status: r.status,
    })),
    today,
  }
}

function chunk<T>(list: T[], size: number): T[][] {
  if (list.length === 0) return [[]]
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

function participantLine(names: string[]): string {
  if (names.length === 0) return "Belum ada peserta tercatat"
  const shown = names.slice(0, 8).join(", ")
  return names.length > 8 ? `${shown} +${names.length - 8} lainnya` : shown
}

function Header({ data }: { data: MeetingImageData }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", fontSize: 24, color: C.secondary }}>{formatLongDate(data.meetingDate)}</div>
        {data.prokers.slice(0, 3).map((name) => (
          <div
            key={name}
            style={{
              display: "flex",
              fontSize: 20,
              fontWeight: 500,
              color: C.accent,
              background: C.accentSoft,
              borderRadius: 999,
              padding: "6px 16px",
            }}
          >
            {name}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 52, fontWeight: 600, lineHeight: 1.15, color: C.text }}>
        {truncate(data.title, TITLE_MAX_CHARS)}
      </div>
      <div style={{ display: "flex", fontSize: 22, color: C.secondary, lineHeight: 1.4 }}>
        {`Peserta: ${participantLine(data.participants)}`}
      </div>
    </div>
  )
}

function SectionLabel({ children }: { children: string }) {
  return <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: C.accent }}>{children}</div>
}

function Decisions({ text }: { text: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        background: C.soft,
        borderRadius: 24,
        padding: "28px 32px",
      }}
    >
      <SectionLabel>Keputusan</SectionLabel>
      <div style={{ display: "flex", fontSize: 26, lineHeight: 1.5, color: C.text, whiteSpace: "pre-wrap" }}>
        {truncate(text, DECISIONS_MAX_CHARS)}
      </div>
    </div>
  )
}

function deadlineColor(item: MeetingImageItem, today: string): string {
  const closed = item.status === "Done" || item.status === "Cancelled"
  if (!item.deadline || closed) return C.secondary
  return item.deadline < today ? C.negative : C.text
}

function ItemRow({ item, today, last }: { item: MeetingImageItem; today: string; last: boolean }) {
  const meta = [item.pic ?? "Tanpa PIC", `Prioritas ${PRIORITY_LABEL[item.priority]}`].join("  ·  ")
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 24,
        padding: "22px 0",
        borderBottom: last ? "none" : `2px solid ${C.line}`,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", fontSize: 27, fontWeight: 500, color: C.text, lineHeight: 1.3 }}>
          {truncate(item.title, 110)}
        </div>
        <div style={{ display: "flex", fontSize: 21, color: C.secondary }}>{meta}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6, width: 220 }}>
        <div style={{ display: "flex", fontSize: 22, fontWeight: 500, color: deadlineColor(item, today) }}>
          {item.deadline ? formatDate(item.deadline) : "Tanpa deadline"}
        </div>
        <div style={{ display: "flex", fontSize: 20, color: item.status === "Done" ? C.success : C.secondary }}>
          {item.status}
        </div>
      </div>
    </div>
  )
}

function Slide({
  data,
  items,
  index,
  total,
}: {
  data: MeetingImageData
  items: MeetingImageItem[]
  index: number
  total: number
}) {
  const first = index === 0
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        background: C.bg,
        padding: 64,
        gap: 40,
        fontFamily: "Jakarta",
        color: C.text,
      }}
    >
      <Header data={data} />
      {first && data.decisions?.trim() ? <Decisions text={data.decisions} /> : null}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          background: C.card,
          border: `2px solid ${C.line}`,
          borderRadius: 24,
          padding: "28px 32px 8px",
        }}
      >
        <SectionLabel>{`Action item (${data.items.length})`}</SectionLabel>
        {items.length === 0 ? (
          <div style={{ display: "flex", fontSize: 24, color: C.secondary, padding: "20px 0 28px" }}>
            Belum ada action item
          </div>
        ) : (
          items.map((item, i) => (
            <ItemRow key={`${index}-${i}`} item={item} today={data.today} last={i === items.length - 1} />
          ))
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: C.secondary }}>
        <div style={{ display: "flex", fontWeight: 600, color: C.accent }}>Notulen</div>
        {total > 1 ? <div style={{ display: "flex" }}>{`Slide ${index + 1}/${total}`}</div> : null}
      </div>
    </div>
  )
}

export function countMeetingSlides(data: MeetingImageData): number {
  return chunk(data.items, ITEMS_PER_SLIDE).length
}

/** Render satu slide (index mulai 0) ke PNG. */
export async function renderMeetingSlide(data: MeetingImageData, index: number): Promise<Buffer> {
  const pages = chunk(data.items, ITEMS_PER_SLIDE)
  const items = pages[index]
  if (!items) throw new RangeError(`Slide ${index + 1} tidak ada`)
  const svg = await satori(<Slide data={data} items={items} index={index} total={pages.length} />, {
    width: SLIDE_WIDTH,
    fonts: await loadFonts(),
  })
  return new Resvg(svg, { fitTo: { mode: "width", value: SLIDE_WIDTH } }).render().asPng()
}

/** Render semua slide ringkasan meeting ke PNG (dipakai Telegram). */
export async function renderMeetingSlides(data: MeetingImageData): Promise<Buffer[]> {
  const total = countMeetingSlides(data)
  return Promise.all(Array.from({ length: total }, (_, i) => renderMeetingSlide(data, i)))
}
