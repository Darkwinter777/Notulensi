"use client"

import { useActionState, useState, useTransition } from "react"
import { toast } from "sonner"
import { Loader2, Send } from "lucide-react"
import { createTelegramLink, disconnectTelegram, saveTelegramPrefs } from "@/actions/telegram"
import { Field, FormMessage, SubmitButton, useActionToast } from "@/components/forms"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { IDLE } from "@/lib/types"

export type TelegramSettings = {
  configured: boolean
  linked: boolean
  enabled: boolean
  quietStart: string | null
  quietEnd: string | null
}

function hhmm(value: string | null): string {
  return value ? value.slice(0, 5) : ""
}

export function TelegramPanel({ settings }: { settings: TelegramSettings }) {
  const [linkPending, startLink] = useTransition()
  const [unlinkPending, startUnlink] = useTransition()
  const [linkUrl, setLinkUrl] = useState<string | null>(null)

  function connect() {
    startLink(async () => {
      const result = await createTelegramLink()
      if (!result.ok) {
        toast.error(result.message)
        return
      }
      setLinkUrl(result.url)
      window.open(result.url, "_blank", "noopener,noreferrer")
    })
  }

  function disconnect() {
    startUnlink(async () => {
      const result = await disconnectTelegram()
      if (result.ok) {
        setLinkUrl(null)
        toast.success(result.message)
      } else toast.error(result.message ?? "Gagal memutus Telegram")
    })
  }

  if (!settings.configured) {
    return <p className="text-sm text-text-secondary">Bot Telegram belum dikonfigurasi. Hubungi admin.</p>
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm">
          <span
            aria-hidden
            className={settings.linked ? "size-2 rounded-full bg-positive" : "size-2 rounded-full bg-muted-foreground/40"}
          />
          <span>{settings.linked ? "Terhubung" : "Belum terhubung"}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={settings.linked ? "outline" : "default"} onClick={connect} disabled={linkPending} className="h-11 sm:h-9">
            {linkPending ? <Loader2 className="animate-spin" /> : <Send strokeWidth={1.5} />}
            {settings.linked ? "Hubungkan ulang" : "Hubungkan Telegram"}
          </Button>
          {settings.linked ? (
            <Button type="button" variant="ghost" onClick={disconnect} disabled={unlinkPending} className="h-11 text-negative sm:h-9">
              {unlinkPending ? <Loader2 className="animate-spin" /> : null}
              Putuskan
            </Button>
          ) : null}
        </div>
      </div>

      {linkUrl ? (
        <p className="rounded-lg bg-secondary px-3 py-2 text-[13px] text-text-secondary">
          Telegram tidak terbuka?{" "}
          <a href={linkUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-4">
            Buka tautan ini
          </a>{" "}
          lalu tekan Start. Tautan berlaku 15 menit dan hanya sekali pakai.
        </p>
      ) : null}

      <PrefsForm settings={settings} />
    </div>
  )
}

function PrefsForm({ settings }: { settings: TelegramSettings }) {
  const [state, action] = useActionState(saveTelegramPrefs, IDLE)
  useActionToast(state)
  const err = state.fieldErrors ?? {}

  return (
    <form action={action} className="flex flex-col gap-4 border-t pt-5" noValidate>
      <FormMessage state={state} />
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          name="notifications"
          defaultChecked={settings.enabled}
          className="mt-0.5 size-4 shrink-0 accent-accent"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Kirim notifikasi ke Telegram</span>
          <span className="text-[13px] text-muted-foreground">Matikan untuk berhenti sementara tanpa memutus akun</span>
        </span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Jam tenang mulai" htmlFor="quiet_start" error={err.quiet_start}>
          <Input id="quiet_start" name="quiet_start" type="time" defaultValue={hhmm(settings.quietStart)} className="h-11 sm:h-9" />
        </Field>
        <Field label="Sampai" htmlFor="quiet_end" error={err.quiet_end}>
          <Input id="quiet_end" name="quiet_end" type="time" defaultValue={hhmm(settings.quietEnd)} className="h-11 sm:h-9" />
        </Field>
      </div>
      <p className="-mt-2 text-[13px] text-muted-foreground">
        Selama jam tenang notifikasi masuk tanpa bunyi dan ringkasan harian dilewati. Kosongkan keduanya untuk mematikan.
      </p>
      <div className="flex justify-end">
        <SubmitButton>Simpan pengaturan</SubmitButton>
      </div>
    </form>
  )
}
