import { parseAccessStatement } from './access.js';
import { parseEcobankStatement } from './ecobank.js';
import { parseFCMBStatement } from './fcmb.js';
import { parseFirstBankStatement } from './firstbank.js';
import { parseGenericStatement } from './generic.js';
import { parseGroupedStatement, summaryBalance, zenithOpeningAnchor } from './grouped.js';
import { parseGTBankStatement } from './gtbanks.js';
import { fullText, parseMoney } from './helpers.js';
import { parseKudaStatement } from './kuda.js';
import { textOf, toLines } from './layout.js';
import { parseMoniepointStatement } from './moniepoint.js';
import { parseOPayStatement } from './opay.js';
import { parsePalmPayStatement } from './palmpay.js';
import { parseSterlingStatement } from './sterling.js';
import { parseUBAStatement } from './uba.js';
import { parseWemaStatement } from './wema.js';
import { parseZenithStatement } from './zenith.js';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PAGES = 100;
const MAX_CHARACTERS = 750_000;
const MAX_ITEMS = 200_000;

const readers = {
    access: ['Access Bank', /\baccess bank\b/i, parseAccessStatement],
    ecobank: ['Ecobank', /\beco ?bank\b/i, parseEcobankStatement],
    fcmb: ['FCMB', /\b(?:fcmb|first city monument bank)\b/i, parseFCMBStatement],
    fidelity: ['Fidelity Bank', /\bfidelity bank\b/i],
    firstbank: ['FirstBank', /\bfirst ?bank(?: of nigeria)?\b/i, parseFirstBankStatement],
    gtbank: ['GTBank', /\b(?:gt ?bank|guaranty trust bank)\b/i, parseGTBankStatement],
    keystone: ['Keystone Bank', /\bkeystone bank\b/i],
    kuda: ['Kuda', /\bkuda(?: bank| microfinance bank)?\b/i, parseKudaStatement],
    moniepoint: ['Moniepoint', /\bmonie ?point\b/i, parseMoniepointStatement],
    opay: ['OPay', /\bo ?pay\b/i, parseOPayStatement],
    palmpay: ['PalmPay', /\bpalm ?pay\b/i, parsePalmPayStatement],
    polaris: ['Polaris Bank', /\bpolaris bank\b/i],
    stanbic_ibtc: ['Stanbic IBTC', /\bstanbic ibtc\b/i],
    sterling: ['Sterling Bank', /\bsterling (?:bank|financial)\b/i, parseSterlingStatement],
    uba: ['UBA', /\b(?:uba|united bank for africa)\b/i, parseUBAStatement],
    union: ['Union Bank', /\bunion bank\b/i],
    wema: ['Wema Bank (ALAT)', /\b(?:wema bank|alat by wema)\b/i, parseWemaStatement],
    zenith: ['Zenith Bank', /\bzenith bank\b/i, parseZenithStatement],
};

export const banks = [...Object.entries(readers).map(([id, [label]]) => [id, label]), ['unknown', 'Another bank']];

const foreignCurrency = String.raw`(?:usd|gbp|eur|cad|cny|zar|xof|xaf|dollars?|pounds?|euros?|yuan|rand|cfa)\b|(?:us)?[$£€]`;
const nonNairaAccount = new RegExp(
    String.raw`(?<!foreign )\bcurrency[^\w$£€₦]+(?:(?!ngn|naira|nigeria|conver|exch|swap|fee|charge|chg|mark|purchase)\w+[^\w$£€₦]+){0,3}(?:${foreignCurrency})` +
    String.raw`|\b(?:debits?|credits?|amount|balance|withdrawals?|deposits?) ?\((?:${foreignCurrency})\)`,
    'i',
);

function readerError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function joinPieces(items) {
    const printed = items.map(({ str }) => str.trim()).filter(Boolean);
    const isSpelledOut = printed.filter((word) => word.length === 1).length > printed.length * 0.8;
    return items.map(({ str, hasEOL }) => isSpelledOut && !hasEOL ? str : `${str} `).join('');
}

