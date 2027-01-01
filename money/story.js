import { archetype } from './year.js'

const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
export const palettes=[
  ['#fff5d9','#00634b','#ffd635'],['#fff0e5','#a52a13','#ffad5b'],
  ['#fff0fc','#6b238b','#83f5ed'],['#ebfbff','#183f99','#bbef59'],
  ['#fff8d8','#8b1151','#ffc5cc'],['#e7ffe9','#125663','#ffdc33']
]
export const editions=['day','night','lagoon']
export const speech=[
 ['Let’s roll!','Main character!','Oya, let’s go!','We move!','What a ride!'],
 ['Alert!','Look alive!','It has landed!','Ping!','Incoming!'],
 ['No dulling!','Catch me!','Just like that?','On the move!','Off we go!'],
 ['Up we go!','Big scenes!','What a view!','Peak cinema!','Look at that!'],
 ['My jam!','Play it again!','I know this one!','One more beat!','Turn it up!'],
 ['Take a bow!','We made it!','Encore!','Roll credits!','The sequel?']
]
const format = n => n.toLocaleString('en-NG')
const count = (n, singular, plural = singular + 's') => `${format(n)} ${n === 1 ? singular : plural}`
const orders = [
  ['in','out','peak','focus','aside'], ['out','in','focus','peak','aside'],
  ['focus','in','out','peak','aside'], ['focus','peak','in','out','aside'],
  ['peak','focus','in','out','aside'], ['peak','out','in','aside','focus'],
  ['in','focus','peak','out','aside'], ['aside','peak','focus','out','in'],
  ['out','aside','in','focus','peak'], ['aside','in','out','focus','peak'],
]

function choosePersona(s, days, busiest, quiet, choose) {
  if (s.days === 1) return ['The one-day wonder', 'All the action in this statement happened on one day. That’s a whole episode.']
  const [base] = archetype(s)
  const baseCaption = {
    'Weekend headliner': `${format(s.weekend)} of ${count(s.count, 'transaction')} landed on a weekend. Cue the weekend soundtrack.`,
    'The steady beat': `This statement has activity across ${count(s.active, 'month')}. You kept the beat going.`,
    'The scene stealer': `${count(s.peak, 'transaction')} landed in the busiest month. That chapter got the spotlight.`,
    'City in motion': `With ${count(s.days, 'active day')}, there was plenty of motion in this issue.`,
    'The pace setter': `${count(s.count, 'transaction')} across ${count(s.days, 'active day')}. Your wallet set its own pace.`,
  }
  const options = [[base, baseCaption[base]]]
  if (days.length === 1 && s.days >= 5 && busiest * 3 >= s.count) {
    options.push([`${days[0]} headliner`, `Across this statement, ${days[0]} led with ${count(busiest, 'transaction')}.`])
  }
  if (s.longest >= 14) options.push(['The marathoner', `You had transactions on ${count(s.longest, 'day')} in a row. Your wallet went the distance.`])
  if (s.days === s.count) options.push(['One take wonder', 'One transaction on each active day. No second takes.'])
  if (s.active === 12) options.push(['The year regular', 'Every month had at least one transaction. You made the whole calendar a cast member.'])
  if (s.weekdays.every(Boolean)) options.push(['The all-week cast', 'Every day of the week shows up in these rows. Everybody got a speaking part.'])
  if (s.dailyPeak >= 4 && s.dailyPeak * 8 >= s.count) {
    options.push(['The big-scene lead', `${count(s.dailyPeak, 'transaction')} on the busiest date. That day knew how to hold a scene.`])
  }
  if (quiet > 25 && quiet > s.days) options.push(['The quiet cut', `Between the first and last rows, ${count(quiet, 'day')} had no listed transaction. Every comic needs a pause.`])
  if (s.count <= 6) options.push(['The short feature', `${count(s.count, 'transaction')} is enough for a feature of its own.`])
  return choose(options)
}

