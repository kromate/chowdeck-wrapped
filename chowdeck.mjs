// Server-side Chowdeck customer API client.
// Strictly allowlists only the OTP sign-in endpoints and read-only completed order history.
// Never persists, logs, or forwards phone numbers, OTP codes, session tokens, or raw order rows.

const BASE_URL = 'https://api.chowdeck.com'
const REQUEST_TIMEOUT_MS = 15_000
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024

const STOREFRONT_HEADERS = Object.freeze({
  Accept: 'application/json',
  'x-app-name': 'storefront',
  'x-app-os': 'web',
  Origin: 'https://chowdeck.com',
  Referer: 'https://chowdeck.com/'
})

export const SUPPORTED_COUNTRIES = Object.freeze({
  NG: Object.freeze({ code: 'NG', dial: '234', label: 'Nigeria (+234)', minDigits: 10, maxDigits: 10 }),
  GH: Object.freeze({ code: 'GH', dial: '233', label: 'Ghana (+233)', minDigits: 9, maxDigits: 10 })
})

export class ChowdeckError extends Error {
  constructor(code, message, status = 502) {
    super(message)
    this.name = 'ChowdeckError'
    this.code = code
    this.status = status
  }
}

export function normalizePhone(rawPhone, rawCountry = 'NG') {
  const countryCode = typeof rawCountry === 'string' ? rawCountry.trim().toUpperCase() : ''
  const country = SUPPORTED_COUNTRIES[countryCode]
  if (!country) {
    throw new ChowdeckError('invalid_country', 'Choose a supported country code.', 400)
  }
  if (typeof rawPhone !== 'string' || rawPhone.length > 32) {
    throw new ChowdeckError('invalid_phone', 'Enter a valid Chowdeck phone number.', 400)
  }

  let digits = rawPhone.trim().replace(/[\s().-]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  if (digits.startsWith('00' + country.dial)) digits = digits.slice(2)
  if (!/^\d+$/.test(digits)) {
    throw new ChowdeckError('invalid_phone', 'Enter digits only for your phone number.', 400)
  }

  if (digits.startsWith(country.dial) && digits.length > country.maxDigits) {
    digits = digits.slice(country.dial.length)
  }
  digits = digits.replace(/^0+/, '')

  if (digits.length < country.minDigits || digits.length > country.maxDigits) {
    throw new ChowdeckError('invalid_phone', 'Enter a valid Chowdeck phone number.', 400)
  }

  const tail = digits.slice(-4)
  return {
    phone: digits,
    countryCode: country.code,
    maskedPhone: `+${country.dial} ••• ••• ${tail}`
  }
}

export function normalizeOtp(rawOtp) {
  if (typeof rawOtp !== 'string' || rawOtp.length > 16) {
    throw new ChowdeckError('invalid_otp', 'Enter the login code sent by Chowdeck.', 400)
  }
  const otp = rawOtp.trim().replace(/[\s-]/g, '')
  if (!/^\d{4,8}$/.test(otp)) {
    throw new ChowdeckError('invalid_otp', 'Enter the 4-digit login code sent by Chowdeck.', 400)
  }
  return otp
}

async function readBoundedJson(response) {
  if (!response.body) {
    const text = await response.text()
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new ChowdeckError('upstream_too_large', 'Chowdeck returned an unexpectedly large response.', 502)
    }
    return text ? JSON.parse(text) : null
  }

  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel().catch(() => {})
      throw new ChowdeckError('upstream_too_large', 'Chowdeck returned an unexpectedly large response.', 502)
    }
    chunks.push(value)
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(combined).trim()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function classifyFailure(operation, httpStatus, payload) {
  const upstreamMsg = typeof payload?.message === 'string' ? payload.message.toLowerCase() : ''

  if (httpStatus === 429) {
    return new ChowdeckError('rate_limited', 'Too many requests to Chowdeck. Wait a minute and try again.', 429)
  }

  if (operation === 'validate_phone') {
    if (httpStatus === 400 || httpStatus === 422) {
      return new ChowdeckError('invalid_phone', 'Enter a valid Chowdeck phone number.', 400)
    }
    return new ChowdeckError('upstream_error', 'Could not verify that phone number with Chowdeck right now.', 502)
  }

  if (operation === 'request_login' || operation === 'resend_otp') {
    if (httpStatus === 404 || upstreamMsg.includes('not found') || upstreamMsg.includes('no account')) {
      return new ChowdeckError('account_not_found', 'No Chowdeck customer account was found for that phone number.', 404)
    }
    if (httpStatus === 400 || httpStatus === 422) {
      return new ChowdeckError('send_failed', 'Chowdeck could not send a login code to that number. Check the number and try again.', 400)
    }
    return new ChowdeckError('send_failed', 'Could not send a Chowdeck login code right now. Please try again.', 502)
  }

  if (operation === 'validate_otp') {
    if (httpStatus === 400 || httpStatus === 401 || httpStatus === 403 || httpStatus === 422) {
      return new ChowdeckError('invalid_otp', 'That login code didn’t work or has expired. Check the code or request a new one.', 401)
    }
    return new ChowdeckError('verify_failed', 'Could not verify your Chowdeck login code right now. Please try again.', 502)
  }

  if (httpStatus === 401 || httpStatus === 403) {
    return new ChowdeckError('session_rejected', 'Chowdeck rejected the temporary session while reading orders. Please try again.', 401)
  }
  return new ChowdeckError('history_unavailable', 'Could not read your Chowdeck order history right now. Please try again.', 502)
}

