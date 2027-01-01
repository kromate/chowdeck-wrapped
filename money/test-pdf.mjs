import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAccessStatement } from './pdf/access.js';
import { parseEcobankStatement } from './pdf/ecobank.js';
import { parseFCMBStatement } from './pdf/fcmb.js';
import { parseGTBankStatement } from './pdf/gtbanks.js';
import { parseKudaStatement } from './pdf/kuda.js';
import { parseMoniepointStatement } from './pdf/moniepoint.js';
import { parseSterlingStatement } from './pdf/sterling.js';
import { parseUBAStatement } from './pdf/uba.js';
import { parseWemaStatement } from './pdf/wema.js';
import { readPdf } from './pdf/read.js';

const expected = [
    { date: '2026-01-03', debit: 0, credit: 5000 },
    { date: '2026-01-05', debit: 3000, credit: 0 },
];
const sampleName = 'SYNTHETIC ACCOUNT PRIVATE SENTINEL';
const summaries = ['Opening Balance: 100.00', 'Closing Balance: 120.00', 'Total Debit: 30.00', 'Total Credit: 50.00'];
const separated = [
    '03-JAN-2026 Fictional credit 03-JAN-2026 0.00 50.00 150.00',
    '05-JAN-2026 Fictional debit 05-JAN-2026 30.00 0.00 120.00',
];

const layouts = [
    {
        id: 'access', name: 'Access Bank', parse: parseAccessStatement,
        lines: ['Statement Period: 01/01/2026 - 31/01/2026', 'Opening Balance: 100.00', 'Closing Balance: 120.00', 'Total Withdrawals: 30.00', 'Total Deposits: 50.00',
            '03-JAN-26 03-JAN-26 Fictional credit - 50.00 150.00',
            '05-JAN-26 05-JAN-26 Fictional debit 30.00 - 120.00'],
    },
    { id: 'ecobank', name: 'Ecobank', parse: parseEcobankStatement, lines: ['Period: 01-JAN-2026 To 31-JAN-2026', ...summaries, ...separated] },
    {
        id: 'fcmb', name: 'FCMB', parse: parseFCMBStatement,
        lines: ['Period of: 01-JAN-2026 To 31-JAN-2026', 'Opening Balance: 100.00 Cr', 'Total Debit: 30.00', 'Total Credit: 50.00',
            '03-JAN-2026 Fictional credit 50.00 150.00 Cr',
            '05-JAN-2026 Fictional debit 30.00 120.00 Cr'],
    },
    {
        id: 'gtbank', name: 'GTBank', parse: parseGTBankStatement,
        lines: ['Period: 01-Jan-2026 to 31-Jan-2026', ...summaries,
            '03-Jan-2026 03-Jan-2026 50.00 150.00 Fictional credit',
            '05-Jan-2026 05-Jan-2026 30.00 120.00 Fictional debit'],
    },
    {
        id: 'kuda', name: 'Kuda', parse: parseKudaStatement,
        lines: ['01/01/2026 - 31/01/2026', 'Money in 50.00', 'Money out 30.00', 'Opening Balance 100.00', 'Closing Balance 120.00',
            '03/01/26 03:10:00 50.00 Fictional credit 150.00',
            '05/01/26 23:10:00 30.00 Fictional debit 120.00'],
    },
    {
        id: 'moniepoint', name: 'Moniepoint', parse: parseMoniepointStatement,
        lines: ['01/01/2026 - 31/01/2026', ...summaries,
            '2026-01-03T03: 10:00 Fictional credit TRF|SYNTHETIC 0.00 50.00 150.00',
            '2026-01-05T23: 10:00 Fictional debit TRF|SYNTHETIC 30.00 0.00 120.00'],
    },
    { id: 'sterling', name: 'Sterling Bank', parse: parseSterlingStatement, lines: ['Statement Period: 01-JAN-2026 to 31-JAN-2026', ...summaries, ...separated] },
    {
        id: 'uba', name: 'UBA', parse: parseUBAStatement,
        lines: ['01-JAN-2026 to 31-JAN-2026', ...summaries,
            '03-JAN-2026 03-JAN-2026 Fictional credit 50.00 150.00',
            '05-JAN-2026 05-JAN-2026 Fictional debit 30.00 120.00'],
    },
    {
        id: 'wema', name: 'Wema Bank', parse: parseWemaStatement,
        lines: ['Start Date 01-JAN-2026', 'End Date 31-JAN-2026', ...summaries,
            '03-JAN-2026 Fictional credit 50.00 150.00',
            '05-JAN-2026 Fictional debit 30.00 120.00'],
    },
];

