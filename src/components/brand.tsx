import Link from "next/link"
import { cn } from "@/lib/utils"

/** Wordmark "Notulen" dengan tanda kertas bergaris dalam tinta biru. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/dashboard"
      className={cn("inline-flex items-center gap-2.5 text-[17px] font-medium text-foreground", className)}
    >
      <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
        <rect x="3" y="2" width="14" height="16" rx="3" fill="var(--ink)" />
        <path d="M6.5 7h7M6.5 10h7M6.5 13h4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      Notulen
    </Link>
  )
}
