import { diffDays } from "@/lib/dates"
import type { ActionItem, CurrentUser, Meeting, Status } from "@/lib/types"

export function isClosed(status: Status): boolean {
  return status === "Done" || status === "Cancelled"
}

export function isOverdue(item: Pick<ActionItem, "deadline" | "status">, today: string): boolean {
  return !!item.deadline && !isClosed(item.status) && diffDays(today, item.deadline) < 0
}

export function canEditActionItem(
  item: Pick<ActionItem, "created_by" | "pic_id">,
  user: CurrentUser,
): boolean {
  return (
    user.profile.role === "admin" || item.created_by === user.id || item.pic_id === user.id
  )
}

export function canDeleteActionItem(item: Pick<ActionItem, "created_by">, user: CurrentUser) {
  return user.profile.role === "admin" || item.created_by === user.id
}

export function canEditMeeting(meeting: Pick<Meeting, "created_by">, user: CurrentUser) {
  return user.profile.role === "admin" || meeting.created_by === user.id
}
