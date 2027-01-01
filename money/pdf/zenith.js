import { AFTER_ROW, fullText, pageTexts, parseDate, parseMoney, readRows } from './helpers.js';
const DATE = String.raw `\d{2}/\d{2}/\d{4}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(`${AFTER_ROW}(?<date>${DATE}) (?<description>.*?) (?<debit>${CELL}) (?<credit>${CELL}) ${DATE} (?<balance>${CELL})`, 'gi');
export const parseZenithStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(new RegExp(`Period: (${DATE}) TO (${DATE})`, 'i'));
    const totals = text.match(new RegExp(`\\bTOTALS:? (${CELL}) (${CELL})`, 'i'));
    const openingBalance = parseMoney(text.match(new RegExp(`Opening Balance ${CELL} ${CELL} (${CELL})`, 'i'))?.[1]);
    return {
        bank: 'Zenith Bank',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance,
        closingBalance: null,
        totalDebits: totals && Math.abs(parseMoney(totals[1]) ?? 0),
        totalCredits: totals && (parseMoney(totals[2]) ?? 0) - (openingBalance ?? 0),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder })
    };
};
