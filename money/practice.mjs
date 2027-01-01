import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPdf } from './pdf/read.js';
import { summaries } from './year.js';

const year = 2026;
const opening = 4_200_000;
const monthNames = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const january = '2026-01-01';
const december = '2026-12-31';
const scenarios = new Map(Object.entries({
    access: { credit: 'Payroll', income: 8_900_000, spendingShare: 100, otherCreditEvery: 4,
        monthly: [7, 5, 6, 8, 5, 7, 8, 6, 7, 6, 8, 8] },
    opay: { credit: 'Wallet top-up', income: 2_850_000, spendingShare: 51, otherCreditEvery: 3,
        monthly: [9, 8, 9, 8, 8, 8, 9, 7, 10, 8, 9, 10] },
    kuda: { credit: 'Pay transfer', income: 7_450_000, spendingShare: 94, otherCreditEvery: 5,
        monthly: [6, 6, 5, 6, 7, 5, 7, 6, 5, 6, 7, 7] },
    ecobank: { credit: 'Project payment', income: 13_250_000, spendingShare: 118, otherCreditEvery: 5,
        monthly: [3, 5, 4, 6, 4, 7, 5, 4, 6, 7, 5, 9] },
    fcmb: { credit: 'Household transfer', income: 9_550_000, spendingShare: 110, otherCreditEvery: 5,
        monthly: [4, 5, 5, 6, 6, 7, 7, 6, 5, 7, 8, 8] },
    firstbank: { credit: 'Pension credit', income: 6_600_000, spendingShare: 84, otherCreditEvery: 8,
        monthly: [4, 4, 5, 4, 5, 4, 5, 4, 4, 5, 5, 6] },
    gtbank: { credit: 'Salary credit', income: 14_800_000, spendingShare: 145, otherCreditEvery: 7,
        monthly: [5, 7, 8, 6, 8, 8, 7, 6, 9, 8, 9, 8] },
    moniepoint: { credit: 'Sales settlement', income: 3_750_000, spendingShare: 102, otherCreditEvery: 2,
        monthly: [8, 9, 9, 10, 9, 9, 10, 9, 9, 9, 10, 11] },
    palmpay: { credit: 'Wallet transfer', income: 2_340_000, spendingShare: 38, otherCreditEvery: 3,
        monthly: [3, 6, 4, 7, 5, 4, 7, 6, 7, 5, 8, 6] },
    sterling: { credit: 'Service payment', income: 11_850_000, spendingShare: 138, otherCreditEvery: 5,
        monthly: [5, 4, 6, 4, 5, 7, 6, 5, 8, 4, 7, 6] },
    uba: { credit: 'Stipend', income: 5_100_000, spendingShare: 69, otherCreditEvery: 6,
        monthly: [7, 7, 8, 7, 6, 7, 8, 7, 7, 8, 9, 9] },
    wema: { credit: 'Pay deposit', income: 10_250_000, spendingShare: 108, otherCreditEvery: 7,
        monthly: [4, 4, 5, 4, 6, 5, 6, 5, 6, 5, 6, 7] },
    zenith: { credit: 'Contract payment', income: 17_350_000, spendingShare: 169, otherCreditEvery: 5,
        monthly: [5, 6, 6, 5, 6, 7, 5, 5, 9, 6, 9, 10] },
}).map(([id, scenario], index) => [id, { ...scenario, index }]));
const spending = [
    ['Home expenses', 1_260_000], ['Utility payment', 345_050], ['Transport', 132_500],
    ['Grocery payment', 658_200], ['Subscription', 98_000], ['Cash withdrawal', 400_000],
    ['Transfer fee', 2_500],
];

const pad = value => String(value).padStart(2, '0');

function formatDate(date, format = 'hyphen') {
    const [y, m, d] = date.split('-');
    const month = monthNames[Number(m) - 1];
    switch (format) {
    case 'short-dmy': return [d, m, y.slice(-2)].join('/');
    case 'dmy': return [d, m, y].join('/');
    case 'mdy': return [m, d, y].join('/');
    case 'short-hyphen': return [d, month.toUpperCase(), y.slice(-2)].join('-');
    case 'title-hyphen': return [d, month, y].join('-');
    case 'space': return [d, month, y].join(' ');
    default: return [d, month.toUpperCase(), y].join('-');
    }
}

