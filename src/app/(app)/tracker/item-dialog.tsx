"use client"

import { useActionState, useState } from "react"
import { saveWeeklyItem, saveWeeklyPics } from "@/actions/tracker"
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
import { CATEGORIES, TRACKINGS, type TrackerItem } from "@/lib/tracker"
import { IDLE } from "@/lib/types"
import { PicPicker } from "./pic-picker"

type FormProps = {
  item?: TrackerItem
  /** Draft dari follow up sejak weekly terakhir, bila ada. */
  draft?: string
  nextWeekly: string
  lastWeekly: string
  picNames: string[]
  customerGroups: string[]
}

export function ItemDialog({ open, onClose, ...rest }: FormProps & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{rest.item ? "Ubah item" : "Item baru"}</DialogTitle>
          <DialogDescription>
            {rest.item ? `Baris ${rest.item.row_no}, ${rest.item.customer_group}` : "Item yang dibahas di weekly meeting"}
          </DialogDescription>
        </DialogHeader>
        <ItemForm key={rest.item?.id ?? "new"} onDone={onClose} {...rest} />
      </DialogContent>
    </Dialog>
  )
}

function ItemForm({ item, draft, nextWeekly, lastWeekly, picNames, customerGroups, onDone }: FormProps & { onDone: () => void }) {
  const [state, action] = useActionState(saveWeeklyItem.bind(null, item?.id ?? null), IDLE)
  useActionToast(state, onDone)
  const err = state.fieldErrors ?? {}
  const [update, setUpdate] = useState(item?.last_update ?? "")
  const [updateDate, setUpdateDate] = useState(item ? (item.last_update_date ?? "") : lastWeekly)
  const [tracking, setTracking] = useState<string>(item?.tracking ?? "In Progress")
  const [category, setCategory] = useState<string>(item?.category ?? "none")

  function startNewWeek(text: string) {
    setUpdate(text)
    setUpdateDate(nextWeekly)
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Grup customer" htmlFor="wi-group" error={err.customer_group}>
          <Input id="wi-group" name="customer_group" list="wi-groups" defaultValue={item?.customer_group} required />
          <datalist id="wi-groups">
            {customerGroups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
        <Field label="Nama customer" htmlFor="wi-customer" error={err.customer} hint="Boleh kosong">
          <Input id="wi-customer" name="customer" defaultValue={item?.customer} />
        </Field>
      </div>
      <Field label="Item" htmlFor="wi-title" error={err.title}>
        <Input id="wi-title" name="title" defaultValue={item?.title} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Kategori" htmlFor="wi-category" error={err.category}>
          <FormSelect
            id="wi-category"
            name="category"
            options={[{ value: "none", label: "Tidak ada" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
            value={category}
            onValueChange={setCategory}
          />
        </Field>
        <Field label="Tracking" htmlFor="wi-tracking" error={err.tracking}>
          <FormSelect
            id="wi-tracking"
            name="tracking"
            options={TRACKINGS.map((t) => ({ value: t, label: t }))}
            value={tracking}
            onValueChange={setTracking}
          />
        </Field>
        <Field label="Target" htmlFor="wi-target" error={err.target}>
          <Input id="wi-target" name="target" defaultValue={item?.target ?? ""} />
        </Field>
      </div>
      <Field label="PIC" htmlFor="wi-pics" error={err.pics}>
        <PicPicker id="wi-pics" names={picNames} defaultValue={item?.pics ?? []} />
      </Field>
      <Field label="Pembahasan" htmlFor="wi-discussion" error={err.discussion}>
        <Textarea id="wi-discussion" name="discussion" rows={3} defaultValue={item?.discussion ?? ""} />
      </Field>

      <Field label="Tanggal weekly" htmlFor="wi-date" error={err.last_update_date}>
        <div className="flex flex-wrap gap-2">
          <Input
            id="wi-date"
            name="last_update_date"
            type="date"
            value={updateDate}
            onChange={(e) => setUpdateDate(e.target.value)}
            className="w-auto flex-1"
          />
          {item && updateDate !== nextWeekly ? (
            <Button type="button" variant="outline" onClick={() => startNewWeek("")}>
              Isi weekly berikutnya
            </Button>
          ) : null}
          {draft ? (
            <Button type="button" variant="outline" onClick={() => startNewWeek(draft)}>
              Pakai draft FU
            </Button>
          ) : null}
        </div>
      </Field>
      <Field
        label="Update weekly"
        htmlFor="wi-update"
        error={err.last_update}
        hint="Tanggal yang lebih baru menyimpan update lama sebagai update sebelumnya"
      >
        <Textarea id="wi-update" name="last_update" rows={5} value={update} onChange={(e) => setUpdate(e.target.value)} />
      </Field>

      <DialogFooter className="mt-2">
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton>{item ? "Simpan" : "Tambah"}</SubmitButton>
      </DialogFooter>
    </form>
  )
}

export function PicsDialog({
  open,
  onClose,
  item,
  picNames,
}: {
  open: boolean
  onClose: () => void
  item?: TrackerItem
  picNames: string[]
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ubah PIC</DialogTitle>
          <DialogDescription>{item?.name}</DialogDescription>
        </DialogHeader>
        {item ? <PicsForm key={item.id} item={item} picNames={picNames} onDone={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function PicsForm({ item, picNames, onDone }: { item: TrackerItem; picNames: string[]; onDone: () => void }) {
  const [state, action] = useActionState(saveWeeklyPics.bind(null, item.id), IDLE)
  useActionToast(state, onDone)
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="PIC" htmlFor="wp-pics" error={state.fieldErrors?.pics}>
        <PicPicker id="wp-pics" names={picNames} defaultValue={item.pics} />
      </Field>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton>Simpan</SubmitButton>
      </DialogFooter>
    </form>
  )
}
