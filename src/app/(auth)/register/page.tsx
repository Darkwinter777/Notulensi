"use client"

import Link from "next/link"
import { useActionState } from "react"
import { MailCheck } from "lucide-react"
import { signUp } from "@/actions/auth"
import { Field, FormMessage, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { IDLE } from "@/lib/types"

export default function RegisterPage() {
  const [state, action] = useActionState(signUp, IDLE)

  if (state.ok) {
    return (
      <div className="flex flex-col gap-4">
        <MailCheck className="size-6 text-ink" strokeWidth={1.5} />
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Cek email kamu</h1>
        <p className="text-sm text-text-secondary">{state.message}</p>
        <Link href="/login" className="text-sm font-medium underline-offset-4 hover:underline">
          Kembali ke halaman masuk
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Buat akun</h1>
        <p className="text-sm text-text-secondary">
          Akun baru terdaftar sebagai member dan bisa dipakai setelah disetujui admin
        </p>
      </div>

      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormMessage state={state} />
        <Field label="Nama lengkap" htmlFor="full_name" error={state.fieldErrors?.full_name}>
          <Input id="full_name" name="full_name" autoComplete="name" required autoFocus />
        </Field>
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={state.fieldErrors?.password}
          hint="Minimal 8 karakter"
        >
          <Input id="password" name="password" type="password" autoComplete="new-password" required />
        </Field>
        <SubmitButton className="mt-2 h-10 w-full" pendingLabel="Mendaftarkan">
          Daftar
        </SubmitButton>
      </form>

      <p className="text-sm text-text-secondary">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Masuk
        </Link>
      </p>
    </div>
  )
}
