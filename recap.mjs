// Pure-ESM 2026 order pagination and aggregation engine.
// Runs in both Cloudflare Workers and Node 22+ with zero external dependencies.
// Only aggregate counts and month names leave this module — never vendor names, IDs, or amounts.

export const TARGET_YEAR = 2026
export const PAGE_SIZE = 100
export const MAX_PAGES = 45
export const MAX_ORDERS = 5000

export const MONTH_NAMES = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
])

const PAID_STATUSES = new Set(['delivered', 'completed', 'successful', 'success'])

function ok(condition) {
  if (!condition) throw new Error('Invalid recap summary')
}

export function checkedYear(input) {
  ok(input && Object.keys(input).sort().join(',') === 'afterDark,busiest,months,orders,peak,repeats,vendors,weekend,year')
  ok(input.year === TARGET_YEAR && Number.isSafeInteger(input.orders) && input.orders >= 0 && input.orders <= MAX_ORDERS)
  ok(Array.isArray(input.months) && input.months.length === 12 && Array.isArray(input.peak))
  ok([
    ...input.months,
    input.vendors,
    input.repeats,
    input.weekend,
    input.afterDark,
    input.busiest
  ].every(x => Number.isSafeInteger(x) && x >= 0 && x <= input.orders))
  ok(input.orders === 0 || (input.repeats >= 1 && input.vendors >= 1 && input.vendors + input.repeats - 1 <= input.orders && input.repeats * input.vendors >= input.orders))
  ok(input.months.reduce((a, b) => a + b, 0) === input.orders && input.busiest === Math.max(...input.months))
  const peak = MONTH_NAMES.filter((_, i) => input.busiest > 0 && input.months[i] === input.busiest)
  ok(JSON.stringify(peak) === JSON.stringify(input.peak))
  return {
    ...input,
    months: [...input.months],
    peak
  }
}

// Parse Chowdeck timestamps into Lagos local time (Africa/Lagos is UTC+1 year-round).
export function parseLagosDate(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 64) return null

  const match = trimmed.match(/^(\d{4}-\d\d-\d\d)[ T]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d{1,9})?)?(Z|[+-](?:0\d|1[0-4]):?[0-5]\d)?$/i)
  if (match) {
    const [, day, hour, minute, second = '00', fraction = '', rawZone = '+01:00'] = match
    const calendar = new Date(`${day}T00:00:00Z`)
    if (!Number.isFinite(+calendar) || calendar.toISOString().slice(0, 10) !== day) return null
    const zone = rawZone.length === 5 && /^[+-]\d{4}$/.test(rawZone)
      ? `${rawZone.slice(0, 3)}:${rawZone.slice(3)}`
      : rawZone
    const msFraction = fraction ? `.${fraction.slice(1, 4).padEnd(3, '0')}` : ''
    const epoch = Date.parse(`${day}T${hour}:${minute}:${second}${msFraction}${zone}`)
    if (!Number.isFinite(epoch)) return null
    return new Date(epoch + 3_600_000)
  }

  const fallbackEpoch = Date.parse(trimmed)
  if (!Number.isFinite(fallbackEpoch)) return null
  return new Date(fallbackEpoch + 3_600_000)
}

function extractOrders(result) {
  if (Array.isArray(result?.data)) return result.data
  if (Array.isArray(result?.data?.orders)) return result.data.orders
  if (Array.isArray(result?.data?.data)) return result.data.data
  if (Array.isArray(result?.orders)) return result.orders
  return null
}

function extractTotalPages(result) {
  const candidates = [
    result?.meta?.total_pages,
    result?.meta?.last_page,
    result?.data?.meta?.total_pages,
    result?.data?.meta?.last_page
  ]
  for (const value of candidates) {
    const n = Number(value)
    if (Number.isInteger(n) && n > 0) return n
  }
  return null
}

