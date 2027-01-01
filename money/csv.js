const FILE_LIMIT = 15 * 1024 * 1024
const ROW_LIMIT = 50_000
const COLUMNS = {
  date: 'date|transactiondate|txndate|postingdate|posteddate|bookingdate|transdate|dateandtime|transactiondatetime|datetime|timestamp|valuedate',
  debit: 'debit|debits|debitamount|amountdebited|withdrawal|withdrawals|withdrawalamount|moneyout|out|paidout|dr',
  credit: 'credit|credits|creditamount|amountcredited|deposit|deposits|depositamount|moneyin|in|paidin|cr',
  amount: 'amount|transactionamount|txnamount|netamount|signedamount|amountngn',
  direction: 'drcr|crdr|debitcredit|creditdebit|creditordebit|debitcreditindicator|drcrindicator|crdrindicator|direction|transactiondirection|type|transactiontype',
  balance: 'balance|runningbalance|availablebalance|ledgerbalance|closingbalance|balanceafter|balanceafterngn',
  previous: 'balancebefore|balancebeforengn',
  description: 'description|transactiondescription|narration|transactionnarration|details|remarks|particulars|memo|transactiondetails',
  reference: 'reference|referenceno|referencenumber|transactionreference|transactionref|transactionid|txnid|documentno',
  bank: 'bank|bankname|institution|financialinstitution',
  account: 'account|accountno|accountnumber|accountid|nuban',
  currency: 'currency|currencycode|accountcurrency|statementcurrency|curr|ccy',
}
const BANKS = [
  ['GTBank', /^(?:gtb|gtbank(?:plc)?|guarantytrustbank(?:plc|ltd|limited)?)$/],
  ['Access Bank', /^accessbank(?:plc|ltd|limited)?$/],
  ['FirstBank', /^(?:fbn|firstbank(?:ofnigeria)?(?:plc|ltd|limited)?)$/],
  ['UBA', /^(?:uba|unitedbankforafrica)(?:plc|ltd|limited)?$/],
  ['Zenith Bank', /^zenith(?:bank)?(?:plc|ltd|limited)?$/],
  ['Stanbic IBTC', /^stanbicibtc(?:bank)?(?:plc|ltd|limited)?$/],
  ['Sterling Bank', /^sterlingbank(?:plc|ltd|limited)?$/],
  ['Ecobank', /^ecobank(?:nigeria)?(?:plc|ltd|limited)?$/],
  ['FCMB', /^(?:fcmb|firstcitymonumentbank)(?:plc|ltd|limited)?$/],
  ['Wema Bank', /^(?:alatsbywema|wema(?:bank)?(?:plc|ltd|limited)?)$/],
  ['Union Bank', /^unionbank(?:ofnigeria)?(?:plc|ltd|limited)?$/],
  ['Fidelity Bank', /^fidelitybank(?:plc|ltd|limited)?$/],
  ['Kuda', /^kuda(?:bank|microfinancebank|mfb)?(?:ltd|limited)?$/],
  ['Moniepoint', /^moniepoint(?:bank|microfinancebank|mfb)?(?:ltd|limited)?$/],
  ['OPay', /^opay(?:digitalservices)?(?:ltd|limited)?$/],
  ['PalmPay', /^palmpay(?:ltd|limited)?$/],
]
const SUMMARY = {
  openingbalance: 'opening', balancebroughtforward: 'opening', broughtforward: 'opening',
  closingbalance: 'closing', balancecarriedforward: 'closing', closingledgerbalance: 'closing',
  totaldebit: 'debit', totaldebits: 'debit', totalmoneyout: 'debit', totalwithdrawals: 'debit',
  totalcredit: 'credit', totalcredits: 'credit', totalmoneyin: 'credit', totaldeposits: 'credit',
}
const MONTHS = 'january february march april may june july august september october november december'.split(' ')
const normalize = value => (value ?? '').trim().toLowerCase()
  .replace(/(?:\(|\[)\s*(?:ngn|naira|₦)\s*(?:\)|\])/g, '')
  .replace(/[^a-z0-9]/g, '')
