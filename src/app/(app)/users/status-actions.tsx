"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { setUserStatus } from "@/actions/users"
import { Button } from "@/components/ui/button"
import type { ProfileStatus } from "@/lib/types"

type Props = { userId: string; name: string; status: ProfileStatus }

export function StatusActions({ userId, name, status }: Props) {
  const [pending, startTransition] = useTransition()

  function apply(next: ProfileStatus) {
    startTransition(async () => {
      const result = await setUserStatus(userId, next)
      if (result.ok) toast.success(`${name}: ${result.message}`)
      else toast.error(result.message ?? "Status gagal diubah")
    })
  }

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" disabled={pending} onClick={() => apply("active")} className="min-h-9">
        Setujui
      </Button>
      {status === "pending" ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => apply("rejected")}
          className="min-h-9 text-text-secondary hover:text-negative"
        >
          Tolak
        </Button>
      ) : null}
    </div>
  )
}
