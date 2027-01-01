// Server only. The caller supplies an already authorized, single-use history reader.
// No credentials, provider URLs or account identifiers come from the browser.
import summary from './site/history.js'

const pageSize = 100
const maxPages = 50

function response(body, status) {
  return Response.json(body, {status, headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  }})
}

function check(value) {
  if (!value) throw Error('Incomplete history')
}

async function count(reader, signal) {
  const rows = []
  let total
  for (let page = 1; page <= maxPages; page++) {
    signal.throwIfAborted()
    const {data, meta} = await reader.readPage({page, perPage: pageSize, signal})
    signal.throwIfAborted()
    if (page === 1) total = meta.total
    check(Number.isSafeInteger(total) && total >= 0 && total <= pageSize * maxPages)
    const pages = Math.max(1, Math.ceil(total / pageSize))
    check(meta.current_page === page && meta.total === total && meta.total_pages === pages)
    check(Array.isArray(data) && data.length === Math.min(pageSize, total - rows.length))
    for (const {id, created_at, vendor_name, status} of data) {
      check(typeof status === 'string' && ['completed','delivered','successful','success'].includes(status.toLowerCase()))
      check(typeof vendor_name === 'string' && vendor_name.length <= 160 && vendor_name.trim())
      check(typeof created_at === 'string' && created_at.length <= 48)
      check(Number.isSafeInteger(id) || (typeof id === 'string' && id.length <= 160))
      rows.push({id, created_at, vendor_name, status})
    }
    if (page === pages) return summary.fromRows(rows)
  }
  throw Error('Incomplete history')
}

export async function recapResponse(reader, disconnected = new AbortController().signal) {
  if (!reader) return response({error:'history_unavailable'}, 503)
  const signal = AbortSignal.any([disconnected, AbortSignal.timeout(30000)])
  let output
  try {
    try {
      check(typeof reader.release === 'function')
      output = await count(reader, signal)
    } finally {
      await reader.release()
    }
    signal.throwIfAborted()
    return response(output, 200)
  } catch {
    // Never forward a provider exception, partial results or private response fields.
    return response({error:'history_unavailable'}, signal.aborted ? 504 : 502)
  }
}
