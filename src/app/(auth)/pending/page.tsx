import type { Metadata } from "next"
import { Clock, ShieldX } from "lucide-react"
import { refreshAccountStatus, signOut } from "@/actions/auth"
import { Button } from "@/components/ui/button"
import { requireSignedIn } from "@/lib/data/auth"

export const metadata: Metadata = { title: "Menunggu persetujuan" }

export default async function PendingPage() {
  const user = await requireSignedIn()
  const { status, full_name } = user.profile

  if (status === "active") {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">Akunmu sudah aktif</h1>
        <p className="text-sm text-text-secondary">Admin sudah menyetujui akun {full_name}. Lanjutkan ke dashboard</p>
        <form action={refreshAccountStatus}>
          <Button type="submit" className="h-10 w-full">
            Buka dashboard
          </Button>
        </form>
      </div>
    )
  }

  const rejected = status === "rejected"
  const Icon = rejected ? ShieldX : Clock

  return (
    <div className="flex flex-col gap-4">
      <Icon className="size-6 text-ink" strokeWidth={1.5} />
      <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">
        {rejected ? "Pendaftaran ditolak" : "Menunggu persetujuan admin"}
      </h1>
      <p className="text-sm text-text-secondary">
        {rejected
          ? `Akun ${user.email} tidak disetujui. Hubungi admin tim bila ini keliru`
          : `Akun ${user.email} sudah terdaftar. Admin perlu menyetujuinya sebelum kamu bisa melihat meeting dan action item`}
      </p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        {rejected ? null : (
          <form action={refreshAccountStatus} className="flex-1">
            <Button type="submit" variant="outline" className="h-10 w-full">
              Cek lagi
            </Button>
          </form>
        )}
        <form action={signOut} className="flex-1">
          <Button type="submit" variant="ghost" className="h-10 w-full">
            Keluar
          </Button>
        </form>
      </div>
    </div>
  )
}
