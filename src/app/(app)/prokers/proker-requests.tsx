"use client"

import { useActionState, useState, type ReactElement } from "react"
import { decideProkerRequest, submitProkerRequest } from "@/actions/proker-requests"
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
import { formatDateTime } from "@/lib/dates"
import { IDLE, type ProkerRequest, type ProkerRequestStatus } from "@/lib/types"

const STATUS_LABEL: Record<ProkerRequestStatus, string> = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
}

const STATUS_TONE: Record<ProkerRequestStatus, string> = {
  pending: "bg-warning",
  approved: "bg-positive",
  rejected: "bg-negative",
}

export function ProkerRequestDialog({ trigger }: { trigger: ReactElement }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ajukan proker baru</DialogTitle>
          <DialogDescription>Admin akan meninjau dan memutuskan pengajuanmu</DialogDescription>
        </DialogHeader>
        <RequestForm onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function RequestForm({ onDone }: { onDone: () => void }) {
  const [state, action] = useActionState(submitProkerRequest, IDLE)
  useActionToast(state, onDone)
  const err = state.fieldErrors ?? {}

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Nama" htmlFor="request-name" error={err.name} hint="Singkat, misalnya XOC atau SDM">
        <Input id="request-name" name="name" maxLength={60} required autoFocus />
      </Field>
      <Field label="Deskripsi" htmlFor="request-description" error={err.description}>
        <Textarea id="request-description" name="description" rows={2} maxLength={1000} />
      </Field>
      <Field label="Alasan" htmlFor="request-reason" error={err.reason} hint="Kenapa proker ini perlu dibuat">
        <Textarea id="request-reason" name="reason" rows={3} maxLength={1000} required />
      </Field>
      <DialogFooter className="mt-2">
        <DialogClose render={<Button type="button" variant="outline" />}>Batal</DialogClose>
        <SubmitButton pendingLabel="Mengirim">Kirim pengajuan</SubmitButton>
      </DialogFooter>
    </form>
  )
}

export function ProkerRequestList({ requests, isAdmin }: { requests: ProkerRequest[]; isAdmin: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {requests.map((r) => (
        <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-[13px] font-medium break-all">{r.name}</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
                <span aria-hidden className={`size-1.5 rounded-full ${STATUS_TONE[r.status]}`} />
                {STATUS_LABEL[r.status]}
              </span>
            </div>
            <p className="text-[13px] break-words text-text-secondary">{r.reason}</p>
            {r.decision_note ? (
              <p className="text-[13px] break-words text-text-secondary">Catatan admin: {r.decision_note}</p>
            ) : null}
            <p className="font-mono text-xs text-muted-foreground tabular">
              {isAdmin && r.requester ? `${r.requester.full_name} · ` : ""}
              {formatDateTime(r.created_at)}
            </p>
          </div>
          {isAdmin && r.status === "pending" ? <DecisionDialog request={r} /> : null}
        </li>
      ))}
    </ul>
  )
}

function DecisionDialog({ request }: { request: ProkerRequest }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-11 shrink-0 md:h-8" />}>Tinjau</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tinjau pengajuan {request.name}</DialogTitle>
          <DialogDescription>Menyetujui akan langsung membuat proker baru</DialogDescription>
        </DialogHeader>
        <DecisionForm request={request} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function DecisionForm({ request, onDone }: { request: ProkerRequest; onDone: () => void }) {
  const [state, action] = useActionState(decideProkerRequest, IDLE)
  useActionToast(state, onDone)

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="request_id" value={request.id} />
      <FormMessage state={state} />
      <dl className="flex flex-col gap-2 text-[13px]">
        {request.description ? (
          <div>
            <dt className="text-muted-foreground">Deskripsi</dt>
            <dd className="break-words">{request.description}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">Alasan</dt>
          <dd className="break-words">{request.reason}</dd>
        </div>
      </dl>
      <Field label="Catatan" htmlFor={`decision-note-${request.id}`} error={state.fieldErrors?.decision_note} hint="Opsional, terlihat oleh pengaju">
        <Textarea id={`decision-note-${request.id}`} name="decision_note" rows={2} maxLength={500} />
      </Field>
      <DialogFooter className="mt-2">
        <SubmitButton name="decision" value="reject" variant="outline" pendingLabel="Memproses">
          Tolak
        </SubmitButton>
        <SubmitButton name="decision" value="approve" pendingLabel="Memproses">
          Setujui
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
