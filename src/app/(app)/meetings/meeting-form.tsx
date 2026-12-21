"use client"

import Link from "next/link"
import { useActionState, useRef, useState, type FormEvent, type MouseEvent } from "react"
import { saveMeeting } from "@/actions/meetings"
import { Field, FormMessage, SubmitButton, useActionToast } from "@/components/forms"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { IDLE, type MeetingWithMeta, type PersonRef } from "@/lib/types"
import { ParticipantPicker } from "./participant-picker"
import { useMeetingAutosave, type AutosaveStatus } from "./use-meeting-autosave"

type Props = {
  meeting?: MeetingWithMeta
  today: string
  people: PersonRef[]
  /** Untuk meeting baru: user yang sedang login, dipilih otomatis sebagai peserta. */
  currentUserId: string
}

export function MeetingForm({ meeting, today, people, currentUserId }: Props) {
  const selectedIds = meeting
    ? meeting.members.flatMap((m) => (m.user ? [m.user.id] : []))
    : [currentUserId]
  const isDraft = !meeting || meeting.status === "draft"
  const [state, action] = useActionState(saveMeeting, IDLE)
  useActionToast(state)
  const err = state.fieldErrors ?? {}

  const formRef = useRef<HTMLFormElement>(null)
  const [draftId, setDraftId] = useState<string | null>(meeting?.id ?? null)
  const autosave = useMeetingAutosave({
    enabled: isDraft,
    formRef,
    initialId: meeting?.id ?? null,
    onCreated: (id) => {
      setDraftId(id)
      // URL ikut pindah ke halaman edit draft tanpa me-remount form.
      window.history.replaceState(null, "", `/meetings/${id}/edit`)
    },
  })

  // Tunggu autosave yang sedang jalan supaya submit tidak membuat draft kedua.
  const resubmitting = useRef(false)
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (resubmitting.current) {
      resubmitting.current = false
      return
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const form = e.currentTarget
    e.preventDefault()
    void autosave.settle().then(() => {
      const hidden = form.elements.namedItem("meeting_id") as HTMLInputElement | null
      if (hidden) hidden.value = autosave.currentId() ?? ""
      resubmitting.current = true
      form.requestSubmit(submitter ?? undefined)
    })
  }
  function onPickerClick(e: MouseEvent<HTMLFormElement>) {
    if ((e.target as HTMLElement).closest("[aria-pressed]")) autosave.schedule()
  }

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={onSubmit}
      onInput={autosave.schedule}
      onClick={onPickerClick}
      className="flex flex-col gap-6"
      noValidate
    >
      <input type="hidden" name="meeting_id" value={draftId ?? ""} readOnly />
      <FormMessage state={state} />

      <div className="grid gap-4 rounded-xl bg-card p-5 ring-1 ring-foreground/8 sm:grid-cols-[1fr_200px] sm:p-6">
        <Field label="Judul meeting" htmlFor="title" error={err.title}>
          <Input id="title" name="title" defaultValue={meeting?.title} required autoFocus />
        </Field>
        <Field label="Tanggal" htmlFor="meeting_date" error={err.meeting_date}>
          <Input
            id="meeting_date"
            name="meeting_date"
            type="date"
            defaultValue={meeting?.meeting_date ?? today}
            required
          />
        </Field>
        <Field
          label="Peserta internal"
          htmlFor="participant_ids"
          error={err.participant_ids}
          hint="Anggota tim yang hadir. Mereka bisa memfilter meeting yang diikuti"
          className="sm:col-span-2"
        >
          <ParticipantPicker
            name="participant_ids"
            people={people}
            defaultSelected={selectedIds}
            invalid={Boolean(err.participant_ids)}
          />
        </Field>
        <Field
          label="Tamu"
          htmlFor="external_participants"
          error={err.external_participants}
          hint="Peserta dari luar tim. Pisahkan dengan koma atau baris baru"
          className="sm:col-span-2"
        >
          <Textarea
            id="external_participants"
            name="external_participants"
            rows={2}
            defaultValue={(meeting?.external_participants ?? []).join(", ")}
            placeholder="Vendor PT Sinar, Tim Keuangan"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-4 rounded-xl bg-card p-5 ring-1 ring-foreground/8 sm:p-6">
        <Field label="Agenda" htmlFor="agenda" error={err.agenda}>
          <Textarea id="agenda" name="agenda" rows={4} defaultValue={meeting?.agenda ?? ""} />
        </Field>
        <Field label="Pembahasan" htmlFor="discussion" error={err.discussion}>
          <Textarea id="discussion" name="discussion" rows={8} defaultValue={meeting?.discussion ?? ""} />
        </Field>
        <Field label="Keputusan" htmlFor="decisions" error={err.decisions}>
          <Textarea id="decisions" name="decisions" rows={4} defaultValue={meeting?.decisions ?? ""} />
        </Field>
      </div>

      <div className="sticky bottom-above-nav z-20 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8 md:bottom-0">
        {isDraft ? <AutosaveNote status={autosave.status} /> : null}
        <Link
          href={draftId ? `/meetings/${draftId}` : "/meetings"}
          className={buttonVariants({ variant: "ghost", className: "h-11 md:h-9" })}
        >
          Batal
        </Link>
        {isDraft ? (
          <>
            <SubmitButton variant="outline" className="h-11 md:h-9">
              Simpan draft
            </SubmitButton>
            <SubmitButton name="intent" value="publish" pendingLabel="Memproses" className="h-11 md:h-9">
              Publikasikan
            </SubmitButton>
          </>
        ) : (
          <SubmitButton className="h-11 md:h-9">Simpan perubahan</SubmitButton>
        )}
      </div>
    </form>
  )
}

const timeFormat = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" })

function AutosaveNote({ status }: { status: AutosaveStatus }) {
  const text =
    status.kind === "saving"
      ? "Menyimpan draft"
      : status.kind === "saved"
        ? `Draft tersimpan ${timeFormat.format(new Date(status.at))}`
        : status.kind === "error"
          ? `Belum tersimpan: ${status.message}`
          : "Draft disimpan otomatis"
  return (
    <p
      aria-live="polite"
      className={`mr-auto basis-full text-xs sm:basis-auto ${status.kind === "error" ? "text-warning" : "text-muted-foreground"}`}
    >
      {text}
    </p>
  )
}
