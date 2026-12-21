"use client"

import Link from "next/link"
import { useActionState } from "react"
import { signIn } from "@/actions/auth"
import { Field, FormMessage, SubmitButton } from "@/components/forms"
import { Input } from "@/components/ui/input"
import { IDLE } from "@/lib/types"

export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [state, action] = useActionState(signIn, IDLE)

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Masuk</h1>
        <p className="text-sm text-text-secondary">Notulensi dan action item tim kamu ada di sini</p>
      </div>

      <form action={action} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next} />
        {linkError ? (
          <p role="alert" className="rounded-lg bg-negative/6 px-3 py-2 text-[13px] text-negative">
            Link konfirmasi tidak valid atau sudah kedaluwarsa
          </p>
        ) : null}
        <FormMessage state={state} />
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="mt-2 h-10 w-full" pendingLabel="Memeriksa">
          Masuk
        </SubmitButton>
      </form>

      <p className="text-sm text-text-secondary">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
          Daftar
        </Link>
      </p>
    </div>
  )
}
