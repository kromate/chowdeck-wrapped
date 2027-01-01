import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'

import { ChowdeckError, normalizeOtp, normalizePhone } from './chowdeck.mjs'
import { checkedYear, parseLagosDate, summarizePagedOrders } from './recap.mjs'
import { createWorkerHandler } from './worker.mjs'

const require = createRequire(import.meta.url)
const historyParser = require('./site/history.js')

const ORIGIN = 'https://joinallworld.com'

function apiRequest(path, body, overrides = {}) {
  const headers = new Headers({
    Origin: ORIGIN,
    'Sec-Fetch-Site': 'same-origin',
    'X-Requested-With': 'AllworldComics',
    'Content-Type': 'application/json',
    ...overrides.headers
  })
  for (const [k, v] of Object.entries(overrides.headers || {})) {
    if (v === undefined) headers.delete(k)
  }
  return new Request(`${ORIGIN}/chowdeck/api/${path}`, {
    method: overrides.method || 'POST',
    headers,
    body: overrides.rawBody !== undefined ? overrides.rawBody : JSON.stringify(body)
  })
}

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

test('normalizePhone handles NG and GH formats and rejects invalid input', () => {
  assert.deepEqual(normalizePhone('0801 234 5678', 'NG'), {
    phone: '8012345678',
    countryCode: 'NG',
    maskedPhone: '+234 ••• ••• 5678'
  })
  assert.deepEqual(normalizePhone('+234 801-234-5678', 'NG'), {
    phone: '8012345678',
    countryCode: 'NG',
    maskedPhone: '+234 ••• ••• 5678'
  })
  assert.deepEqual(normalizePhone('0023408012345678', 'NG'), {
    phone: '8012345678',
    countryCode: 'NG',
    maskedPhone: '+234 ••• ••• 5678'
  })
  assert.deepEqual(normalizePhone('024 123 4567', 'GH'), {
    phone: '241234567',
    countryCode: 'GH',
    maskedPhone: '+233 ••• ••• 4567'
  })
  assert.deepEqual(normalizePhone('+233241234567', 'GH'), {
    phone: '241234567',
    countryCode: 'GH',
    maskedPhone: '+233 ••• ••• 4567'
  })

  assert.throws(() => normalizePhone('123', 'NG'), ChowdeckError)
  assert.throws(() => normalizePhone('0801234abcd', 'NG'), ChowdeckError)
  assert.throws(() => normalizePhone('08012345678', 'US'), ChowdeckError)
})

test('normalizeOtp accepts 4 to 8 digits and rejects malformed input', () => {
  assert.equal(normalizeOtp('1234'), '1234')
  assert.equal(normalizeOtp(' 12-34 56 '), '123456')
  assert.throws(() => normalizeOtp('123'), ChowdeckError)
  assert.throws(() => normalizeOtp('12ab'), ChowdeckError)
  assert.throws(() => normalizeOtp(''), ChowdeckError)
})

test('parseLagosDate converts UTC and naive timestamps to Lagos UTC+1 accurately', () => {
  // 2025-12-31T23:30:00Z is 2026-01-01 00:30 in Lagos (counts in 2026, late night!)
  const jan1 = parseLagosDate('2025-12-31T23:30:00Z')
  assert.equal(jan1.getUTCFullYear(), 2026)
  assert.equal(jan1.getUTCMonth(), 0)
  assert.equal(jan1.getUTCHours(), 0)

  // 2026-12-31T23:15:00Z is 2027-01-01 00:15 in Lagos (does NOT count in 2026!)
  const nextYear = parseLagosDate('2026-12-31T23:15:00Z')
  assert.equal(nextYear.getUTCFullYear(), 2027)

  // Space separator with microseconds and no zone -> assumed Lagos +01:00
  const naive = parseLagosDate('2026-07-04 22:15:00.123456')
  assert.equal(naive.getUTCFullYear(), 2026)
  assert.equal(naive.getUTCMonth(), 6)
  assert.equal(naive.getUTCHours(), 22)
  assert.equal(naive.getUTCDay(), 6) // Saturday
})

