"use client"

import { Button } from "@/components/ui/button"

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Halaman gagal dimuat</h1>
      <p className="max-w-md text-sm text-text-secondary">
        Koneksi ke database bermasalah atau data tidak bisa dibaca. Coba muat ulang.
      </p>
      {error.digest ? <p className="font-mono text-xs text-muted-foreground">Kode: {error.digest}</p> : null}
      <Button onClick={reset}>Muat ulang</Button>
    </div>
  )
}
