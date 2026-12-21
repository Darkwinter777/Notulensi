"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { autosaveMeeting } from "@/actions/meetings"

const AUTOSAVE_DELAY_MS = 1500

export type AutosaveStatus =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string }

/**
 * Autosave draft meeting: menunggu jeda mengetik, lalu mengirim seluruh isi form.
 * Penyimpanan berjalan berurutan supaya draft baru tidak tercipta dua kali.
 */
export function useMeetingAutosave({
  enabled,
  formRef,
  initialId,
  onCreated,
}: {
  enabled: boolean
  formRef: RefObject<HTMLFormElement | null>
  initialId: string | null
  onCreated: (id: string) => void
}) {
  const [status, setStatus] = useState<AutosaveStatus>({ kind: "idle" })
  const idRef = useRef(initialId)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const onCreatedRef = useRef(onCreated)

  useEffect(() => {
    onCreatedRef.current = onCreated
  }, [onCreated])

  useEffect(() => () => clearTimeout(timer.current), [])

  const save = useCallback(async () => {
    const form = formRef.current
    if (!form) return
    const data = new FormData(form)
    data.set("meeting_id", idRef.current ?? "")
    setStatus({ kind: "saving" })
    try {
      const result = await autosaveMeeting(data)
      if (!result.ok) {
        setStatus({ kind: "error", message: result.message })
        return
      }
      if (!idRef.current) {
        idRef.current = result.id
        onCreatedRef.current(result.id)
      }
      setStatus({ kind: "saved", at: result.savedAt })
    } catch {
      setStatus({ kind: "error", message: "Gagal menyimpan otomatis, periksa koneksi" })
    }
  }, [formRef])

  const schedule = useCallback(() => {
    if (!enabled) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      queue.current = queue.current.then(save)
    }, AUTOSAVE_DELAY_MS)
  }, [enabled, save])

  /** Batalkan jadwal autosave dan tunggu penyimpanan yang sedang berjalan. */
  const settle = useCallback(() => {
    clearTimeout(timer.current)
    return queue.current
  }, [])

  return { status, schedule, settle, currentId: () => idRef.current }
}
