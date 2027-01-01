import {findColumns, readCsv} from './csv.js'

const MIB = 1024 * 1024
const MAX_XLSX = 15 * MIB
const MAX_XML = 24 * MIB
const MAX_TOTAL_XML = 48 * MIB
const MAX_ROWS = 50_100
const MAX_COLUMNS = 128
const SHEET_NS = [
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  'http://purl.oclc.org/ooxml/spreadsheetml/main',
]
const REL_NS = [
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  'http://purl.oclc.org/ooxml/officeDocument/relationships',
]
const decoder = new TextDecoder('utf-8', {fatal: true})
const invalid = () => { throw new Error('Choose an ordinary, unprotected XLSX statement, or export it as CSV.') }

function zipParts(buffer) {
  const bytes = new Uint8Array(buffer)
  const data = new DataView(buffer)
  const u16 = position => data.getUint16(position, true)
  const u32 = position => data.getUint32(position, true)
  let end = bytes.length - 22
  const minimum = Math.max(0, end - 65_535)
  for (; end >= minimum; end--) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break
  }
  if (end < minimum || u16(end + 4) || u16(end + 6)) invalid()
  const count = u16(end + 10)
  const central = u32(end + 16)
  if (!count || count > 200 || u16(end + 8) !== count || central + u32(end + 12) !== end) invalid()

  const parts = new Map()
  let position = central
  let total = 0
  for (let i = 0; i < count; i++) {
    if (position + 46 > end || u32(position) !== 0x02014b50) invalid()
    const flags = u16(position + 8)
    const method = u16(position + 10)
    const compressed = u32(position + 20)
    const size = u32(position + 24)
    const nameLength = u16(position + 28)
    const offset = u32(position + 42)
    const nameStart = position + 46
    position = nameStart + nameLength + u16(position + 30) + u16(position + 32)
    total += size
    if (position > end || (flags & 1) || ![0, 8].includes(method) ||
        size > MAX_XML || total > MAX_TOTAL_XML || offset + 30 > central ||
        u32(offset) !== 0x04034b50 || u16(offset + 6) !== flags || u16(offset + 8) !== method) invalid()

    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength))
    const localName = decoder.decode(bytes.subarray(offset + 30, offset + 30 + u16(offset + 26)))
    const start = offset + 30 + u16(offset + 26) + u16(offset + 28)
    if (!name || name !== localName || name.startsWith('/') || name.includes('\\') ||
        name.split('/').some(part => part === '..' || part === '.') ||
        parts.has(name) || start + compressed > central || (method === 0 && compressed !== size) ||
        /(?:^|\/)(?:vbaproject\.bin|externallinks\/|embeddings\/)/i.test(name)) invalid()
    parts.set(name, {start, compressed, size, method})
  }
  if (position !== end) invalid()

  return async (name, optional = false) => {
    const part = parts.get(name)
    if (!part && optional) return null
    if (!part) invalid()
    const content = bytes.subarray(part.start, part.start + part.compressed)
    if (part.method === 0) return decoder.decode(content)
    const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const reader = stream.getReader()
    const output = new Uint8Array(part.size)
    let used = 0
    try {
      for (;;) {
        const {value, done} = await reader.read()
        if (done) break
        if (used + value.length > output.length) {
          await reader.cancel()
          invalid()
        }
        output.set(value, used)
        used += value.length
      }
    } finally {
      reader.releaseLock()
    }
    if (used !== output.length) invalid()
    return decoder.decode(output)
  }
}

function children(node, name) {
  return Array.from(node.childNodes).filter(child => child.nodeType === 1 && child.localName === name)
}

function xml(raw, rootName, namespaces = SHEET_NS) {
  if (/<!DOCTYPE|<!ENTITY/i.test(raw)) invalid()
  const doc = new DOMParser().parseFromString(raw, 'application/xml')
  const root = doc.documentElement
  if (root?.localName !== rootName || !namespaces.includes(root.namespaceURI) ||
      doc.getElementsByTagNameNS('*', 'parsererror').length) invalid()
  return root
}

function textRuns(node) {
  return Array.from(node.getElementsByTagNameNS(node.namespaceURI, 't'))
    .filter(text => text.parentNode.localName !== 'rPh')
    .map(text => text.textContent).join('')
}

function columnIndex(reference) {
  const match = reference?.match(/^([A-Z]{1,3})([1-9]\d*)$/)
  if (!match) invalid()
  let result = 0
  for (const letter of match[1]) result = 26 * result + letter.charCodeAt(0) - 64
  return {position: result - 1, row: Number(match[2])}
}

function worksheet(root, strings) {
  const rows = []
  let previousRow = 0
  const body = children(root, 'sheetData')[0]
  if (!body) invalid()
  for (const row of children(body, 'row')) {
    const rowIndex = Number(row.getAttribute('r'))
    if (!Number.isSafeInteger(rowIndex) || rowIndex <= previousRow || rows.length > MAX_ROWS) invalid()
    previousRow = rowIndex
    const cells = []
    let previousColumn = -1
    for (const cell of children(row, 'c')) {
      const {position, row: referenceRow} = columnIndex(cell.getAttribute('r'))
      if (referenceRow !== rowIndex || position <= previousColumn || position >= MAX_COLUMNS || children(cell, 'f').length) invalid()
      previousColumn = position
      const type = cell.getAttribute('t') || 'n'
      const scalar = children(cell, 'v')[0]?.textContent ?? ''
      let value = scalar
      if (type === 's') {
        const index = Number(scalar)
        if (!/^\d+$/.test(scalar) || index >= strings.length) invalid()
        value = strings[index]
      } else if (type === 'inlineStr') {
        const item = children(cell, 'is')[0]
        value = item ? textRuns(item) : ''
      } else if (!['n', 'str', 'b', 'd'].includes(type)) {
        invalid()
      }
      cells[position] = {value: value.trim(), numeric: type === 'n'}
    }
    if (cells.some(cell => cell.value)) rows.push(cells)
  }
  return rows
}