async function extractStatement(file, password, onProgress) {
    let task;
    try {
        const pdfjs = await import('../vendor/pdf.min.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
        task = pdfjs.getDocument({
            data: await file.arrayBuffer(),
            password,
            isEvalSupported: false,
            enableXfa: false,
            stopAtErrors: true,
            verbosity: 0,
        });
        const pdf = await task.promise;
        if (pdf.numPages > MAX_PAGES) {
            throw readerError(`Use a statement with ${MAX_PAGES} pages or fewer.`, 'PDF_LIMIT');
        }
        const pages = [];
        let characters = 0;
        let textItems = 0;
        for (let number = 1; number <= pdf.numPages; number += 1) {
            const page = await pdf.getPage(number);
            const viewport = page.getViewport({ scale: 1 });
            const content = await page.getTextContent();
            const items = content.items.filter((item) => 'str' in item);
            characters += items.reduce((sum, item) => sum + item.str.length, 0);
            textItems += items.length;
            if (characters > MAX_CHARACTERS || textItems > MAX_ITEMS) {
                throw readerError('This statement has too much text to read safely. Try a shorter date range.', 'PDF_LIMIT');
            }
            pages.push({
                text: joinPieces(items),
                items: items.map(({ str, transform, width, height }) => {
                    const [x, y] = viewport.convertToViewportPoint(transform[4], transform[5]);
                    return { text: str, x, y, width, height };
                }),
            });
            page.cleanup();
            onProgress(number / pdf.numPages * 0.9);
        }
        if (characters < 80) {
            throw readerError('This PDF has no readable text. Use a downloadable statement PDF or a spreadsheet export.', 'PDF_SCAN');
        }
        return { pages };
    } catch (error) {
        if (error?.name === 'PasswordException') {
            throw readerError(error.code === 2 ? 'That password could not open the PDF. Check it and try again.' : 'Enter the password that opens this PDF.', 'PASSWORD');
        }
        if (error?.code === 'PDF_LIMIT' || error?.code === 'PDF_SCAN') throw error;
        throw readerError('This PDF could not be read. Download a fresh statement from your bank and try again.', 'PDF_READ');
    } finally {
        if (task) await task.destroy().catch(() => {});
    }
}

function cents(amount) {
    if (!Number.isFinite(amount)) return null;
    const cent = Math.round(amount * 100);
    return Number.isSafeInteger(cent) ? cent : null;
}

function postedDate(date) {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, '0')).join('-');
}

function checkBalanceChain(transactions, opening, closing) {
    if (opening === null || closing === null || transactions.some(({ balance }) => balance === null)) return false;
    const followsBalances = (list) => {
        let balance = opening;
        for (const row of list) {
            const movement = row.type === 'credit' ? row.amount : -row.amount;
            balance += movement;
            if (balance !== row.balance) return false;
        }
        return balance === closing;
    };
    return followsBalances(transactions) || followsBalances([...transactions].reverse());
}