test('summarizePagedOrders matches site/history.js byte-for-byte and skips non-paid / out-of-year / duplicates', async () => {
  const sampleRows = [
    { id: 10, created_at: '2027-01-01T12:00:00Z', vendor_name: 'Future Kitchen', status: 'delivered' },
    { id: 9, created_at: '2026-12-12T22:30:00+01:00', vendor_name: '  Mama Put  ', status: 'delivered' },
    { id: 8, created_at: '2026-12-05T14:00:00+01:00', vendor_name: 'mama put', status: 'success' },
    { id: 7, created_at: '2026-11-20T18:00:00+01:00', vendor_name: 'Cancelled Spot', status: 'cancelled' },
    { id: 6, created_at: '2026-11-19T18:00:00+01:00', vendor_name: 'Rejected Spot', status: 'rejected' },
    { id: 5, created_at: '2026-11-18T18:00:00+01:00', vendor_name: 'Failed Spot', status: 'failed' },
    { id: 4, created_at: '2026-07-05T02:15:00+01:00', vendor_name: 'Suya Hub', status: 'completed' },
    { id: 3, created_at: '2026-03-10T13:00:00+01:00', vendor_name: 'Burger Box', status: 'successful' },
    { id: 2, created_at: '2025-12-31T22:59:59Z', vendor_name: 'Last Year Grill', status: 'delivered' },
    { id: 1, created_at: '2025-10-01T12:00:00Z', vendor_name: 'Old Grill', status: 'delivered' }
  ]

  // Split across 3 pages, with duplicate id=4 crossing page boundary and page 3 all 2025 (page 4 must NOT be fetched)
  const pages = {
    1: { data: sampleRows.slice(0, 5), meta: { current_page: 1, total_pages: '4', total: 12 } },
    2: { data: [sampleRows[4], ...sampleRows.slice(5, 8)], meta: { current_page: 2, total_pages: '4', total: 12 } },
    3: { data: sampleRows.slice(8), meta: { current_page: 3, total_pages: '4', total: 12 } },
    4: { data: [{ id: 0, created_at: '2025-01-01T12:00:00Z', vendor_name: 'Ancient', status: 'delivered' }], meta: { current_page: 4, total_pages: '4', total: 12 } }
  }

  const fetchedPages = []
  const { summary, pagesRead, truncated } = await summarizePagedOrders({
    readPage: async ({ page }) => {
      fetchedPages.push(page)
      return pages[page]
    }
  })

  assert.deepEqual(fetchedPages, [1, 2, 3], 'Should stop early once page 3 is entirely before 2026')
  assert.equal(pagesRead, 3)
  assert.equal(truncated, false)

  const expected = historyParser.fromRows(sampleRows)
  assert.deepEqual(summary, expected)
  assert.equal(summary.orders, 4)
  assert.equal(summary.vendors, 3)
  assert.equal(summary.repeats, 2)
  assert.equal(summary.afterDark, 2)
  assert.equal(summary.weekend, 3)
  assert.deepEqual(summary.peak, ['December'])
  assert.equal(summary.busiest, 2)
})

test('worker enforces security headers, same-origin, method, and consent gate', async () => {
  const handler = createWorkerHandler({
    fetchImpl: async () => {
      throw new Error('Upstream should never be called when rejected by guard')
    }
  })

  // Wrong method
  const rGet = await handler.fetch(new Request(`${ORIGIN}/chowdeck/api/recap`, { method: 'GET' }))
  assert.equal(rGet.status, 405)

  // Missing Origin
  const rNoOrigin = await handler.fetch(apiRequest('auth/request-otp', { phone: '08012345678', consentAcknowledged: true }, { headers: { Origin: undefined } }))
  assert.equal(rNoOrigin.status, 403)

  // Cross-origin Origin
  const rEvil = await handler.fetch(apiRequest('auth/request-otp', { phone: '08012345678', consentAcknowledged: true }, { headers: { Origin: 'https://evil.example' } }))
  assert.equal(rEvil.status, 403)

  // Cross-site Sec-Fetch-Site
  const rCrossSite = await handler.fetch(apiRequest('auth/request-otp', { phone: '08012345678', consentAcknowledged: true }, { headers: { 'Sec-Fetch-Site': 'cross-site' } }))
  assert.equal(rCrossSite.status, 403)

  // Missing X-Requested-With
  const rNoHeader = await handler.fetch(apiRequest('auth/request-otp', { phone: '08012345678', consentAcknowledged: true }, { headers: { 'X-Requested-With': undefined } }))
  assert.equal(rNoHeader.status, 403)

  // Missing consentAcknowledged gate
  const rNoConsent = await handler.fetch(apiRequest('auth/request-otp', { phone: '08012345678', countryCode: 'NG' }))
  assert.equal(rNoConsent.status, 400)
  const noConsentBody = await rNoConsent.json()
  assert.equal(noConsentBody.error, 'consent_required')
  assert.equal(rNoConsent.headers.get('Cache-Control'), 'private, no-store, no-cache, must-revalidate')
})

