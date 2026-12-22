"use client"

import { useActionState, useState } from "react"
import { saveFollowUp } from "@/actions/tracker"
import { Field, FormMessage, FormSelect, SubmitButton, useActionToast } from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { addDays } from "@/lib/dates"
import { FU_CHANNELS, FU_RESULTS, type FollowUp, type TrackerItem } from "@/lib/tracker"
import { IDLE } from "@/lib/types"

type FormProps = {
  /** Item yang sudah dipilih dari baris. Kosong bila dibuka dari tombol umum. */
  item?: TrackerItem
  followUp?: FollowUp
  items: TrackerItem[]
  picNames: string[]
  today: string
}

const NEXT_FU = [
  { label: "Besok", days: 1 },
  { label: "+3 hari", days: 3 },
]

export function FollowUpDialog({ open, onClose, ...rest }: FormProps & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{rest.followUp ? "Ubah follow up" : "Catat follow up"}</DialogTitle>
          <DialogDescription>{rest.item ? rest.item.name : "Satu catatan untuk satu follow up"}</DialogDescription>
        </DialogHeader>
        <FollowUpForm key={rest.followUp?.id ?? rest.item?.id ?? "new"} onDone={onClose} {...rest} />
      </DialogContent>
    </Dialog>
  )
}

function FollowUpForm({ item, followUp, items, picNames, today, onDone }: FormProps & { onDone: () => void }) {
  const [state, action] = useActionState(saveFollowUp.bind(null, followUp?.id ?? null), IDLE)
  useActionToast(state, onDone)
  const err = state.fieldErrors ?? {}
  const [itemId, setItemId] = useState(item?.id ?? "")
  const [contacted, setContacted] = useState(followUp ? (followUp.contacted ?? "") : (item?.pics.join(", ") ?? ""))
  const [channel, setChannel] = useState<string>(followUp?.channel ?? "WA")
  const [status, setStatus] = useState<string>(followUp?.status ?? "On Progress")
  const [nextFu, setNextFu] = useState(followUp?.next_fu ?? "")

  function pickItem(id: string) {
    setItemId(id)
    setContacted(items.find((i) => i.id === id)?.pics.join(", ") ?? "")
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      {item ? (
        <input type="hidden" name="item_id" value={item.id} />
      ) : (
        <Field label="Item" htmlFor="fu-item" error={err.item_id}>
          <FormSelect
            id="fu-item"
            name="item_id"
            options={items.filter((i) => i.open).map((i) => ({ value: i.id, label: i.name }))}
            value={itemId}
            onValueChange={pickItem}
            placeholder="Pilih item open"
            className="min-w-0"
          />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tanggal FU" htmlFor="fu-date" error={err.fu_date}>
          <Input id="fu-date" name="fu_date" type="date" max={today} defaultValue={followUp?.fu_date ?? today} required />
        </Field>
        <Field label="Channel" htmlFor="fu-channel" error={err.channel}>
          <FormSelect
            id="fu-channel"
            name="channel"
            options={FU_CHANNELS.map((c) => ({ value: c, label: c }))}
            value={channel}
            onValueChange={setChannel}
          />
        </Field>
        <Field label="Di-FU ke" htmlFor="fu-contacted" error={err.contacted}>
          <Input
            id="fu-contacted"
            name="contacted"
            list="fu-people"
            value={contacted}
            onChange={(e) => setContacted(e.target.value)}
          />
          <datalist id="fu-people">
            {picNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </Field>
        <Field label="Status" htmlFor="fu-status" error={err.status}>
          <FormSelect
            id="fu-status"
            name="status"
            options={FU_RESULTS.map((s) => ({ value: s, label: s }))}
            value={status}
            onValueChange={setStatus}
          />
        </Field>
      </div>
      <Field label="Hasil atau update" htmlFor="fu-result" error={err.result} hint="Teks ini masuk ke draft weekly">
        <Textarea id="fu-result" name="result" rows={4} maxLength={4000} defaultValue={followUp?.result} required />
      </Field>
      <Field label="Next action" htmlFor="fu-next-action" error={err.next_action}>
        <Input id="fu-next-action" name="next_action" maxLength={1000} defaultValue={followUp?.next_action ?? ""} />
      </Field>
      <Field label="Next FU" htmlFor="fu-next" error={err.next_fu} hint="Kosongkan bila perlu di-FU lagi besok">
        <div className="flex flex-wrap gap-2">
          <Input
            id="fu-next"
            name="next_fu"
            type="date"
            value={nextFu}
            onChange={(e) => setNextFu(e.target.value)}
            className="w-auto flex-1"
          />
          {NEXT_FU.map((n) => (
            <Button key={n.days} type="button" variant="outline" onClick={() => setNextFu(addDays(today, n.days))}>
              {n.label}
            </Button>
          ))}
        </div>
      </Field>

      <DialogFooter className="mt-2">
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton>{followUp ? "Simpan" : "Catat"}</SubmitButton>
      </DialogFooter>
    </form>
  )
}