function verifiedCandidate(statement) {
    if (!statement?.transactions.length || statement.hasUnreadEnd) return null;
    const transactions = statement.transactions.map(({ date, type, amount, balance }) => ({
        date: postedDate(date), type, amount: cents(amount), balance: cents(balance),
    }));
    if (transactions.some(({ date, type, amount }) => !date || !amount || (type !== 'credit' && type !== 'debit'))) return null;
    const totals = { debit: 0, credit: 0 };
    for (const row of transactions) {
        totals[row.type] += row.amount;
        if (!Number.isSafeInteger(totals[row.type])) return null;
    }
    const opening = cents(statement.openingBalance);
    const closing = cents(statement.closingBalance);
    if (opening !== null && closing !== null) {
        const expectedClosing = BigInt(opening) + BigInt(totals.credit) - BigInt(totals.debit);
        if (expectedClosing !== BigInt(closing)) return null;
    }
    const printedDebit = cents(statement.totalDebits);
    const printedCredit = cents(statement.totalCredits);
    if ((printedDebit !== null && printedDebit !== totals.debit) || (printedCredit !== null && printedCredit !== totals.credit)) return null;
    const totalsMatch = printedDebit !== null && printedCredit !== null;
    const balancesMatch = checkBalanceChain(transactions, opening, closing);
    const hasFullBalances = opening !== null && closing !== null && transactions.every(({ balance }) => balance !== null);
    if (hasFullBalances && !balancesMatch) return null;
    if (!totalsMatch && !balancesMatch) return null;
    const rows = transactions.map(({ date, type, amount }) => {
        const isCredit = (type === 'credit') === (amount > 0);
        return { date, debit: isCredit ? 0 : Math.abs(amount), credit: isCredit ? Math.abs(amount) : 0 };
    }).sort((a, b) => a.date.localeCompare(b.date) || a.debit - b.debit || a.credit - b.credit);
    const basis = totalsMatch ? 'Printed totals matched' : 'Running balances matched';
    const verification = transactions.some(({ amount }) => amount < 0)
        ? `${basis} (reversals shown by cash direction)`
        : basis;
    return { rows, verification };
}

function detectBank(lines) {
    for (const line of lines.slice(0, 16)) {
        const hasRowHeadings = /\b(?:date|narration|description)\b/i.test(line) && /\b(?:amount|debits?|credits?)\b/i.test(line);
        const startsWithDate = /^(?:\d{1,2}[/.-]|\d{4}-\d{2}-)/.test(line);
        if (hasRowHeadings || startsWithDate) break;
        const matches = Object.entries(readers).filter(([, [, name]]) => name.test(line));
        if (matches.length === 1) return matches[0][0];
    }
    return 'unknown';
}

