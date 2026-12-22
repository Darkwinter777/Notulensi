import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ImageDown, Pencil, Plus, Trash2 } from "lucide-react"
import { deleteMeeting } from "@/actions/meetings"
import { ActionItemDialog } from "@/components/action-item-dialog"
import { ActionItemTable } from "@/components/action-item-table"
import { ConfirmDelete } from "@/components/confirm-delete"
import { EmptyState } from "@/components/page-header"
import { Button, buttonVariants } from "@/components/ui/button"
import { canEditMeeting, isClosed } from "@/lib/action-item-rules"
import { requireUser } from "@/lib/data/auth"
import { listMeetingActionItems } from "@/lib/data/action-items"
import { listMeetingOptions, listPeople, listProkers } from "@/lib/data/lookups"
import { getMeeting, participantNames } from "@/lib/data/meetings"
import { formatDateTime, formatLongDate, todayISO } from "@/lib/dates"
import { DuplicateButton } from "./duplicate-button"
import { ExportImageDialog } from "./export-image-dialog"
import { PublishButton } from "./publish-button"

type Params = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const meeting = await getMeeting((await params).id)
  return { title: meeting?.title ?? "Meeting" }
}

function MinutesSection({ label, text }: { label: string; text: string | null }) {
  return (
    <section className="grid gap-2 border-t py-6 sm:grid-cols-[160px_1fr] sm:gap-8">
      <h2 className="text-[13px] font-medium text-muted-foreground">{label}</h2>
      {text ? (
        <p className="max-w-[68ch] text-[15px] leading-7 whitespace-pre-line text-foreground">{text}</p>
      ) : (
        <p className="text-[15px] text-muted-foreground">Belum diisi</p>
      )}
    </section>
  )
}

