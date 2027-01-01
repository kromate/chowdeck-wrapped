import { fullText, moneyAfter, parseDate, readRows } from './helpers.js';
const TIME = String.raw `\d{4}-\d{2}-\d{2}T\d{2}: ?\d{2}:\d{2}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(String.raw `(?<date>${TIME}) (?<description>(?:(?!${TIME}).)*?)(?: [A-Z_]+\|(?:(?!${TIME}).)*?(?<returned>_ ?R ?V ?S ?L)?)? ` +
    `(?<debit>${CELL}) (?<credit>${CELL}) (?<balance>${CELL})`, 'g');
export const parseMoniepointStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(/(\d{2}\/\d{2}\/\d{4}) ?- ?(\d{2}\/\d{2}\/\d{4})/);
    return {
        bank: 'Moniepoint',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance: moneyAfter(text, 'Opening Balance'),
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debits?'),
        totalCredits: moneyAfter(text, 'Total Credits?'),
        transactions: readRows([text], ROW, { order: doc.dateOrder })
    };
};
