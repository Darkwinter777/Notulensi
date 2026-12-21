"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * Kontainer geser horizontal dengan scroll-snap. Saat pertama tampil, menggeser
 * ke elemen bertanda data-snap-focus (misalnya kolom hari ini) bila konten melebar.
 */
export function SnapScroller({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    const target = el.querySelector<HTMLElement>("[data-snap-focus]")
    if (target) el.scrollTo({ left: target.offsetLeft, behavior: "instant" })
  }, [])

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      tabIndex={0}
      className="snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring motion-reduce:scroll-auto"
    >
      {children}
    </div>
  )
}
