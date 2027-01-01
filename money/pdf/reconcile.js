const kobo = (naira) => Math.round(naira * 100);
export const sumRows = (rows, type) => rows.reduce((sum, row) => (row.type === type ? sum + kobo(row.amount) : sum), 0) / 100;
export const reconcile = (statement) => {
    const { transactions, totalDebits, totalCredits } = statement;
    const rowDebits = sumRows(transactions, 'debit');
    const rowCredits = sumRows(transactions, 'credit');
    const tolerance = Math.max(0.05, transactions.length * 0.005);
    const balanceGap = statement.hasUnreadEnd && !hasPrintedEnds(statement)
        ? null
        : findBalanceGap(statement, rowCredits - rowDebits);
    const result = (passed, gaps) => {
        const difference = Math.max(...gaps);
        return {
            status: difference <= tolerance ? passed : 'mismatch',
            rowDebits,
            rowCredits,
            difference: kobo(difference) / 100,
            fitsBalances: balanceGap === null ? undefined : balanceGap <= tolerance
        };
    };
    const totalGaps = [];
    if (totalDebits !== null)
        totalGaps.push(Math.abs(rowDebits - totalDebits));
    if (totalCredits !== null)
        totalGaps.push(Math.abs(rowCredits - totalCredits));
    if (totalGaps.length === 2)
        return result('matched', totalGaps);
    if (balanceGap !== null)
        return result('balanced', [balanceGap, ...totalGaps]);
    return { status: 'unverified', rowDebits, rowCredits, difference: 0 };
};
export const isTrusted = ({ status }) => status === 'matched' || status === 'balanced';
export const hasPrintedEnds = ({ openingBalance, closingBalance }) => openingBalance !== null && closingBalance !== null;
const balanceAfter = ({ balance }) => balance;
const balanceBefore = ({ type, amount, balance }) => balance === undefined ? undefined : balance - (type === 'credit' ? amount : -amount);
const findBalanceGap = ({ openingBalance, closingBalance, transactions }, netMovement) => {
    const gaps = [transactions, [...transactions].reverse()].flatMap((rows) => {
        const [first, last] = [rows[0], rows[rows.length - 1]];
        if (!first || !last)
            return [];
        const opening = openingBalance ?? balanceBefore(first);
        const closing = closingBalance ?? balanceAfter(last);
        if (opening === undefined || closing === undefined)
            return [];
        return [Math.max(Math.abs(opening + netMovement - closing), findEndGap(opening, first, rows, balanceBefore), findEndGap(closing, last, rows, balanceAfter))];
    });
    return gaps.length > 0 ? Math.min(...gaps) : null;
};
const findEndGap = (figure, end, rows, balanceOf) => {
    const balances = rows
        .filter(({ date }) => date.toDateString() === end.date.toDateString())
        .flatMap((row) => balanceOf(row) ?? []);
    return balances.length > 0 ? Math.min(...balances.map((balance) => Math.abs(balance - figure))) : 0;
};
