"use client"

import { useState, useTransition, type ReactElement } from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { FormState } from "@/lib/types"

/**
 * Tombol hapus dengan konfirmasi. `action` adalah Server Action yang sudah di-bind ke id.
 * Bila action melakukan redirect, dialog ikut tertutup karena halaman berpindah.
 */
export function ConfirmDelete({
  trigger,
  title,
  description,
  action,
}: {
  trigger: ReactElement
  title: string
  description: string
  action: () => Promise<FormState | void>
}) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function onConfirm() {
    startTransition(async () => {
      const result = await action()
      if (!result) return
      if (result.ok) {
        toast.success(result.message ?? "Dihapus")
        setOpen(false)
      } else {
        toast.error(result.message ?? "Gagal menghapus")
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Batal</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Hapus
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
