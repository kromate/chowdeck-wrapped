// Cloudflare Worker for Allworld Comics · My 2026 on Chowdeck.
// Handles /chowdeck/api/* statelessly with zero storage, zero logging, and ephemeral sessions.
// All static comic assets are served via env.ASSETS.

import { ChowdeckError, createChowdeckClient, normalizeOtp, normalizePhone } from './chowdeck.mjs'
import { summarizePagedOrders } from './recap.mjs'

const MAX_REQUEST_BYTES = 2048
const RECAP_TIMEOUT_MS = 45_000
const API_PREFIX = '/chowdeck/api/'

const NO_STORE_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow'
})

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...NO_STORE_HEADERS,
      ...extraHeaders
    }
  })
}

function verifySameOrigin(request, url) {
  const origin = request.headers.get('Origin')
  if (!origin || origin !== url.origin) {
    throw new ChowdeckError('forbidden_origin', 'Requests must come directly from the Allworld Comics page.', 403)
  }

  const fetchSite = request.headers.get('Sec-Fetch-Site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    throw new ChowdeckError('forbidden_origin', 'Cross-site requests are not allowed.', 403)
  }

  if (request.headers.get('X-Requested-With') !== 'AllworldComics') {
    throw new ChowdeckError('forbidden_origin', 'Missing required request header.', 403)
  }

  const contentType = request.headers.get('Content-Type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ChowdeckError('invalid_request', 'Expected a JSON request.', 415)
  }
}

async function readJsonBody(request) {
  const raw = await request.text()
  if (raw.length > MAX_REQUEST_BYTES) {
    throw new ChowdeckError('payload_too_large', 'Request body is too large.', 413)
  }
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    throw new ChowdeckError('invalid_request', 'Invalid JSON body.', 400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ChowdeckError('invalid_request', 'Invalid request payload.', 400)
  }
  return body
}

function requireConsent(body) {
  if (body.consentAcknowledged !== true) {
    throw new ChowdeckError(
      'consent_required',
      'Review and accept the risk and privacy notice before connecting your Chowdeck account.',
      400
    )
  }
}

export function createWorkerHandler({ fetchImpl } = {}) {
  const chowdeck = createChowdeckClient(fetchImpl ? { fetchImpl } : {})

  return {
    async fetch(request, env) {
      const url = new URL(request.url)

      if (!url.pathname.startsWith(API_PREFIX)) {
        if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
          return env.ASSETS.fetch(request)
        }
        return json({ error: 'not_found', message: 'Not found.' }, 404)
      }

      if (request.method !== 'POST') {
        return json(
          { error: 'method_not_allowed', message: 'Only POST requests are supported.' },
          405,
          { Allow: 'POST' }
        )
      }

      const route = url.pathname.slice(API_PREFIX.length)
      if (!['auth/request-otp', 'auth/resend-otp', 'recap'].includes(route)) {
        return json({ error: 'not_found', message: 'Endpoint not found.' }, 404)
      }

      try {
        verifySameOrigin(request, url)
        const body = await readJsonBody(request)
        requireConsent(body)

        const { phone, countryCode, maskedPhone } = normalizePhone(body.phone, body.countryCode ?? 'NG')

        if (route === 'auth/request-otp') {
          const valid = await chowdeck.validatePhone(phone, countryCode, { signal: request.signal })
          if (!valid) {
            throw new ChowdeckError('invalid_phone', 'Enter a valid Chowdeck phone number.', 400)
          }
          await chowdeck.requestLogin(phone, countryCode, { signal: request.signal })
          return json({ ok: true, countryCode, maskedPhone }, 200)
        }

        if (route === 'auth/resend-otp') {
          await chowdeck.resendOtp(phone, countryCode, { signal: request.signal })
          return json({ ok: true, countryCode, maskedPhone }, 200)
        }

        // route === 'recap'
        const otp = normalizeOtp(body.otp)
        const timeoutSignal = AbortSignal.timeout(RECAP_TIMEOUT_MS)
        const signal = request.signal ? AbortSignal.any([request.signal, timeoutSignal]) : timeoutSignal

        // Acquire a temporary Chowdeck bearer token in memory only, compute 2026 summary, and discard immediately.
        let token = ''
        try {
          token = await chowdeck.validateLoginOtp(phone, countryCode, otp, { signal })
          const { summary, truncated } = await summarizePagedOrders({
            readPage: ({ page, perPage, signal: pageSignal }) =>
              chowdeck.listCompletedOrders(token, page, perPage, { signal: pageSignal }),
            signal
          })
          return json({ summary, partial: truncated }, 200)
        } finally {
          token = ''
        }
      } catch (err) {
        if (err instanceof ChowdeckError) {
          return json({ error: err.code, message: err.message }, err.status)
        }
        return json(
          { error: 'history_unavailable', message: 'Something went wrong while building your recap. Please try again.' },
          502
        )
      }
    }
  }
}

export default createWorkerHandler()
