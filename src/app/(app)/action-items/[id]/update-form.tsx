"use client"

import { useActionState, useRef, useState } from "react"
import { addActionItemUpdate } from "@/actions/action-items"
import { AttachmentUploader } from "@/components/attachments"
import { FormMessage, FormSelect, SubmitButton, useActionToast } from "@/components/forms"
import { Textarea } from "@/components/ui/textarea"
import { needsClosingNote } from "@/lib/action-item-rules"
import { IDLE, STATUSES, type Status } from "@/lib/types"

export function UpdateForm({ actionItemId, status }: { actionItemId: string; status: Status }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(addActionItemUpdate, IDLE)
  const [nextStatus, setNextStatus] = useState("keep")
  useActionToast(state, () => {
    formRef.current?.reset()
    setNextStatus("keep")
  })
  const closing =
    nextStatus !== "keep" && needsClosingNote(status, nextStatus as Status)

  const statusOptions = [
    { value: "keep", label: `Status tetap (${status})` },
    ...STATUSES.filter((s) => s !== status).map((s) => ({ value: s, label: `Ubah ke ${s}` })),
  ]

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-2" noValidate>
      <input type="hidden" name="action_item_id" value={actionItemId} />
      <FormMessage state={state} />
      <Textarea
        name="content"
        rows={3}
        placeholder={closing ? "Catatan penutup: hasil akhir atau alasan dibatalkan" : "Tulis progres, kendala atau catatan"}
        aria-label={closing ? "Catatan penutup" : "Isi update"}
        aria-invalid={state.fieldErrors?.content ? true : undefined}
      />
      {closing ? (
        <p className="text-[13px] text-text-secondary">Isi update ini disimpan sebagai catatan penutup</p>
      ) : null}
      {closing && nextStatus === "Done" ? (
        <AttachmentUploader actionItemId={actionItemId} purpose="closing" label="Lampirkan bukti" />
      ) : null}
      {state.fieldErrors?.content ? (
        <p className="text-[13px] text-negative">{state.fieldErrors.content[0]}</p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FormSelect
          key={status}
          name="status"
          aria-label="Ubah status"
          options={statusOptions}
          value={nextStatus}
          onValueChange={setNextStatus}
          className="sm:w-60"
        />
        <SubmitButton>Kirim update</SubmitButton>
      </div>
    </form>
  )
}
