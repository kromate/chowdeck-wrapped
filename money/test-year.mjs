import assert from 'node:assert/strict';
import test from 'node:test';
import { comic, speech } from './story.js';
import { archetype, demo, month, summaries } from './year.js';

const debit = (date, amount) => ({ date, debit: amount, credit: 0 });
const credit = (date, amount) => ({ date, debit: 0, credit: amount });
const summary = (...rows) => summaries(rows)[0];

test('years are separate, newest first, with exact kobo totals and calendar-month labels', () => {
    const rows = [
        credit('2025-01-03', 100_001), debit('2026-01-04', 25_025),
        credit('2026-01-02', 101_001), debit('2026-02-01', 12_009),
        credit('2024-12-31', 1), debit('2025-01-03', 76),
    ];
    const all = summaries(rows);
    assert.deepEqual(all.map((s) => [s.year, s.incoming, s.outgoing, s.net, s.count]), [
        [2026, 101_001, 37_034, 63_967, 3], [2025, 100_001, 76, 99_925, 2], [2024, 1, 0, 1, 1],
    ]);
    const [latest] = all;
    assert.deepEqual(latest.monthly.slice(0, 3), [
        { count: 2, credit: 101_001, debit: 25_025 }, { count: 1, credit: 0, debit: 12_009 }, { count: 0, credit: 0, debit: 0 },
    ]);
    assert.equal(latest.monthly.length, 12);
    assert.equal(month(0), 'January');
    assert.equal(month(11), 'December');
    assert.deepEqual(latest.peaks, ['January']);
    for (const [heading, value] of [['Money in', 101_001], ['Money out', 37_034]]) {
        assert.equal(comic(latest).find((page) => page.heading === heading).amount, value);
    }
});

test('leap-day and weekend calculations use the printed calendar, including an unordered streak', () => {
    const leap = summary(...['2024-03-02', '2024-02-29', '2024-03-01', '2024-02-28', '2024-03-03'].map((date) => debit(date, 10)));
    assert.deepEqual([leap.days, leap.longest, leap.weekend, leap.weekendPct, leap.first, leap.last], [5, 5, 2, 40, '2024-02-28', '2024-03-03']);
    assert.deepEqual(leap.weekdays, [1, 0, 0, 1, 1, 1, 1]);
    assert.throws(() => summary(debit('2026-02-29', 2)));
    assert.throws(() => summary(debit('2026-01-01T23:30:00+01:00', 2)));
});

test('a single busy day and tied months preserve all transaction counts and factual labels', () => {
    const one = summary(credit('2026-01-03', 135));
    const oneStory = comic(one);
    assert.deepEqual([one.count, one.days, one.dailyPeak, one.longest, one.weekendPct], [1, 1, 1, 1, 100]);
    assert.equal(oneStory[0].heading, '1 move');
    assert.equal(oneStory.at(-1).heading, 'The one-day wonder');
    assert.ok(oneStory.find((page) => page.heading === 'Money out').body.startsWith('No debits'));
    const tie = summary(debit('2026-01-02', 200), credit('2026-01-02', 100), debit('2026-02-06', 300), debit('2026-02-06', 200));
    assert.deepEqual(tie.peaks, ['January', 'February']);
    assert.deepEqual([tie.dailyPeak, tie.peak, tie.days, tie.outCount], [2, 2, 2, 3]);
    assert.equal(comic(tie).find((page) => /months tied/.test(page.heading)).heading, '2 months tied');
    const dayTie = summary(debit('2026-01-01', 200), debit('2026-01-02', 100));
    assert.equal(comic(dayTie).find((page) => /days tied/.test(page.heading)).heading, '2 days tied');
});

test('percentage labels distinguish an exact endpoint from rounding', () => {
    const weekend = '2026-01-03';
    const weekday = '2026-01-02';
    const label = (rows) => comic(summaries(rows)[0]).find((page) => page.heading.endsWith('% weekend')).heading;
    assert.equal(label([debit(weekday, 1)]), '0% weekend');
    assert.equal(label([debit(weekend, 1)]), '100% weekend');
    assert.equal(label([...Array.from({ length: 249 }, () => debit(weekday, 1)), debit(weekend, 1)]), '<1% weekend');
    assert.equal(label([...Array.from({ length: 249 }, () => debit(weekend, 1)), debit(weekday, 1)]), '>99% weekend');
});

