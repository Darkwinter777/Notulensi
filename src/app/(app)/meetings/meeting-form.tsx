"use client"

import Link from "next/link"
import { useActionState } from "react"
import { createMeeting, updateMeeting } from "@/actions/meetings"
import { Field, FormMessage, SubmitButton, useActionToast } from "@/components/forms"
import { buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { IDLE, type MeetingWithMeta, type PersonRef } from "@/lib/types"
import { ParticipantPicker } from "./participant-picker"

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
  const submit = meeting ? updateMeeting.bind(null, meeting.id) : createMeeting
  const [state, action] = useActionState(submit, IDLE)
  useActionToast(state)
  const err = state.fieldErrors ?? {}

  return (
    <form action={action} className="flex flex-col gap-6" noValidate>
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

      <div className="flex items-center justify-end gap-2">
        <Link href={meeting ? `/meetings/${meeting.id}` : "/meetings"} className={buttonVariants({ variant: "outline" })}>
          Batal
        </Link>
        <SubmitButton>{meeting ? "Simpan perubahan" : "Simpan meeting"}</SubmitButton>
      </div>
    </form>
  )
}
