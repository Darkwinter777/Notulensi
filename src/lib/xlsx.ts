import "server-only"
import { deflateRawSync } from "node:zlib"

// Penulis .xlsx minimal: teks dan angka, header tebal, baris judul beku, filter otomatis.
// Semua teks ditulis sebagai inlineStr, jadi tidak pernah dieksekusi sebagai rumus.

export type CellValue = string | number | null | undefined
export type Sheet = { name: string; header: string[]; rows: CellValue[][]; widths?: number[] }

const DEFAULT_WIDTH = 18
const SHEET_NAME_MAX = 31
const CELL_TEXT_MAX = 32767

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function zip(files: { path: string; content: string }[]): Buffer {
  const DOS_DATE_1980 = 0x21
  const UTF8_FLAG = 0x0800
  const chunks: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const file of files) {
    const name = Buffer.from(file.path)
    const raw = Buffer.from(file.content)
    const packed = deflateRawSync(raw)
    // Bagian yang sama antara local header dan central directory.
    const meta = Buffer.alloc(26)
    meta.writeUInt16LE(20, 0)
    meta.writeUInt16LE(UTF8_FLAG, 2)
    meta.writeUInt16LE(8, 4)
    meta.writeUInt16LE(0, 6)
    meta.writeUInt16LE(DOS_DATE_1980, 8)
    meta.writeUInt32LE(crc32(raw), 10)
    meta.writeUInt32LE(packed.length, 14)
    meta.writeUInt32LE(raw.length, 18)
    meta.writeUInt16LE(name.length, 22)
    const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), meta, name, packed])
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(offset, 10)
    central.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), meta, tail, name]))
    chunks.push(local)
    offset += local.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...chunks, directory, end])
}

function escapeXml(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\t\n\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function columnName(index: number): string {
  let name = ""
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name
  return name
}

const STYLE = { header: 1, body: 2 } as const

function cell(value: CellValue, col: number, row: number, style: number): string {
  if (value === null || value === undefined || value === "") return ""
  const ref = `${columnName(col)}${row}`
  if (typeof value === "number") return `<c r="${ref}" s="${style}"><v>${value}</v></c>`
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value.slice(0, CELL_TEXT_MAX))}</t></is></c>`
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const PACKAGE_NS = "http://schemas.openxmlformats.org/package/2006"
const SHEET_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml"

function sheetXml(sheet: Sheet): string {
  const line = (values: CellValue[], row: number, style: number) =>
    `<row r="${row}">${values.map((v, col) => cell(v, col, row, style)).join("")}</row>`
  const cols = sheet.header
    .map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${sheet.widths?.[i] ?? DEFAULT_WIDTH}" customWidth="1"/>`)
    .join("")
  const range = `A1:${columnName(sheet.header.length - 1)}${sheet.rows.length + 1}`
  return (
    `${XML}<worksheet xmlns="${MAIN_NS}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>${line(sheet.header, 1, STYLE.header)}` +
    `${sheet.rows.map((r, i) => line(r, i + 2, STYLE.body)).join("")}</sheetData>` +
    `<autoFilter ref="${range}"/></worksheet>`
  )
}

const STYLES =
  `${XML}<styleSheet xmlns="${MAIN_NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>` +
  `<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

/** Buku kerja .xlsx dari daftar sheet. Nama sheet harus unik dan maksimal 31 karakter. */
export function toXlsx(sheets: Sheet[]): Buffer {
  const names = sheets.map((s) => escapeXml(s.name.slice(0, SHEET_NAME_MAX)))
  return zip([
    {
      path: "[Content_Types].xml",
      content:
        `${XML}<Types xmlns="${PACKAGE_NS}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_MIME}.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="${SHEET_MIME}.styles+xml"/>` +
        `${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${SHEET_MIME}.worksheet+xml"/>`).join("")}</Types>`,
    },
    {
      path: "_rels/.rels",
      content: `${XML}<Relationships xmlns="${PACKAGE_NS}/relationships"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      path: "xl/workbook.xml",
      content: `${XML}<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    },
    {
      path: "xl/_rels/workbook.xml.rels",
      content:
        `${XML}<Relationships xmlns="${PACKAGE_NS}/relationships">` +
        `${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}` +
        `<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`,
    },
    { path: "xl/styles.xml", content: STYLES },
    ...sheets.map((s, i) => ({ path: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXml(s) })),
  ])
}
