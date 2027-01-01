import { MONEY, fullText, mainAccount, moneyAfter, parseDate, parseMoney, readRows } from './helpers.js';
const ROW = new RegExp(String.raw `(?<date>\d{2}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) ` +
    `(?<amount>${MONEY}) (?<description>.*?) ?(?<balance>${MONEY})`, 'g');
export const parseKudaStatement = (doc) => {
    const text = mainAccount(fullText(doc));
    const period = text.match(/(\d{2}\/\d{2}\/\d{4}) ?- ?(\d{2}\/\d{2}\/\d{4})/);
    const [totalCredits = null, totalDebits = null, openingBalance = null, closingBalance = null] = readFigures(text, ['Money in', 'Money out', 'Opening balance', 'Closing balance']) ?? [
        ...readPair(text, 'Money in', 'Money out'),
        ...readPair(text, 'Opening balance', 'Closing balance')
    ];
    return {
        bank: 'Kuda',
        period: { start: parseDate(period?.[1]), end: parseDate(period?.[2]) },
        openingBalance,
        hasUnreadEnd: openingBalance === null,
        closingBalance,
        totalDebits,
        totalCredits,
        transactions: readRows([text], ROW, { order: doc.dateOrder, openingBalance })
    };
};
const readFigures = (text, labels) => text
    .match(new RegExp([...labels, ...labels.map(() => `(${MONEY})`)].join(' '), 'i'))
    ?.slice(1)
    .map(parseMoney);
const readPair = (text, first, second) => readFigures(text, [first, second]) ?? [moneyAfter(text, first), moneyAfter(text, second)];