function money(kobo) {
    const digits = String(Math.floor(kobo / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return digits + '.' + pad(kobo % 100);
}

function createLedger(id) {
    const scenario = scenarios.get(id);
    if (!scenario) throw new RangeError('Unknown practice sample ID: ' + id);

    const { monthly, index, income, spendingShare, otherCreditEvery } = scenario;
    let balance = opening;
    return monthly.flatMap((count, month) => {
        const days = Array.from({ length: count }, (_, position) =>
            1 + (index * 5 + month * 7 + position * 9) % 28).sort((a, b) => a - b);
        return days.map((day, position) => {
            const isPrimaryCredit = position === 0;
            const isOtherCredit = position > 0 && (month + position + index) % otherCreditEvery === 0;
            const [category, baseAmount] = spending[(index + month + position) % spending.length];
            const variation = 25 * ((day * 19 + month * 31 + index * 43) % 193);
            const credit = isPrimaryCredit ? income + (month % 4) * (index + 1) * 2_500
                : isOtherCredit ? Math.floor(income / 6) + variation : 0;
            const debit = credit ? 0 : Math.round(baseAmount * spendingShare / 100) + variation;
            const description = isPrimaryCredit ? scenario.credit : isOtherCredit ? 'Transfer received' : category;
            balance += credit - debit;
            return { date: year + '-' + pad(month + 1) + '-' + pad(day), category: description, credit, debit, balance };
        });
    });
}

/** Return fresh, chronological rows with debit and credit in integer kobo. */
export function practiceRows(id) {
    return createLedger(id).map(({ date, debit, credit }) => ({ date, credit, debit }));
}

function period(format, title = '', delimiter = ' - ') {
    return title + formatDate(january, format) + delimiter + formatDate(december, format);
}

function rowFields(row) {
    const amount = money(row.credit || row.debit);
    return {
        ...row,
        description: 'Sample ' + row.category,
        incoming: money(row.credit),
        outgoing: money(row.debit),
        ending: money(row.balance),
        amount,
        signed: (row.credit ? '+' : '-') + amount,
        timestamp: pad(9 + Number(row.date.slice(-2)) % 3) + ':' + pad(Number(row.date.slice(-2)) * 7 % 60) + ':00',
    };
}

const figures = (openingText, closingText, debitText, creditText) => [
    'Opening Balance: ' + openingText, 'Closing Balance: ' + closingText,
    'Total Debit: ' + debitText, 'Total Credit: ' + creditText,
];

const separate = ({ date, description, outgoing, incoming, ending }) =>
    [formatDate(date), description, formatDate(date), outgoing, incoming, ending];
const single = ({ date, description, amount, ending }) => [formatDate(date), description, amount, ending];

const layouts = [
    {
        id: 'access', bank: 'Access Bank',
        header: ({ start, end, debit, credit }) => [period('dmy', 'Statement Period: '),
            'Opening Balance: ' + start, 'Closing Balance: ' + end,
            'Total Withdrawals: ' + debit, 'Total Deposits: ' + credit],
        row: ({ date, description, debit, credit, outgoing, incoming, ending }) =>
            [formatDate(date, 'short-hyphen'), formatDate(date, 'short-hyphen'), description,
                debit ? outgoing : '-', credit ? incoming : '-', ending],
    },
    {
        id: 'opay', bank: 'OPay',
        header: ({ start, end, debit, credit }) => [period('space', 'Period: '), ...figures(start, end, debit, credit)],
        row: ({ date, timestamp, description, debit, credit, outgoing, incoming, ending }) =>
            [formatDate(date, 'space'), timestamp, formatDate(date, 'space'), description,
                debit ? outgoing : '--', credit ? incoming : '--', ending],
    },
    {
        id: 'kuda', bank: 'Kuda',
        header: ({ start, end, debit, credit }) => ['Date format: DD/MM/YYYY', period('dmy'),
            'Money in ' + credit, 'Money out ' + debit, 'Opening Balance ' + start, 'Closing Balance ' + end],
        row: ({ date, timestamp, amount, description, ending }) =>
            [formatDate(date, 'short-dmy'), timestamp, amount, description, ending],
    },
    {
        id: 'ecobank', bank: 'Ecobank',
        header: ({ start, end, debit, credit }) => [period('hyphen', 'Period: ', ' To '), ...figures(start, end, debit, credit)],
        row: separate,
    },
    {
        id: 'fcmb', bank: 'FCMB',
        header: ({ start, end, debit, credit }) => [period('hyphen', 'Period of: ', ' To '), ...figures(start + ' Cr', end, debit, credit)],
        row: row => [...single(row), 'Cr'],
    },
    {
        id: 'firstbank', bank: 'FirstBank',
        header: ({ start, end, debit, credit }) => [period('hyphen', 'Period of: ', ' To '), ...figures(start, end, debit, credit)],
        row: separate,
    },
    {
        id: 'gtbank', bank: 'GTBank',
        header: ({ start, end, debit, credit }) => [period('title-hyphen', 'Period: ', ' to '), ...figures(start, end, debit, credit)],
        row: ({ date, description, amount, ending }) =>
            [formatDate(date, 'title-hyphen'), formatDate(date, 'title-hyphen'), amount, ending, description],
    },
    {
        id: 'moniepoint', bank: 'Moniepoint',
        header: ({ start, end, debit, credit }) => [period('dmy'), ...figures(start, end, debit, credit)],
        row: ({ date, timestamp, description, outgoing, incoming, ending }) =>
            [date + 'T' + timestamp, description, outgoing, incoming, ending],
    },
    {
        id: 'palmpay', bank: 'PalmPay',
        header: ({ debit, credit }) => ['Date format: MM/DD/YYYY', period('mdy', 'Period: '),
            'Total Money Out: ' + debit, 'Total Money In: ' + credit],
        row: ({ date, timestamp, description, signed }) =>
            [formatDate(date, 'mdy'), timestamp, 'AM', description, signed, 'FICTIONAL0'],
    },
    {
        id: 'sterling', bank: 'Sterling Bank',
        header: ({ start, end, debit, credit }) => [period('hyphen', 'Statement Period: ', ' to '), ...figures(start, end, debit, credit)],
        row: separate,
    },
    {
        id: 'uba', bank: 'UBA',
        header: ({ start, end, debit, credit }) => [period('hyphen', '', ' to '), ...figures(start, end, debit, credit)],
        row: ({ date, description, amount, ending }) => [formatDate(date), formatDate(date), description, amount, ending],
    },
    {
        id: 'wema', bank: 'Wema Bank (ALAT)',
        header: ({ start, end, debit, credit }) =>
            ['Start Date ' + formatDate(january), 'End Date ' + formatDate(december), ...figures(start, end, debit, credit)],
        row: single,
    },
    {
        id: 'zenith', bank: 'Zenith Bank',
        header: ({ start, end, debit, creditWithOpening }) => ['Date format: DD/MM/YYYY',
            period('dmy', 'Period: ', ' TO '), 'Opening Balance 0.00 0.00 ' + start,
            'Closing Balance: ' + end, 'TOTALS: ' + debit + ' ' + creditWithOpening],
        row: ({ date, description, outgoing, incoming, ending }) =>
            [formatDate(date, 'dmy'), description, outgoing, incoming, formatDate(date, 'dmy'), ending],
    },
];

function printLine(text, x, y, font, size, color) {
    const escaped = text.replace(/[\\()]/g, '\\$&');
    return 'BT /' + font + ' ' + size + ' Tf ' + color + ' rg ' + x + ' ' + y + ' Td (' + escaped + ') Tj ET\n';
}

function makePdf(pages) {
    const pageNumbers = pages.map((_, index) => String(5 + index * 2) + ' 0 R').join(' ');
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [' + pageNumbers + '] /Count ' + pages.length + ' >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
    ];
    for (const [index, lines] of pages.entries()) {
        const stream = [
            '0.36 0.12 0.33 rg 22 708 568 65 re f\n',
            printLine('FICTIONAL PRACTICE SAMPLE', 40, 738, 'F1', 29, '1 1 1'),
            printLine('Created for upload practice. Never issued by a bank.', 40, 719, 'F1', 12, '1 1 1'),
            ...lines.map((line, position) => printLine(line, 40, 686 - position * 17, 'F2', 10, '0.15 0.1 0.19')),
            printLine('Page ' + (index + 1) + ' of ' + pages.length + '   |   FICTIONAL ONLY', 40, 34, 'F1', 12, '0.36 0.12 0.33'),
        ].join('');
        objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + index * 2) + ' 0 R >>');
        objects.push('<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + 'endstream');
    }
    let body = '%PDF-1.4\n';
    const offsets = objects.map((object, index) => {
        const offset = Buffer.byteLength(body);
        body += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
        return String(offset).padStart(10, '0') + ' 00000 n \n';
    });
    return Buffer.from(body + 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' + offsets.join('')
        + 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + Buffer.byteLength(body) + '\n%%EOF\n');
}

