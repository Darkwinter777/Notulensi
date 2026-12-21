import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { PageHeader } from "@/components/page-header"
import { canEditMeeting } from "@/lib/action-item-rules"
import { requireUser } from "@/lib/data/auth"
import { getMeeting } from "@/lib/data/meetings"
import { listPeople } from "@/lib/data/lookups"
import { todayISO } from "@/lib/dates"
import { MeetingForm } from "../../meeting-form"

export const metadata: Metadata = { title: "Ubah meeting" }

export default async function EditMeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [user, meeting, people] = await Promise.all([requireUser(), getMeeting(id), listPeople()])
  if (!meeting) notFound()
  if (!canEditMeeting(meeting, user)) redirect(`/meetings/${id}`)

  return (
    <div className="rise-in mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Ubah meeting" description={meeting.title} />
      <MeetingForm meeting={meeting} today={todayISO()} people={people} currentUserId={user.id} />
    </div>
  )
}
