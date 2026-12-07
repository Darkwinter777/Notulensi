import type { Metadata } from "next"
import type { ReactNode } from "react"

// page.tsx adalah client component, jadi metadata ditaruh di sini.
export const metadata: Metadata = { title: "Daftar" }

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children
}
