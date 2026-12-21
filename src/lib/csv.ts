/** Karakter pembuka yang membuat Excel/Sheets menafsirkan sel sebagai rumus. */
const FORMULA_START = /^[=+\-@\t\r]/

export type CsvDelimiter = ";" | ","

/**
 * Satu sel CSV yang aman: sel yang diawali = + - @ tab atau CR diberi awalan
 * tanda kutip tunggal supaya tidak dieksekusi sebagai rumus (CSV injection),
 * lalu di-quote bila mengandung pemisah, kutip ganda atau baris baru.
 */
export function csvCell(value: string | number | null | undefined, delimiter: CsvDelimiter): string {
  if (value === null || value === undefined) return ""
  let text = String(value)
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`
  const needsQuote = text.includes(delimiter) || text.includes('"') || /[\r\n]/.test(text) || text !== text.trim()
  return needsQuote ? `"${text.replace(/"/g, '""')}"` : text
}

/** Dokumen CSV dengan BOM UTF-8 agar Excel membaca huruf non-ASCII dengan benar. */
export function toCsv(rows: (string | number | null | undefined)[][], delimiter: CsvDelimiter = ";"): string {
  const body = rows.map((row) => row.map((cell) => csvCell(cell, delimiter)).join(delimiter)).join("\r\n")
  return `\uFEFF${body}\r\n`
}
