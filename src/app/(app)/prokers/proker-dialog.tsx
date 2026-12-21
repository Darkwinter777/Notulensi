"use client"

import { useActionState, useState, type ReactElement } from "react"
import { saveProker } from "@/actions/prokers"
import { Field, FormMessage, SubmitButton, useActionToast } from "@/components/forms"
import { Button } from "@/components/ui/button"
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
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { IDLE, type Proker } from "@/lib/types"

type ProkerDialogProps = { trigger: ReactElement; proker?: Proker; chatId?: string | null }

export function ProkerDialog({ trigger, proker, chatId = null }: ProkerDialogProps) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{proker ? "Ubah proker" : "Proker baru"}</DialogTitle>
          <DialogDescription>Program kerja yang menjadi payung action item</DialogDescription>
        </DialogHeader>
        <ProkerForm proker={proker} chatId={chatId} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ProkerForm({ proker, chatId, onDone }: { proker?: Proker; chatId: string | null; onDone: () => void }) {
  const [state, action] = useActionState(saveProker.bind(null, proker?.id ?? null), IDLE)
  useActionToast(state, onDone)
  const err = state.fieldErrors ?? {}

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Nama" htmlFor="proker-name" error={err.name} hint="Singkat, misalnya XOC atau SDM">
        <Input id="proker-name" name="name" defaultValue={proker?.name} required autoFocus />
      </Field>
      <Field label="Deskripsi" htmlFor="proker-description" error={err.description}>
        <Textarea id="proker-description" name="description" rows={3} defaultValue={proker?.description ?? ""} />
      </Field>
      <Field
        label="Chat ID grup Telegram"
        htmlFor="proker-chat"
        error={err.telegram_chat_id}
        hint="Opsional. Tambahkan bot ke grup, ketik /chatid di grup, lalu salin angkanya ke sini"
      >
        <Input
          id="proker-chat"
          name="telegram_chat_id"
          inputMode="numeric"
          placeholder="-1001234567890"
          defaultValue={chatId ?? ""}
          className="font-mono"
        />
      </Field>
      <DialogFooter className="mt-2">
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton>{proker ? "Simpan" : "Tambah"}</SubmitButton>
      </DialogFooter>
    </form>
  )
}