export default async function MeetingDetailPage({ params }: Params) {
  const { id } = await params
  const [user, meeting] = await Promise.all([requireUser(), getMeeting(id)])
  if (!meeting) notFound()

  const [items, people, prokers, meetings] = await Promise.all([
    listMeetingActionItems(id),
    listPeople(),
    listProkers(),
    listMeetingOptions(),
  ])
  const today = todayISO()
  const editable = canEditMeeting(meeting, user)
  const openCount = items.filter((i) => !isClosed(i.status)).length
  const names = participantNames(meeting)
  const isDraft = meeting.status === "draft"
  const participantIds = meeting.members.flatMap((m) => (m.user ? [m.user.id] : []))
  // Meeting ini mungkin lebih lama dari 100 opsi terbaru, pastikan tetap ada di pilihan.
  const meetingOptions = meetings.some((m) => m.id === id)
    ? meetings
    : [{ id, title: meeting.title, meeting_date: meeting.meeting_date }, ...meetings]

  return (
    <div className="rise-in flex flex-col gap-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/meetings"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2",
          })}
        >
          <ArrowLeft strokeWidth={1.5} />
          Meeting
        </Link>
        <div className="flex items-center gap-2">
          <DuplicateButton meetingId={id} className="h-11 md:h-8" />
          <ExportImageDialog
            meetingId={id}
            title={meeting.title}
            trigger={
              <Button variant="outline" size="sm" className="hidden md:inline-flex">
                <ImageDown strokeWidth={1.5} />
                Export gambar
              </Button>
            }
          />
          {editable ? (
            <>
              {isDraft ? <PublishButton meetingId={id} className="hidden h-8 md:inline-flex" /> : null}
              <Link
                href={`/meetings/${id}/edit`}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "hidden md:inline-flex",
                })}
              >
                <Pencil strokeWidth={1.5} />
                Ubah
              </Link>
              <ConfirmDelete
                trigger={
                  <Button variant="ghost" size="sm" className="h-11 text-text-secondary hover:text-negative md:h-8">
                    <Trash2 strokeWidth={1.5} />
                    Hapus
                  </Button>
                }
                title="Hapus meeting ini?"
                description={
                  items.length
                    ? `${items.length} action item terkait tetap disimpan, tapi tidak lagi terhubung ke meeting ini.`
                    : "Notulensi akan dihapus permanen."
                }
                action={deleteMeeting.bind(null, id)}
              />
            </>
          ) : null}
        </div>
      </div>

      <article className="rounded-xl bg-card px-5 ring-1 ring-foreground/8 sm:px-10">
        <header className="flex flex-col gap-4 pt-8 pb-6 sm:pt-10">
          <div className="flex flex-wrap items-center gap-2">
            {isDraft ? (
              <span className="inline-flex h-6 items-center rounded-full bg-warning/10 px-2.5 text-xs font-medium text-warning">
                Draft
              </span>
            ) : null}
            <p className="font-mono text-xs text-muted-foreground tabular">{formatLongDate(meeting.meeting_date)}</p>
          </div>
          {isDraft ? (
            <p className="text-[13px] text-text-secondary">
              Draft hanya terlihat oleh notulis dan admin sampai dipublikasikan
            </p>
          ) : null}
          <h1 className="font-serif text-[32px] leading-[1.15] font-normal tracking-[-0.01em] text-balance sm:text-[40px]">
            {meeting.title}
          </h1>
          <dl className="flex flex-col gap-2 text-sm sm:flex-row sm:gap-8">
            <div className="flex gap-2">
              <dt className="shrink-0 text-muted-foreground">Peserta</dt>
              <dd className="text-text-secondary">{names.internal.length ? names.internal.join(", ") : "-"}</dd>
            </div>
            {names.external.length ? (
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted-foreground">Tamu</dt>
                <dd className="text-text-secondary">{names.external.join(", ")}</dd>
              </div>
            ) : null}
            <div className="flex shrink-0 gap-2">
              <dt className="text-muted-foreground">Notulis</dt>
              <dd className="text-text-secondary">{meeting.creator?.full_name ?? "-"}</dd>
            </div>
          </dl>
        </header>
        <MinutesSection label="Agenda" text={meeting.agenda} />
        <MinutesSection label="Pembahasan" text={meeting.discussion} />
        <MinutesSection label="Keputusan" text={meeting.decisions} />
        <footer className="border-t py-4 font-mono text-xs text-muted-foreground tabular">
          Terakhir diubah {formatDateTime(meeting.updated_at)}
        </footer>
      </article>

      <section className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-medium">Action item</h2>
            <p className="font-mono text-xs text-muted-foreground tabular">
              {items.length ? `${openCount} terbuka dari ${items.length}` : "Belum ada"}
            </p>
          </div>
          <ActionItemDialog
            people={people}
            prokers={prokers}
            meetings={meetingOptions}
            defaultMeetingId={id}
            priorityPeopleIds={participantIds}
            trigger={
              <Button size="sm">
                <Plus strokeWidth={1.5} />
                Tambah
              </Button>
            }
          />
        </div>
        <div className="overflow-hidden surface">
          {items.length ? (
            <ActionItemTable items={items} today={today} hide={["meeting"]} />
          ) : (
            <EmptyState
              title="Belum ada action item"
              description="Turunkan keputusan meeting ini jadi tugas dengan PIC dan deadline"
            />
          )}
        </div>
      </section>

      {/* Aksi utama di mobile, menempel di atas bottom nav. */}
      <div className="sticky bottom-above-nav z-20 -mx-4 flex gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:hidden">
        <ExportImageDialog
          meetingId={id}
          title={meeting.title}
          trigger={
            <Button variant="outline" size="icon" className="size-11 shrink-0" aria-label="Export gambar">
              <ImageDown strokeWidth={1.5} />
            </Button>
          }
        />
        {editable ? (
          <Link
            href={`/meetings/${id}/edit`}
            className={buttonVariants({
              variant: "outline",
              className: "h-11 flex-1",
            })}
          >
            <Pencil strokeWidth={1.5} />
            Ubah
          </Link>
        ) : null}
        {editable && isDraft ? (
          <PublishButton meetingId={id} className="h-11 flex-1" />
        ) : (
          <ActionItemDialog
            people={people}
            prokers={prokers}
            meetings={meetingOptions}
            defaultMeetingId={id}
            priorityPeopleIds={participantIds}
            trigger={
              <Button className="h-11 flex-1">
                <Plus strokeWidth={1.5} />
                Action item
              </Button>
            }
          />
        )}
      </div>
    </div>
  )
}