test('worker executes full request-otp -> resend-otp -> recap flow and leaks zero secrets or PII', async () => {
  const upstreamCalls = []
  const SECRET_TOKEN = 'chowdeck-live-secret-bearer-xyz987'
  const PRIVATE_VENDOR = 'Secret Personal Kitchen'

  const handler = createWorkerHandler({
    fetchImpl: async (url, init) => {
      const parsed = new URL(url)
      upstreamCalls.push({ method: init.method, path: parsed.pathname + parsed.search, headers: init.headers, body: init.body })

      if (parsed.pathname === '/auth/phone/validate') {
        return jsonRes({ status: 'success', data: { is_valid: true, message: 'Phone number is valid' } })
      }
      if (parsed.pathname === '/auth/login') {
        return jsonRes({ status: 'success', message: 'OTP sent' })
      }
      if (parsed.pathname === '/auth/resend-otp') {
        return jsonRes({ status: 'success', message: 'OTP resent' })
      }
      if (parsed.pathname === '/auth/login/validate-otp') {
        const body = JSON.parse(init.body)
        if (body.otp !== '4321') {
          return jsonRes({ status: 'error', message: 'Invalid OTP' }, 400)
        }
        return jsonRes({
          status: 'success',
          data: {
            token: SECRET_TOKEN,
            user: { id: 999, email: 'private@example.com', phone: '8012345678', first_name: 'Anthony' }
          }
        })
      }
      if (parsed.pathname === '/customer/order') {
        assert.equal(init.headers.Authorization, `Bearer ${SECRET_TOKEN}`)
        assert.equal(init.headers['x-chowdeck-api-version'], 'v2')
        assert.equal(init.headers['x-app-name'], 'storefront')
        assert.equal(init.headers['x-app-os'], 'web')
        const page = Number(parsed.searchParams.get('page'))
        if (page === 1) {
          return jsonRes({
            status: 'success',
            data: [
              { id: 101, created_at: '2026-06-14T23:10:00+01:00', vendor_name: PRIVATE_VENDOR, status: 'delivered', total_price: 950000 },
              { id: 102, created_at: '2026-06-10T12:00:00+01:00', vendor: { name: PRIVATE_VENDOR }, status: 'success', total_price: 450000 },
              { id: 103, created_at: '2026-05-02T15:00:00+01:00', vendor_name: 'Other Spot', status: 'cancelled', total_price: 300000 }
            ],
            meta: { current_page: 1, total_pages: 2, total: 5 }
          })
        }
        return jsonRes({
          status: 'success',
          data: [
            { id: 104, created_at: '2026-02-01T19:00:00+01:00', vendor_name: 'Lagos Grill', status: 'delivered', total_price: 700000 },
            { id: 105, created_at: '2025-11-11T11:00:00+01:00', vendor_name: 'Old Spot', status: 'delivered', total_price: 500000 }
          ],
          meta: { current_page: 2, total_pages: 2, total: 5 }
        })
      }
      throw new Error(`Unexpected upstream path: ${parsed.pathname}`)
    }
  })

  // Step 1: request-otp
  const rSend = await handler.fetch(apiRequest('auth/request-otp', {
    phone: '0801 234 5678',
    countryCode: 'NG',
    consentAcknowledged: true
  }))
  assert.equal(rSend.status, 200)
  const sendBody = await rSend.json()
  assert.deepEqual(sendBody, { ok: true, countryCode: 'NG', maskedPhone: '+234 ••• ••• 5678' })

  // Step 2: resend-otp
  const rResend = await handler.fetch(apiRequest('auth/resend-otp', {
    phone: '0801 234 5678',
    countryCode: 'NG',
    consentAcknowledged: true
  }))
  assert.equal(rResend.status, 200)

  // Step 3a: wrong OTP returns 401 without crashing
  const rWrong = await handler.fetch(apiRequest('recap', {
    phone: '08012345678',
    countryCode: 'NG',
    otp: '0000',
    consentAcknowledged: true
  }))
  assert.equal(rWrong.status, 401)
  assert.equal((await rWrong.json()).error, 'invalid_otp')

  // Step 3b: valid OTP returns validated summary only
  const rRecap = await handler.fetch(apiRequest('recap', {
    phone: '08012345678',
    countryCode: 'NG',
    otp: '4321',
    consentAcknowledged: true
  }))
  assert.equal(rRecap.status, 200)
  assert.equal(rRecap.headers.get('Cache-Control'), 'private, no-store, no-cache, must-revalidate')
  const rawText = await rRecap.text()

  // Verify ZERO leakage of token, phone, email, vendor names, or prices
  for (const forbidden of [SECRET_TOKEN, '8012345678', 'private@example.com', 'Anthony', PRIVATE_VENDOR, 'Lagos Grill', '950000']) {
    assert.equal(rawText.includes(forbidden), false, `Response must not leak ${forbidden}`)
  }

  const recapBody = JSON.parse(rawText)
  assert.equal(recapBody.partial, false)
  const verified = checkedYear(recapBody.summary)
  assert.equal(verified.orders, 3)
  assert.equal(verified.vendors, 2)
  assert.equal(verified.repeats, 2)
  assert.equal(verified.afterDark, 1)
  assert.equal(verified.weekend, 2)
  assert.deepEqual(verified.peak, ['June'])
  assert.equal(verified.busiest, 2)

  // Confirm only allowlisted endpoints were ever called
  const paths = upstreamCalls.map(c => c.path.split('?')[0])
  for (const p of paths) {
    assert.ok(['/auth/phone/validate', '/auth/login', '/auth/resend-otp', '/auth/login/validate-otp', '/customer/order'].includes(p))
  }
})

