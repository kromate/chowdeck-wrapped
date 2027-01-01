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
  if(s.days===1)return ['The one-day wonder','One day. A whole plot. You did the cameo and still got top billing.','One scene and I stole the show.']
  if(s.outCount>=5 && BigInt(s.largestDebit)*2n>=BigInt(s.outgoing))return [
    'Big Move Boss','One debit matched or beat all the others combined. Even the plot twist had a plot twist.','I make an entrance. My wallet follows.']
  if(s.weekend*5>=s.count*2 && s.count>=4)return [
    'Weekend Minister',`Your wallet elected you Minister of Enjoyment. ${format(s.weekend)} of ${format(s.count)} moves landed on a weekend.`,'My weekends have their own budget committee.']
  if(s.longest>=20)return ['The Streak Keeper',`You made a move ${format(s.longest)} days in a row. Even your calendar needed a water break.`,'My calendar asked for a day off.']
  if(s.inCount>=s.outCount*2 && s.inCount>=5)return ['Alert Magnet','At least two in every three moves were credits. Your wallet knows how to draw a crowd.','Alerts know my address.']
  if(s.early*2>=s.count&&s.active>=3)return ['First Week Captain','At least half your moves came in the first seven days of a month. You got there before the chairs.','I arrive before the chairs.']
  if(s.late*2>=s.count&&s.active>=3)return ['The Closer','At least half your moves landed after the 21st. You saved the best scene for the last act.','When the credits roll, I walk in.']
  if(days.length===1 && s.days>=5 && busiest*3>=s.count)return [days[0]+' Headliner',`${days[0]} took the lead with ${count(busiest,'move')}. If the week had a stage, that was your night.`,days[0]+' is my main character.']
  if(s.dailyPeak>=4&&s.dailyPeak*8>=s.count)return ['One Day Festival',`${count(s.dailyPeak,'move')} on a single date. Your wallet turned one square on the calendar into a whole festival.`,'One day. A whole festival.']
  if(s.active>1&&s.peak*3>s.count)return ['The Scene Stealer','One month claimed over a third of your moves. Somebody get that month its own spin-off.','One chapter stole my whole show.']
  const cast=[]
  if(s.longest>=7)cast.push(['The Marathoner',`A streak of ${format(s.longest)} days. Your wallet turned a quick errand into a long-distance event.`,'I went the distance.'])
  if(s.days===s.count)cast.push(['One Take Wonder','One move on each active day. No retakes. No blooper reel. Someone call the director.','I got it on the first take.'])
  if(s.active===12)cast.push(['The Resident DJ','Every month made the setlist. Your wallet kept the whole year on the dance floor.','Twelve months. No skips.'])
  if(s.weekdays.every(Boolean))cast.push(['Seven Day Star','Monday through Sunday, every day of the week made an appearance. Your wallet works the circuit.','I had a gig every day of the week.'])
  if(s.outCount>=16 && BigInt(s.largestDebit)*8n<BigInt(s.outgoing))cast.push(['Small Small CEO','No single debit took even an eighth of the total. Small small, the whole story came together.','Small small, I built a whole season.'])
  if(quiet>25&&quiet>s.days)cast.push(['The Silent Operator',`${count(quiet,'day')} between your first and last moves had no action. You know how to keep them guessing.`,'I move quietly. The sequel is loud.'])
  if(s.days>=150)cast.push(['The City Runner',`You showed up on ${count(s.days,'different day')}. Even the danfo driver asked for your route.`,'Catch me if you can.'])
  if(s.active>=9&&s.peak*5<=s.count)cast.push(['Rhythm Captain','No month had more than a fifth of your moves. You kept the beat without a drum solo.','I set the tempo.'])
  if(cast.length)return choose(cast)
  return s.count<=6 ? ['The Cameo Kingpin','Just a handful of moves. Some people only need a few lines to steal the scene.','I make my cameos count.'] :
    ['The Pace Setter',`${count(s.count,'move')} across ${count(s.days,'active day')}. Your wallet likes to set its own tempo.`,'I move to my own beat.']
}

function signature(s){
  if(s.active===1)return ['Guest appearance','Just one month on this statement. A short film still deserves a premiere.']
  if(s.active===12)return ['No skips','Every month made the soundtrack. January started it. December brought it home.']
  if(s.late>s.early)return ['Closing act','The last stretch of the month, from the 22nd on, saw more action than the first week.']
  if(s.early>s.late)return ['First on set','The first week of the month was busier than the stretch from the 22nd on. You came ready.']
  return ['Perfect timing','The first week and the stretch from the 22nd on tied for moves. Your wallet likes symmetry.']
}

function twist(s){
  if(s.days===1)return ['One and done','All that action fits on a single date. Blink and you might miss it.']
  if(s.outCount>=5 && BigInt(s.largestDebit)*2n>=BigInt(s.outgoing))return ['Plot twist!','One debit did at least half the heavy lifting. Was it a transfer? Only you know that backstory.']
  if(s.inCount===s.outCount)return ['Double act','Exactly as many credits as debits. The two sides of your wallet rehearsed this.']
  if(s.inCount>s.outCount)return ['The welcome party','Credits outnumbered debits. Your wallet spent more time opening the door than waving goodbye.']
  if(s.outCount>=s.inCount*3)return ['Dispatch mode','At least three in four moves were debits. Your wallet stayed on the road. Transfers count too.']
  return ['Always in motion','There were more debits than credits. Your wallet had places to be. Transfers count too.']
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
  // A stable issue uses activity, including relative concentration. No monetary values enter a panel.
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
  const page = (frame, heading, body) => ({
    frame, heading, body, speech: choose(speech[frame]), art: choose(editions), palette: pick(palettes.length),
  })
  const dayText = s.days === 1 ? 'one day' : count(s.days, 'different day')
  const start = page(0, count(s.count, 'move'), `Your wallet clocked ${s.count === 1 ? 'one transaction' : count(s.count, 'transaction')} across ${dayText}.`)
  const pages = {
    in: page(1, ...signature(s)),
    out: page(2, ...twist(s)),
    peak: {...page(3, s.peaks.length === 1 ? s.peaks[0] : `${s.peaks.length} months tied`,
      s.active === 1 ? `The only active month in these rows, with ${count(s.count, 'transaction')}.` :
      s.peaks.length === 1 ? `Your busiest month packed in ${count(s.peak, 'transaction')}. The spotlight is all yours.` :
      `Your busiest months recorded ${count(s.peak, 'transaction')} each.`), chart: true},
    focus: page(...focus.slice(1)),
    aside: page(...aside.slice(1)),
  }
  const finish = {...page(5, title[0], title[1]),motto:title[2]}
  // Each character gets a closing illustration to suit their title.
  if(/DJ|Rhythm|Minister|Headliner/.test(title[0]))finish.illustration=4
  if(/Runner|Marathoner|Pace|Streak/.test(title[0]))finish.illustration=2
  if(/Magnet|Small Small/.test(title[0]))finish.illustration=1
  if(/Silent|Closer/.test(title[0]))finish.illustration=3
  if(title[0]==='The Resident DJ')finish.art='day'
  const order = choose(orders)
  return [start, ...order.map(beat => pages[beat]), finish]
}
