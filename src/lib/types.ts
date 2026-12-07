export const ROLES = ["admin", "member"] as const
export type Role = (typeof ROLES)[number]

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
  created_at: string
}

export type PersonRef = { id: string; full_name: string }

export type Proker = {
  id: string
  name: string
  description: string | null
  created_at: string
}

export type Meeting = {
  id: string
  title: string
  meeting_date: string
  participants: string[]
  agenda: string | null
  discussion: string | null
  decisions: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type MeetingWithMeta = Meeting & {
  creator: PersonRef | null
}

export type MeetingListItem = Pick<
  Meeting,
  "id" | "title" | "meeting_date" | "participants" | "created_by"
> & {
  creator: PersonRef | null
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
