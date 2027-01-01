import { summaries, demo } from './year.js'
import { comic } from './story.js'

// Each title owns a square in the three-column, two-row comic sheets.
// Load the same sheets for everyone, without disclosing the reader's title in a URL.
const portraits = {
  'Weekend Minister':['encore',3,'relaxes on the beach with a coconut'],
  'Big Move Boss':['spotlight',3,'rockets through a pink sky'],
  'The Silent Operator':['spotlight',1,'investigates the city with a magnifying glass'],
  'Rhythm Captain':['encore',4,'plays a drum solo'],
  'Small Small CEO':['spotlight',5,'drops a coin into a pink piggy bank'],
  'The City Runner':['day',2,'races a yellow danfo'],
  'Alert Magnet':['spotlight',2,'pulls coins in with a horseshoe magnet'],
  'The Resident DJ':['night',4,'mixes music at a party'],
  'First Week Captain':['encore',2,'steers a boat at sunrise'],
  'The Scene Stealer':['spotlight',4,'steps through red velvet curtains'],
  'The Streak Keeper':['day',3,'climbs a glittering coin tower'],
  'The Closer':['night',3,'climbs toward the moon'],
  'The Marathoner':['encore',0,'runs for a gold medal'],
  'One Day Festival':['lagoon',5,'waves from a carnival float'],
  'One Take Wonder':['spotlight',0,'snaps a film clapperboard'],
  'The one-day wonder':['encore',5,'springs out of a gift box'],
  'The Pace Setter':['night',2,'rides a scooter through Lagos'],
  'The Cameo Kingpin':['day',5,'lifts a trophy at sunset'],
  'Seven Day Star':['night',5,'holds a star under fireworks'],
  'Monday Headliner':['day',0,'flies high above Lagos'],
  'Tuesday Headliner':['day',1,'catches a shower of coins at sunrise'],
  'Wednesday Headliner':['night',0,'skates over city lights'],
  'Thursday Headliner':['lagoon',3,'sails in a paper boat'],
  'Friday Headliner':['encore',1,'sings into a vintage microphone'],
  'Saturday Headliner':['lagoon',4,'dances at a carnival'],
  'Sunday Headliner':['lagoon',0,'surfs on the lagoon']
}

export function portraitFor(closing,art){
  const portrait=portraits[closing.heading]
  if(!portrait)return null
  const [sheet,frame,action]=portrait
  if(art[sheet]?.dataset.edition!==sheet)return null
  return {sheet,frame,description:'A golden wallet in a red cape '+action+'.'}
}

export const titles=Object.keys(portraits)

const dates=Array.from({length:365},(_,i)=>{
  const d=new Date(Date.UTC(2026,0,i+1))
  return {date:d.toISOString().slice(0,10),day:d.getUTCDate(),month:d.getUTCMonth(),weekday:d.getUTCDay()}
})

function example(days,mode='mixed'){
  const rows=days.map(({date},i)=>{
    const incoming=mode==='credits'?i%4!==0:i%4===3
    const amount=mode==='spike'&&i===0?40000000:50000+i*317%120000
    return {date,credit:incoming?amount:0,debit:incoming?0:amount}
  })
  return summaries(rows)[0]
}

// Start at a day offset, take every nth day, optionally double some entries.
// The regular schedules exercise the cast that can qualify for multiple roles.
const SEEDS=[
  [0,1,10,0], [0,1,10,3], [80,1,10,0], [29,9,10,0],
  [29,25,10,0], [3,9,14,1], [14,25,14,4], [0,2,160,0]
]

export function sampleCast(){
  const cast=new Map()
  function include(s){
    const name=comic(s).at(-1).heading
    if(!cast.has(name))cast.set(name,s)
  }
  include(demo())
  include(example([dates[44],dates[44]]))
  include(example(dates.slice(15,95),'spike'))
  include(example(dates.filter(d=>d.weekday===0||d.weekday===6||d.day===10)))
  include(example(dates.slice(120,152)))
  include(example(dates.filter((_,i)=>i%5===0),'credits'))
  include(example(dates.filter(d=>d.day<=6)))
  include(example(dates.filter(d=>d.day>=24)))
  for(let weekday=0;weekday<7;weekday++){
    include(example(dates.filter(d=>
      (d.weekday===weekday&&d.day>=8&&d.day<15&&d.month<6)||
      (d.weekday===1+d.month%5&&d.day>=15&&d.day<22))))
  }
  include(example([...Array(7).fill(dates[12]),...dates.slice(15,26),...dates.slice(50,65)]))
  include(example(dates.filter((d,i)=>i%10===0||d.month===4&&d.day%2===0)))
  include(example([4,4,5,6].map(i=>dates[i])))
  include(example([4,4,5,5,6,6,7,7].map(i=>dates[i])))
  for(const [offset,stride,size,repeat] of SEEDS){
    const selected=Array.from({length:size},(_,i)=>dates[(offset+i*stride)%365])
    include(example(selected.flatMap((day,i)=>repeat&&i%repeat===0?[day,day]:[day])))
  }
  return cast
}
