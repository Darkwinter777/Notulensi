import type { Metadata } from "next"
import Link from "next/link"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { deleteProker } from "@/actions/prokers"
import { ConfirmDelete } from "@/components/confirm-delete"
import { EmptyState, PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requireUser } from "@/lib/data/auth"
import { listProkersWithCounts } from "@/lib/data/lookups"
import { createAdminClient } from "@/lib/supabase/admin"
import { ProkerDialog } from "./proker-dialog"

export const metadata: Metadata = { title: "Proker" }

/** Chat ID grup Telegram per proker. Kolom ini tidak bisa dibaca client, jadi hanya dimuat untuk admin lewat service role. */
async function loadProkerChatIds(): Promise<Map<string, string>> {
  const admin = createAdminClient()
  if (!admin) return new Map()
  const { data } = await admin.from("prokers").select("id, telegram_chat_id").not("telegram_chat_id", "is", null)
  return new Map((data ?? []).map((row) => [row.id as string, row.telegram_chat_id as string]))
}

export default async function ProkersPage() {
  const [user, prokers] = await Promise.all([requireUser(), listProkersWithCounts()])
  const isAdmin = user.profile.role === "admin"
  const chatIds = isAdmin ? await loadProkerChatIds() : new Map<string, string>()

  return (
    <div className="rise-in flex flex-col gap-6">
      <PageHeader
        title="Proker"
        description={isAdmin ? "Program kerja untuk mengelompokkan action item" : "Daftar program kerja. Hanya admin yang bisa mengubah"}
        actions={
          isAdmin ? (
            <ProkerDialog
              trigger={
                <Button>
                  <Plus strokeWidth={1.5} />
                  Proker baru
                </Button>
              }
            />
          ) : null
        }
      />

      <div className="overflow-hidden surface">
        {prokers.length === 0 ? (
          <EmptyState
            title="Belum ada proker"
            description={isAdmin ? "Tambahkan program kerja pertama" : "Admin belum menambahkan program kerja"}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-40 pl-4">Nama</TableHead>
                <TableHead>Deskripsi</TableHead>
                <TableHead className="text-right">Terbuka</TableHead>
                <TableHead className={isAdmin ? "text-right" : "pr-4 text-right"}>Total</TableHead>
                {isAdmin ? <TableHead className="w-24 pr-4" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {prokers.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-4">
                    <Link
                      href={`/action-items?proker=${p.id}&status=open`}
                      className="font-mono text-[13px] font-medium underline-offset-4 hover:underline"
                    >
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-md truncate text-text-secondary">
                    {p.description ?? <span className="text-muted-foreground">-</span>}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular">
                    <span className={p.open ? "text-foreground" : "text-muted-foreground"}>{p.open}</span>
                  </TableCell>
                  <TableCell className={isAdmin ? "text-right font-mono text-xs text-muted-foreground tabular" : "pr-4 text-right font-mono text-xs text-muted-foreground tabular"}>
                    {p.total}
                  </TableCell>
                  {isAdmin ? (
                    <TableCell className="pr-4">
                      <div className="flex justify-end gap-1">
                        <ProkerDialog
                          proker={p}
                          chatId={chatIds.get(p.id) ?? null}
                          trigger={
                            <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${p.name}`}>
                              <Pencil strokeWidth={1.5} />
                            </Button>
                          }
                        />
                        <ConfirmDelete
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Hapus ${p.name}`}
                              className="text-muted-foreground hover:text-negative"
                            >
                              <Trash2 strokeWidth={1.5} />
                            </Button>
                          }
                          title={`Hapus proker ${p.name}?`}
                          description={
                            p.total
                              ? `${p.total} action item akan kehilangan label proker ini, tapi tidak ikut terhapus.`
                              : "Proker akan dihapus permanen."
                          }
                          action={deleteProker.bind(null, p.id)}
                        />
                      </div>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}
