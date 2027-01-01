import assert from 'node:assert/strict'
import test from 'node:test'
import {readCsv} from './csv.js'

test('parses quoted NGN bank CSV and reconciles independent totals and balances', () => {
  const input = '\uFEFF' + [
    'Bank,Guaranty Trust Bank PLC',
    'Currency,NGN',
    'Opening Balance,"₦500.00"',
    'Transaction Date,Value Date,Narration,Debits (NGN),Credits (NGN),Balance,Reference',
    '01/02/2026,02/02/2026,"Test, with ""quotes""\nacross a line",,"NGN 1,000.01","1,500.01",example-1',
    '02-Feb-2026,03/02/2026,Unknown merchant,0.11,0,"1,499.90",example-2',
    'Total,,,0.11,"1,000.01","1,499.90",',
  ].join('\r\n')
  assert.deepEqual(readCsv(input), {
    bank: 'GTBank',
    verification: 'Reconciled with statement balances and totals',
    rows: [
      {date: '2026-02-01', debit: 0, credit: 100001},
      {date: '2026-02-02', debit: 11, credit: 0},
    ],
  })
})

test('parses descending semicolon exports and negative running balances', () => {
  const result = readCsv([
    'sep=;',
    'Kuda Microfinance Bank',
    'Opening Balance;-5.00',
    'Date;Amount;DR/CR;Balance',
    '2026-02-04T13:42:55+01:00;5.20;CR;0.10',
    '2026-02-03;0.10;DR;(5.10)',
    'Closing Balance;0.10',
  ].join('\n'))
  assert.equal(result.bank, 'Kuda')
  assert.equal(result.verification, 'Reconciled with statement balances')
  assert.deepEqual(result.rows, [
    {date: '2026-02-04', credit: 520, debit: 0},
    {date: '2026-02-03', credit: 0, debit: 10},
  ])
})

test('supports signed and explicit direction rows and identifies missing independent checks', () => {
  const bySign = readCsv('Date\tSigned amount\n1 March 2026\t+5\n02.03.2026\t-3\n03.03.2026\t4')
  assert.deepEqual(bySign.rows, [
    {date: '2026-03-01', debit: 0, credit: 500},
    {date: '2026-03-02', debit: 300, credit: 0},
    {date: '2026-03-03', debit: 0, credit: 400},
  ])
  assert.match(bySign.verification, /^Unverified/)
  assert.match(readCsv('Date,Direction,Amount\n01-Mar-26,Debit,50\n02/03/26,Credit,15').verification, /^Unverified/)
  assert.match(readCsv('Date,Debit,Credit,Balance\n01-Mar-26,50,,50').verification, /^Unverified/)
  assert.equal(readCsv('Date,Debit,Credit\n01-Mar-26,50,\nTotal Debit,50').verification,
    'Unverified — only the printed debit total matched')
  assert.equal(readCsv('Date,Debit,Credit\n01-Mar-26,,50\nTotal Credit,50').verification,
    'Unverified — only the printed credit total matched')
  assert.equal(readCsv('Date,Debit,Credit\n01-Mar-26,50,\nTotal Debit,50\nTotal Credit,0').verification,
    'Reconciled with statement totals')
})

test('rejects contradictory direction, unrecognized direction and unsigned-only amounts', () => {
  assert.throws(() => readCsv('Date,Amount\n2026-03-01,10'), /does not show/)
  assert.throws(() => readCsv('Date,Amount\n2026-03-01,+10\n2026-03-02,20'), /does not show/)
  assert.throws(() => readCsv('Date,Amount,Type\n2026-03-01,10,Transfer'), /incomplete/)
  assert.throws(() => readCsv('Date,Amount,DR/CR\n2026-03-01,-1,CR'), /incomplete/)
  assert.throws(() => readCsv('Date,Amount,CR/DR\n2026-03-01,-1,CR'), /incomplete/)
  assert.throws(() => readCsv('Date,Amount,CR/DR\n2026-03-01,+1,DR'), /incomplete/)
  assert.deepEqual(readCsv('Date,Amount,CR/DR\n2026-03-01,1,DR').rows,
    [{date: '2026-03-01', debit: 100, credit: 0}])
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,-1,'), /incomplete/)
  assert.throws(() => readCsv('Date,Amount,DR/CR\n2026-03-01,1 CR,DR'), /incomplete/)
})

