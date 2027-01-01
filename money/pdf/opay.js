import { fullText, mainAccount, moneyAfter, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2} [A-Z][a-z]{2,3} \d{4}`;
const CELL = String.raw `[\d,]+\.\d{2}`;
const NAME = String.raw `Transfer (?:to|from) (?:[^|\d]{2,60}\||(?:[A-Z][A-Z'.-]*(?![A-Za-z'.-]) ?)+)`;
const ROW = new RegExp(String.raw `(?:(?<before>${NAME})(?:(?!${DATE}).){0,300}?)?` +
    String.raw `(?<date>${DATE} \d{2}:\d{2}:\d{2}) ${DATE} (?<description>.*?) ?` +
    `(?<debit>${CELL}|--) ?(?<credit>${CELL}|--) ?(?<balance>${CELL})`, 'g');
export const parseOPayStatement = (doc) => {
    const text = mainAccount(fullText(doc));
    const period = text.match(new RegExp(`Period:? (${DATE})(?: ?[-–])? (${DATE})`, 'i'));
    return {
        bank: 'OPay',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance: moneyAfter(text, 'Opening Balance'),
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debit'),
        totalCredits: moneyAfter(text, 'Total Credit'),
        transactions: readRows([text], ROW, { order: doc.dateOrder })
    };
};
