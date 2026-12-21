import type { Metadata } from "next"
import { Suspense } from "react"
import { Plus } from "lucide-react"
import { ActionItemDialog } from "@/components/action-item-dialog"
import { ActionItemTable } from "@/components/action-item-table"
import { EmptyState, PageHeader } from "@/components/page-header"
import { Pagination } from "@/components/pagination"
import { Button } from "@/components/ui/button"
import { requireUser } from "@/lib/data/auth"
import { listActionItems, parseActionItemFilters } from "@/lib/data/action-items"
import { listMeetingOptions, listPeople, listProkers } from "@/lib/data/lookups"
import { flattenSearchParams, parsePage } from "@/lib/data/search"
import { FilterBar } from "./filter-bar"

export const metadata: Metadata = { title: "Action item" }

export default async function ActionItemsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireUser()
  const sp = flattenSearchParams(await searchParams)
  const page = parsePage(sp.page)
  const filters = parseActionItemFilters(sp, page)

  const [{ rows, total, today }, people, prokers, meetings] = await Promise.all([
    listActionItems(filters),
    listPeople(),
    listProkers(),
    listMeetingOptions(),
  ])
  const filtered = Boolean(filters.status || filters.pic || filters.proker || filters.q || filters.deadline)

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Action item"
        description={
          <span className="font-mono text-xs tabular">
            {total} item{filtered ? " sesuai filter" : ""}
          </span>
        }
        actions={
          <ActionItemDialog
            people={people}
            prokers={prokers}
            meetings={meetings}
            defaultOpen={sp.new === "1"}
            trigger={
              <Button>
                <Plus strokeWidth={1.5} />
                Action item baru
              </Button>
            }
          />
        }
      />

      <div className="overflow-hidden surface">
        <Suspense fallback={<div className="h-[61px] border-b" />}>
          <FilterBar people={people} prokers={prokers} />
        </Suspense>
        {rows.length === 0 ? (
          <EmptyState
            title={filtered ? "Tidak ada yang cocok" : "Belum ada action item"}
            description={
              filtered
                ? "Longgarkan filter atau coba kata kunci lain"
                : "Tambahkan dari halaman meeting supaya setiap tugas punya asal-usul"
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <ActionItemTable items={rows} today={today} />
            </div>
            <div className="border-t">
              <Pagination page={page} total={total} basePath="/action-items" params={sp} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
