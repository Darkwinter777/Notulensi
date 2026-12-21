import { Skeleton } from "@/components/ui/skeleton"

const STAT_CARDS = 5

export default function Loading() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Memuat dashboard">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {Array.from({ length: STAT_CARDS }).map((_, i) => (
          <div key={i} className="surface flex flex-col gap-3 p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-12" />
          </div>
        ))}
      </div>
      <div className="surface h-40" />
      <div className="surface h-48" />
    </div>
  )
}
