"use client"

import { useMemo, useState } from "react"
import { Download, PhoneCall, Plus } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { Button, buttonVariants } from "@/components/ui/button"
import type { TrackerData } from "@/lib/data/tracker"
import { formatDate } from "@/lib/dates"
import { trackerKpis, weeklyDrafts, type FollowUp, type TrackerItem } from "@/lib/tracker"
import { cn } from "@/lib/utils"
import { DraftWeekly } from "./draft-weekly"
import { FollowUpDialog } from "./follow-up-dialog"
import { FollowUpLog } from "./follow-up-log"
import { ItemDialog, PicsDialog } from "./item-dialog"
import { ItemList } from "./item-list"
import { TrackerGuide, TrackerKpiGrid, TrackerSummary } from "./summary"

const TABS = [
  { key: "items", label: "Follow up" },
  { key: "draft", label: "Draft weekly" },
  { key: "summary", label: "Ringkasan" },
  { key: "log", label: "Log" },
] as const
type TabKey = (typeof TABS)[number]["key"]

/** Dialog yang sedang terbuka. Satu dialog dipakai bersama semua baris. */
type OpenDialog =
  | { kind: "follow-up"; item?: TrackerItem; followUp?: FollowUp }
  | { kind: "item"; item?: TrackerItem }
  | { kind: "pics"; item: TrackerItem }

export function TrackerView({
  data,
  userId,
  isAdmin,
  startWithFollowUp,
}: {
  data: TrackerData
  userId: string
  isAdmin: boolean
  startWithFollowUp: boolean
}) {
  const { items, today, window, followUps, latest } = data
  const [tab, setTab] = useState<TabKey>("items")
  // Isi dialog dipertahankan saat menutup supaya judulnya tidak berubah di tengah animasi.
  const [dialog, setDialogContent] = useState<OpenDialog>({ kind: "follow-up" })
  const [open, setOpen] = useState(startWithFollowUp)
  const close = () => setOpen(false)
  function setDialog(next: OpenDialog) {
    setDialogContent(next)
    setOpen(true)
  }

  const kpis = useMemo(() => trackerKpis(items, today, window.last), [items, today, window.last])
  const drafts = useMemo(() => weeklyDrafts(items, followUps, window.since), [items, followUps, window.since])
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const picNames = useMemo(
    () => [...new Set(items.flatMap((i) => [...i.pics, ...i.source_pics]))].sort((a, b) => a.localeCompare(b, "id")),
    [items],
  )
  const customerGroups = useMemo(
    () => [...new Set(items.map((i) => i.customer_group))].sort((a, b) => a.localeCompare(b, "id")),
    [items],
  )

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Tracker weekly"
        description={
          <>
            Hari ini <strong className="font-semibold text-ink">{kpis.due}</strong> dari {kpis.open} item open perlu
            di-follow up, dan {kpis.done} sudah di-FU. Weekly berikutnya {formatDate(window.next)}
          </>
        }
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
            <a
              href="/api/export/tracker"
              download
              className={cn(buttonVariants({ variant: "outline" }), "h-11 flex-1 sm:flex-none md:h-9")}
            >
              <Download strokeWidth={1.5} />
              Excel
            </a>
            <Button variant="outline" className="h-11 flex-1 sm:flex-none md:h-9" onClick={() => setDialog({ kind: "item" })}>
              <Plus strokeWidth={1.5} />
              Item baru
            </Button>
            <Button className="h-11 w-full sm:w-auto md:h-9" onClick={() => setDialog({ kind: "follow-up" })}>
              <PhoneCall strokeWidth={1.5} />
              Catat FU
            </Button>
          </div>
        }
      />

      <TrackerKpiGrid kpis={kpis} />

      <div className="flex flex-col gap-4">
        <div role="tablist" aria-label="Bagian tracker" className="flex border-b">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tracker-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls="tracker-panel"
              onClick={() => setTab(t.key)}
              className={cn(
                "-mb-px h-11 flex-1 border-b-2 px-1 text-[13px] whitespace-nowrap transition-colors duration-150 sm:flex-none sm:px-4 sm:text-sm",
                tab === t.key
                  ? "border-ink-strong font-medium text-ink"
                  : "border-transparent text-text-secondary hover:text-foreground",
              )}
            >
              {t.label}
              {t.key === "draft" && drafts.length > 0 ? (
                <span className="ml-1.5 font-mono text-xs tabular">{drafts.length}</span>
              ) : null}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="tracker-panel" aria-labelledby={`tracker-tab-${tab}`}>
          {tab === "items" ? (
            <ItemList
              items={items}
              today={today}
              isAdmin={isAdmin}
              picNames={picNames}
              onFollowUp={(item) => setDialog({ kind: "follow-up", item })}
              onEdit={(item) => setDialog({ kind: "item", item })}
              onEditPics={(item) => setDialog({ kind: "pics", item })}
            />
          ) : null}
          {tab === "draft" ? <DraftWeekly drafts={drafts} window={window} /> : null}
          {tab === "summary" ? <TrackerSummary items={items} followUps={followUps} today={today} /> : null}
          {tab === "log" ? (
            <FollowUpLog
              followUps={latest}
              itemsById={itemsById}
              canEdit={(f) => isAdmin || f.created_by === userId}
              onEdit={(followUp) =>
                setDialog({ kind: "follow-up", item: itemsById.get(followUp.item_id), followUp })
              }
            />
          ) : null}
        </div>
      </div>

      <TrackerGuide />

      <FollowUpDialog
        open={open && dialog.kind === "follow-up"}
        onClose={close}
        item={dialog.kind === "follow-up" ? dialog.item : undefined}
        followUp={dialog.kind === "follow-up" ? dialog.followUp : undefined}
        items={items}
        picNames={picNames}
        today={today}
      />
      <ItemDialog
        open={open && dialog.kind === "item"}
        onClose={close}
        item={dialog.kind === "item" ? dialog.item : undefined}
        draft={dialog.kind === "item" ? drafts.find((d) => d.item.id === dialog.item?.id)?.text : undefined}
        nextWeekly={window.next}
        lastWeekly={window.last ?? today}
        picNames={picNames}
        customerGroups={customerGroups}
      />
      <PicsDialog open={open && dialog.kind === "pics"} onClose={close} item={dialog.kind === "pics" ? dialog.item : undefined} picNames={picNames} />
    </div>
  )
}
