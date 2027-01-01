import { fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-[A-Z]{3}-\d{2}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(`(?<date>${DATE}) ${DATE} (?<description>(?:(?!${DATE} ${DATE}).)*?) ` +
    `(?<debit>${CELL}|-) (?<credit>${CELL}|-) (?<balance>${CELL})(?= |$)`, 'g');
export const parseAccessStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(/Statement Period: (.+?\d{4}) ?- ?(.+?\d{4})/i);
    return {
        bank: 'Access Bank',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance: moneyAfter(text, 'Opening Balance:'),
        closingBalance: moneyAfter(text, 'Closing Balance:'),
        totalDebits: moneyAfter(text, 'Total Withdrawals:'),
        totalCredits: moneyAfter(text, 'Total Deposits:'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder })
    };
};
