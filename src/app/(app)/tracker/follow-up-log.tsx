"use client"

import { Pencil, Trash2 } from "lucide-react"
import { deleteFollowUp } from "@/actions/tracker"
import { ConfirmDelete } from "@/components/confirm-delete"
import { EmptyState } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { formatDate } from "@/lib/dates"
import type { FollowUp, TrackerItem } from "@/lib/tracker"

export function FollowUpLog({
  followUps,
  itemsById,
  canEdit,
  onEdit,
}: {
  followUps: FollowUp[]
  itemsById: Map<string, TrackerItem>
  canEdit: (followUp: FollowUp) => boolean
  onEdit: (followUp: FollowUp) => void
}) {
  if (followUps.length === 0) {
    return (
      <div className="surface">
        <EmptyState title="Belum ada follow up" description="Setiap follow up yang dicatat muncul di sini, terbaru di atas" />
      </div>
    )
  }
  return (
    <section aria-label="50 follow up terbaru" className="overflow-hidden surface">
      <ul className="divide-y">
        {followUps.map((f) => (
          <li key={f.id} className="flex items-start gap-3 px-4 py-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-xs text-muted-foreground tabular">
                {[formatDate(f.fu_date), f.channel, f.contacted ? `ke ${f.contacted}` : null, f.status]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <h3 className="text-[15px] font-medium break-words">{itemsById.get(f.item_id)?.name ?? "Item dihapus"}</h3>
              <p className="text-sm leading-relaxed break-words whitespace-pre-line text-text-secondary">{f.result}</p>
              {f.next_action || f.next_fu ? (
                <p className="text-[13px] break-words text-text-secondary">
                  Berikutnya: {[f.next_action, f.next_fu ? formatDate(f.next_fu) : null].filter(Boolean).join(", ")}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">Dicatat {f.author ?? "pengguna lama"}</p>
            </div>
            {canEdit(f) ? (
              <div className="flex shrink-0 flex-col sm:flex-row">
                <Button variant="ghost" size="icon-sm" className="size-11 md:size-8" aria-label="Ubah follow up" onClick={() => onEdit(f)}>
                  <Pencil strokeWidth={1.5} />
                </Button>
                <ConfirmDelete
                  trigger={
                    <Button variant="ghost" size="icon-sm" className="size-11 md:size-8" aria-label="Hapus follow up">
                      <Trash2 strokeWidth={1.5} />
                    </Button>
                  }
                  title="Hapus follow up ini?"
                  description="Status FU item dan draft weekly akan dihitung ulang tanpa catatan ini."
                  action={deleteFollowUp.bind(null, f.id)}
                />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
