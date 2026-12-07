import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { PAGE_SIZE } from "@/lib/data/search"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function Pagination({
  page,
  total,
  basePath,
  params,
}: {
  page: number
  total: number
  basePath: string
  params: Record<string, string | undefined>
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, total)

  const href = (p: number) => {
    const sp = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => v && k !== "page" && sp.set(k, v))
    if (p > 1) sp.set("page", String(p))
    const qs = sp.toString()
    return qs ? `${basePath}?${qs}` : basePath
  }

  const linkClass = (disabled: boolean) =>
    cn(buttonVariants({ variant: "outline", size: "icon-sm" }), disabled && "pointer-events-none opacity-40")

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13px] text-muted-foreground">
      <span className="font-mono tabular">
        {from}–{to} dari {total}
      </span>
      {pages > 1 ? (
        <div className="flex items-center gap-2">
          <Link href={href(page - 1)} aria-label="Halaman sebelumnya" aria-disabled={page <= 1} className={linkClass(page <= 1)}>
            <ChevronLeft />
          </Link>
          <span className="font-mono tabular">
            {page}/{pages}
          </span>
          <Link href={href(page + 1)} aria-label="Halaman berikutnya" aria-disabled={page >= pages} className={linkClass(page >= pages)}>
            <ChevronRight />
          </Link>
        </div>
      ) : null}
    </div>
  )
}