const accountCurrency = /^\s*(?:(?:account|statement|wallet)\s+)?currency(?:\s+(?:code|type)|\s*\(iso(?:\s+4217)?\))?\s*[:=]?\s*\(?([a-z]{3})\b/i;
const dateFormat = /\bdate\s+(?:format|notation)\s*(?:is\s+)?[:=]?\s*([dmy]{1,4})\s*[./-]\s*([dmy]{1,4})\s*[./-]\s*([dmy]{1,4})\b/i;
const debitGrandLabel = 'debits?|withdrawals?|money out|outflows?|dr';
const creditGrandLabel = 'credits?|deposits?|money in|inflows?|cr';
const grandAmount = String.raw`[-+−(]?\s*(?:₦|NGN)?\s*[-+−]?\d[\d,]*\.\d{2}(?:\s?[CD]R|\))?`;

function headingLines(lines) {
    const table = lines.findIndex(line => /\b(?:date|narration|description)\b/i.test(line) && /\b(?:debits?|credits?|amount)\b/i.test(line));
    return lines.slice(0, table < 0 ? 24 : Math.min(table, 24));
}

function declaredDateOrder(lines) {
    const declarations = new Set(lines.flatMap(line => {
        const match = line.match(dateFormat);
        if (!match) return [];
        const order = match.slice(1).map(part => part[0].toLowerCase()).join('');
        return ['dmy', 'mdy', 'ymd'].includes(order) ? [order] : [];
    }));
    if (declarations.size > 1) {
        throw readerError('This statement gives conflicting date formats. Try a spreadsheet export from your bank.', 'PDF_AMBIGUOUS');
    }
    return declarations.values().next().value;
}

function grandTotal(lines, label) {
    const pattern = new RegExp(String.raw`(?:^|\s)grand totals?\s+(?:${label})\s*[:=]?\s*(${grandAmount})(?![\d.])`, 'i');
    const amounts = new Set(lines.flatMap(line => {
        if (!/^grand totals?\b/i.test(line)) return [];
        const match = line.match(pattern);
        return match ? [parseMoney(match[1])] : [];
    }));
    if (amounts.size > 1) {
        throw readerError('This statement shows conflicting grand totals. Try a fresh statement for one account.', 'PDF_AMBIGUOUS');
    }
    return amounts.values().next().value;
}

function parseStatement(document, requestedBank) {
    const linesByPage = document.pages.map(page => toLines(page).map(textOf));
    const firstPage = linesByPage[0];
    const heading = linesByPage.flatMap(headingLines);
    const text = fullText(document);
    const foreignCode = heading.some(line => {
        const code = line.match(accountCurrency)?.[1]?.toUpperCase();
        return code && code !== 'NGN';
    });
    if (foreignCode || nonNairaAccount.test(text) || firstPage.some(line => nonNairaAccount.test(line))) {
        throw readerError('Use a naira account statement for this recap.', 'PDF_CURRENCY');
    }
    const input = { ...document, dateOrder: declaredDateOrder(heading) };
    const allLines = linesByPage.flat();
    const totalDebits = grandTotal(allLines, debitGrandLabel);
    const totalCredits = grandTotal(allLines, creditGrandLabel);
    const key = requestedBank === 'auto' ? detectBank(firstPage) : requestedBank;
    const bank = Object.hasOwn(readers, key) ? readers[key] : null;
    const [label, , namedParser] = bank ?? ['Bank statement'];
    const summary = toLines(document.pages[0]).slice(0, 16);
    let ambiguous;
    let grandMismatch = false;
    const parse = (parser) => {
        try {
            const statement = parser(input);
            if (!statement) return null;
            const openingBalance = statement.openingBalance ?? summaryBalance(summary, 'opening');
            const closingBalance = statement.closingBalance ?? summaryBalance(summary, 'closing');
            let normalized = { ...statement, openingBalance, closingBalance };
            if (key === 'zenith' && parser === parseGenericStatement && openingBalance === null && closingBalance === null) {
                const anchor = zenithOpeningAnchor(document, statement);
                if (anchor) normalized = { ...normalized, ...anchor };
            }
            const hasGrand = totalDebits !== undefined || totalCredits !== undefined;
            if (!hasGrand) return verifiedCandidate(normalized);
            const result = verifiedCandidate({
                ...normalized,
                totalDebits: totalDebits ?? normalized.totalDebits,
                totalCredits: totalCredits ?? normalized.totalCredits,
            });
            if (!result && verifiedCandidate(normalized)) grandMismatch = true;
            return result;
        } catch (error) {
            if (error?.code === 'PDF_AMBIGUOUS') ambiguous = error;
            return null;
        }
    };
    const collect = (...parsers) => parsers.filter(Boolean).flatMap((parser) => parse(parser) ?? []);
    let candidates = collect(namedParser, parseGenericStatement, parseGroupedStatement);
    if (!candidates.length && !ambiguous && requestedBank === 'auto' && !bank && text.length < 100_000) {
        candidates = collect(...Object.values(readers).map(([, , parser]) => parser));
    }
    if (!candidates.length) {
        if (grandMismatch) throw readerError('The transactions do not match the grand totals printed on this statement.', 'PDF_UNVERIFIED');
        if (ambiguous) throw ambiguous;
        throw readerError('The transactions could not be checked against this statement. Try selecting your bank, downloading the full statement, or using a spreadsheet export.', 'PDF_UNVERIFIED');
    }
    const [accepted] = candidates;
    const signature = JSON.stringify(accepted.rows);
    if (candidates.some(({ rows }) => JSON.stringify(rows) !== signature)) {
        throw readerError('This statement has more than one possible reading. Try a spreadsheet export from your bank.', 'PDF_AMBIGUOUS');
    }
    return { ...accepted, bank: label };
}

/** The progress callback receives a fraction from 0 to 1. */
export async function readPdf(file, password = '', onProgress = () => {}, bank = 'auto') {
    if (!file?.size || file.size > MAX_BYTES) {
        throw readerError('Choose a PDF statement of 15 MB or less.', 'PDF_LIMIT');
    }
    onProgress(0);
    const document = await extractStatement(file, password, onProgress);
    const result = parseStatement(document, bank);
    onProgress(1);
    return result;
}
