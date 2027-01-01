import { fullText, moneyAfter, parseDate, readRows } from './helpers.js';
const TIME = String.raw `\d{2}/\d{2}/\d{4} \d{2}:\d{2}:\d{2} [AP]M`;
const ROW = new RegExp(String.raw `(?<date>${TIME}) (?<description>(?:(?!${TIME}).)*?) ` +
    String.raw `(?<amount>[-+] ?[\d,]+(?:\.\d{1,2})?) (?=\w*\d)\w{8,}`, 'gi');
export const parsePalmPayStatement = (doc) => {
    const text = fullText(doc);
    const period = text.match(/Period:? (\d{2}\/\d{2}\/\d{4}) ?[-–] ?(\d{2}\/\d{2}\/\d{4})/i);
    return {
        bank: 'PalmPay',
        period: { start: parseDate(period?.[1], 'mdy'), end: parseDate(period?.[2], 'mdy') },
        openingBalance: null,
        closingBalance: null,
        totalDebits: moneyAfter(text, 'Total Money Out'),
        totalCredits: moneyAfter(text, 'Total Money In'),
        transactions: readRows([text], ROW, { order: doc.dateOrder ?? 'mdy' })
    };
};
