// This file never sends requests. Only counts and month names leave the parser.
const orderSummary = (({monthNames,checkedYear}) => {
  const invalid = () => { throw new Error('format') }
  function csv(text) {
    const rows = []
    let row = [], field = '', quoted = false, closed = false
    const separator = text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ','
    text = text.replace(/\r\n?/g, '\n') + '\n'
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      if (field.length > 4096 || row.length > 80 || rows.length > 10001) invalid()
      if (quoted) {
        if (c !== '"') field += c
        else if (text[i + 1] === '"') { field += c; i++ }
        else { quoted = false; closed = true }
      } else if (c === separator || c === '\n') {
        row.push(field.trim())
        field = ''
        closed = false
        if (c === '\n') {
          if (row.some(Boolean)) rows.push(row)
          row = []
        }
      } else if (c === '"' && !field && !closed) quoted = true
      else if (closed || c === '"') invalid()
      else field += c
    }
    if (quoted || !rows.length) invalid()
    const keys = rows.shift()
    if (new Set(keys).size !== keys.length) invalid()
    return rows.map(r => {
      if (r.length !== keys.length) invalid()
      return Object.fromEntries(keys.map((key, i) => [key, r[i]]))
    })
  }
  const fields = {
    id: ['orderid','id','orderreference','reference','ordernumber'],
    date: ['createdat','orderdate','orderdatetime','date','orderedat','timestamp','datetime'],
    vendor: ['vendorname','restaurant','restaurantname','vendor','store','storename','merchant'],
    status: ['status','orderstatus','deliverystatus']
  }
  function pick(record, key) {
    const aliases = fields[key]
    const found = Object.keys(record).filter(k => aliases.includes(k.toLowerCase().replace(/[ _-]/g, '')))
    if (found.length !== 1) invalid()
    return record[found[0]]
  }
  function dateOf(value) {
    // Timestamps without a zone are explicitly interpreted as Lagos time.
    if (typeof value !== 'string') invalid()
    const match = value.trim().match(/^(\d{4}-\d\d-\d\d)[ T]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d{1,6})?)?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)?$/)
    if (!match) invalid()
    const [, day, hour, minute, second = '00', fraction = '', zone = '+01:00'] = match
    const calendar = new Date(day + 'T00:00:00Z')
    if (!Number.isFinite(+calendar) || calendar.toISOString().slice(0,10) !== day) invalid()
    const epoch = Date.parse(day+'T'+hour+':'+minute+':'+second+fraction+zone)
    if (!Number.isFinite(epoch)) invalid()
    return new Date(epoch + 3600000)
  }
  function fromRows(rows) {
    if (!Array.isArray(rows) || rows.length > 10000) invalid()
    const counts = Array(12).fill(0), seen = new Set(), spots = new Map()
    let orders = 0, afterDark = 0, weekend = 0
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) invalid()
      const raw = pick(row,'id')
      if (!(typeof raw === 'string' || Number.isSafeInteger(raw))) invalid()
      const id = String(raw).trim()
      if (!id || id.length > 160 || seen.has(id)) invalid()
      seen.add(id)
      const local = dateOf(pick(row,'date'))
      if (local.getUTCFullYear() !== 2026) continue
      const status = String(pick(row,'status')).toLowerCase().trim()
      if (['canceled','cancelled','failed','rejected','refunded','pending'].includes(status)) continue
      if (!['delivered','completed','successful','success'].includes(status)) invalid()
      const vendor = pick(row,'vendor')
      if (typeof vendor !== 'string' || !vendor.trim() || vendor.length > 160) invalid()
      const name = vendor.normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ')
      spots.set(name,(spots.get(name) || 0) + 1)
      counts[local.getUTCMonth()]++
      if ([0,6].includes(local.getUTCDay())) weekend++
      if (local.getUTCHours() >= 22 || local.getUTCHours() < 5) afterDark++
      if (++orders > 5000) invalid()
    }
    const busiest = Math.max(...counts)
    const peak = monthNames.filter((_,i) => busiest > 0 && counts[i] === busiest)
    return checkedYear({year:2026,orders,months:counts,afterDark,weekend,vendors:spots.size,
      repeats:Math.max(0,...spots.values()),busiest,peak})
  }
  async function fromFile(file) {
    if (!file || file.size > 5242880 || !file.size) invalid()
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).trim()
    if (!text || text.includes('\0')) invalid()
    if (!/^[\[{]/.test(text)) return fromRows(csv(text))
    const json = JSON.parse(text)
    if (json && json.year === 2026 && typeof json.orders === 'number') return checkedYear(json)
    return fromRows(Array.isArray(json) ? json : json?.orders ?? json?.data)
  }
  return {fromRows, fromFile}
})(typeof module === 'undefined' ? {monthNames,checkedYear} : require('./model.js'))

if (typeof module !== 'undefined') module.exports = orderSummary