function createPdf(pages) {
    const objects = [
        '<</Type /Catalog /Pages 2 0 R>>',
        `<</Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length}>>`,
        '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>',
    ];
    for (const [index, lines] of pages.entries()) {
        const items = lines.map((line) => typeof line === 'string' ? [[28, line]] : line);
        const stream = items.flatMap((row, y) => row.map(([x, text]) => {
            const escaped = text.replace(/[\\()]/g, '\\$&');
            return `BT /F1 10 Tf 1 0 0 1 ${x} ${750 - y * 18} Tm (${escaped}) Tj ET\n`;
        })).join('');
        objects.push(`<</Type /Page /Parent 2 0 R /MediaBox [0 0 650 800] /Resources <</Font <</F1 3 0 R>>>> /Contents ${5 + index * 2} 0 R>>`);
        objects.push(`<</Length ${stream.length}>>\nstream\n${stream}endstream`);
    }
    let body = '%PDF-1.4\n';
    const offsets = objects.map((object, index) => {
        const offset = body.length;
        body += `${index + 1} 0 obj\n${object}\nendobj\n`;
        return `${String(offset).padStart(10, '0')} 00000 n \n`;
    });
    const data = `${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<</Size ${objects.length + 1} /Root 1 0 R>>\nstartxref\n${body.length}\n%%EOF\n`;
    return new File([data], 'synthetic.pdf', { type: 'application/pdf' });
}

for (const { id, name, parse, lines } of layouts) {
    test(`${name} synthetic layout uses its named reader and matches both totals`, async () => {
        const fixture = [name, sampleName, ...lines];
        const named = parse({ pages: [{ text: fixture.join(' '), items: [] }] });
        assert.deepEqual(named.transactions.map(({ type, amount }) => [type, amount]), [['credit', 50], ['debit', 30]]);
        assert.equal(named.totalDebits, 30);
        assert.equal(named.totalCredits, 50);
        const progress = [];
        const result = await readPdf(createPdf([fixture]), '', (position) => progress.push(position));
        assert.deepEqual(result.rows, expected);
        assert.equal(result.verification, 'Printed totals matched');
        assert.ok(result.bank.startsWith(name));
        assert.deepEqual(Object.keys(result).sort(), ['bank', 'rows', 'verification']);
        assert.equal(progress[0], 0);
        assert.equal(progress.at(-1), 1);
        assert.ok(progress.every((value, index) => index === 0 || value >= progress[index - 1]));
    });
}

test('a printed total that disagrees with the rows stops the import', async () => {
    const fixture = layouts[0];
    const lines = fixture.lines.map((line) => line.replace('Total Deposits: 50.00', 'Total Deposits: 60.00'));
    await assert.rejects(readPdf(createPdf([[fixture.name, sampleName, ...lines]])), { code: 'PDF_UNVERIFIED' });
});

test('equal in and out totals cannot override contradictory running balances', async () => {
    const fixture = layouts[0];
    const lines = fixture.lines.map((line) => line.replace('50.00 150.00', '50.00 160.00'));
    await assert.rejects(readPdf(createPdf([[fixture.name, sampleName, ...lines]])), { code: 'PDF_UNVERIFIED' });
});

test('the common table accepts independently checked dates and amount directions', async () => {
    const lines = [
        'Synthetic naira statement. Account statement issued as a fictional example.', 'Date format: DD/MM/YYYY',
        'Opening Balance (NGN) 100.00', 'Closing Balance (NGN) 120.00',
        [[28, 'Date'], [120, 'Narration'], [340, 'Amount'], [410, 'DR / CR'], [500, 'Balance']],
        [[28, '03/01/2026'], [120, 'Fictional credit from Access Bank'], [340, '50.00'], [410, 'CR'], [500, '150.00']],
        [[28, '05/01/2026'], [120, 'Fictional debit'], [340, '30.00'], [410, 'DR'], [500, '120.00']],
    ];
    const result = await readPdf(createPdf([lines]));
    assert.deepEqual(result.rows, expected);
    assert.equal(result.bank, 'Bank statement');
    assert.equal(result.verification, 'Running balances matched');
});