function createFixture(layout, ledger, total) {
    const amounts = {
        start: money(opening), end: money(ledger.at(-1).balance), debit: money(total.outgoing),
        credit: money(total.incoming), creditWithOpening: money(total.incoming + opening),
    };
    const pages = [0, 1, 2, 3].map(quarter => {
        const header = ['Parser format: ' + layout.bank, 'Currency: NGN'];
        if (quarter === 0) header.push(...layout.header(amounts));
        header.push('Fictional activity and example balances');
        const rows = ledger.filter(row => Math.floor((Number(row.date.slice(5, 7)) - 1) / 3) === quarter);
        return [...header, ...rows.map(row => layout.row(rowFields(row)).join(' '))];
    });
    const name = 'fictional-' + layout.id + '-' + year + '.pdf';
    return { id: layout.id, bank: layout.bank, name, bytes: makePdf(pages) };
}

async function verify(fixture, total) {
    const file = new File([fixture.bytes], fixture.name, { type: 'application/pdf' });
    const result = await readPdf(file);
    assert.equal(result.bank, fixture.bank, fixture.name + ' auto-detection');
    assert.equal(result.verification, 'Printed totals matched', fixture.name + ' reconciliation');
    assert.deepEqual(result.rows, practiceRows(fixture.id), fixture.name + ' parsed rows');
    assert.deepEqual(summaries(result.rows), [total], fixture.name + ' yearly and monthly summaries');
}

