import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { requireUser } from "@/lib/data/auth"
import { listPeople } from "@/lib/data/lookups"
import { todayISO } from "@/lib/dates"
import { MeetingForm } from "../meeting-form"

export const metadata: Metadata = { title: "Meeting baru" }

export default async function NewMeetingPage() {
  const [user, people] = await Promise.all([requireUser(), listPeople()])
  return (
    <div className="rise-in mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Meeting baru" description="Action item bisa ditambahkan setelah notulensi disimpan" />
      <MeetingForm today={todayISO()} people={people} currentUserId={user.id} />
    </div>
  )
}
