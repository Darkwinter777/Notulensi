"use client"

import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"
import { changeUserRole } from "@/actions/users"
import { FormSelect } from "@/components/forms"
import type { Role } from "@/lib/types"

const ROLE_OPTIONS = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
]

export function RoleSelect({
  userId,
  role,
  name,
  disabled,
}: {
  userId: string
  role: Role
  name: string
  disabled?: boolean
}) {
  const [pending, startTransition] = useTransition()
  const [optimisticRole, setOptimisticRole] = useOptimistic(role)

  function onChange(value: string) {
    if (value === optimisticRole || (value !== "admin" && value !== "member")) return
    startTransition(async () => {
      setOptimisticRole(value)
      const result = await changeUserRole(userId, value)
      if (result.ok) toast.success(`${name} sekarang ${value === "admin" ? "admin" : "member"}`)
      else toast.error(result.message ?? "Role gagal diubah")
    })
  }

  if (disabled) {
    return <span className="text-sm text-text-secondary">{role === "admin" ? "Admin" : "Member"}</span>
  }

  return (
    <FormSelect
      aria-label={`Role ${name}`}
      options={ROLE_OPTIONS}
      value={optimisticRole}
      onValueChange={onChange}
      className={pending ? "w-32 opacity-60" : "w-32"}
    />
  )
}