function chooseInsights(s, days, busiest, quiet, choose) {
  const pct = s.weekendPct === 0 && s.weekend > 0 ? '<1' : s.weekendPct === 100 && s.weekend < s.count ? '>99' : s.weekendPct
  const weekday = ['weekday', 4, days.length === 1 ? `${days[0]}s` : `${days.length} days tied`,
    days.length === 1 ? `${days[0]} led the week with ${count(busiest, 'transaction')} in these rows.` : `${days.map(day => day.slice(0, 3)).join(', ')} shared the lead with ${count(busiest, 'transaction')} each.`]
  const weekend = ['weekend', 4, `${pct}% weekend`,
    `${format(s.weekend)} of ${count(s.count, 'transaction')} fell on a Saturday or Sunday.`]
  if (s.days <= 2) return [weekday, weekend]
  const pool = [weekday, weekend]
  if (s.longest >= 3) pool.push(['rhythm', 3, `${format(s.longest)} days straight`, 'That was your longest run of dates with a transaction in this statement.'])
  if (s.dailyPeak > 1) pool.push(['density', 4, 'The busy date', `${count(s.dailyPeak, 'transaction')} landed on your busiest date. A lot happened in that panel.`])
  if (s.days === s.count) pool.push(['density', 4, 'One per day', `Across ${count(s.days, 'active day')}, each day had exactly one transaction. Clean cuts all the way.`])
  if (quiet >= 3) pool.push(['spacing', 4, 'Room to breathe', `${count(quiet, 'day')} between your first and last listed dates had no transaction in this file.`])
  if (s.active >= 2) {
    pool.push(['calendar', 3, 'Months on the map', `Transactions showed up in ${format(s.active)} of the year’s 12 months in this statement.`])
    const creditMonths = s.monthly.filter(m => m.credit > 0).length
    const debitMonths = s.monthly.filter(m => m.debit > 0).length
    const spreads = []
    if (creditMonths > 0) spreads.push(`Credits appeared in ${format(creditMonths)} of your ${format(s.active)} active months.`)
    if (debitMonths > 0) spreads.push(`Debits appeared in ${format(debitMonths)} of your ${format(s.active)} active months.`)
    pool.push(['flow', 4, 'Follow the movement', choose(spreads)])
  }
  const quarters = Array.from({length:4}, (_, i) => s.monthly.slice(i * 3, i * 3 + 3).reduce((sum, month) => sum + month.count, 0))
  const quarterPeak = Math.max(...quarters)
  if (quarters.filter(Boolean).length > 1 && quarters.filter(value => value === quarterPeak).length === 1) {
    const range = ['January to March', 'April to June', 'July to September', 'October to December'][quarters.indexOf(quarterPeak)]
    pool.push(['calendar', 3, 'The standout quarter', `${range} led the four quarters with ${count(quarterPeak, 'transaction')}.`])
  }
  const focus = choose(pool)
  const aside = choose(pool.filter(([topic]) => topic !== focus[0] && !(topic === 'weekend' && focus[0] === 'weekday') && !(topic === 'weekday' && focus[0] === 'weekend')))
  return [focus, aside]
}

export function comic(s) {
  // Counts and activity patterns give the same statement a stable issue, independent of money amounts.
  let state = 37
  for (const n of [s.year,s.days,s.weekend,s.inCount,s.outCount,s.longest,s.dailyPeak,...s.weekdays,...s.monthly.map(m => m.count)]) {
    state = Math.imul(state ^ n, 16777619) >>> 0
  }
  function pick(size) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor(state / 4294967296 * size)
  }
  const choose = list => list[pick(list.length)]
  const busiest = Math.max(...s.weekdays)
  const days = names.filter((_, i) => s.weekdays[i] === busiest)
  const span = (Date.parse(s.last) - Date.parse(s.first)) / 86400000 + 1
  const quiet = span - s.days
  const [focus, aside] = chooseInsights(s, days, busiest, quiet, choose)
  const title = choosePersona(s, days, busiest, quiet, choose)
  const page = (frame, heading, body, amount = null) => ({
    frame, heading, body, amount, speech: choose(speech[frame]), art: choose(editions), palette: pick(palettes.length),
  })
  const dayText = s.days === 1 ? 'one day' : count(s.days, 'different day')
  const start = page(0, count(s.count, 'move'), `Your wallet clocked ${s.count === 1 ? 'one transaction' : count(s.count, 'transaction')} across ${dayText}.`)
  const pages = {
    in: page(1, 'Money in', s.inCount ? `${choose(['Cue the alert.', 'Money came through.', 'Incoming scene.'])} ${count(s.inCount, 'credit')} landed in this account, including transfers in.` : 'No credits appear in these rows.', s.incoming),
    out: page(2, 'Money out', s.outCount ? `${choose(['Over to the outflow.', 'Off it went.', 'Cut to the other side.'])} ${count(s.outCount, 'debit')} left this account, including transfers and fees.` : 'No debits appear in these rows.', s.outgoing),
    peak: {...page(3, s.peaks.length === 1 ? s.peaks[0] : `${s.peaks.length} months tied`,
      s.active === 1 ? `The only active month in these rows, with ${count(s.count, 'transaction')}.` :
      s.peaks.length === 1 ? `Your busiest month packed in ${count(s.peak, 'transaction')}. The spotlight is all yours.` :
      `Your busiest months recorded ${count(s.peak, 'transaction')} each.`), chart: true},
    focus: page(...focus.slice(1)),
    aside: page(...aside.slice(1)),
  }
  const finish = page(5, ...title)
  const order = choose(orders)
  return [start, ...order.map(beat => pages[beat]), finish]
}
