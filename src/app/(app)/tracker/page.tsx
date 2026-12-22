import type { Metadata } from "next"
import { EmptyState, PageHeader } from "@/components/page-header"
import { requireUser } from "@/lib/data/auth"
import { flattenSearchParams } from "@/lib/data/search"
import { getTracker } from "@/lib/data/tracker"
import { TrackerView } from "./tracker-view"

export const metadata: Metadata = { title: "Tracker weekly" }

export default async function TrackerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requireUser()
  const [data, sp] = await Promise.all([getTracker(), searchParams.then(flattenSearchParams)])

  if (!data) {
    return (
      <div className="rise-in flex flex-col gap-6">
        <PageHeader title="Tracker weekly" />
        <div className="surface">
          <EmptyState
            title="Tabel tracker belum ada"
            description="Admin perlu menjalankan migration 20261222000001_weekly_tracker.sql di Supabase SQL Editor"
          />
        </div>
      </div>
    )
  }

  return (
    <TrackerView
      data={data}
      userId={user.profile.id}
      isAdmin={user.profile.role === "admin"}
      startWithFollowUp={sp.fu === "1"}
    />
  )
}