test('date sections continue across repeated headings and page breaks', async () => {
    const header = [[28, 'Narration'], [340, 'Debit'], [420, 'Credit'], [500, 'Balance']];
    const result = await readPdf(createPdf([
        ['Fictional grouped date statement for an imaginary wallet account', 'Opening Balance (NGN) 100.00', 'Closing Balance (NGN) 120.00', header, '03 Jan 2026', [[28, 'Incoming'], [420, '50.00'], [500, '150.00']]],
        [header, '05 Jan 2026', [[28, 'Outgoing'], [340, '30.00'], [500, '120.00']]],
    ]));
    assert.deepEqual(result.rows, expected);
    assert.equal(result.verification, 'Running balances matched');
});

test('empty text, malformed bytes, oversized file, and too many pages fail with safe codes', async () => {
    await assert.rejects(readPdf(createPdf([[]])), { code: 'PDF_SCAN' });
    await assert.rejects(readPdf(new File(['not a PDF'], 'fake.pdf')), { code: 'PDF_READ' });
    await assert.rejects(readPdf({ size: 15 * 1024 * 1024 + 1 }), { code: 'PDF_LIMIT' });
    await assert.rejects(readPdf(createPdf(Array.from({ length: 101 }, () => []))), { code: 'PDF_LIMIT' });
});

test('foreign-currency accounts fail before statement verification', async () => {
    const { name, lines } = layouts[0];
    for (const code of ['USD', 'JPY', 'GHS', 'CHF']) {
        await assert.rejects(readPdf(createPdf([[name, sampleName, `Account Currency: ${code}`, ...lines]])), { code: 'PDF_CURRENCY' });
    }
    await assert.rejects(readPdf(createPdf([[name, sampleName, 'Currency (ISO 4217): JPY', ...lines]])), { code: 'PDF_CURRENCY' });
    assert.deepEqual((await readPdf(createPdf([[name, sampleName, 'Account Currency Code: NGN', ...lines]]))).rows, expected);
});

function genericStatement(...headers) {
    return [
        'Fictional statement. This synthetic fixture uses exact two-column monetary movements.',
        'Opening Balance (NGN) 100.00', 'Closing Balance (NGN) 120.00', ...headers,
        [[28, 'Date'], [120, 'Narration'], [340, 'Debit'], [410, 'Credit'], [500, 'Balance']],
        [[28, '01/03/2026'], [120, 'Fictional credit'], [410, '50.00'], [500, '150.00']],
        [[28, '01/05/2026'], [120, 'Fictional debit'], [340, '30.00'], [500, '120.00']],
    ];
}

function compactCashStatement({
    period = '01 Jan - 31 Jan 2026', firstDate = '03 Jan',
    firstBalance = '150.00', firstDebit = '-', firstCredit = '50.00',
    summaryCredit = '50.00', totalDebit = '30.00', closing = '120.00', creditCurrency = 'NGN',
} = {}) {
    return [
        'Fictional bank statement',
        [[28, 'Fictional account'], [420, 'Statement Period']],
        [[28, sampleName], [410, period]],
        [[28, 'Opening Balance'], [220, 'Money In'], [450, 'Closing Balance']],
        [[28, 'NGN 100.00'], [220, `${creditCurrency} ${summaryCredit}`], [450, 'NGN 120.00']],
        [[28, 'Date'], [120, 'Description'], [340, 'Out'], [410, 'In'], [500, 'Balance']],
        [[28, firstDate], [120, 'Fixture credit'], [340, firstDebit], [410, firstCredit], [500, firstBalance]],
        [[28, '05 Jan'], [120, 'Fixture debit'], [340, '30.00'], [410, '-'], [500, '120.00']],
        [[28, 'Total Activity'], [340, totalDebit], [410, '50.00'], [500, closing]],
    ];
}

test('Out and In columns use the one year each short date fits in the statement period', async () => {
    const result = await readPdf(createPdf([compactCashStatement()]));
    assert.deepEqual(result.rows, expected);
    assert.equal(result.verification, 'Printed totals matched');

    const spanningNewYear = compactCashStatement({ period: '01 Dec 2025 to 31 Jan 2026', firstDate: '03 Dec' });
    const crossing = await readPdf(createPdf([spanningNewYear]));
    assert.deepEqual(crossing.rows, [{ ...expected[0], date: '2025-12-03' }, expected[1]]);

    const creditFirst = compactCashStatement().map((line) => {
        if (!Array.isArray(line) || line.length < 4) return line;
        const [[out, debit], [into, credit], balance] = line.slice(-3);
        return [...line.slice(0, -3), [out, credit], [into, debit], balance];
    });
    assert.deepEqual((await readPdf(createPdf([creditFirst]))).rows, expected);
});

