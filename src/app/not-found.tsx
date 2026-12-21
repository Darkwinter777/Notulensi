import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="flex min-h-[60dvh] flex-col items-start justify-center gap-4 px-8">
      <p className="font-mono text-xs text-muted-foreground">404</p>
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Data tidak ditemukan</h1>
      <p className="max-w-md text-sm text-text-secondary">Mungkin sudah dihapus, atau link-nya salah.</p>
      <Link href="/dashboard" className={buttonVariants({ variant: "outline" })}>
        Ke dashboard
      </Link>
    </div>
  )
}
