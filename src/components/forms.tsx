"use client"

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react"
import { useFormStatus } from "react-dom"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { FormState } from "@/lib/types"
import { cn } from "@/lib/utils"

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string
  htmlFor: string
  error?: string[]
  hint?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={htmlFor} className="text-[13px] font-medium text-text-secondary">
        {label}
      </Label>
      {children}
      {error?.length ? (
        <p className="text-[13px] text-negative">{error[0]}</p>
      ) : hint ? (
        <p className="text-[13px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

export function SubmitButton({
  children,
  pendingLabel,
  className,
  name,
  value,
  variant,
}: {
  children: ReactNode
  pendingLabel?: string
  className?: string
  /** name/value ikut terkirim di FormData, misalnya intent=publish. */
  name?: string
  value?: string
  variant?: ComponentProps<typeof Button>["variant"]
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" name={name} value={value} variant={variant} disabled={pending} className={className}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {pending ? (pendingLabel ?? "Menyimpan") : children}
    </Button>
  )
}

export type Option = { value: string; label: string }

/** shadcn Select yang ikut terkirim di FormData lewat atribut name. */
export function FormSelect({
  id,
  name,
  options,
  defaultValue,
  value,
  onValueChange,
  placeholder = "Pilih",
  invalid,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string
  name?: string
  options: Option[]
  defaultValue?: string
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  invalid?: boolean
  className?: string
  "aria-label"?: string
}) {
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]))
  return (
    <Select
      name={name}
      items={items}
      defaultValue={value === undefined ? defaultValue : undefined}
      value={value}
      onValueChange={(v) => onValueChange?.((v as string | null) ?? "")}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} aria-invalid={invalid || undefined} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Tampilkan toast saat state action berubah, dan jalankan onSuccess bila ok. */
export function useActionToast(state: FormState, onSuccess?: () => void) {
  const last = useRef<FormState | null>(null)
  const successRef = useRef(onSuccess)
  successRef.current = onSuccess

  useEffect(() => {
    if (state === last.current || !state.message) return
    last.current = state
    if (state.ok) {
      toast.success(state.message)
      successRef.current?.()
    } else if (!state.fieldErrors) {
      toast.error(state.message)
    }
  }, [state])
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state.message || state.ok) return null
  return (
    <p role="alert" className="rounded-lg bg-negative/6 px-3 py-2 text-[13px] text-negative">
      {state.message}
    </p>
  )
}
