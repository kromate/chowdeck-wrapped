import { fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-[A-Z]{3}-\d{4}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(`(?<date>${DATE}) ${DATE} (?<description>(?:(?!${DATE} ${DATE}).)*?) (?<amount>${CELL}) (?<balance>${CELL})`, 'gi');
export const parseUBAStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(new RegExp(`^(?:(?!${DATE} ${DATE}).)*?(${DATE}) ?(?:-|to) ?(${DATE})`, 'i'));
    const openingBalance = moneyAfter(text, 'Opening Balance:');
    return {
        bank: 'UBA',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance,
        hasUnreadEnd: openingBalance === null,
        closingBalance: moneyAfter(text, 'Closing Balance:'),
        totalDebits: moneyAfter(text, 'Total Debit:') ?? moneyAfter(text, 'Debits:'),
        totalCredits: moneyAfter(text, 'Total Credit:') ?? moneyAfter(text, 'Credits:'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder, openingBalance })
    };
};
