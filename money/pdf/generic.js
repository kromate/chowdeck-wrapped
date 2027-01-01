import { flatten, fromColumns, holdsRows, isBalanceRow, isOpeningRow, joinPages, parseDate, parseDateTime, parseMoney, withoutColumnSigns } from './helpers.js';
import { isLine, textOf, toCells, toLines } from './layout.js';
import { isTrusted, reconcile, sumRows } from './reconcile.js';
const MONEY_COLUMNS = ['debit', 'credit', 'amount', 'balance', 'other'];
const HEADINGS = [
    ['valueDate', /^(value|val|v|effective) ?date$/],
    ['date', /^((trans|transaction|txn|tran|post|posted|posting|create|created|entry|booking|payment) ?)?(date|time)( time)?$|^date (created|posted)$/],
    ['debit', /^(settlement )?(debits?|withdrawals?|money out|paid out|dr|outflow|pay ?outs?|(debit|withdrawal) amount|amount debited)$/],
    ['credit', /^(settlement )?(credits?|deposits?|lodge?ments?|money in|paid in|cr|inflow|pay ?ins?|(credit|deposit) amount|amount credited)$/],
    ['balance', /^((running|available|ledger|book|current|closing|account|wallet) )?(balance|bal)( after.*)?$/],
    ['amount', /^((trans|transaction|txn) )?amount$/],
    ['other', /^(fees?|charges?)$|^(balance|bal) before/],
    ['direction', /^((trans|transaction|txn) )?type$|^(dr cr|cr dr|debit credit|credit debit|d c|c d)$/],
    ['description', /^((trans|transaction|txn) )?(desc|descrip ?(ti)?ons?|details?|remarks?|narrations?|narrative|particulars|category)$|^to from$|^(beneficiary|recipient|payee|counterparty)( name)?$/],
    ['reference', /^((trans|transaction|txn) )?(ref|reference|id)( (no|number|id))?$|^(instrument|cheque|chq|session|terminal|doc) (no|number|id)$|^ref chq no$|^(originating )?branch$|^channel$/]
];
const FIGURES = {
    opening: /\b(open|opening|beginning|previous) (balance|bal)\b|\bbalance (b\/?f|brought forward)\b/gi,
    closing: /\bclosing (balance|bal)\b|\bbalance (c\/?f|carried forward)\b/gi,
    debits: /\btotal (debits?|withdrawals?|money out|outflows?|dr|amount debited)\b|\bmoney out\b|\bdebits? total\b|(?<!\bof )\bdebits(?= ?:)/gi,
    credits: /\btotal (credits?|deposits?|lodge?ments?|money in|inflows?|cr|amount credited)\b|\bmoney in\b|\bcredits? total\b|(?<!\bof )\bcredits(?= ?:)/gi
};
const IS_MONEY = /^[-−+(]?(?:₦|NGN|N|#)?[-−+]?(?:\d[\d,]*)?\.\d{2}\)?(?:CR|DR)?$/i;
const DATE = String.raw `(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-/. ]?(?:[a-z]{3,9}|\d{1,2})[-/., ]*\d{2,4}|(?:[a-z]{6,9}, )?[a-z]{3,9} \d{1,2},? \d{4})`;
const PERIODS = [
    `(${DATE})\\s*(?:to|-|–|—|and|until)\\s*(${DATE})`,
    `(?:start|from)(?: date)?\\s*:?\\s*(${DATE}).{0,40}?(?:end|to)(?: date)?\\s*:?\\s*(${DATE})`
];
export const parseGenericStatement = (doc) => {
    const pages = doc.pages.map(toLines);
    const statement = readPages(pages, doc.dateOrder);
    if (statement && isTrusted(reconcile(statement)))
        return statement;
    const mainAccount = readPages(untilNextAccount(pages), doc.dateOrder);
    const hasEnd = mainAccount && (mainAccount.closingBalance ?? mainAccount.totalDebits) !== null;
    if (hasEnd && isTrusted(reconcile(mainAccount)))
        return mainAccount;
    return readCompactCashTable(pages) ?? statement;
};

const readPages = (pages, dateOrder) => {
    const asPrinted = readTable(pages, (rows) => rows.flat(), dateOrder);
    return asPrinted && isTrusted(reconcile(asPrinted)) ? asPrinted : readTable(pages, withoutRepeats, dateOrder);
};
const withoutRepeats = (pages) => joinPages(pages, (a, b) => a.cells.balance !== undefined && a.rawDate === b.rawDate && a.description === b.description &&
    JSON.stringify(a.cells) === JSON.stringify(b.cells));
const readTable = (pages, join, dateOrder) => {
    const { tables, otherLines, header, aroundRows } = findTables(pages);
    if (tables.length === 0)
        return null;
    const findColumn = learnColumns(tables);
    for (const table of tables)
        fillCells(table, findColumn);
    const isUnread = (row) => Object.keys(row?.cells ?? {}).length === 0;
    const allRows = tables.flatMap((table) => table.rows);
    const hasUnreadEnd = isUnread(allRows[0]) || isUnread(allRows[allRows.length - 1]);
    for (const table of tables)
        table.rows = table.rows.filter((row) => !isUnread(row));
    fillDescriptions(tables);
    const rows = join(tables.map((table) => table.rows));
    const periodText = textOf(aroundRows.flat());
    const order = dateOrder ?? pickDateOrder(rows, periodText);
    const figures = (label) => otherLines.flatMap((lines) => findFigures(lines, label));
    const openingBalance = findOpeningRow(rows) ?? figures(FIGURES.opening)[0] ?? null;
    const directions = findDirections(rows, openingBalance);
    const transactions = withoutColumnSigns(toTransactions(rows, order, directions));
    const period = extractPeriods(periodText, order).find((printed) => holdsRows(printed, transactions));
    const footerTotals = (column) => findFooterTotals(tables, findColumn, column);
    return {
        bank: 'Unknown',
        period: period ?? { start: null, end: null },
        openingBalance,
        closingBalance: findFigures(header, FIGURES.closing)[0] ?? figures(FIGURES.closing).pop() ?? null,
        totalDebits: closestTo(sumRows(transactions, 'debit'), [...figures(FIGURES.debits), ...footerTotals('debit')].map(Math.abs)),
        totalCredits: closestTo(sumRows(transactions, 'credit'), [
            ...figures(FIGURES.credits),
            ...footerTotals('credit').flatMap((total) => [total, total - (openingBalance ?? 0)])
        ]),
        hasUnreadEnd: hasUnreadEnd || rows.some((row, index) => isUnclear(row, directions[index])),
        transactions
    };
};
const findTables = (pages) => {
    const tables = [];
    const otherLines = [];
    const aroundRows = [];
    const header = (pages[0] ?? []).slice(0, findHeadings(pages[0] ?? [])?.first);
    for (const lines of pages) {
        const found = findHeadings(lines);
        const headings = found?.headings ?? tables[tables.length - 1]?.headings;
        const body = found ? lines.slice(found.last + 1) : lines;
        const rows = headings ? findRows(body, headings) : [];
        if (headings && rows.length > 0)
            tables.push({ headings, lines: body, rows, used: new Set() });
        otherLines.push(found ? [...lines.slice(0, found.first), ...body] : lines);
        const [top, bottom] = [rows[0]?.top ?? Infinity, rows[rows.length - 1]?.bottom ?? 0];
        aroundRows.push(...lines.filter(([{ y }]) => y < top || y > bottom));
    }
    return { tables, otherLines, header, aroundRows };
};
const untilNextAccount = (pages) => {
    let hasTable = false;
    for (const [p, lines] of pages.entries()) {
        const headings = findHeadings(lines);
        const from = hasTable ? 0 : headings ? headings.last + 1 : lines.length;
        hasTable ||= Boolean(headings);
        const end = lines.findIndex((line, i) => {
            if (i < from || readDate(line))
                return false;
            const [opening] = figuresAt(line, lines.slice(i + 1), FIGURES.opening);
            return opening !== undefined && !isRepeated(opening, [...pages.slice(0, p), lines.slice(0, i)]);
        });
        if (end >= 0)
            return [...pages.slice(0, p), lines.slice(0, end)];
    }
    return pages;
};
const isRepeated = (opening, before) => {
    const last = before.flat(2).filter(({ text }) => IS_MONEY.test(text)).pop();
    const printed = before.flatMap((lines) => [
        ...findFigures(lines, FIGURES.opening),
        ...findFigures(lines, FIGURES.closing)
    ]);
    return opening !== 0 && [...printed, parseMoney(last?.text) ?? 0].some((figure) => Math.abs(figure) === Math.abs(opening));
};
const findHeadings = (lines) => {
    for (const [first, line] of lines.entries()) {
        const { y, size } = line[0];
        let withoutDate = null;
        for (let last = first; last < Math.min(first + 3, lines.length); last++) {
            if (lines[last][0].y - y > size * 1.6 * (last - first))
                break;
            for (const gap of [0.7, 0.4]) {
                const cells = toCells(lines.slice(first, last + 1).flat(), gap);
                const headings = cells.map((cell) => ({
                    column: classifyHeading(textOf(cell)),
                    left: Math.min(...cell.map((word) => word.left)),
                    right: Math.max(...cell.map((word) => word.right))
                }));
                if (!isTable(headings))
                    continue;
                while (lines[last + 1]?.every((word) => /^\(?(ngn|naira|₦|n)\)?$/i.test(word.text)))
                    last++;
                const found = { headings: keepFirst(headings), first, last };
                if (headings.some(({ column }) => column === 'date'))
                    return found;
                withoutDate ??= found;
            }
        }
        if (withoutDate)
            return withoutDate;
    }
    return null;
};
const classifyHeading = (text) => {
    const name = text
        .toLowerCase()
        .replace(/\(.*?\)|₦|\bngn\b|\bnaira\b/g, ' ')
        .replace(/[^a-z]+/g, ' ')
        .trim();
    return HEADINGS.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
};
const isTable = (headings) => {
    const has = (column) => headings.some((heading) => heading.column === column);
    return ((has('date') || has('valueDate')) &&
        ((has('debit') && has('credit')) || (has('amount') && headings.length > 2)));
};
const keepFirst = (headings) => headings.map((heading, i) => {
    const { column } = heading;
    const isRepeat = headings.findIndex((other) => other.column === column) < i;
    if (!isRepeat || column === 'description' || column === 'reference')
        return heading;
    if (column === 'date')
        return { ...heading, column: 'valueDate' };
    return { ...heading, column: MONEY_COLUMNS.includes(column ?? '') ? 'other' : null };
});
const findRows = (lines, headings) => {
    const heading = headings.find(({ column }) => column === 'date') ??
        headings.find(({ column }) => column === 'valueDate');
    return lines.flatMap((line, i) => {
        for (const [position, word] of line.entries()) {
            const isUnderHeading = word.left <= heading.right + word.size * 2 &&
                word.right >= heading.left - word.size * 2;
            if (!isUnderHeading)
                continue;
            const along = line.slice(position, position + 6);
            const down = wordsBelow(lines, i, word);
            const date = [along, [word, ...down], [...(readDate(along)?.words ?? []), ...down]]
                .map(readDate)
                .reduce((best, read) => (!best || (hasClock(read) && !hasClock(best)) ? read : best));
            if (!date)
                continue;
            return [{
                    top: word.y,
                    bottom: Math.max(...date.words.map(({ y }) => y)),
                    rawDate: textOf(date.words),
                    cells: {},
                    description: ''
                }];
        }
        return [];
    });
};
const wordsBelow = (lines, i, word) => {
    const words = [];
    let y = word.y;
    for (const line of lines.slice(i + 1)) {
        if (line[0].y - y > word.size * 1.8 || words.length > 3)
            break;
        const start = line.findIndex(({ left }) => Math.abs(left - word.left) < word.size * 1.5);
        if (start < 0)
            continue;
        if (readDate(line.slice(start, start + 3)))
            break;
        const hasHalf = /^[ap]m$/i.test(line[start + 1]?.text ?? '');
        words.push(...line.slice(start, start + (hasHalf ? 2 : 1)));
        y = line[0].y;
    }
    return words;
};
const hasClock = (read) => read?.clock !== undefined;
const readDate = (words) => {
    let best = null;
    for (let count = 1; count <= words.length; count++) {
        const taken = words.slice(0, count);
        const raw = textOf(taken);
        const parsed = parseDateTime(raw) ?? parseDateTime(raw, 'mdy');
        if (!parsed)
            continue;
        const addsTime = hasClock(parsed) && !hasClock(best);
        const addsHalf = hasClock(parsed) && / [ap]m$/i.test(raw);
        if (!best || addsTime || addsHalf)
            best = { words: taken, clock: parsed.clock };
    }
    return best;
};
const distanceTo = (row, y) => y < row.top ? row.top - y : Math.max(0, y - row.bottom);
const nearestRow = (rows, y) => rows.reduce((best, row) => (distanceTo(row, y) < distanceTo(best, y) ? row : best));
const EDGES = [
    (box) => box.right,
    (box) => box.left,
    (box) => (box.left + box.right) / 2
];
const learnColumns = (tables) => {
    const headings = tables[0].headings.filter(({ column }) => MONEY_COLUMNS.includes(column ?? ''));
    const amounts = tables.flatMap(({ lines, rows }) => lines.flat().filter((word) => IS_MONEY.test(word.text) && distanceTo(nearestRow(rows, word.y), word.y) <= word.size * 0.5));
    const best = EDGES.map((edge) => {
        const groups = groupPositions(amounts.map(edge))
            .sort((a, b) => b.length - a.length)
            .slice(0, headings.length)
            .map((group) => group.reduce((sum, position) => sum + position, 0) / group.length)
            .sort((a, b) => a - b);
        const hits = amounts.filter((word) => groups.some((position) => Math.abs(edge(word) - position) <= 3)).length;
        return { edge, groups, hits };
    }).reduce((a, b) => (b.hits > a.hits || (b.hits === a.hits && b.groups.length < a.groups.length) ? b : a));
    if (best.hits < amounts.length * 0.8) {
        return (word) => nearestHeading(word, headings).column;
    }
    const pairs = pairInOrder(best.groups, headings);
    return (word) => {
        const i = best.groups.findIndex((position) => Math.abs(best.edge(word) - position) <= 3);
        return (pairs[i]?.column ?? null);
    };
};
const groupPositions = (positions) => [...positions].sort((a, b) => a - b).reduce((groups, position) => {
    const group = groups[groups.length - 1];
    if (group && position - group[group.length - 1] <= 1.5)
        group.push(position);
    else
        groups.push([position]);
    return groups;
}, []);
const nearestHeading = (word, headings) => {
    const distance = (heading) => Math.min(...EDGES.map((edge) => Math.abs(edge(word) - edge(heading))));
    return headings.reduce((best, heading) => (distance(heading) < distance(best) ? heading : best));
};
const pairInOrder = (positions, headings) => {
    if (positions.length === 0)
        return [];
    let best = [];
    let bestDistance = Infinity;
    for (let i = 0; i <= headings.length - positions.length; i++) {
        const rest = pairInOrder(positions.slice(1), headings.slice(i + 1));
        if (rest.length !== positions.length - 1)
            continue;
        const pairs = [headings[i], ...rest];
        const distance = pairs.reduce((sum, heading, n) => sum + Math.min(...EDGES.map((edge) => Math.abs(edge(heading) - positions[n]))), 0);
        if (distance < bestDistance)
            [best, bestDistance] = [pairs, distance];
    }
    return best;
};
const fillCells = (table, findColumn) => {
    const { lines, headings, used } = table;
    for (const reach of [0.5, 1.6]) {
        const open = new Set(table.rows.filter((row) => Object.keys(row.cells).length === 0));
        for (const line of lines) {
            for (const word of line) {
                if (used.has(word) || !IS_MONEY.test(word.text))
                    continue;
                const row = nearestRow(table.rows, word.y);
                const column = findColumn(word);
                if (!column || !open.has(row) || distanceTo(row, word.y) > word.size * reach)
                    continue;
                if (row.cells[column] !== undefined)
                    continue;
                used.add(word);
                fillCell(row, column, word, line);
            }
        }
    }
    for (const word of lines.flat()) {
        const { column } = nearestHeading(word, headings);
        const side = word.text.match(/^(d|dr|debit|c|cr|credit)$/i)?.[0];
        if (side && column === 'direction') {
            nearestRow(table.rows, word.y).direction ??= /^d/i.test(side) ? 'debit' : 'credit';
        }
        const isDate = (column === 'date' || column === 'valueDate') && /\d/.test(word.text);
        const isEmptyCell = MONEY_COLUMNS.includes(column ?? '') && /^[-–—]+$/.test(word.text);
        if (isDate || isEmptyCell)
            used.add(word);
    }
};
const fillCell = (row, column, word, line) => {
    const value = parseMoney(word.text) ?? 0;
    const next = line[line.indexOf(word) + 1]?.text ?? '';
    const side = (/(CR|DR)$/i.exec(word.text) ?? /^(CR|DR)$/i.exec(next))?.[1]?.toUpperCase();
    row.cells[column] = column === 'balance' && side === 'DR' ? -Math.abs(value) : value;
    if (column === 'amount') {
        if (value < 0 || side === 'DR')
            row.direction = 'debit';
        else if (word.text.startsWith('+') || side === 'CR')
            row.direction = 'credit';
    }
};
const fillDescriptions = (tables) => {
    const pages = tables.map(({ headings, lines, rows, used }) => ({
        headings,
        rows,
        lines: lines
            .map((line) => line.filter((word) => !used.has(word)))
            .filter(isLine)
    }));
    const findHeading = learnTextColumns(pages);
    const isCentred = pages.some(({ rows, lines }) => lines.some(([{ y, size }]) => rows.some(({ top }) => top - y > size * 0.2 && top - y < size * 0.8)));
    for (const { headings, rows, lines } of pages) {
        if (rows.length === 0)
            continue;
        const ownerOf = ([{ y, size }]) => isCentred
            ? nearestRow(rows, y)
            : [...rows].reverse().find(({ top }) => top <= y + size * 0.5);
        const described = headings.filter(({ column }) => column === 'description');
        const columns = described.length > 0 ? described : headings.filter(({ column }) => !column);
        for (const row of rows) {
            const own = lines.filter((line) => ownerOf(line) === row);
            const above = own.filter(([{ y }]) => y < row.top).reverse();
            const below = own.filter(([{ y }]) => y >= row.top);
            const words = [...connected(above, row).reverse(), ...connected(below, row)].flat();
            row.description = flatten(columns
                .map((heading) => textOf(words.filter((word) => findHeading(word) === heading)))
                .join(' '));
        }
    }
};
const learnTextColumns = (pages) => {
    const found = new Map();
    for (const { headings, rows, lines } of pages) {
        const cells = lines.flatMap((line) => toCells(line, 0.7)).map((words) => ({
            words,
            left: words[0].left,
            right: words[words.length - 1].right
        }));
        const edges = groupPositions(cells.map(({ left }) => left))
            .filter((group) => group.length >= rows.length * 0.2)
            .map((group) => {
            const [left, last] = [Math.min(...group), Math.max(...group)];
            const column = cells.filter((cell) => cell.left >= left && cell.left <= last);
            const right = Math.max(...column.map((cell) => cell.right));
            return { left, heading: nearestHeading({ left, right }, headings) };
        });
        for (const cell of cells) {
            const edge = edges.filter(({ left }) => left <= cell.left).pop();
            const heading = edge?.heading ?? nearestHeading(cell, headings);
            for (const word of cell.words)
                found.set(word, heading);
        }
    }
    return (word) => found.get(word);
};
const connected = (lines, row) => {
    const end = lines.findIndex(([{ y, size }], i) => {
        const gap = Math.min(distanceTo(row, y), i > 0 ? Math.abs(y - lines[i - 1][0].y) : Infinity);
        return gap > size * 2.2;
    });
    return end < 0 ? lines : lines.slice(0, end);
};
const extractPeriods = (text, order) => PERIODS
    .flatMap(pattern => Array.from(text.matchAll(new RegExp(pattern, 'gi'))))
    .sort((a, b) => a.index - b.index)
    .map(([, start, end]) => ({ start: parseDate(start, order), end: parseDate(end, order) }));

const pickDateOrder = (rows, periodText) => {
    const readDates = order => rows.map(({ rawDate }) => parseDate(rawDate, order));
    const dmy = readDates('dmy');
    const mdy = readDates('mdy');
    const dmyCount = dmy.filter(Boolean).length;
    const mdyCount = mdy.filter(Boolean).length;
    if (dmyCount !== mdyCount) return dmyCount > mdyCount ? 'dmy' : 'mdy';
    if (dmy.every((date, index) => +date === +mdy[index])) return 'dmy';
    const fits = (order, dates) => extractPeriods(periodText, order).some(period => holdsRows(period, dates.filter(Boolean).map(date => ({ date }))));
    const fitsDmy = fits('dmy', dmy);
    const fitsMdy = fits('mdy', mdy);
    if (fitsDmy !== fitsMdy) return fitsDmy ? 'dmy' : 'mdy';
    throw Object.assign(new Error('The dates could be read as day-first or month-first. Try a spreadsheet export with unambiguous dates.'), { code: 'PDF_AMBIGUOUS' });
};
const toTransactions = (rows, order, directions) => rows.flatMap((row, i) => {
    const { description } = row;
    const when = parseDateTime(row.rawDate, order);
    if (!when || isBalanceRow(description))
        return [];
    const { debit = null, credit = null, amount, balance } = row.cells;
    const movement = fromColumns(debit, credit) ??
        (amount
            ? { amount: Math.abs(amount), type: directions[i] ?? 'debit' }
            : null);
    return movement ? [{ ...when, description, ...movement, balance }] : [];
});
const findDirections = (rows, openingBalance) => {
    const before = (i, older) => rows[i + older]?.cells.balance ?? openingBalance;
    const read = (older) => rows.map((row, i) => fitsBalance(row, before(i, older)));
    const [oldestFirst, newestFirst] = [read(-1), read(1)];
    const count = (list) => list.filter(Boolean).length;
    const [older, fits] = count(newestFirst) > count(oldestFirst) ? [1, newestFirst] : [-1, oldestFirst];
    const outHasMinus = rows.some(({ cells }) => (cells.amount ?? 0) < 0) &&
        !rows.some(({ direction }, i) => !direction && fits[i] === 'debit');
    return rows.map(({ direction, cells }, i) => {
        const balance = before(i, older);
        if (direction ?? fits[i])
            return direction ?? fits[i];
        if (outHasMinus)
            return 'credit';
        return undefined;
    });
};
const fitsBalance = ({ cells: { amount = 0, balance = 0 } }, before) => {
    if (before === null)
        return undefined;
    if (Math.abs(before + Math.abs(amount) - balance) < 0.02)
        return 'credit';
    if (Math.abs(before - Math.abs(amount) - balance) < 0.02)
        return 'debit';
    return undefined;
};
const isUnclear = ({ cells: { debit, credit, amount } }, direction) => Boolean(!debit && !credit && amount && !direction);
const findOpeningRow = (rows) => rows.find(({ description }) => isOpeningRow(description))?.cells.balance;
const findFigures = (lines, label) => lines.flatMap((line, i) => figuresAt(line, lines.slice(i + 1), label));
const figuresAt = (line, nextLines, label) => findLabels(line, label).flatMap(({ from, to }) => {
    const rest = line.slice(to + 1);
    if (/^count\b/i.test(rest[0]?.text ?? ''))
        return [];
    const nextLabel = rest.findIndex(({ text }) => !IS_MONEY.test(text) && /[a-z]{2,}/i.test(text.replace(/^(ngn|cr|dr)$/i, '')));
    const beside = rest
        .slice(0, nextLabel < 0 ? undefined : nextLabel)
        .filter(({ text }) => IS_MONEY.test(text))
        .pop();
    if (beside)
        return [readFigure(beside, line)];
    const [start, end] = [line[from], line[to]];
    for (const below of nextLines.slice(0, 4)) {
        if (below[0].y - start.y > start.size * 4)
            break;
        const value = below.find((word) => IS_MONEY.test(word.text) &&
            word.right >= start.left - start.size * 2 &&
            word.left <= end.right + start.size * 2);
        if (value)
            return [readFigure(value, below)];
    }
    return [];
});
const findLabels = (line, label) => {
    const text = textOf(line);
    const wordAt = (position) => text.slice(0, position).split(' ').length - 1;
    return Array.from(text.matchAll(label), (match) => ({
        from: wordAt(match.index),
        to: wordAt(match.index + match[0].length)
    }));
};
const readFigure = (word, line) => {
    const value = parseMoney(word.text) ?? 0;
    const isOverdrawn = /DR$/i.test(word.text) || /^DR$/i.test(line[line.indexOf(word) + 1]?.text ?? '');
    return isOverdrawn ? -Math.abs(value) : value;
};
const findFooterTotals = (tables, findColumn, column) => tables.flatMap(({ lines }) => lines
    .filter((line) => /^(grand )?totals?\b/i.test(textOf(line)))
    .flatMap((line) => line
    .filter((word) => IS_MONEY.test(word.text) && findColumn(word) === column)
    .map((word) => readFigure(word, line))));
const closestTo = (target, figures) => figures.length === 0
    ? null
    : figures.reduce((best, figure) => Math.abs(figure - target) < Math.abs(best - target) ? figure : best);

const COMPACT_CASH_HEADINGS = /^date (?:description|narration|details) (?:out in|in out) balance$/i;
const SHORT_DATE = String.raw`\d{1,2} [a-z]{3}`;
const COMPACT_PERIOD = new RegExp(`^(${SHORT_DATE})(?: (\\d{4}))? (?:-|–|—|to) (${SHORT_DATE}) (\\d{4})$`, 'i');
const COMPACT_ROW = new RegExp(`^(${SHORT_DATE})\\s+(.+)$`, 'i');
const CASH_CELL = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}$/;
const CASH_FOOTER = /^totals?(?: activity)?$/i;
const isSafeCash = (amount) => Number.isSafeInteger(Math.round(amount * 100));

const compactPeriod = (lines) => {
    const declarations = lines.flatMap((line, index) => {
        const label = line.findIndex((word, i) => /^statement$/i.test(word.text) && /^period:?$/i.test(line[i + 1]?.text ?? ''));
        if (label < 0)
            return [];
        const start = line[label];
        const below = lines[index + 1]?.filter((word) =>
            word.y - start.y <= start.size * 3 && word.left >= start.left - start.size * 3
        ) ?? [];
        return [textOf(line.length > label + 2 ? line.slice(label + 2) : below)];
    });
    const range = declarations.length === 1 && declarations[0].match(COMPACT_PERIOD);
    if (!range)
        return null;
    const [, first, firstYear, last, lastYear] = range;
    const start = parseDate(`${first} ${firstYear ?? lastYear}`);
    const end = parseDate(`${last} ${lastYear}`);
    if (!start || !end || start > end || end.getFullYear() - start.getFullYear() > 1)
        return null;
    return { start, end, years: new Set([start.getFullYear(), end.getFullYear()]) };
};

const compactCashCells = (line, headings) => {
    if (line.length < 4)
        return null;
    const words = line.slice(-3);
    const fits = (word, heading) => Math.min(Math.abs(word.right - heading.right), Math.abs(word.left - heading.left)) <= word.size;
    if (line.at(-4).right > Math.min(headings[0].left, words[0].left) || words.some((word, i) => !fits(word, headings[i])))
        return null;
    const values = words.map(({ text }, index) => {
        if (index < 2 && /^[-–—]$/.test(text))
            return 0;
        return CASH_CELL.test(text) ? parseMoney(text) : null;
    });
    if (values.some((value) => value === null || !isSafeCash(value)))
        return null;
    const [debit, credit, balance] = headings[0].text.toLowerCase() === 'out' ? values : [values[1], values[0], values[2]];
    return debit < 0 || credit < 0 ? null : { debit, credit, balance, label: textOf(line.slice(0, -3)) };
};

const readCompactCashTable = (pages) => {
    // Short dates only have meaning in a single table with a printed date range and account summaries.
    const [lines] = pages;
    if (pages.length !== 1)
        return null;
    const headingRows = lines.filter((line) => COMPACT_CASH_HEADINGS.test(textOf(line)));
    if (headingRows.length !== 1)
        return null;
    const [heading] = headingRows;
    const split = lines.indexOf(heading);
    const header = lines.slice(0, split);
    const currencyMarks = new Set(header.flatMap((line) =>
        Array.from(textOf(line).matchAll(/\b([A-Z]{3})\s+(?=-?\d[\d,]*\.\d{2}\b)|([₦$€£])(?=\s*-?\d)/g),
            ([, code, symbol]) => code ?? symbol)));
    if (currencyMarks.size === 0 || [...currencyMarks].some((mark) => mark !== 'NGN' && mark !== '₦'))
        return null;
    const period = compactPeriod(header);
    const balances = (label) => [...new Set(findFigures(header, label))];
    const opening = balances(FIGURES.opening);
    const closing = balances(FIGURES.closing);
    if (!period || opening.length !== 1 || closing.length !== 1 || !isSafeCash(opening[0]) || !isSafeCash(closing[0]))
        return null;
    const cashColumns = heading.slice(-3);
    const body = lines.slice(split + 1);
    const footer = body.findIndex((line) => CASH_FOOTER.test(textOf(line.slice(0, -3))));
    const totals = footer > 0 ? compactCashCells(body[footer], cashColumns) : null;
    const hasExtraRows = body.slice(footer + 1).some((line) => /^(?:\d{1,2} [a-z]{3}\b|totals?\b)/i.test(textOf(line)));
    if (!totals || hasExtraRows || totals.balance !== closing[0] ||
        balances(FIGURES.debits).some((amount) => amount !== totals.debit) ||
        balances(FIGURES.credits).some((amount) => amount !== totals.credit))
        return null;
    const transactions = [];
    for (const line of body.slice(0, footer)) {
        const cells = compactCashCells(line, cashColumns);
        if (!cells)
            return null;
        const match = cells.label.match(COMPACT_ROW);
        const movement = fromColumns(cells.debit, cells.credit);
        if (!match || !movement)
            return null;
        const [, shortDate, description] = match;
        const dates = [...period.years].map((year) => parseDate(`${shortDate} ${year}`))
            .filter((date) => date && date >= period.start && date <= period.end);
        if (dates.length !== 1)
            return null;
        transactions.push({ date: dates[0], description, ...movement, balance: cells.balance });
    }
    return {
        openingBalance: opening[0], closingBalance: closing[0],
        totalDebits: totals.debit, totalCredits: totals.credit, transactions
    };
};
