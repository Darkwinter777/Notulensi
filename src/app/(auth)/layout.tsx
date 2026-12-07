import { Brand } from "@/components/brand"

/**
 * Halaman masuk: form di kiri, di kanan cuplikan lembar notulen bergaris
 * sebagai pengingat apa yang ada di dalam aplikasi.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Brand />
        <main className="rise-in flex flex-1 items-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </main>
        <p className="text-[13px] text-muted-foreground">Akses terbatas untuk anggota tim</p>
      </div>
      <aside aria-hidden className="relative hidden overflow-hidden border-l bg-muted lg:block">
        <MinutesSheet />
      </aside>
    </div>
  )
}

/** Lembar notulen ala kertas bergaris dengan coretan tinta biru. Murni dekoratif. */
function MinutesSheet() {
  const rows = [
    { pic: "Rina", task: "Rekap absensi pelatihan Q4", due: "H-2", tone: "text-warning" },
    { pic: "Bayu", task: "Draft SOP serah terima shift", due: "H+1", tone: "text-negative" },
    { pic: "Sari", task: "Kirim jadwal audit ke vendor", due: "H-6", tone: "text-text-secondary" },
  ]
  return (
    <div className="absolute inset-0 flex items-center justify-center p-12">
      <div
        className="w-full max-w-[520px] -rotate-[1.5deg] rounded-2xl bg-card px-10 pt-10 pb-12 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.12),0_2px_4px_rgba(0,0,0,0.04)] ring-1 ring-foreground/6"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgb(36 71 196 / 0.09) 31px, rgb(36 71 196 / 0.09) 32px)",
          backgroundPosition: "0 88px",
        }}
      >
        <p className="font-mono text-xs text-muted-foreground">Senin, 7 Desember 2026</p>
        <p className="mt-2 font-serif text-[30px] leading-tight">Rapat koordinasi mingguan</p>
        <div className="mt-8 flex flex-col">
          <p className="h-8 text-[13px] leading-8 text-muted-foreground">Keputusan</p>
          <p className="h-8 font-serif text-[17px] leading-8 text-ink">
            Laporan progres dikumpulkan setiap Jumat sebelum 15.00
          </p>
          <p className="h-8 font-serif text-[17px] leading-8 text-ink">Proker SDM masuk evaluasi bulanan</p>
          <p className="mt-8 h-8 text-[13px] leading-8 text-muted-foreground">Action item</p>
          {rows.map((r) => (
            <div key={r.task} className="flex h-8 items-center gap-4 text-[15px]">
              <span className="w-12 text-text-secondary">{r.pic}</span>
              <span className="flex-1 truncate">{r.task}</span>
              <span className={`font-mono text-xs ${r.tone}`}>{r.due}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
