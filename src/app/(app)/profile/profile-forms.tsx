"use client"

import { useActionState, useRef } from "react"
import { changePassword, updateProfile } from "@/actions/profile"
import { Field, FormMessage, SubmitButton, useActionToast } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { IDLE } from "@/lib/types"

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, action] = useActionState(updateProfile, IDLE)
  useActionToast(state)
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Nama lengkap" htmlFor="full_name" error={state.fieldErrors?.full_name}>
        <Input id="full_name" name="full_name" defaultValue={fullName} autoComplete="name" required />
      </Field>
      <Field label="Email" htmlFor="email" hint="Email dipakai untuk login dan tidak bisa diubah di sini">
        <Input id="email" value={email} readOnly disabled />
      </Field>
      <div className="flex justify-end">
        <SubmitButton>Simpan profil</SubmitButton>
      </div>
    </form>
  )
}

export function PasswordForm() {
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(changePassword, IDLE)
  useActionToast(state, () => formRef.current?.reset())
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} />
      <Field label="Password baru" htmlFor="password" error={state.fieldErrors?.password} hint="Minimal 8 karakter">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Ulangi password" htmlFor="confirm" error={state.fieldErrors?.confirm}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <div className="flex justify-end">
        <SubmitButton>Ganti password</SubmitButton>
      </div>
    </form>
  )
}