test('invalid amounts and unsafe aggregate kobo fail instead of rounding', () => {
    const date = '2026-01-01';
    for (const amount of [NaN, Infinity, -1, 1.4, 0, Number.MAX_SAFE_INTEGER + 1]) {
        assert.throws(() => summary(debit(date, amount)));
    }
    assert.throws(() => summary({ date, debit: 10, credit: 20 }));
    assert.throws(() => summary(debit(date, Number.MAX_SAFE_INTEGER), debit(date, 1)));
    assert.equal(summary(debit(date, Number.MAX_SAFE_INTEGER - 1), debit(date, 1)).outgoing, Number.MAX_SAFE_INTEGER);
});

function makeRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const calendars = Object.fromEntries([2024, 2025, 2026].map((year) => {
    const days = [];
    for (let date = new Date(Date.UTC(year, 0, 1)); date.getUTCFullYear() === year; date.setUTCDate(date.getUTCDate() + 1)) {
        days.push({ date: date.toISOString().slice(0, 10), month: date.getUTCMonth(), weekend: date.getUTCDay() % 6 === 0 });
    }
    return [year, days];
}));

function simulate(index, random) {
    const choose = (list) => list[Math.floor(random() * list.length)];
    const integer = (low, high) => low + Math.floor(random() * (high - low + 1));
    const year = random() < 0.72 ? 2026 : choose([2024, 2025]);
    const calendar = calendars[year];
    const oneDay = choose(calendar);
    const firstMonth = integer(0, 11);
    const lastMonth = Math.min(11, firstMonth + integer(1, 4));
    const partial = calendar.filter((day) => day.month >= firstMonth && day.month <= lastMonth);
    const spotlight = calendar.filter((day) => day.month === firstMonth);
    const weekends = calendar.filter((day) => day.weekend);
    const pos = integer(2, 330);
    let sample;
    if (index < 200) sample = Array(integer(1, 8)).fill(oneDay);
    else if (index < 1600) sample = Array.from({ length: integer(12, 180) }, () => choose(partial));
    else if (index < 3000) sample = Array.from({ length: integer(45, 410) }, () => choose(random() < 0.7 ? weekends : calendar));
    else if (index < 6500) sample = Array.from({ length: integer(120, 600) }, () => choose(calendar));
    else if (index < 7800) sample = Array.from({ length: integer(40, 420) }, () => choose(random() < 0.64 ? spotlight : calendar));
    else if (index < 9100) sample = [...calendar.slice(pos, pos + integer(14, 55)), ...Array.from({ length: integer(80, 350) }, () => choose(calendar))];
    else sample = [...new Set(Array.from({ length: integer(2, 44) }, () => choose(calendar)))];
    return sample.map(({ date }) => {
        const incoming = random() < 0.15;
        const naira = incoming ? integer(2_500, 490_000) : random() < 0.8 ? integer(150, 9_500) : integer(10_000, 230_000);
        const amount = naira * 100 + (random() < 0.88 ? 0 : integer(1, 99));
        return incoming ? credit(date, amount) : debit(date, amount);
    });
}

function count(map, signature) {
    map.set(signature, (map.get(signature) ?? 0) + 1);
}

function collisionMetrics(map, simulations) {
    const groups = [...map.values()];
    return {
        distinct: map.size,
        duplicateRuns: simulations - map.size,
        collisionGroups: groups.filter((value) => value > 1).length,
        collidingPairs: groups.reduce((sum, size) => sum + size * (size - 1) / 2, 0),
        largestGroup: Math.max(...groups),
    };
}

const subjectLabels = new Map([
    ['The busy date', 'daily-peak'], ['One per day', 'single-move-days'], ['Room to breathe', 'quiet-days'],
    ['Months on the map', 'active-months'], ['Follow the movement', 'flow-months'], ['The standout quarter', 'busiest-quarter'],
]);

