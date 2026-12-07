import { redirect } from "next/navigation"

// Middleware sudah mengarahkan "/", ini cadangan bila middleware dilewati.
export default function Home() {
  redirect("/dashboard")
}
