import { Download } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import type { Proker } from "@/lib/types"
import { cn } from "@/lib/utils"

const FIELD =
  "h-11 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9 md:text-sm"

/** Form GET biasa ke /api/export/csv, jadi unduhan berjalan tanpa JavaScript tambahan. */
export function CsvExportForm({ prokers, month }: { prokers: Pick<Proker, "id" | "name">[]; month: string }) {
  return (
    <form
      action="/api/export/csv"
      method="get"
      className="surface flex flex-col gap-3 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-end"
    >
      <div className="flex flex-col gap-1.5 sm:mr-auto">
        <span className="text-[15px] font-medium">Rekap bulanan</span>
        <span className="text-[13px] text-text-secondary">Unduh action item per proker dalam CSV</span>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] text-text-secondary">
        Bulan
        <input type="month" name="month" defaultValue={month} required className={cn(FIELD, "font-mono")} />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] text-text-secondary">
        Proker
        <select name="proker" defaultValue="all" className={cn(FIELD, "min-w-0 sm:w-48")}>
          <option value="all">Semua proker</option>
          {prokers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={buttonVariants({ variant: "outline", className: "h-11 md:h-9" })}>
        <Download strokeWidth={1.5} />
        Unduh CSV
      </button>
    </form>
  )
}