const fail = message => { throw new Error(message) }
const invalidRow = () => fail('A transaction is incomplete or has an invalid date or amount. Check the statement and export it again.')
const bankLabel = value => BANKS.find(([, pattern]) => pattern.test(normalize(value)))?.[0]
const get = (row, index) => index === undefined ? '' : row[index] ?? ''

function* records(text, delimiter) {
  let cells = [], start = 0, quotedStart = -1, quotedEnd = -1, closed = false
  for (let i = 0; i <= text.length; i++) {
    const next = text[i]
    if (quotedStart !== -1 && !closed) {
      if (next === undefined) fail('The CSV has an unclosed quote. Export the statement again.')
      if (next !== '"') continue
      if (text[i + 1] === '"') { i++; continue }
      quotedEnd = i
      closed = true
      continue
    }
    const isRecordEnd = next === undefined || next === '\r' || next === '\n'
    if (next === delimiter || isRecordEnd) {
      const value = quotedStart === -1 ? text.slice(start, i) : text.slice(quotedStart, quotedEnd).replace(/""/g, '"')
      cells.push(value.trim())
      if (isRecordEnd) {
        if (cells.some(Boolean)) yield cells
        cells = []
        if (next === '\r' && text[i + 1] === '\n') i++
      }
      start = i + 1
      quotedStart = quotedEnd = -1
      closed = false
      continue
    }
    if (closed) {
      if (next !== ' ' && next !== '\t') fail('The CSV has text outside a quoted field. Export the statement again.')
    } else if (next === '"') {
      if (text.slice(start, i).trim()) fail('The CSV has an invalid quote. Export the statement again.')
      quotedStart = i + 1
    }
  }
}

export function findColumns(row) {
  const keys = row.map(normalize)
  const columns = {}
  for (const [field, aliases] of Object.entries(COLUMNS)) {
    const matches = aliases.split('|').flatMap(key => keys.flatMap((value, i) => value === key ? [i] : []))
    if (matches.length) columns[field] = matches[0]
    if (matches.length > 1 && field !== 'date' && field !== 'description' && field !== 'reference') return null
    if (matches.length > 1 && matches.some(i => keys[i] === keys[matches[0]] && i !== matches[0])) return null
  }
  const hasDate = columns.date !== undefined
  const hasSides = columns.debit !== undefined && columns.credit !== undefined
  return hasDate && (hasSides || columns.amount !== undefined) ? columns : null
}

function discover(text) {
  const matches = []
  for (const delimiter of [',', ';', '\t']) {
    let rowCount = 0
    try {
      for (const row of records(text, delimiter)) {
        if (++rowCount > 30) break
        const columns = findColumns(row)
        if (columns) { matches.push({delimiter, columns, rowCount}); break }
      }
    } catch {
      // A quoted field can be invalid under another delimiter.
    }
  }
  if (matches.length !== 1) fail('Use a CSV with a date column and debit and credit columns, or a signed amount column.')
  return matches[0]
}

function dateKey(value) {
  const raw = value.replace(/\s+/g, ' ').trim()
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z| ?[+-]\d{2}:?\d{2})?)?$/i)
  const numeric = raw.match(/^(\d{1,2})([-/.])(\d{1,2})\2(\d{2}|\d{4})(?: (?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?: [AP]M)?))?$/i)
  const named = raw.match(/^(\d{1,2})[- /]([A-Za-z]{3,9})[- /](\d{2}|\d{4})(?: (?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?: [AP]M)?)?$/i)
  if (!iso && !numeric && !named) invalidRow()
  let year = +(iso?.[1] ?? numeric?.[4] ?? named[3])
  if (year < 100 && !iso) year += 2000
  const name = named?.[2].toLowerCase()
  const month = +(iso?.[2] ?? numeric?.[3] ?? (MONTHS.findIndex(full => full === name || full.slice(0, 3) === name) + 1))
  const day = +(iso?.[3] ?? numeric?.[1] ?? named[1])
  const candidate = new Date(Date.UTC(year, month - 1, day))
  if (year < 1900 || year > 2199 || candidate.getUTCMonth() + 1 !== month || candidate.getUTCDate() !== day) invalidRow()
  return candidate.toISOString().slice(0, 10)
}

