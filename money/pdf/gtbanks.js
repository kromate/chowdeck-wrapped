import { fullText, moneyAfter, pageTexts, parseDate, readRows } from './helpers.js';
const DATE = String.raw `\d{2}-?[A-Z][a-z]{2}(?:-| )?\d{4}`;
const NOT_DATE = `(?:(?!${DATE}).)*?`;
const CELL = String.raw `-?[\d,]*\.\d{2}`;
const ROW = new RegExp(`(?<date>${DATE}) (?:${NOT_DATE} )?${DATE} (?:${NOT_DATE} )?(?<amount>${CELL}) (?<balance>${CELL})` +
    `(?<description>${NOT_DATE})(?= ${DATE}| This is a computer| Page|$)`, 'g');
export const parseGTBankStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(/Period ?:? ?(\S+(?: \d{1,2}, \d{4})?) ?(?:(?:to|-|–) ?)?(\S+(?: \d{1,2}, \d{4})?)/i);
    const openingBalance = moneyAfter(text, 'Opening Balance');
    return {
        bank: 'GTBank',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance,
        hasUnreadEnd: openingBalance === null,
        closingBalance: moneyAfter(text, 'Closing Balance'),
        totalDebits: moneyAfter(text, 'Total Debit'),
        totalCredits: moneyAfter(text, 'Total Credit'),
        transactions: readRows(pageTexts(doc), ROW, { order: doc.dateOrder, openingBalance })
    };
};
