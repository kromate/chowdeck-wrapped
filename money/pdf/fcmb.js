import { AFTER_ROW, descriptionWith, fullText, moneyAfter, pageTexts, parseDate, parseMoney, readRows } from './helpers.js';
const DATE = String.raw `\d{2}[- ]?[A-Z]{3}[- ]{0,2}\d{4}`;
const CELL = String.raw `[\d,]+\.\d{2}`;
const ROW = new RegExp(String.raw `${AFTER_ROW}(?<date>${DATE}) (?:${DATE} )?(?:(?=\S*\d)\S+ ){0,3}${descriptionWith(DATE)} ?` +
    `(?:${DATE} )?(?<amount>${CELL}) (?<balance>${CELL} ?[CD]r)`, 'gi');
export const parseFCMBStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(new RegExp(`Period of:? (${DATE}) To (${DATE})`, 'i'));
    const openingBalance = parseMoney(text.match(new RegExp(`Opening Balance:?(?:(?!${DATE}).)*?(${CELL} ?[CD]r)`, 'i'))?.[1]);
    return {
        bank: 'FCMB',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance,
        hasUnreadEnd: openingBalance === null,
        closingBalance: null,
        totalDebits: moneyAfter(text, 'Total Debit:'),
        totalCredits: moneyAfter(text, 'Total Credit:'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder, openingBalance })
    };
};
