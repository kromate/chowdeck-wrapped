const MAX_AMOUNT = Number.MAX_SAFE_INTEGER
const months = 'January February March April May June July August September October November December'.split(' ')
export const month = i => months[i]
const valid = (test) => {
  if (!test) throw Error('Some dates or amounts could not be verified. Try a fresh statement for one account.')
}

export function summaries(rows) {
  valid(Array.isArray(rows) && rows.length && rows.length <= 50000)
  const years = new Map()
  for (const { date, credit, debit } of rows) {
    valid(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date))
    const day = new Date(date + 'T00:00:00Z')
    valid(Number.isFinite(+day) && day.toISOString().startsWith(date))
    const year = day.getUTCFullYear()
    valid(year >= 1900 && year <= new Date().getUTCFullYear() + 1)
    valid([debit,credit].every(n => Number.isSafeInteger(n) && n >= 0) && (debit > 0) !== (credit > 0))
    if (!years.has(year)) years.set(year, {
      year, first:date, last:date, incoming:0, outgoing:0, inCount:0, outCount:0, weekend:0, largestDebit:0, early:0, late:0,
      monthly:Array.from({length:12},()=>({count:0, credit:0, debit:0})), dates:new Map(), weekdays:Array(7).fill(0)
    })
    const s=years.get(year)
    s.incoming += credit
    s.outgoing += debit
    s.largestDebit=Math.max(s.largestDebit,debit)
    if(day.getUTCDate()<=7)s.early++
    if(day.getUTCDate()>=22)s.late++
    valid(s.incoming <= MAX_AMOUNT && s.outgoing <= MAX_AMOUNT)
    if (credit) s.inCount++
    else s.outCount++
    if (day.getUTCDay()===0 || day.getUTCDay()===6) s.weekend++
    if (date < s.first) s.first=date
    if (date > s.last) s.last=date
    s.dates.set(date,(s.dates.get(date) || 0)+1)
    s.weekdays[day.getUTCDay()]++
    const bucket=s.monthly[day.getUTCMonth()]
    bucket.count++
    bucket.credit += credit
    bucket.debit += debit
  }
  return [...years.values()].map(({dates,...s})=>{
    const count=s.inCount+s.outCount
    const peak=Math.max(...s.monthly.map(x=>x.count))
    const peaks=months.filter((_,i)=>s.monthly[i].count===peak)
    const sequence=[...dates.keys()].sort()
    let longest=1, run=1
    for (let i=1;i<sequence.length;i++){
      run=Date.parse(sequence[i])-Date.parse(sequence[i-1])===86400000 ? run+1 : 1
      longest=Math.max(longest,run)
    }
    // Keep only counts per active date for the private, expandable calendar.
    const calendar=sequence.map(date=>({date,count:dates.get(date)}))
    return {...s, calendar, longest, dailyPeak:Math.max(...dates.values()), count, net:s.incoming-s.outgoing, days:dates.size, peak, peaks,
      active:s.monthly.filter(x=>x.count>0).length, weekendPct:Math.round(100*s.weekend/count)}
  }).sort((a,b)=>b.year-a.year)
}

export function demo() {
  // Fixed fictional transactions. Used only when the reader asks for the sample.
  return summaries(Array.from({length:12},(_,i)=>Array.from({length:[32,25,44,39,29,18,47,36,51,35,26,42][i]},(_,j)=>({
    date:'2026-'+String(i+1).padStart(2,'0')+'-'+String((j*7+i)%27+1).padStart(2,'0'),
    credit:j%6===0 ? 2200000+(i+1)*171001+j*1700 : 0,
    debit:j%6===0 ? 0 : 65000+((j*34769+i*37564)%920000)
  }))).flat())[0]
}

export function archetype(s) {
  if (s.days===1) return ['The one-day wonder', 'One day gets a whole comic. That’s star power.']
  if (s.weekendPct>=40) return ['Weekend headliner', 'When Saturday called, your wallet picked up.']
  if (s.active>=9 && s.peak*5 <= s.count) return ['The steady beat', 'From month to month, you kept the rhythm going.']
  if (s.peak*3 > s.count && s.active>1) return ['The scene stealer', 'One month took the spotlight. The rest of the cast wants a sequel.']
  if (s.days>=150) return ['City in motion', 'Your wallet knows every shortcut in town.']
  return ['The pace setter', 'Some days were quiet. Others deserve their own soundtrack.']
}
