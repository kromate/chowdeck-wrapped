import { AFTER_ROW, descriptionWith, fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-[A-Z]{3}- ?\d{4}`;
const CELL = String.raw `-?[\d,]+\.\d{2}`;
const ROW = new RegExp(String.raw `${AFTER_ROW}(?<date>${DATE}) (?:[A-Z$]{0,3}\d+ )?${descriptionWith(DATE)} ` +
    `(?<amount>${CELL}) (?<balance>${CELL})`, 'gi');
export const parseWemaStatement = (doc) => {
    const text = fullText(doc);
    const openingBalance = moneyAfter(text, 'Opening Balance');
    return {
        bank: 'Wema Bank (ALAT)',
        period: {
            start: parseDate(text.match(new RegExp(`Start Date (${DATE})`, 'i'))?.[1]),
            end: parseDate(text.match(new RegExp(`End Date (${DATE})`, 'i'))?.[1])
        },
        openingBalance,
        hasUnreadEnd: openingBalance === null,
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debit'),
        totalCredits: moneyAfter(text, 'Total Credit'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder, openingBalance })
    };
};
