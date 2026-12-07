// Dipakai di server (query) dan klien (pilihan filter), jadi tanpa "server-only".
export const DEADLINE_FILTERS = {
  overdue: "Lewat deadline",
  week: "7 hari ke depan",
  month: "Bulan ini",
  none: "Tanpa deadline",
} as const

export type DeadlineFilter = keyof typeof DEADLINE_FILTERS
