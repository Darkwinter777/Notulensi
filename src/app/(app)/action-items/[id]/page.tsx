import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, MessageSquarePlus, Pencil, Trash2, X } from "lucide-react"
import { deleteActionItem, deleteActionItemUpdate } from "@/actions/action-items"
import { ActionItemDialog } from "@/components/action-item-dialog"
import { AttachmentList, AttachmentUploader } from "@/components/attachments"
import { ConfirmDelete } from "@/components/confirm-delete"
import { DeadlineTag, PriorityLabel, StatusLabel } from "@/components/marks"
import { Button, buttonVariants } from "@/components/ui/button"
import { canDeleteActionItem, canEditActionItem, isClosed } from "@/lib/action-item-rules"
import { requireUser } from "@/lib/data/auth"
import { getActionItem, listActionItemUpdates } from "@/lib/data/action-items"
import { listAttachments } from "@/lib/data/attachments"
import { listMeetingOptions, listMeetingParticipantIds, listPeople, listProkers } from "@/lib/data/lookups"
import { formatDate, formatDateTime, todayISO } from "@/lib/dates"
import type { ActionItemUpdate, CurrentUser } from "@/lib/types"
import { cn } from "@/lib/utils"
import { UpdateForm } from "./update-form"

type Params = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const item = await getActionItem((await params).id)
  return { title: item?.title ?? "Action item" }
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  )
}

function HistoryEntry({ update, user }: { update: ActionItemUpdate; user: CurrentUser }) {
  const isChange = update.kind === "change"
  const removable = !isChange && (update.updated_by === user.id || user.profile.role === "admin")
  return (
    <li className="relative grid grid-cols-[16px_1fr] gap-3 pb-6 last:pb-0">
      <span aria-hidden className="relative flex justify-center">
        <span
          className={cn(
            "mt-1.5 size-2 rounded-full",
            isChange ? "bg-transparent ring-1 ring-stone-400 ring-inset" : "bg-foreground",
          )}
        />
      </span>
      <div className="group flex min-w-0 flex-col gap-1">
        <div className="flex items-baseline gap-2 text-[13px]">
          <span className="font-medium text-foreground">{update.author?.full_name ?? "Pengguna dihapus"}</span>
          <span className="font-mono text-xs text-muted-foreground tabular">{formatDateTime(update.created_at)}</span>
          {removable ? (
            <ConfirmDelete
              trigger={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Hapus update"
                  className="ml-auto size-6 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X strokeWidth={1.5} />
                </Button>
              }
              title="Hapus update ini?"
              description="Catatan akan hilang dari history."
              action={deleteActionItemUpdate.bind(null, update.id, update.action_item_id)}
            />
          ) : null}
        </div>
        <p
          className={cn(
            "text-sm leading-6 whitespace-pre-line",
            isChange ? "font-mono text-xs leading-5 text-text-secondary" : "text-foreground",
          )}
        >
          {update.content}
        </p>
      </div>
    </li>
  )
}

