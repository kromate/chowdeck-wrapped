import { parseDate, parseMoney } from './helpers.js';
import { textOf, toLines } from './layout.js';

const decimal = /^[-−+(]?(?:₦|NGN)?[-−+]?\d[\d,]*\.\d{2}\)?(?:CR|DR)?$/i;
const fullDate = /^\d{1,2}\s+[a-z]{3,9}\s+\d{4}$/i;
const header = /^(?:narration|description|details|particulars) debit credit balance$/i;

export function summaryBalance(lines, label) {
    const pattern = new RegExp(`^${label} (?:balance|bal)[ :]+(?:\\(?(?:NGN|NGN₦|₦|NAIRA)\\)?[ :]*|₦\\s*)?([-−+(]?\\d[\\d,]*\\.\\d{2}\\)?(?:\\s?[CD]R)?)\\s*$`, 'i');
    const amounts = [...new Set(lines.flatMap((line) => {
        const match = textOf(line).match(pattern);
        return match ? [parseMoney(match[1])] : [];
    }))];
    return amounts.length === 1 ? amounts[0] : null;
}

export function parseGroupedStatement(document) {
    const pages = document.pages.map(toLines);
    const firstHeader = pages[0].findIndex((line) => header.test(textOf(line)));
    if (firstHeader < 0) return null;
    const summary = pages[0].slice(0, firstHeader);
    const openingBalance = summaryBalance(summary, 'opening');
    const closingBalance = summaryBalance(summary, 'closing');
    if (openingBalance === null || closingBalance === null) return null;

    const transactions = [];
    let date;
    for (const lines of pages) {
        const table = lines.findIndex((line) => header.test(textOf(line)));
        if (table < 0) return null;
        const [description, ...moneyHeaders] = lines[table];
        const edges = moneyHeaders.map(({ right }) => right);
        for (const line of lines.slice(table + 1)) {
            const text = textOf(line);
            if (fullDate.test(text) && Math.abs(line[0].left - description.left) < 12) {
                date = parseDate(text);
                if (!date) return null;
                continue;
            }
            const cells = [null, null, null];
            for (const word of line) {
                if (!decimal.test(word.text)) continue;
                const distances = edges.map((edge) => Math.abs(edge - word.right));
                const best = Math.min(...distances);
                if (best > 16) continue;
                const column = distances.indexOf(best);
                if (cells[column] !== null) return null;
                cells[column] = parseMoney(word.text);
            }
            if (cells.every((cell) => cell === null)) continue;
            const [debit, credit, balance] = cells;
            if (!date || balance === null || Boolean(debit) === Boolean(credit)) return null;
            transactions.push({ date, type: credit ? 'credit' : 'debit', amount: credit || debit, balance });
        }
    }
    return { openingBalance, closingBalance, transactions };
}

export function zenithOpeningAnchor(document, statement) {
    const pages = document.pages.map(toLines);
    const dated = /^\d{2}\/\d{2}\/\d{4}\b/;
    const tableHeading = /^date (?:description|narration) debit credit value date balance$/i;
    const pageNumber = /\bpage\s+(\d+)\s*(?:of|\/)\s*(\d+)\b/i;
    if (!pages.every((lines, page) => lines.slice(-7).some((line) => {
        const number = textOf(line).match(pageNumber);
        return number && Number(number[1]) === page + 1 && Number(number[2]) === pages.length;
    }))) return null;
    const table = pages[0].findIndex((line) => tableHeading.test(textOf(line)));
    const anchor = pages[0][table + 1];
    if (table < 0 || !anchor || dated.test(textOf(anchor))) return null;
    const opening = anchor.filter(({ text }) => decimal.test(text)).map(({ text }) => parseMoney(text));
    const datedRows = pages.flatMap((lines) => lines.filter((line) => dated.test(textOf(line))));
    if (opening.length !== 3 || opening[0] !== 0 || opening[1] !== 0 || datedRows.length !== statement.transactions.length) return null;
    return { openingBalance: opening[2], closingBalance: statement.transactions.at(-1)?.balance ?? null };
}
