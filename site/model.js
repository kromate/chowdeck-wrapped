const monthNames = 'January February March April May June July August September October November December'.split(' ');
const ok = (condition)=>{
    if (!condition) throw Error('Invalid private result');
};
function checkedYear(input) {
    ok(input && Object.keys(input).sort().join(',') === 'afterDark,busiest,months,orders,peak,repeats,vendors,weekend,year');
    ok(input.year === 2026 && Number.isSafeInteger(input.orders) && input.orders >= 0 && input.orders <= 5000);
    const s = input;
    ok(Array.isArray(s.months) && s.months.length === 12 && Array.isArray(s.peak));
    ok([
        ...s.months,
        s.vendors,
        s.repeats,
        s.weekend,
        s.afterDark,
        s.busiest
    ].every((x)=>Number.isSafeInteger(x) && x >= 0 && x <= s.orders));
    ok(s.orders === 0 || s.repeats >= 1 && s.vendors >= 1 && s.vendors + s.repeats - 1 <= s.orders && s.repeats * s.vendors >= s.orders);
    ok(s.months.reduce((a, b)=>a + b, 0) === s.orders && s.busiest === Math.max(...s.months));
    const peak = monthNames.filter((_, i)=>s.busiest > 0 && s.months[i] === s.busiest);
    ok(JSON.stringify(peak) === JSON.stringify(s.peak));
    return {
        ...s,
        months: [
            ...s.months
        ],
        peak
    };
}
function makePanels(s) {
    const n = s.orders;
    if (!n) return [];
    const weekend = n >= 4 && s.weekend * 2 >= n, night = !weekend && n >= 4 && s.afterDark / n >= .3;
    const explore = !night && !weekend && s.vendors >= 10 && s.repeats / n < .2;
    const sheet = weekend ? 3 : night ? 1 : explore ? 2 : 0;
    const title = n < 4 ? 'A little treat' : weekend ? 'Weekend Club' : night ? 'Midnight Regular' : explore ? 'Menu Explorer' : s.repeats / n >= .2 && s.repeats > 1 ? 'Loyal Regular' : 'Comfort Seeker';
    const orders = (v)=>v.toLocaleString('en') + (v === 1 ? ' order' : ' orders');
    const peaks = s.peak.length === 12 ? 'Every month' : s.peak.join(', ');
    const late = s.afterDark;
    const story = [
        [
            weekend ? 'Out of office!' : night ? 'Still awake?' : explore ? 'One more spot!' : 'I’ll cook tomorrow!',
            'My pot asked what happened in 2026. I pulled up the receipt.'
        ],
        [
            orders(n),
            n === 1 ? 'A short story. My pot barely had time to blink.' : 'My pot unrolled the receipt. It counted every completed order, one at a time.'
        ],
        [
            s.vendors.toLocaleString('en') + (s.vendors === 1 ? ' spot' : ' spots'),
            s.repeats === 1 ? 'A new spot every time. My pot never guessed what was coming next.' : 'I went back to my favourite spot for ' + orders(s.repeats) + '. My pot recognised the bag.'
        ],
        [
            weekend ? orders(s.weekend) + ' on weekends' : orders(late) + ' after dark',
            weekend ? 'Saturday and Sunday. My pot called that a proper weekend.' : late ? 'Between 10 pm and 5 am in Lagos, the kitchen light stayed off.' : 'From 10 pm to 5 am, my pot had the night off.'
        ],
        [
            s.peak.length === 1 ? peaks + ' led the way' : s.peak.length + ' months tied',
            s.peak.length === 1 ? orders(s.busiest) + ' in my busiest month. The pot wants a party.' : peaks + ' shared the lead with ' + orders(s.busiest) + ' each.'
        ],
        [
            title,
            weekend ? 'I found my pot relaxing by the pool.' : night ? 'My pot slept through the verdict.' : explore ? 'My pot packed its lid for the next trip.' : 'My pot has put in a request for annual leave.'
        ],
        [
            'My 2026',
            title
        ]
    ];
    return story.map(([heading, body], i)=>({
            sheet,
            panel: i === 6 ? 5 : i,
            heading,
            body
        }));
}


const samples=[{"year":2026,"orders":78,"months":[6,5,6,7,5,7,13,7,6,6,4,6],"afterDark":10,"weekend":20,"vendors":43,"repeats":6,"busiest":13,"peak":["July"]},{"year":2026,"orders":64,"months":[4,6,3,5,6,4,5,12,4,6,4,5],"afterDark":8,"weekend":48,"vendors":12,"repeats":22,"busiest":12,"peak":["August"]},{"year":2026,"orders":125,"months":[6,7,11,8,12,9,12,15,10,10,7,18],"afterDark":75,"weekend":36,"vendors":14,"repeats":32,"busiest":18,"peak":["December"]},{"year":2026,"orders":187,"months":[8,11,16,12,19,13,18,23,15,14,11,27],"afterDark":38,"weekend":59,"vendors":14,"repeats":47,"busiest":27,"peak":["December"]}]


// Reuse the same validation in the server-side reader.
if (typeof module !== 'undefined') module.exports = {monthNames, checkedYear}
