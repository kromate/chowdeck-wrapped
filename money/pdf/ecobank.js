import { AFTER_ROW, fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-[A-Z]{3}- ?\d{4}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(`${AFTER_ROW}(?<date>${DATE}) (?<description>.*?) ${DATE} (?<debit>${CELL}) (?<credit>${CELL}) (?<balance>${CELL})`, 'gi');
export const parseEcobankStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(new RegExp(`Period:? (${DATE}) To (${DATE})`, 'i'));
    return {
        bank: 'Ecobank',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance: moneyAfter(text, 'Opening Balance'),
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debit'),
        totalCredits: moneyAfter(text, 'Total Credit'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder })
    };
};
