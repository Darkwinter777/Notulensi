import type { Metadata } from "next"
import { PageHeader } from "@/components/page-header"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireAdmin } from "@/lib/data/auth"
import { listProfiles } from "@/lib/data/lookups"
import { formatDate, formatDateTime } from "@/lib/dates"
import { createAdminClient } from "@/lib/supabase/admin"
import { RoleSelect } from "./role-select"
import { StatusActions } from "./status-actions"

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
  const adminCount = profiles.filter((p) => p.role === "admin" && p.status === "active").length
  const pendingCount = profiles.filter((p) => p.status === "pending").length
  // Antrean persetujuan tampil paling atas, yang ditolak paling bawah.
  const order = { pending: 0, active: 1, rejected: 2 } as const
  const sorted = [...profiles].sort((a, b) => order[a.status] - order[b.status])

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Pengguna"
        description={
          <span className="font-mono text-xs tabular">
            {profiles.length} pengguna, {adminCount} admin
            {pendingCount ? `, ${pendingCount} menunggu persetujuan` : ""}
          </span>
        }
      />

      <div className="overflow-hidden surface">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Nama</TableHead>
              <TableHead className="hidden md:table-cell">Email</TableHead>
              <TableHead className="hidden sm:table-cell">Bergabung</TableHead>
              {lastSignIns ? <TableHead className="hidden lg:table-cell">Login terakhir</TableHead> : null}
              <TableHead className="w-48 pr-4">Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((p) => {
              const isMe = p.id === me.id
              const lastSignIn = lastSignIns?.get(p.id)
              return (
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <span className="font-medium">{p.full_name}</span>
                    {isMe ? <span className="ml-2 text-[13px] text-muted-foreground">kamu</span> : null}
                    {p.status !== "active" ? (
                      <span
                        className={
                          p.status === "pending"
                            ? "ml-2 rounded-full bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning"
                            : "ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-text-secondary"
                        }
                      >
                        {p.status === "pending" ? "Menunggu" : "Ditolak"}
                      </span>
                    ) : null}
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
                    {p.status === "active" ? (
                      <RoleSelect userId={p.id} role={p.role} name={p.full_name} disabled={isMe} />
                    ) : (
                      <StatusActions userId={p.id} name={p.full_name} status={p.status} />
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Pendaftar baru menjadi member berstatus menunggu dan belum bisa melihat data apa pun sampai disetujui. Role dan status milikmu sendiri tidak bisa diubah dari sini
      </p>
    </div>
  )
}
