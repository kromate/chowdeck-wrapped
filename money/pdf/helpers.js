const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const MONEY = String.raw `(?:[-−+] ?)?(?:(?:₦|NGN|N|#) ?)?[-−+]?\d[\d,]*\.\d{2}(?!\d)`;
export const AFTER_ROW = String.raw `(?<=^|(?:\.\d{2}(?: ?[CD]R)?|balance\S*) )`;
export const descriptionWith = (date) => String.raw `(?<description>(?:(?!(?<=\.\d{2}(?: ?[CD]R)? )${date}).)*?)`;
export const flatten = (text) => text.replace(/\s+/g, ' ').trim();
export const fullText = (doc) => pageTexts(doc).join(' ');
export const pageTexts = (doc) => doc.pages.map((page) => flatten(page.text));
export const mainAccount = (text) => text.split(/(?=opening balance)/i).slice(0, 2).join('');
export const parseMoney = (raw) => {
    if (!raw)
        return null;
    const digits = raw.replace(/[^\d.]/g, '');
    if (!/^\d*(\.\d+)?$/.test(digits) || digits === '')
        return null;
    const isNegative = /[-−]|dr$/i.test(raw) || /^\s*\(.*\)\s*$/.test(raw);
    return isNegative ? -parseFloat(digits) : parseFloat(digits);
};
export const moneyAfter = (text, label) => parseMoney(text.match(new RegExp(`${label}\\s*(?:\\(\\d+\\)\\s*)?:?\\s*(${MONEY}|\\.\\d{2}(?!\\d))`, 'i'))?.[1]);
const OTHER_ZONE = /^(?:z\b|[+-](?!01:?00\b)\d{2}:\d{2}\b|\s*(?:utc|gmt)\b(?!\s*\+\s*0?1\b))/i;
export const parseDate = (raw, order = 'dmy') => parseDateTime(raw, order)?.date ?? null;
export const parseDateTime = (raw, order = 'dmy') => {
    if (!raw)
        return null;
    const text = flatten(raw).replace(/([-/])\s+(?=\w)/g, '$1');
    let day, month, year;
    const read = (pattern) => text.match(pattern);
    let match;
    if ((match = read(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/))) {
        ;
        [year, month, day] = [+match[1], +match[2], +match[3]];
    }
    else if ((match = read(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) {
        if (order === 'ymd') return null;
        ;
        [day, month] = order === 'dmy' ? [+match[1], +match[2]] : [+match[2], +match[1]];
        year = +match[3];
    }
    else if ((match = read(/^(\d{1,2})(?:st|nd|rd|th)?[-/.,\s]*([a-z]{3,9})[-/.,\s]*(\d{4}|\d{2})(?!\d)/i))) {
        ;
        [day, month, year] = [+match[1], monthNumber(match[2]), +match[3]];
    }
    else if ((match = read(/^(?:[a-z]{3,9},\s*)?([a-z]{3,9})[-/.\s]*(\d{1,2})(?:st|nd|rd|th)?[-/.,\s]+(\d{4})(?!\d)/i))) {
        ;
        [month, day, year] = [monthNumber(match[1]), +match[2], +match[3]];
    }
    else {
        return null;
    }
    if (year < 100)
        year += 2000;
    const rest = text.slice(match[0].length);
    const time = rest.match(/^[T,\s]*(\d{1,2}):\s*(\d{2})(?::\s*(\d{2}))?(?:\.\d+)?\s*([ap]m)?/i);
    let hours = time ? +time[1] : 0;
    if (time?.[4])
        hours = (hours % 12) + (/p/i.test(time[4]) ? 12 : 0);
    const noon = new Date(year, month - 1, day, 12);
    const isReal = noon.getMonth() === month - 1 && noon.getDate() === day && year > 1990 && hours < 24;
    if (!isReal)
        return null;
    const [minutes, seconds] = [+(time?.[2] ?? 0), +(time?.[3] ?? 0)];
    const isTime = time && minutes < 60 && seconds < 60;
    const printed = isTime ? new Date(year, month - 1, day, hours, minutes, seconds) : new Date(year, month - 1, day);
    const date = printed.getDate() === day ? printed : new Date(+new Date(year, month - 1, day + 1) - 1000);
    const isKnown = isTime && !OTHER_ZONE.test(rest.slice(time[0].length));
    return { date, clock: isKnown ? hours * 3600 + minutes * 60 + seconds : undefined };
};
const monthNumber = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
export const holdsRows = ({ start, end }, rows) => {
    if (!start || !end)
        return false;
    const after = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
    return rows.filter(({ date }) => date >= start && date < after).length >= rows.length * 0.9;
};
export const fromColumns = (debit, credit) => {
    if (credit && debit)
        return null;
    if (credit)
        return { type: 'credit', amount: credit };
    if (debit)
        return { type: 'debit', amount: debit };
    return null;
};
const fromAmount = (raw, before, after) => {
    const amount = parseMoney(raw);
    if (!amount)
        return null;
    const isCredit = /[-−+]/.test(raw) ? amount > 0 : (after ?? 0) > (before ?? 0);
    return { type: isCredit ? 'credit' : 'debit', amount: Math.abs(amount) };
};
export const readRows = (pages, row, { order, openingBalance = null } = {}) => {
    let balance = openingBalance;
    const rows = pages.map((page) => Array.from(page.matchAll(row)).flatMap(({ groups = {} }) => {
        const before = balance;
        const after = parseMoney(groups.balance);
        balance = after ?? balance;
        const when = parseDateTime(groups.date, order);
        const movement = groups.amount
            ? fromAmount(groups.amount, before, after)
            : fromColumns(parseMoney(groups.debit), parseMoney(groups.credit));
        const description = [groups.returned && 'Reversal', groups.before, groups.description]
            .filter(Boolean)
            .join(' ')
            .trim();
        if (!when || !movement || isBalanceRow(description))
            return [];
        return [{ ...when, description, ...movement, balance: after ?? undefined }];
    }));
    return withoutColumnSigns(joinPages(rows, (a, b) => a.balance !== undefined && a.balance === b.balance &&
        a.amount === b.amount && a.date.getTime() === b.date.getTime()));
};
export const withoutColumnSigns = (rows) => {
    const debits = rows.filter((row) => row.type === 'debit');
    if (debits.filter((row) => row.amount < 0).length <= debits.length / 2)
        return rows;
    return rows.map((row) => (row.type === 'debit' ? { ...row, amount: -row.amount } : row));
};
export const joinPages = (pages, isSame) => pages.reduce((joined, rows) => {
    let repeated = Math.min(joined.length, rows.length);
    while (repeated > 0) {
        const end = joined.slice(-repeated);
        if (end.every((row, i) => isSame(row, rows[i])))
            break;
        repeated--;
    }
    return [...joined, ...rows.slice(repeated)];
}, []);
export const isBalanceRow = (description) => isOpeningRow(description) ||
    /^\W*(statement )?closing balance\b|^\W*(balance )?(c\/f|carried forward)\b|^\W*balance as at\b/i.test(description);
export const isOpeningRow = (description) => /^\W*(statement )?(open|opening|beginning|previous) balance\b|^\W*(balance )?(b\/f|brought forward)\b/i.test(description);