test('worker retries transient GET 503 on listCompletedOrders once and handles 0 orders cleanly', async () => {
  let orderAttempts = 0
  const handler = createWorkerHandler({
    fetchImpl: async (url) => {
      const parsed = new URL(url)
      if (parsed.pathname === '/auth/login/validate-otp') {
        return jsonRes({ status: 'success', data: { token: 'ephemeral-token' } })
      }
      if (parsed.pathname === '/customer/order') {
        orderAttempts++
        if (orderAttempts === 1) return jsonRes({ message: 'busy' }, 503)
        return jsonRes({ status: 'success', data: [], meta: { current_page: 1, total_pages: 1, total: 0 } })
      }
      throw new Error('Unexpected call')
    }
  })

  const res = await handler.fetch(apiRequest('recap', {
    phone: '08012345678',
    countryCode: 'NG',
    otp: '1111',
    consentAcknowledged: true
  }))
  assert.equal(res.status, 200)
  assert.equal(orderAttempts, 2)
  const body = await res.json()
  assert.equal(body.summary.orders, 0)
  assert.deepEqual(body.summary.peak, [])
})

test('worker rejects upstream 3xx redirects without following them', async () => {
  const handler = createWorkerHandler({
    fetchImpl: async () => new Response(null, { status: 302, headers: { Location: 'https://evil.example/' } })
  })
  const res = await handler.fetch(apiRequest('auth/request-otp', {
    phone: '08012345678',
    countryCode: 'NG',
    consentAcknowledged: true
  }))
  assert.equal(res.status, 502)
  assert.equal((await res.json()).error, 'upstream_redirect')
})

test('worker delegates static paths to env.ASSETS', async () => {
  const handler = createWorkerHandler()
  let assetCalled = false
  const res = await handler.fetch(new Request(`${ORIGIN}/chowdeck/`), {
    ASSETS: {
      fetch: async () => {
        assetCalled = true
        return new Response('<html>ok</html>', { status: 200 })
      }
    }
  })
  assert.equal(assetCalled, true)
  assert.equal(res.status, 200)
})

test('build.mjs outputs valid JS bundles, includes server code in View source, and sets connect-src self', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'chowdeck-wrapped-test-'))
  const out = join(tmp, 'dist')
  try {
    execFileSync(process.execPath, ['build.mjs', out], { cwd: process.cwd() })
    const dir = join(out, 'chowdeck')
    for (const file of ['model.js', 'history.js', 'return.js', 'source.js', 'reader.js']) {
      new vm.Script(readFileSync(join(dir, file), 'utf8'), { filename: file })
    }
    const html = readFileSync(join(dir, 'index.html'), 'utf8')
    const headers = readFileSync(join(out, '_headers'), 'utf8')
    const sourceJs = readFileSync(join(dir, 'source.js'), 'utf8')
    assert.ok(html.includes("connect-src 'self'"))
    assert.ok(headers.includes("connect-src 'self'"))
    assert.ok(sourceJs.includes('worker.mjs'))
    assert.ok(sourceJs.includes('chowdeck.mjs'))
    assert.ok(sourceJs.includes('recap.mjs'))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