function extractVendor(row) {
  const raw =
    (typeof row?.vendor_name === 'string' && row.vendor_name.trim()) ||
    (typeof row?.vendor?.name === 'string' && row.vendor.name.trim()) ||
    (typeof row?.restaurant_name === 'string' && row.restaurant_name.trim()) ||
    (typeof row?.restaurant === 'string' && row.restaurant.trim()) ||
    'Unknown spot'
  const normalized = raw.slice(0, 160).normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
  return normalized || 'unknown spot'
}

export async function summarizePagedOrders({ readPage, signal, maxPages = MAX_PAGES, pageSize = PAGE_SIZE }) {
  const counts = Array(12).fill(0)
  const seen = new Set()
  const spots = new Map()
  let orders = 0
  let afterDark = 0
  let weekend = 0
  let pagesRead = 0
  let truncated = false

  for (let page = 1; page <= maxPages; page++) {
    signal?.throwIfAborted()
    const result = await readPage({ page, perPage: pageSize, signal })
    signal?.throwIfAborted()
    pagesRead++

    const items = extractOrders(result)
    if (!Array.isArray(items)) {
      throw new Error('Unexpected order list shape')
    }
    if (items.length === 0) break

    let sawValidDate = false
    let allBeforeTargetYear = true
    let newIdsOnPage = 0

    for (const row of items) {
      if (!row || typeof row !== 'object') continue

      const rawId = row.id ?? row.order_id ?? row.reference ?? row.order_reference
      if (rawId !== undefined && rawId !== null && String(rawId).trim()) {
        const idKey = String(rawId).trim()
        if (seen.has(idKey)) continue
        seen.add(idKey)
        newIdsOnPage++
      } else {
        newIdsOnPage++
      }

      const local = parseLagosDate(row.created_at ?? row.order_date ?? row.date)
      if (!local) continue
      sawValidDate = true

      const localYear = local.getUTCFullYear()
      if (localYear >= TARGET_YEAR) allBeforeTargetYear = false
      if (localYear !== TARGET_YEAR) continue

      const status = String(row.status ?? '').toLowerCase().trim()
      if (!PAID_STATUSES.has(status)) continue

      if (orders >= MAX_ORDERS) {
        truncated = true
        break
      }

      const vendor = extractVendor(row)
      spots.set(vendor, (spots.get(vendor) || 0) + 1)
      counts[local.getUTCMonth()]++
      if (local.getUTCDay() === 0 || local.getUTCDay() === 6) weekend++
      if (local.getUTCHours() >= 22 || local.getUTCHours() < 5) afterDark++
      orders++
    }

    if (truncated) break
    if (newIdsOnPage === 0) break

    const totalPages = extractTotalPages(result)
    if (totalPages && page >= totalPages) break
    if (sawValidDate && allBeforeTargetYear) break

    if (page === maxPages && (!totalPages || page < totalPages)) {
      truncated = true
    }
  }

  const busiest = Math.max(...counts)
  const peak = MONTH_NAMES.filter((_, i) => busiest > 0 && counts[i] === busiest)
  const summary = checkedYear({
    year: TARGET_YEAR,
    orders,
    months: counts,
    afterDark,
    weekend,
    vendors: spots.size,
    repeats: Math.max(0, ...spots.values()),
    busiest,
    peak
  })

  return { summary, pagesRead, truncated }
}

function jsonResponse(body, status) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    }
  })
}

// Backwards-compatible server helper accepting a single-use { readPage, release } reader.
export async function recapResponse(reader, disconnected = new AbortController().signal) {
  if (!reader) return jsonResponse({ error: 'history_unavailable' }, 503)
  const signal = AbortSignal.any([disconnected, AbortSignal.timeout(45_000)])
  try {
    if (typeof reader.release !== 'function') throw new Error('Missing release')
    let result
    try {
      result = await summarizePagedOrders({ readPage: reader.readPage.bind(reader), signal })
    } finally {
      await reader.release()
    }
    signal.throwIfAborted()
    return jsonResponse(result.summary, 200)
  } catch {
    return jsonResponse({ error: 'history_unavailable' }, signal.aborted ? 504 : 502)
  }
}
