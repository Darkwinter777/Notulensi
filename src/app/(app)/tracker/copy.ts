import { toast } from "sonner"

export async function copyText(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(message)
  } catch (error) {
    console.error("copyText", error)
    toast.error("Gagal menyalin. Izinkan akses clipboard di browser")
  }
}
