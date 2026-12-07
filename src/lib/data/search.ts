/** Membersihkan kata kunci agar aman dipakai di filter .or() PostgREST. */
export function sanitizeKeyword(raw: string | undefined): string {
  return (raw ?? "")
    .replace(/[,()%*\\:."']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
}

export const PAGE_SIZE = 25

export function parsePage(raw: string | undefined): number {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : 1
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string | undefined | null): value is string {
  return !!value && UUID_RE.test(value)
}

/** searchParams Next.js bisa berisi array; ambil nilai pertama saja. */
export function flattenSearchParams(
  sp: Record<string, string | string[] | undefined>,
): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  )
}
