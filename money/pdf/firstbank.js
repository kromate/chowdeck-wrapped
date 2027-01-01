import { AFTER_ROW, fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-[A-Z]{3}-\d{4}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(String.raw `${AFTER_ROW}(?<date>${DATE}) (?:[SM]\d+ )?(?<description>.*?) ` +
    `${DATE} (?<debit>${CELL}) (?<credit>${CELL}) (?<balance>${CELL})`, 'gi');
export const parseFirstBankStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(new RegExp(`period(?: of)?: (${DATE}) To (${DATE})`, 'i'));
    return {
        bank: 'First Bank',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance: moneyAfter(text, 'Opening Balance'),
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debits?'),
        totalCredits: moneyAfter(text, 'Total Credits?'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder })
    };
};