function parseCurrency(value) {
  if (value && !/^\s*(?:NGN|₦|NAIRA|NIGERIAN NAIRA)\s*$/i.test(value)) {
    fail('This recap supports statements in Nigerian naira only.')
  }
}

function directionLabel(value) {
  const label = normalize(value)
  if (/^(?:dr|d|debit|withdrawal|out|moneyout|paidout)$/.test(label)) return -1
  if (/^(?:cr|c|credit|deposit|in|moneyin|paidin)$/.test(label)) return 1
  return 0
}

function money(value) {
  if (/^(?:|(?:₦|NGN\s*)?[-–—]{1,2}|n\/a)$/i.test(value)) return {kobo: 0, sign: 0, blank: true}
  const match = value.replace(/[\u00a0\u202f]/g, ' ').match(
    /^(\()?\s*([+-]|−)?\s*(?:₦|NGN\b|N(?=\s*\d))?\s*([+-]|−)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:₦|NGN\b)?\s*(DR|CR)?\s*(\))?$/i,
  )
  if (!match || Boolean(match[1]) !== Boolean(match[6]) || (match[2] && match[3])) invalidRow()
  const marker = match[2] || match[3]
  const sign = match[1] || marker === '-' || marker === '−' ? -1 : marker === '+' ? 1 : 0
  const direction = directionLabel(match[5])
  if (sign && direction && sign !== direction) invalidRow()
  const [whole, fractional = ''] = match[4].replace(/,/g, '').split('.')
  const kobo = Number(whole) * 100 + Number(fractional.padEnd(2, '0'))
  if (!Number.isSafeInteger(kobo)) invalidRow()
  return {kobo, sign: direction || sign, blank: false}
}

function requiredMoney(value, allowNegative = false) {
  const item = money(value)
  if (item.blank || (!allowNegative && item.sign < 0)) invalidRow()
  return item.kobo * (item.sign || 1)
}

function register(summary, key, value) {
  if (summary[key] !== undefined && summary[key] !== value) {
    fail('The statement gives conflicting totals or balances. Check the file before continuing.')
  }
  summary[key] = value
}

function metadata(row, context) {
  const [first, ...rest] = row.filter(Boolean)
  const pair = first.match(/^([^:]+):\s*(.+)$/)
  if (pair && rest.length) return false
  const label = normalize(pair?.[1] ?? first)
  const value = pair?.[2] ?? (rest.length === 1 ? rest[0] : '')
  const key = Object.hasOwn(SUMMARY, label) ? SUMMARY[label] : undefined
  if (key) {
    register(context.summary, key, requiredMoney(value, key === 'opening' || key === 'closing'))
    return true
  }
  if (/^(?:bank|bankname|institution|financialinstitution)$/.test(label)) {
    if (value) seeBank(context, value)
    return Boolean(value)
  }
  if (/^(?:currency|currencycode|accountcurrency|statementcurrency|ccy)$/.test(label)) {
    if (!value) return false
    parseCurrency(value)
    return true
  }
  if (/^(?:account|accountno|accountnumber|accountid|nuban)$/.test(label)) {
    if (value) seeAccount(context, value)
    return Boolean(value)
  }
  const knownBank = !rest.length && bankLabel(first)
  if (knownBank) { seeBank(context, first); return true }
  return /^(?:statementofaccount|accountstatement|bankstatement|customerstatement|transactionhistory|exportdate|generatedon|statementperiod|period|fromdate|todate|startdate|enddate|accountname|accountholder|accounttype|customername|branch)$/.test(label)
}

function seeBank(context, value) {
  const identifier = normalize(value)
  const canonical = bankLabel(value)
  const current = canonical ?? identifier
  if (context.bankId && current !== context.bankId) fail('Use a statement from one bank and one account at a time.')
  context.bankId = current
  context.bank = canonical ?? 'Bank statement'
}

