"use client"

import { signOut } from "@/actions/auth"
import { Button } from "@/components/ui/button"

/** Menangkap error dari layout (misalnya profil gagal dibaca), yang tidak sampai ke (app)/error.tsx. */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-center gap-4 px-8">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Akun tidak bisa dimuat</h1>
      <p className="max-w-md text-sm text-text-secondary">
        Kamu sudah masuk, tapi data akunmu gagal dibaca dari database. Coba lagi sebentar lagi. Kalau tetap muncul,
        hubungi admin.
      </p>
      {error.digest ? <p className="font-mono text-xs text-muted-foreground">Kode: {error.digest}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button className="h-11 md:h-9" onClick={reset}>
          Coba lagi
        </Button>
        <form action={signOut}>
          <Button type="submit" variant="outline" className="h-11 md:h-9">
            Keluar
          </Button>
        </form>
      </div>
    </main>
  )
}