export default async function ActionItemDetailPage({ params }: Params) {
  const { id } = await params
  const [user, item] = await Promise.all([requireUser(), getActionItem(id)])
  if (!item) notFound()

  const [updates, people, prokers, meetings, participantIds, attachments] = await Promise.all([
    listActionItemUpdates(id),
    listPeople(),
    listProkers(),
    listMeetingOptions(),
    listMeetingParticipantIds(item.meeting_id),
    listAttachments(id),
  ])
  const today = todayISO()
  const editable = canEditActionItem(item, user)
  const deletable = canDeleteActionItem(item, user)
  const meetingOptions =
    item.meeting && !meetings.some((m) => m.id === item.meeting?.id) ? [item.meeting, ...meetings] : meetings

  return (
    <div className="rise-in flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/action-items" className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2" })}>
          <ArrowLeft strokeWidth={1.5} />
          Action item
        </Link>
        <div className="flex items-center gap-2">
          {editable ? (
            <ActionItemDialog
              item={item}
              people={people}
              prokers={prokers}
              meetings={meetingOptions}
              priorityPeopleIds={participantIds}
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil strokeWidth={1.5} />
                  Ubah
                </Button>
              }
            />
          ) : null}
          {deletable ? (
            <ConfirmDelete
              trigger={
                <Button variant="ghost" size="sm" className="text-text-secondary hover:text-negative">
                  <Trash2 strokeWidth={1.5} />
                  Hapus
                </Button>
              }
              title="Hapus action item ini?"
              description="Action item beserta seluruh history-nya akan dihapus permanen."
              action={deleteActionItem.bind(null, id, item.meeting_id ? `/meetings/${item.meeting_id}` : "/action-items")}
            />
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-balance">{item.title}</h1>
            {item.meeting ? (
              <p className="text-sm text-text-secondary">
                Dari{" "}
                <Link href={`/meetings/${item.meeting.id}`} className="text-foreground underline underline-offset-4 decoration-foreground/20 hover:decoration-foreground">
                  {item.meeting.title}
                </Link>{" "}
                <span className="font-mono text-xs text-muted-foreground tabular">{formatDate(item.meeting.meeting_date)}</span>
              </p>
            ) : null}
          </div>
          {item.description ? (
            <p className="max-w-[68ch] text-[15px] leading-7 whitespace-pre-line">{item.description}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Tanpa deskripsi</p>
          )}

          {isClosed(item.status) && item.closing_note ? (
            <section className="flex flex-col gap-1 rounded-xl border-l-2 border-ink/40 bg-ink-soft/40 px-4 py-3">
              <h2 className="text-[13px] font-medium text-muted-foreground">Catatan penutup</h2>
              <p className="max-w-[68ch] text-[15px] leading-7 whitespace-pre-line">{item.closing_note}</p>
            </section>
          ) : null}

          <section
            aria-labelledby="attachments-title"
            className="flex flex-col gap-3 rounded-xl bg-card p-5 ring-1 ring-foreground/8 sm:p-6"
          >
            <div className="flex items-baseline justify-between">
              <h2 id="attachments-title" className="text-[15px] font-medium">
                Lampiran
              </h2>
              <span className="font-mono text-xs text-muted-foreground tabular">{attachments.length} file</span>
            </div>
            <AttachmentList attachments={attachments} userId={user.id} isAdmin={user.profile.role === "admin"} />
            {editable ? <AttachmentUploader actionItemId={id} /> : null}
          </section>

          <section
            id="history"
            className="flex scroll-mt-20 flex-col gap-4 rounded-xl bg-card p-5 ring-1 ring-foreground/8 sm:p-6"
          >
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px] font-medium">History</h2>
              <span className="font-mono text-xs text-muted-foreground tabular">{updates.length} catatan</span>
            </div>
            {editable ? <UpdateForm actionItemId={id} status={item.status} /> : null}
            {updates.length ? (
              <ol className={cn("relative", editable && "border-t pt-6")}>
                <span aria-hidden className="absolute top-0 bottom-0 left-[7.5px] w-px bg-border" />
                {updates.map((u) => (
                  <HistoryEntry key={u.id} update={u} user={user} />
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">
                Belum ada update. Perubahan status, PIC dan deadline tercatat otomatis
              </p>
            )}
          </section>
        </div>

        <aside className="rounded-xl bg-card px-5 ring-1 ring-foreground/8">
          <dl className="divide-y">
            <Fact label="Status">
              <StatusLabel status={item.status} />
            </Fact>
            <Fact label="Deadline">
              <span className="inline-flex items-center gap-3">
                <span className="font-mono text-xs tabular">{formatDate(item.deadline)}</span>
                <DeadlineTag deadline={item.deadline} status={item.status} today={today} />
              </span>
            </Fact>
            <Fact label="PIC">{item.pic?.full_name ?? <span className="text-muted-foreground">Belum ada</span>}</Fact>
            <Fact label="Prioritas">
              <PriorityLabel priority={item.priority} />
            </Fact>
            <Fact label="Proker">
              <span className="font-mono text-xs">{item.proker?.name ?? "-"}</span>
            </Fact>
            <Fact label="Dibuat oleh">{item.creator?.full_name ?? "-"}</Fact>
            <Fact label="Dibuat">
              <span className="font-mono text-xs text-text-secondary tabular">{formatDateTime(item.created_at)}</span>
            </Fact>
          </dl>
        </aside>
      </div>

      {editable ? (
        // Aksi utama di mobile, menempel di atas bottom nav.
        <div className="sticky bottom-above-nav z-20 -mx-4 flex gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <ActionItemDialog
            item={item}
            people={people}
            prokers={prokers}
            meetings={meetingOptions}
            priorityPeopleIds={participantIds}
            trigger={
              <Button variant="outline" className="h-11 flex-1">
                <Pencil strokeWidth={1.5} />
                Ubah
              </Button>
            }
          />
          <a href="#history" className={buttonVariants({ className: "h-11 flex-1" })}>
            <MessageSquarePlus strokeWidth={1.5} />
            Tulis update
          </a>
        </div>
      ) : null}
    </div>
  )
}
