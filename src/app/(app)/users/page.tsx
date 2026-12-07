import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/data/auth"
import { listProfiles } from "@/lib/data/lookups"
import { formatDate, formatDateTime } from "@/lib/dates"
import { createAdminClient } from "@/lib/supabase/admin"
import { RoleSelect } from "./role-select"

export const metadata: Metadata = { title: "Pengguna" }

/** Waktu login terakhir hanya tersedia lewat Admin API (butuh service role key). */
async function getLastSignIns(): Promise<Map<string, string | null> | null> {
  const admin = createAdminClient()
  if (!admin) return null
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (error) {
    console.error("[users] listUsers", error.message)
    return null
  }
  return new Map(data.users.map((u) => [u.id, u.last_sign_in_at ?? null]))
}

export default async function UsersPage() {
  const me = await requireAdmin()
  const [profiles, lastSignIns] = await Promise.all([listProfiles(), getLastSignIns()])
  const adminCount = profiles.filter((p) => p.role === "admin").length

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Pengguna"
        description={
          <span className="font-mono text-xs tabular">
            {profiles.length} pengguna, {adminCount} admin
          </span>
        }
      />

      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/8">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Nama</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">Bergabung</TableHead>
              {lastSignIns ? <TableHead className="hidden lg:table-cell">Login terakhir</TableHead> : null}
              <TableHead className="w-40 pr-4">Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((p) => {
              const isMe = p.id === me.id
              const lastSignIn = lastSignIns?.get(p.id)
              return (
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <span className="font-medium">{p.full_name}</span>
                    {isMe ? <span className="ml-2 text-[13px] text-muted-foreground">kamu</span> : null}
                    <p className="text-[13px] text-muted-foreground md:hidden">{p.email}</p>
                  </TableCell>
                  <TableCell className="hidden text-text-secondary md:table-cell">{p.email ?? "-"}</TableCell>
                  <TableCell className="hidden font-mono text-xs text-text-secondary tabular sm:table-cell">
                    {formatDate(p.created_at.slice(0, 10))}
                  </TableCell>
                  {lastSignIns ? (
                    <TableCell className="hidden font-mono text-xs text-text-secondary tabular lg:table-cell">
                      {lastSignIn ? formatDateTime(lastSignIn) : "Belum pernah"}
                    </TableCell>
                  ) : null}
                  <TableCell className="pr-4">
                    <RoleSelect userId={p.id} role={p.role} name={p.full_name} disabled={isMe} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Pengguna baru mendaftar sendiri lewat halaman register dan otomatis menjadi member. Role milikmu sendiri tidak bisa diubah dari sini
      </p>
    </div>
  )
}
