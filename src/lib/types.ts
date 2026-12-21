export const ROLES = ["admin", "member"] as const
export type Role = (typeof ROLES)[number]

export const PROFILE_STATUSES = ["pending", "active", "rejected"] as const
export type ProfileStatus = (typeof PROFILE_STATUSES)[number]

export const STATUSES = ["Not Started", "In Progress", "On Hold", "Done", "Cancelled"] as const
export type Status = (typeof STATUSES)[number]

export const OPEN_STATUSES = ["Not Started", "In Progress", "On Hold"] as const satisfies readonly Status[]

export const PRIORITIES = ["Low", "Medium", "High"] as const
export type Priority = (typeof PRIORITIES)[number]

export const PRIORITY_LABEL: Record<Priority, string> = {
  Low: "Rendah",
  Medium: "Sedang",
  High: "Tinggi",
}

export type Profile = {
  id: string
  full_name: string
  email: string | null
  role: Role
  status: ProfileStatus
  created_at: string
}

export type PersonRef = { id: string; full_name: string }

export type Proker = {
  id: string
  name: string
  description: string | null
  created_at: string
}

export const MEETING_STATUSES = ["draft", "published"] as const
export type MeetingStatus = (typeof MEETING_STATUSES)[number]

export type Meeting = {
  id: string
  title: string
  meeting_date: string
  /** Kolom lama, tetap ditulis supaya kompatibel. Isinya sama dengan external_participants. */
  participants: string[]
  external_participants: string[]
  agenda: string | null
  discussion: string | null
  decisions: string | null
  status: MeetingStatus
  published_at: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type MeetingWithMeta = Meeting & {
  creator: PersonRef | null
  members: { user: PersonRef | null }[]
}

export type MeetingListItem = Pick<
  Meeting,
  "id" | "title" | "meeting_date" | "participants" | "external_participants" | "created_by" | "status"
> & {
  creator: PersonRef | null
  members: { user: PersonRef | null }[]
  action_items: { status: Status }[]
}

export type ActionItem = {
  id: string
  meeting_id: string | null
  title: string
  description: string | null
  pic_id: string | null
  deadline: string | null
  status: Status
  priority: Priority
  proker_id: string | null
  closing_note: string | null
  closed_at?: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type ActionItemWithRelations = ActionItem & {
  pic: PersonRef | null
  proker: { id: string; name: string } | null
  meeting: { id: string; title: string; meeting_date: string } | null
  creator: PersonRef | null
}

export type ActionItemUpdate = {
  id: string
  action_item_id: string
  content: string
  kind: "note" | "change"
  updated_by: string
  created_at: string
  author: PersonRef | null
}

export type CurrentUser = {
  id: string
  email: string
  profile: Profile
}

/** Bentuk state yang dikembalikan semua Server Action form. */
export type FormState = {
  ok: boolean
  message?: string
  fieldErrors?: Partial<Record<string, string[]>>
}

export const IDLE: FormState = { ok: false }

export type ProkerRequestStatus = "pending" | "approved" | "rejected"

export type ProkerRequest = {
  id: string
  name: string
  description: string | null
  reason: string
  status: ProkerRequestStatus
  decision_note: string | null
  decided_at: string | null
  created_at: string
  requester: PersonRef | null
}
