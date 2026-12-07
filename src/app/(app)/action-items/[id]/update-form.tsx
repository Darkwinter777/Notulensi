"use client"

import { useActionState, useRef } from "react"
import { addActionItemUpdate } from "@/actions/action-items"
import { FormMessage, FormSelect, SubmitButton, useActionToast } from "@/components/forms"
import { Textarea } from "@/components/ui/textarea"
import { IDLE, STATUSES, type Status } from "@/lib/types"

export function UpdateForm({ actionItemId, status }: { actionItemId: string; status: Status }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(addActionItemUpdate, IDLE)
  useActionToast(state, () => formRef.current?.reset())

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
        placeholder="Tulis progres, kendala atau catatan"
        aria-label="Isi update"
        aria-invalid={state.fieldErrors?.content ? true : undefined}
      />
      {state.fieldErrors?.content ? (
        <p className="text-[13px] text-negative">{state.fieldErrors.content[0]}</p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FormSelect
          key={status}
          name="status"
          aria-label="Ubah status"
          options={statusOptions}
          defaultValue="keep"
          className="sm:w-60"
        />
        <SubmitButton>Kirim update</SubmitButton>
      </div>
    </form>
  )
}
