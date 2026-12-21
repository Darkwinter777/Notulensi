"use client"

import { useEffect, useRef, useState, type ReactElement } from "react"
import { Copy, Download, LoaderCircle, Share2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type Slide = { blob: Blob; url: string }
type LoadState = { kind: "idle" } | { kind: "loading" } | { kind: "ready"; slides: Slide[] } | { kind: "error"; message: string }

type Props = {
  meetingId: string
  /** Dipakai untuk nama file. */
  title: string
  trigger: ReactElement
}

function fileSlug(title: string) {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
  return slug || "meeting"
}

async function fetchSlide(meetingId: string, slide: number, signal: AbortSignal) {
  const res = await fetch(`/api/meetings/${meetingId}/image?slide=${slide}`, { signal, cache: "no-store" })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null
    throw new Error(body?.message ?? "Gagal membuat gambar")
  }
  const total = Number(res.headers.get("X-Slide-Count") ?? "1")
  return { blob: await res.blob(), total: Number.isInteger(total) && total > 0 ? total : 1 }
}

function canCopyImage() {
  return typeof window !== "undefined" && "ClipboardItem" in window && !!navigator.clipboard?.write
}

export function ExportImageDialog({ meetingId, title, trigger }: Props) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<LoadState>({ kind: "idle" })
  const [active, setActive] = useState(0)
  const [support, setSupport] = useState({ copy: false, share: false })
  const urlsRef = useRef<string[]>([])

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setState({ kind: "loading" })
    setActive(0)

    async function load() {
      const first = await fetchSlide(meetingId, 1, controller.signal)
      const rest = await Promise.all(
        Array.from({ length: first.total - 1 }, (_, i) => fetchSlide(meetingId, i + 2, controller.signal)),
      )
      const slides = [first, ...rest].map(({ blob }) => ({ blob, url: URL.createObjectURL(blob) }))
      urlsRef.current = slides.map((s) => s.url)
      const files = slides.map((s, i) => new File([s.blob], `${fileSlug(title)}-${i + 1}.png`, { type: "image/png" }))
      setSupport({ copy: canCopyImage(), share: !!navigator.canShare?.({ files }) })
      setState({ kind: "ready", slides })
    }

    load().catch((err: unknown) => {
      if (controller.signal.aborted) return
      setState({ kind: "error", message: err instanceof Error ? err.message : "Gagal membuat gambar" })
    })

    return () => {
      controller.abort()
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      urlsRef.current = []
    }
  }, [open, meetingId, title])

  const slides = state.kind === "ready" ? state.slides : []
  const current = slides[active]
  const name = (i: number) => `${fileSlug(title)}${slides.length > 1 ? `-${i + 1}` : ""}.png`

  function download() {
    slides.forEach((slide, i) => {
      const a = document.createElement("a")
      a.href = slide.url
      a.download = name(i)
      a.click()
    })
  }

  async function copy() {
    if (!current) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": current.blob })])
      toast.success(slides.length > 1 ? `Slide ${active + 1} disalin` : "Gambar disalin")
    } catch {
      toast.error("Browser menolak menyalin gambar. Pakai Download PNG.")
    }
  }

  async function share() {
    const files = slides.map((s, i) => new File([s.blob], name(i), { type: "image/png" }))
    try {
      await navigator.share({ files, title })
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      toast.error("Gagal membagikan. Gambar diunduh sebagai gantinya.")
      download()
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export gambar</DialogTitle>
          <DialogDescription>Ringkasan meeting siap dibagikan ke grup atau story.</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-lg border bg-muted/40">
          {state.kind === "loading" || state.kind === "idle" ? (
            <div className="flex items-center gap-2 text-sm text-text-secondary" role="status">
              <LoaderCircle className="size-4 animate-spin" strokeWidth={1.5} />
              Menyiapkan gambar
            </div>
          ) : state.kind === "error" ? (
            <p className="px-4 text-center text-sm text-negative" role="alert">
              {state.message}
            </p>
          ) : current ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob URL lokal, bukan aset yang dioptimasi
            <img
              src={current.url}
              alt={`Pratinjau ringkasan meeting ${title}${slides.length > 1 ? `, slide ${active + 1}` : ""}`}
              className="h-auto max-h-[60dvh] w-full object-contain"
            />
          ) : null}
        </div>

        {slides.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Pilih slide">
            {slides.map((slide, i) => (
              <button
                key={slide.url}
                type="button"
                onClick={() => setActive(i)}
                aria-pressed={i === active}
                className={cn(
                  "min-h-11 min-w-11 rounded-md border px-3 text-sm tabular-nums transition-colors md:min-h-8 md:min-w-8",
                  i === active ? "border-ink bg-ink text-white" : "text-text-secondary hover:bg-muted",
                )}
              >
                {i + 1}
              </button>
            ))}
            <span className="ml-1 text-xs text-muted-foreground">{`Slide ${active + 1}/${slides.length}`}</span>
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-end">
          {support.share ? (
            <Button variant="outline" className="h-11 md:h-9" onClick={share} disabled={!slides.length}>
              <Share2 strokeWidth={1.5} />
              Bagikan
            </Button>
          ) : null}
          {support.copy ? (
            <Button variant="outline" className="h-11 md:h-9" onClick={copy} disabled={!current}>
              <Copy strokeWidth={1.5} />
              Salin gambar
            </Button>
          ) : null}
          <Button className="h-11 md:h-9" onClick={download} disabled={!slides.length}>
            <Download strokeWidth={1.5} />
            Download PNG
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