test('rejects incomplete, duplicate and conflicting rows and preserves repeat payments with distinct balances', () => {
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,1'), /incomplete/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-02-31,1,'), /incomplete/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,0.001,'), /incomplete/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,"10,00",'), /incomplete/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,"10,'), /unclosed quote/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,1,\n01-Mar-2026,1,'), /duplicate-looking/)
  assert.throws(() => readCsv('Date,Debit,Credit,Balance\n2026-03-01,1,,5\n2026-03-02,1,,3'), /do not match/)
  assert.throws(() => readCsv('Date,Debit,Credit,Balance\n2026-03-01,1,,5\n2026-03-02,1,,'), /incomplete/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,1,\nTotal Debit,2'), /do not match/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,1,\nTotal Debit,1\nTotal Debit,2'), /conflicting/)
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,1,\nTotal Debit,1\n2026-03-02,1,'), /incomplete/)
  assert.deepEqual(readCsv('Date,Description,Debit,Credit,Balance\n2026-03-01,Test,1,,5\n2026-03-01,Test,1,,4').rows.length, 2)
})

test('checks balance pairs, rejects mixed accounts and currencies, and hides input details', () => {
  assert.equal(readCsv('Date,Debit,Credit,Balance Before,Balance After\n2026-03-01,1,,6,5').verification, 'Reconciled with statement balances')
  assert.throws(() => readCsv('Date,Debit,Credit,Balance Before,Balance After\n2026-03-01,1,,6,7'), /do not match/)
  assert.throws(() => readCsv('Date,Debit,Credit,Currency\n2026-03-01,1,,USD'), /naira only/)
  assert.throws(() => readCsv('Date,Debit,Credit,Account Currency\n2026-03-01,1,,USD'), /naira only/)
  assert.throws(() => readCsv('Statement Currency,USD\nDate,Debit,Credit\n2026-03-01,1,'), /naira only/)
  assert.throws(() => readCsv('Date,Debit,Credit,Account Currency\n2026-03-01,1,,'), /incomplete/)
  assert.equal(readCsv('Date,Debit,Credit,Statement Currency\n2026-03-01,1,,NGN').rows.length, 1)
  assert.throws(() => readCsv('Date,Debit,Credit,Account No\n2026-03-01,1,,example-a\n2026-03-02,1,,example-b'), error =>
    /one bank and one account/.test(error.message) && !error.message.includes('example'))
  assert.throws(() => readCsv('Date,Debit,Credit\n2026-03-01,private-example,'), error =>
    /invalid date or amount/.test(error.message) && !error.message.includes('private'))
})

test('reports partial balance evidence separately from a complete checked chain', () => {
  const rows = 'Date,Debit,Credit\n2026-03-01,1,\n2026-03-02,,1'
  assert.equal(readCsv('Opening Balance,10\nClosing Balance,10\n' + rows).verification,
    'Unverified — only net movement matched')
  const withRunning = 'Date,Debit,Credit,Balance\n2026-03-01,1,,9\n2026-03-02,,1,10'
  assert.equal(readCsv('Closing Balance,10\n' + withRunning).verification,
    'Unverified — the running balance chain has a missing endpoint')
  assert.equal(readCsv('Opening Balance,10\n' + withRunning).verification,
    'Reconciled with statement balances')
})

test('enforces UTF-8 size and row bounds', () => {
  assert.throws(() => readCsv('Date,Debit,Credit,Description\n2026-01-01,1,,' + 'é'.repeat(8 * 1024 * 1024)), /15 MB/)
  assert.throws(() => readCsv('Date,Debit,Credit,Reference\n' + Array.from(
    {length: 50_001}, (_, i) => '2026-01-01,1,,' + i,
  ).join('\n')), /50,000/)
})
