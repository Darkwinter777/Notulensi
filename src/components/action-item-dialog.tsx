"use client"

import { useActionState, useState, type ReactElement } from "react"
import { AttachmentUploader } from "@/components/attachments"
import { saveActionItem } from "@/actions/action-items"
import { Field, FormMessage, FormSelect, SubmitButton, useActionToast } from "@/components/forms"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { needsClosingNote, needsDeadlineReason } from "@/lib/action-item-rules"
import { formatDate } from "@/lib/dates"
import {
  IDLE,
  PRIORITIES,
  PRIORITY_LABEL,
  STATUSES,
  type ActionItem,
  type PersonRef,
  type Proker,
  type Status,
} from "@/lib/types"

export type ActionItemLookups = {
  people: PersonRef[]
  prokers: Pick<Proker, "id" | "name">[]
  meetings: { id: string; title: string; meeting_date: string }[]
}

type Props = ActionItemLookups & {
  trigger: ReactElement
  item?: ActionItem
  defaultMeetingId?: string
  /** Peserta meeting terkait. Ditaruh paling atas di pilihan PIC. */
  priorityPeopleIds?: string[]
  /** Buka dialog saat pertama dirender, misalnya dari tombol + di bottom nav. */
  defaultOpen?: boolean
}

export function ActionItemDialog({ trigger, item, defaultOpen = false, ...rest }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{item ? "Ubah action item" : "Action item baru"}</DialogTitle>
          <DialogDescription>
            {item ? "Perubahan status, PIC dan deadline tercatat di history" : "Tugas yang lahir dari meeting"}
          </DialogDescription>
        </DialogHeader>
        {/* Form dirender di dalam konten supaya state-nya reset setiap dialog dibuka. */}
        <ActionItemForm item={item} onDone={() => setOpen(false)} {...rest} />
      </DialogContent>
    </Dialog>
  )
}

/** Peserta meeting di atas, sisanya urut nama seperti semula. */
function picOptions(people: PersonRef[], priorityIds: string[]) {
  const priority = new Set(priorityIds)
  const first = people.filter((p) => priority.has(p.id))
  const rest = people.filter((p) => !priority.has(p.id))
  return [
    ...first.map((p) => ({ value: p.id, label: `${p.full_name} · peserta` })),
    ...rest.map((p) => ({ value: p.id, label: p.full_name })),
  ]
}

function ActionItemForm({
  item,
  people,
  prokers,
  meetings,
  defaultMeetingId,
  priorityPeopleIds = [],
  onDone,
}: ActionItemLookups & {
  item?: ActionItem
  defaultMeetingId?: string
  priorityPeopleIds?: string[]
  onDone: () => void
}) {
  const [state, action] = useActionState(saveActionItem.bind(null, item?.id ?? null), IDLE)
  useActionToast(state, onDone)
  const err = state.fieldErrors ?? {}
  const [status, setStatus] = useState<Status>(item?.status ?? "Not Started")
  const [deadline, setDeadline] = useState(item?.deadline ?? "")

  const showClosingNote = needsClosingNote(item?.status ?? null, status)
  const showDeadlineReason = Boolean(item) && needsDeadlineReason(item?.deadline ?? null, deadline || null)

  const none = { value: "none", label: "Tidak ada" }
  const peopleOptions = [none, ...picOptions(people, priorityPeopleIds)]
  const prokerOptions = [none, ...prokers.map((p) => ({ value: p.id, label: p.name }))]
  const meetingOptions = [
    none,
    ...meetings.map((m) => ({ value: m.id, label: `${m.title} · ${formatDate(m.meeting_date)}` })),
  ]

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Judul" htmlFor="ai-title" error={err.title}>
        <Input id="ai-title" name="title" defaultValue={item?.title} required autoFocus />
      </Field>
      <Field label="Deskripsi" htmlFor="ai-description" error={err.description}>
        <Textarea id="ai-description" name="description" rows={3} defaultValue={item?.description ?? ""} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="PIC" htmlFor="ai-pic" error={err.pic_id}>
          <FormSelect id="ai-pic" name="pic_id" options={peopleOptions} defaultValue={item?.pic_id ?? "none"} />
        </Field>
        <Field label="Deadline" htmlFor="ai-deadline" error={err.deadline}>
          <Input
            id="ai-deadline"
            name="deadline"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </Field>
        <Field label="Status" htmlFor="ai-status" error={err.status}>
          <FormSelect
            id="ai-status"
            name="status"
            options={STATUSES.map((s) => ({ value: s, label: s }))}
            value={status}
            onValueChange={(v) => {
              if ((STATUSES as readonly string[]).includes(v)) setStatus(v as Status)
            }}
          />
        </Field>
        <Field label="Prioritas" htmlFor="ai-priority" error={err.priority}>
          <FormSelect
            id="ai-priority"
            name="priority"
            options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
            defaultValue={item?.priority ?? "Medium"}
          />
        </Field>
        <Field label="Proker" htmlFor="ai-proker" error={err.proker_id}>
          <FormSelect id="ai-proker" name="proker_id" options={prokerOptions} defaultValue={item?.proker_id ?? "none"} />
        </Field>
        <Field label="Meeting terkait" htmlFor="ai-meeting" error={err.meeting_id}>
          <FormSelect
            id="ai-meeting"
            name="meeting_id"
            options={meetingOptions}
            defaultValue={item?.meeting_id ?? defaultMeetingId ?? "none"}
          />
        </Field>
      </div>

      {showDeadlineReason ? (
        <Field
          label="Alasan perubahan deadline"
          htmlFor="ai-deadline-reason"
          error={err.deadline_change_reason}
          hint="Wajib saat deadline digeser. Tersimpan di history"
        >
          <Textarea id="ai-deadline-reason" name="deadline_change_reason" rows={2} maxLength={500} required />
        </Field>
      ) : null}
      {showClosingNote ? (
        <Field
          label="Catatan penutup"
          htmlFor="ai-closing-note"
          error={err.closing_note}
          hint={status === "Done" ? "Apa hasilnya, di mana buktinya" : "Kenapa dibatalkan"}
        >
          <Textarea id="ai-closing-note" name="closing_note" rows={3} maxLength={2000} required />
        </Field>
      ) : null}
      {showClosingNote && item && status === "Done" ? (
        <AttachmentUploader actionItemId={item.id} purpose="closing" label="Lampirkan bukti" />
      ) : null}

      <DialogFooter className="mt-2">
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton>{item ? "Simpan" : "Tambah"}</SubmitButton>
      </DialogFooter>
    </form>
  )
}