function seeAccount(context, value) {
  const account = value.toLowerCase().replace(/\s+/g, '')
  if (context.account && context.account !== account) fail('Use a statement from one bank and one account at a time.')
  context.account = account
}

function checkedAdd(a, b) {
  const result = a + b
  if (!Number.isSafeInteger(result)) invalidRow()
  return result
}

function reconcile(entries, summary, debit, credit) {
  const mismatch = () => fail('The transactions do not match the statement totals or running balances. Check the file before continuing.')
  if (summary.debit !== undefined && summary.debit !== debit) mismatch()
  if (summary.credit !== undefined && summary.credit !== credit) mismatch()
  const hasDebitTotal = summary.debit !== undefined
  const hasCreditTotal = summary.credit !== undefined
  const hasTotals = hasDebitTotal && hasCreditTotal
  const net = checkedAdd(credit, -debit)
  const hasOpening = summary.opening !== undefined
  const hasClosing = summary.closing !== undefined
  if (hasOpening && hasClosing && checkedAdd(summary.opening, net) !== summary.closing) mismatch()

  const hasBefore = entries[0].before !== undefined
  const hasAfter = entries[0].after !== undefined
  let hasBalances = false
  if (hasBefore || hasAfter) {
    const consistent = rows => {
      let previous = summary.opening
      let previousDate = ''
      for (const item of rows) {
        if (item.date < previousDate) return false
        const delta = item.credit - item.debit
        const before = item.before ?? checkedAdd(item.after, -delta)
        const after = item.after ?? checkedAdd(before, delta)
        if ((previous !== undefined && previous !== before) || checkedAdd(before, delta) !== after) return false
        previous = after
        previousDate = item.date
      }
      return !hasClosing || previous === summary.closing
    }
    if (!consistent(entries) && !consistent([...entries].reverse())) mismatch()
    hasBalances = (hasBefore || hasOpening) && (hasAfter || hasClosing)
  }
  if (hasBalances && hasTotals) return 'Reconciled with statement balances and totals'
  if (hasBalances) return 'Reconciled with statement balances'
  if (hasTotals) return 'Reconciled with statement totals'
  if (hasDebitTotal) return 'Unverified — only the printed debit total matched'
  if (hasCreditTotal) return 'Unverified — only the printed credit total matched'
  if (hasOpening && hasClosing) return 'Unverified — only net movement matched'
  if (hasBefore || hasAfter) return 'Unverified — the running balance chain has a missing endpoint'
  return 'Unverified — no independent balances or totals'
}

function totalRow(row, columns, summary) {
  const date = get(row, columns.date)
  const description = get(row, columns.description)
  const isTotal = value => /^(?:total|totals|totalactivity|transactiontotals)$/.test(normalize(value))
  if (!isTotal(date) && (date || !isTotal(description))) return false
  const {debit, credit} = columns
  if (debit === undefined || credit === undefined) return false
  register(summary, 'debit', requiredMoney(get(row, debit)))
  register(summary, 'credit', requiredMoney(get(row, credit)))
  const balance = get(row, columns.balance)
  if (balance) register(summary, 'closing', requiredMoney(balance, true))
  return true
}

