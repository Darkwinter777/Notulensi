"use client"

import { useTransition } from "react"
import { Loader2, Send } from "lucide-react"
import { toast } from "sonner"
import { publishMeeting } from "@/actions/meetings"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PublishButton({ meetingId, className }: { meetingId: string; className?: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      className={cn(className)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await publishMeeting(meetingId)
          if (result.ok) toast.success(result.message)
          else toast.error(result.message)
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Send strokeWidth={1.5} />}
      Publikasikan
    </Button>
  )
}
