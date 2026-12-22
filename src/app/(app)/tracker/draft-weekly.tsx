"use client"

import { Copy } from "lucide-react"
import { EmptyState } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/dates"
import { draftBlock, type DraftEntry, type MeetingWindow } from "@/lib/tracker"
import { copyText } from "./copy"

/** Isian weekly berikutnya, disusun dari follow up sejak weekly terakhir. */
export function DraftWeekly({ drafts, window }: { drafts: DraftEntry[]; window: MeetingWindow }) {
  return (
    <section aria-label="Draft weekly" className="overflow-hidden surface">
      <header className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text-secondary">
          Untuk weekly {formatDate(window.next)}, dari follow up setelah {formatDate(window.since)}
        </p>
        {drafts.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            className="h-11 md:h-8"
            onClick={() => void copyText(drafts.map(draftBlock).join("\n\n"), "Semua draft disalin")}
          >
            <Copy strokeWidth={1.5} />
            Salin semua
          </Button>
        ) : null}
      </header>
      {drafts.length === 0 ? (
        <EmptyState title="Draft masih kosong" description="Follow up yang dicatat mulai sekarang akan terkumpul di sini per item" />
      ) : (
        <ul className="divide-y">
          {drafts.map((d) => (
            <li key={d.item.id} className="flex items-start gap-3 px-4 py-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <h3 className="text-[15px] font-medium break-words">
                  <span className="mr-2 font-mono text-xs text-muted-foreground tabular">{d.item.row_no}</span>
                  {d.item.name}
                </h3>
                <p className="text-sm leading-relaxed break-words whitespace-pre-line text-text-secondary">{d.text}</p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-11 md:size-8"
                aria-label={`Salin draft ${d.item.name}`}
                onClick={() => void copyText(draftBlock(d), "Draft disalin")}
              >
                <Copy strokeWidth={1.5} />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