function isPayloadFailure(payload) {
  if (!payload || typeof payload !== 'object') return false
  if (payload.success === false || payload.status === false) return true
  if (typeof payload.status === 'string') {
    const lower = payload.status.toLowerCase()
    if (lower === 'error' || lower === 'fail' || lower === 'failed') return true
  }
  return false
}

function combinedSignal(parentSignal, timeoutMs = REQUEST_TIMEOUT_MS) {
  const timeout = AbortSignal.timeout(timeoutMs)
  return parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || new Error('Aborted'))
      return
    }
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(id)
      reject(signal.reason || new Error('Aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function createChowdeckClient({ fetchImpl = globalThis.fetch } = {}) {
  async function requestJson({ method, path, body, token, extraHeaders, operation, signal, retryTransient = false }) {
    const maxAttempts = retryTransient && method === 'GET' ? 2 : 1

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const headers = { ...STOREFRONT_HEADERS, ...extraHeaders }
      if (body !== undefined) headers['Content-Type'] = 'application/json'
      if (token) headers.Authorization = `Bearer ${token}`

      let response
      try {
        response = await fetchImpl(BASE_URL + path, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          redirect: 'manual',
          signal: combinedSignal(signal)
        })
      } catch (err) {
        if (signal?.aborted) {
          throw new ChowdeckError('timeout', 'The request timed out while talking to Chowdeck. Please try again.', 504)
        }
        if (attempt < maxAttempts) {
          await sleep(600, signal)
          continue
        }
        throw new ChowdeckError('network_error', 'Could not reach Chowdeck right now. Please try again.', 502)
      }

      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel().catch(() => {})
        throw new ChowdeckError('upstream_redirect', 'Chowdeck returned an unexpected redirect.', 502)
      }

      const payload = await readBoundedJson(response)

      if (attempt < maxAttempts && [429, 502, 503, 504].includes(response.status)) {
        await sleep(600, signal)
        continue
      }

      if (!response.ok || isPayloadFailure(payload)) {
        throw classifyFailure(operation, response.status, payload)
      }

      if (!payload || typeof payload !== 'object') {
        throw classifyFailure(operation, 502, null)
      }

      return payload
    }

    throw classifyFailure(operation, 502, null)
  }

  return Object.freeze({
    async validatePhone(phone, countryCode, { signal } = {}) {
      const payload = await requestJson({
        method: 'POST',
        path: '/auth/phone/validate',
        body: { phone, country_code: countryCode },
        operation: 'validate_phone',
        signal
      })
      return payload?.data?.is_valid === true
    },

    async requestLogin(phone, countryCode, { signal } = {}) {
      await requestJson({
        method: 'POST',
        path: '/auth/login',
        body: { country_code: countryCode, phone, role: 'customer' },
        operation: 'request_login',
        signal
      })
      return true
    },

    async resendOtp(phone, countryCode, { signal } = {}) {
      await requestJson({
        method: 'POST',
        path: '/auth/resend-otp',
        body: { country_code: countryCode, phone, role: 'customer' },
        operation: 'resend_otp',
        signal
      })
      return true
    },

    async validateLoginOtp(phone, countryCode, otp, { signal } = {}) {
      const payload = await requestJson({
        method: 'POST',
        path: '/auth/login/validate-otp',
        body: { country_code: countryCode, phone, otp, role: 'customer' },
        operation: 'validate_otp',
        signal
      })
      const token =
        payload?.data?.token ||
        payload?.data?.access_token ||
        payload?.token ||
        payload?.access_token ||
        ''
      if (typeof token !== 'string' || !token.trim() || token.length > 8192) {
        throw new ChowdeckError('verify_failed', 'Chowdeck did not return a valid session token. Please try again.', 502)
      }
      // Return only the ephemeral bearer token; drop profile/account fields immediately.
      return token.trim()
    },

    async listCompletedOrders(token, page = 1, perPage = 100, { signal } = {}) {
      if (typeof token !== 'string' || !token.trim()) {
        throw new ChowdeckError('session_rejected', 'Missing temporary Chowdeck session.', 401)
      }
      if (!Number.isInteger(page) || page < 1 || page > 50) {
        throw new ChowdeckError('history_unavailable', 'Invalid order page requested.', 400)
      }
      if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) {
        throw new ChowdeckError('history_unavailable', 'Invalid page size requested.', 400)
      }
      const query = new URLSearchParams({
        status: 'completed',
        page: String(page),
        per_page: String(perPage)
      })
      return requestJson({
        method: 'GET',
        path: `/customer/order?${query.toString()}`,
        token,
        extraHeaders: { 'x-chowdeck-api-version': 'v2' },
        operation: 'list_orders',
        signal,
        retryTransient: true
      })
    }
  })
}