function role(page) {
    if (page.chart) return 'peak';
    if (page.heading.endsWith('days straight')) return 'streak';
    if (page.heading.endsWith('% weekend')) return 'weekend';
    return subjectLabels.get(page.heading) ?? ['opening', 'credit', 'debit', null, 'weekday', 'finish'][page.frame];
}

const openingLines = ['Cue the alert', 'Money came through', 'Incoming scene', 'No credits appear in these rows'];
const closingLines = ['Over to the outflow', 'Off it went', 'Cut to the other side', 'No debits appear in these rows'];

function flowVariant(page) {
    const lines = page.frame === 1 ? openingLines : closingLines;
    return lines.indexOf(page.body.split('.')[0]);
}

test('story choices and captions depend on activity patterns rather than money amounts', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-02-03', '2026-02-04'];
    const rows = dates.map((date, i) => i === 3 ? credit(date, 205) : debit(date, 101));
    const scaled = rows.map(row => ({ ...row, debit: row.debit * 1000, credit: row.credit * 1000 }));
    const ignoreMoney = ({ amount, ...panel }) => panel;
    assert.deepEqual(comic(summaries(rows)[0]).map(ignoreMoney), comic(summaries(scaled)[0]).map(ignoreMoney));
});

test('10,000 deterministic fictional statements measure presentation and narrative collisions', (t) => {
    const cases = 10_000;
    const random = makeRandom(0x786b901);
    const visuals = new Map();
    const visualSpeech = new Map();
    const structures = new Map();
    const base = new Map();
    const displayed = new Map();
    const narrative = new Map();
    const subjects = new Map();
    const complete = new Map();
    for (let i = 0; i < cases; i += 1) {
        const current = summaries(simulate(i, random))[0];
        const pages = comic(current);
        const title = pages.at(-1).heading;
        assert.equal(pages.length, 7);
        assert.equal(pages[0].frame, 0);
        assert.equal(pages.at(-1).frame, 5);
        assert.ok(title.length <= 22 && pages.every(page => page.body.length <= 125));
        const chart = pages.filter(page => page.chart);
        assert.equal(chart.length, 1);
        assert.equal(chart[0].frame, 3);
        assert.ok(current.peaks.includes(chart[0].heading) || chart[0].heading.endsWith('months tied'));
        const roles = pages.map(role);
        assert.equal(new Set(roles).size, 7);
        const sequence = roles.join('/');
        roles.filter(value => !['opening', 'credit', 'debit', 'peak', 'finish'].includes(value)).forEach(value => count(subjects, value));
        const art = pages.map(({ art, palette }) => [art, palette]);
        const variations = pages.map((page) => speech[page.frame].indexOf(page.speech));
        count(visuals, JSON.stringify([sequence, art]));
        count(visualSpeech, JSON.stringify([sequence, art, variations]));
        count(structures, sequence);
        count(narrative, JSON.stringify([title, sequence]));
        const flowVariants = pages.filter(page => page.amount !== null).map(flowVariant);
        assert.ok(flowVariants.every(value => value >= 0));
        count(complete, JSON.stringify([title, sequence, art, variations, flowVariants]));
        count(base, archetype(current)[0]);
        count(displayed, title);
        if (i === 0 || i === cases - 1) assert.deepEqual(comic(current), pages);
    }
    assert.equal([...displayed.values()].reduce((a, b) => a + b), cases);
    assert.equal(demo().year, 2026);
    assert.ok(structures.size >= 100);
    assert.ok(narrative.size >= 500);
    assert.ok(visualSpeech.size >= cases * 0.99);
    assert.equal(subjects.size, 9);
    t.diagnostic(JSON.stringify({
        cases,
        artPaletteAndSequence: collisionMetrics(visuals, cases),
        artPaletteSpeechAndSequence: collisionMetrics(visualSpeech, cases),
        fullPresentationWithTitleClass: collisionMetrics(complete, cases),
        distinctTitleAndSubjectSequence: narrative.size,
        distinctSubjectSequences: structures.size,
        commonSubjectSequences: Object.fromEntries([...structures].sort((a, b) => b[1] - a[1]).slice(0, 4)),
        optionalSubjects: Object.fromEntries(subjects),
        baseArchetypes: Object.fromEntries(base),
        displayedArchetypes: Object.fromEntries(displayed),
    }));
});