function excelDate(value, date1904) {
  if (!/^\d{1,6}(?:\.\d+)?$/.test(value)) invalid()
  const serial = Number(value)
  const whole = Math.floor(serial)
  if (!date1904 && whole === 60) invalid()
  const adjustment = !date1904 && whole > 60 ? 1 : 0
  const start = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31)
  return new Date(start + (whole - adjustment) * 86_400_000 + Math.floor((serial - whole) * 86_400 + 0.00001) * 1000).toISOString()
}

function metadata(rows) {
  const results = []
  for (const row of rows) {
    for (let column = 0; column < row.length; column++) {
      const label = row[column]?.value ?? ''
      const data = row[column + 1]?.value ?? ''
      const separator = label.indexOf(':')
      const currencyLabel = separator < 0 ? label : label.slice(0, separator)
      const inlineCurrency = separator < 0 ? '' : label.slice(separator + 1).trim()
      const key = currencyLabel.toLowerCase().replace(/[^a-z]/g, '')
      if (/^(?:currency|currencycode|accountcurrency|statementcurrency|ccy)$/.test(key)) {
        results.push(['Currency', inlineCurrency || data])
        if (!inlineCurrency) column++
      } else if (/^(?:opening balance|closing balance|total (?:debits?|credits?|money in|money out|deposits|withdrawals)|bank name|bank|account (?:no\.?|number)|nuban)\s*:?$/i.test(label) && data) {
        results.push([label.replace(/:\s*$/, ''), data])
        column++
      }
    }
  }
  return results
}

function csvRow(row) {
  return row.map(field => '"' + field.replaceAll('"', '""') + '"').join(',')
}

async function parseXlsx(file) {
  const buffer = await file.arrayBuffer()
  if (buffer.byteLength < 22 || buffer.byteLength > MAX_XLSX) invalid()
  const part = zipParts(buffer)
  const workbook = xml(await part('xl/workbook.xml'), 'workbook')
  const rels = xml(await part('xl/_rels/workbook.xml.rels'), 'Relationships', [
    'http://schemas.openxmlformats.org/package/2006/relationships',
  ])
  const links = new Map()
  for (const link of children(rels, 'Relationship')) {
    if (link.getAttribute('TargetMode')?.toLowerCase() === 'external') invalid()
    const id = link.getAttribute('Id')
    const location = link.getAttribute('Target')
    if (!id || !location || links.has(id)) invalid()
    links.set(id, location.startsWith('/') ? location.slice(1) : 'xl/' + location)
  }
  const stringPart = await part('xl/sharedStrings.xml', true)
  const strings = stringPart ? children(xml(stringPart, 'sst'), 'si').map(textRuns) : []
  const date1904 = /^(?:1|true)$/i.test(children(workbook, 'workbookPr')[0]?.getAttribute('date1904') ?? '')
  const sheetList = children(workbook, 'sheets')[0]
  if (!sheetList) invalid()
  const sheets = children(sheetList, 'sheet')
  if (!sheets.length || sheets.length > 12) invalid()
  let csv = null
  for (const sheet of sheets) {
    const id = REL_NS.map(ns => sheet.getAttributeNS(ns, 'id')).find(Boolean)
    const name = links.get(id)
    if (!/^xl\/worksheets\/[^/]+\.xml$/.test(name ?? '')) invalid()
    const rows = worksheet(xml(await part(name), 'worksheet'), strings)
    if (!rows.length) continue
    const header = rows.slice(0, 30).findIndex(row => findColumns(Array.from(row, cell => cell?.value ?? '')))
    if (header < 0) invalid()
    const data = rows.slice(header + 1)
    if (!data.length) continue
    if (csv) throw new Error('The workbook contains multiple populated sheets. Export one account sheet as CSV.')
    const columns = Array.from(rows[header], item => item?.value ?? '')
    const {date} = findColumns(columns)
    const preamble = metadata(rows.slice(0, header))
    const output = [...preamble, columns]
    for (const row of data) {
      if (row.slice(columns.length).some(cell => cell?.value)) invalid()
      output.push(Array.from({length: columns.length}, (_, i) => {
        const cell = row[i]
        if (i === date && cell?.numeric && cell.value) return excelDate(cell.value, date1904)
        return cell?.value ?? ''
      }))
    }
    csv = output.map(csvRow).join('\n')
  }
  if (!csv) throw new Error('The workbook has no transactions to recap.')
  return csv
}

export async function readXlsx(file) {
  if (!file || !Number.isFinite(file.size) || file.size > MAX_XLSX) {
    throw new Error('Choose an XLSX statement smaller than 15 MB.')
  }
  let csv
  try {
    csv = await parseXlsx(file)
  } catch (error) {
    if (/^The workbook (?:contains multiple populated sheets|has no transactions)/.test(error?.message)) throw error
    invalid()
  }
  return readCsv(csv)
}