export function readCsv(text) {
  if (typeof text !== 'string' || !text.trim()) fail('Choose a non-empty bank statement CSV.')
  if (text.length > FILE_LIMIT || new TextEncoder().encode(text).byteLength > FILE_LIMIT) {
    fail('Choose a CSV smaller than 15 MB.')
  }
  if (text.includes('\0') || text.includes('\uFFFD')) fail('Save the statement as a UTF-8 CSV and try again.')
  const contents = text.replace(/^\uFEFF/, '').replace(/^sep=[,;\t]\r?\n/i, '')
  const {delimiter, columns, rowCount} = discover(contents)
  const entries = []
  const context = {summary: {}}
  const hasSides = columns.debit !== undefined && columns.credit !== undefined
  let width = 0
  let position = 0
  let footer = false
  let hasNegativeSignedAmount = false
  for (const row of records(contents, delimiter)) {
    position++
    if (position < rowCount) {
      if (!metadata(row, context)) fail('The CSV has an unrecognized preamble. Export just the statement and try again.')
      continue
    }
    if (position === rowCount) { width = row.length; continue }
    const rawDate = get(row, columns.date)
    const isDate = /^\d/.test(rawDate)
    if (!isDate && (totalRow(row, columns, context.summary) || metadata(row, context))) {
      footer ||= entries.length > 0
      continue
    }
    if (footer || row.length !== width) invalidRow()
    if (entries.length >= ROW_LIMIT) fail('Choose a statement with 50,000 transactions or fewer.')
    const date = dateKey(rawDate)
    const currency = get(row, columns.currency)
    if (columns.currency !== undefined && !currency) invalidRow()
    parseCurrency(currency)
    const bank = get(row, columns.bank)
    const account = get(row, columns.account)
    if (bank) seeBank(context, bank)
    if (account) seeAccount(context, account)
    if ((columns.bank !== undefined && !bank) || (columns.account !== undefined && !account)) invalidRow()

    const type = get(row, columns.direction)
    const explicitDirection = directionLabel(type)
    let debit = 0
    let credit = 0
    let unsigned = false
    if (hasSides) {
      const out = money(get(row, columns.debit))
      const incoming = money(get(row, columns.credit))
      if (out.sign < 0 || incoming.sign < 0) invalidRow()
      debit = out.kobo
      credit = incoming.kobo
      if ((explicitDirection === -1 && debit === 0) || (explicitDirection === 1 && credit === 0)) invalidRow()
      const amount = get(row, columns.amount)
      if (amount) {
        const item = money(amount)
        if (!item.blank && item.kobo !== Math.abs(credit - debit)) invalidRow()
        if (item.kobo && item.sign && item.sign !== Math.sign(credit - debit)) invalidRow()
      }
    } else {
      const item = money(get(row, columns.amount))
      if (type && !explicitDirection) invalidRow()
      if (explicitDirection && item.sign && explicitDirection !== item.sign) invalidRow()
      const direction = explicitDirection || item.sign
      if (direction < 0) debit = item.kobo
      else credit = item.kobo
      unsigned = direction === 0
      hasNegativeSignedAmount ||= item.sign === -1 && !explicitDirection
    }
    if (!debit && !credit) invalidRow()
    const after = columns.balance === undefined ? undefined : requiredMoney(get(row, columns.balance), true)
    const before = columns.previous === undefined ? undefined : requiredMoney(get(row, columns.previous), true)
    const time = rawDate.toLowerCase().match(/\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?/)?.[0] ?? ''
    const description = get(row, columns.description).toLowerCase().replace(/\s+/g, ' ')
    const reference = get(row, columns.reference).toLowerCase()
    const detail = [time, description, reference]
    entries.push({date, debit, credit, unsigned, after, before, detail})
  }
  if (!entries.length) fail('The CSV has no transactions to recap.')
  if (!hasSides && !hasNegativeSignedAmount && entries.some(entry => entry.unsigned)) {
    fail('The CSV does not show which amounts are debits and credits. Export it with separate columns or a direction column.')
  }
  const seen = new Set()
  let debit = 0, credit = 0
  for (const item of entries) {
    const {date, after, before, detail} = item
    const key = JSON.stringify([date, item.debit, item.credit, after, before, ...detail])
    if (seen.has(key)) fail('The CSV has duplicate-looking transactions. Check the file before continuing.')
    seen.add(key)
    debit = checkedAdd(debit, item.debit)
    credit = checkedAdd(credit, item.credit)
  }
  return {
    rows: entries.map(({date, debit: out, credit: incoming}) => ({date, debit: out, credit: incoming})),
    bank: context.bank ?? 'Bank statement',
    verification: reconcile(entries, context.summary, debit, credit),
  }
}