async function main(args) {
    const [destination = '--check', ...extra] = args;
    if (!destination || extra.length || (destination.startsWith('-') && destination !== '--check')) {
        process.stderr.write('Usage: node money/practice.mjs <new-output-directory> | --check\n');
        process.exitCode = 1;
        return;
    }

    const fixtures = [];
    const manifest = [];
    for (const layout of layouts) {
        const ledger = createLedger(layout.id);
        const [total] = summaries(ledger);
        assert.deepEqual(total.monthly.map(month => month.count), scenarios.get(layout.id).monthly);
        const fixture = createFixture(layout, ledger, total);
        try {
            await verify(fixture, total);
        } catch (cause) {
            throw new Error('Practice fixture verification failed for ' + fixture.name, { cause });
        }
        const { id, bank, name } = fixture;
        fixtures.push(fixture);
        manifest.push({ id, bank, file: name, count: total.count, incoming: total.incoming, outgoing: total.outgoing });
    }

    if (destination !== '--check') {
        await mkdir(destination);
        await Promise.all(fixtures.map(({ name, bytes }) => writeFile(join(destination, name), bytes, { flag: 'wx' })));
        await writeFile(join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    }
    const counts = manifest.map(entry => entry.count);
    process.stdout.write('Verified ' + fixtures.length + ' distinct fictional PDFs with '
        + Math.min(...counts) + ' to ' + Math.max(...counts) + ' transactions each across 12 months.\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await main(process.argv.slice(2));
}