test('an Out and In table requires unique dates, unambiguous directions, and a complete matching cash record', async () => {
    const invalid = [
        ['missing statement period', { period: '' }],
        ['ambiguous year', { period: '01 Jan 2025 to 31 Jan 2026' }],
        ['out-of-period date', { firstDate: '03 Feb' }],
        ['two nonzero movements', { firstDebit: '1.00' }],
        ['swapped movement', { firstDebit: '50.00', firstCredit: '-' }],
        ['contradictory running balance', { firstBalance: '151.00' }],
        ['summary credit differs from footer', { summaryCredit: '51.00' }],
        ['summary uses mixed currencies', { creditCurrency: 'USD' }],
        ['printed debit total differs from rows', { totalDebit: '31.00' }],
        ['footer and summary closing balances differ', { closing: '121.00' }],
    ];
    for (const [reason, options] of invalid) {
        await assert.rejects(readPdf(createPdf([compactCashStatement(options)])), { code: 'PDF_UNVERIFIED' }, reason);
    }
});

test('explicit month-first format takes priority and unresolved date choices fail closed', async () => {
    const monthFirst = await readPdf(createPdf([genericStatement('Date format: MM/DD/YYYY')]));
    assert.deepEqual(monthFirst.rows, expected);
    const datedPeriod = await readPdf(createPdf([genericStatement('Period: 01/01/2026 to 01/31/2026')]));
    assert.deepEqual(datedPeriod.rows, expected);
    await assert.rejects(readPdf(createPdf([genericStatement()])), { code: 'PDF_AMBIGUOUS' });
    await assert.rejects(readPdf(createPdf([genericStatement('Date format: MM/DD/YYYY', 'Date format: DD/MM/YYYY')])), { code: 'PDF_AMBIGUOUS' });
});

test('an explicit date format applies to a named reader as well as the generic table', async () => {
    const layout = layouts.find(({ id }) => id === 'kuda');
    const lines = layout.lines.map(line => line.replace(/^03\/01\/26/, '01/03/26').replace(/^05\/01\/26/, '01/05/26'));
    const result = await readPdf(createPdf([[layout.name, sampleName, 'Date format: MM/DD/YYYY', ...lines]]));
    assert.deepEqual(result.rows, expected);
});

test('labelled grand totals outrank matching subtotals and conflicting grand totals fail closed', async () => {
    const base = genericStatement('Date format: MM/DD/YYYY');
    const subtotals = ['Total Debits: 30.00', 'Total Credits: 50.00'];
    const matching = ['Grand Total Debits: 30.00', 'Grand Total Credits: 50.00'];
    const wrong = ['Grand Total Debits: 90.00', 'Grand Total Credits: 110.00'];
    const accepted = await readPdf(createPdf([[...base, ...matching, 'Total Debits: 28.00', 'Total Credits: 48.00']]));
    assert.equal(accepted.verification, 'Printed totals matched');
    assert.deepEqual(accepted.rows, expected);
    await assert.rejects(readPdf(createPdf([[...base, ...subtotals, ...wrong]])), { code: 'PDF_UNVERIFIED', message: /grand totals/ });
    await assert.rejects(readPdf(createPdf([[...base, ...matching, ...wrong]])), { code: 'PDF_AMBIGUOUS' });
    const { name, lines } = layouts[0];
    await assert.rejects(readPdf(createPdf([[name, sampleName, ...lines, ...wrong]])), { code: 'PDF_UNVERIFIED', message: /grand totals/ });
});

test('gross movement explains reversal reclassification after printed bank totals reconcile', async () => {
    const lines = [
        'Access Bank', sampleName, 'Opening Balance: 100.00', 'Closing Balance: 90.00',
        'Total Withdrawals: 10.00', 'Total Deposits: 0.00',
        '03-JAN-26 03-JAN-26 Fictional debit 30.00 - 70.00',
        '05-JAN-26 05-JAN-26 Fictional reversal -20.00 - 90.00',
    ];
    const result = await readPdf(createPdf([lines]));
    assert.deepEqual(result.rows, [
        { date: '2026-01-03', debit: 3000, credit: 0 }, { date: '2026-01-05', debit: 0, credit: 2000 },
    ]);
    assert.equal(result.verification, 'Printed totals matched (reversals shown by cash direction)');
});
