"use client"

import { useTransition } from "react"
import { CopyPlus, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { duplicateMeeting } from "@/actions/meetings"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Salin meeting jadi draft baru lalu buka form ubahnya. */
export function DuplicateButton({ meetingId, className }: { meetingId: string; className?: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(className)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await duplicateMeeting(meetingId)
          if (result && !result.ok) toast.error(result.message ?? "Gagal menduplikat meeting")
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <CopyPlus strokeWidth={1.5} />}
      Duplikat
    </Button>
  )
}
