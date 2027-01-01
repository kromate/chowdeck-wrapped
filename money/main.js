import { demo, summaries, month } from './year.js'
import { comic, palettes, editions } from './story.js'
import { readPdf, banks } from './pdf/read.js'
import { readCsv } from './csv.js'
import { readXlsx } from './xlsx.js'
import { drawCard } from './card.js'
import { titles, sampleCast, portraitFor } from './cast.js'
import { soundtrack } from './sound.js'
import { examples } from './examples.js'

const $=id=>document.getElementById(id)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const modal=$('modal'), content=$('details')
const art={}
const sound=soundtrack($('sound'))
const number=n=>n.toLocaleString('en-NG')
const formatDate=iso=>Number(iso.slice(8))+' '+month(Number(iso.slice(5,7))-1).slice(0,3)
const range=s=>formatDate(s.first)+(s.first===s.last?'':' – '+formatDate(s.last))
const money=kobo=>{
  const absolute=BigInt(Math.abs(kobo))
  return (kobo<0?'−':'')+'₦'+number(absolute/100n)+'.'+String(absolute%100n).padStart(2,'0')
}

let year, panels=[], index=0, practiceFile=false, fictional=false, reading=0, check='', expiry
let running=false, animation, started=0, elapsed=0, originalFocus
const duration=7800

function element(tag,value,cls){
  const el=document.createElement(tag)
  if(value!=null) el.textContent=value
  if(cls) el.className=cls
  return el
}
function action(label,handler,cls='quiet'){
  const b=element('button',label,cls)
  b.type='button'
  b.onclick=handler
  return b
}
function link(label,href){
  const a=element('a',label)
  a.href=href
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function details(title,...body){
  pause()
  $('heading').textContent=title
  content.replaceChildren(...body.map(s=>typeof s==='string'?element('p',s):s))
  if(!modal.open){
    originalFocus=document.activeElement
    modal.showModal()
  }
  modal.scrollTop=0
  $('close').focus({preventScroll:true})
}
function dismiss(restore=true){
  reading++
  if(modal.open) modal.close()
  content.replaceChildren()
  if(restore && originalFocus?.isConnected) originalFocus.focus({preventScroll:true})
  originalFocus=null
}
$('close').onclick=()=>dismiss()
modal.oncancel=e=>{e.preventDefault();dismiss()}
$('source').onclick=()=>details('Inside the comic',
  'An Allworld app. The reader runs in this tab. It keeps dates and amounts long enough to calculate the story and sends no statement data to a server.',
  link('View source on GitHub ↗','https://github.com/kromate/chowdeck-wrapped/tree/main/money'),
  link('See the calculations','./year.js'),link('Inspect the PDF reader','./pdf/read.js'),
  link('Inspect the CSV reader','./csv.js'),link('Inspect the Excel reader','./xlsx.js'),
  link('See how each story is chosen','./story.js'),
  'No bank affiliation. Allworld Comics uses your file as supplied. Only you choose whether to share an image.')
$('examples').onclick=()=>{
  const list=element('div',null,'files')
  function download(label,file,bank){
    const a=element('a',label)
    a.href='examples/'+file
    a.download=file
    if(bank)a.setAttribute('aria-label','Download '+bank+' practice '+label)
    return a
  }
  for(const [id,bank] of examples){
    const row=element('div')
    const base='fictional-'+id+'-2026'
    row.append(element('strong',bank),download('PDF',base+'.pdf',bank),download('Excel',base+'.xlsx',bank))
    list.append(row)
  }
  details('Practice files',
    'Try a fictional 2026 account. Each pair has the same transactions in two formats. Allworld made these files for testing.',
    download('Download all 13 pairs and totals (ZIP)','allworld-practice.zip'),
    action('Choose a downloaded file',()=>{dismiss();$('file').click()},'primary'),list,
    download('Expected totals (CSV)','expected.csv'))
}
$('how').onclick=()=>details('How it works',
  'Choose one naira account statement. Use a text PDF from your bank, a UTF-8 CSV or a single account sheet in XLSX. Scans and photos cannot be read.',
  'We check totals or running balances before accepting a PDF. For spreadsheets without either check, you’ll see a warning. Choose a year and check the dates before playing.',
  'Money in and out include transfers and reversals. Net movement means credits minus debits. A statement can cover only part of a year.',
  'For a PDF, choose a text statement up to 100 pages. If the layout is unfamiliar, try the bank selector or export CSV with transaction date, debit, credit and balance.',
  'Tap the speaker to mute the soundtrack and effects. Your money type is a playful take on the activity in this file.',
  'Close or clear the recap to discard it. Idle recaps clear after five minutes. Your share card hides money amounts and bank details.',
  action('Choose statement',()=>{dismiss();$('file').click()},'primary'))
function remind(){
  clearTimeout(expiry)
  if(!fictional && (year || modal.open)) expiry=setTimeout(()=>reset(),300000)
}
function paint(frame=0,edition='day',palette=0,description=''){
  const img=art[edition] || art.day
  if(img)edition=img.dataset.edition
  const drawing=$('drawing')
  if(img) drawing.style.backgroundImage='url("'+img.src+'")'
  drawing.style.setProperty('--x',(frame%3*50)+'%')
  drawing.style.setProperty('--y',frame>=3?'100%':'0')
  const variants={
    day:['flies above Lagos','catches coins at sunrise','races a danfo','climbs a tower of coins','dances on a turntable','holds a trophy above the skyline'],
    night:['skates above the city','catches golden lights','rides a scooter','climbs toward the moon','mixes music at a party','lifts a star under fireworks'],
    lagoon:['surfs on the lagoon','pulls up a net of coins','crosses the finish line','sails in a paper boat','dances at a carnival','waves from a parade float']
  }
  drawing.setAttribute('aria-label',description||'A golden wallet in a red cape '+(variants[edition]??variants.day)[frame]+'.')
  const [paper,accent,pop]=palettes[palette]
  const root=document.documentElement.style
  root.setProperty('--paper',paper)
  root.setProperty('--accent',accent)
  root.setProperty('--pop',pop)
  if(!motion.matches && drawing.animate){
    drawing.animate([{scale:'1.07'},{scale:'1'}],{duration:450,easing:'ease-out'})
    $('speech').animate([{opacity:0,scale:'.7'},{opacity:1,scale:'1'}],{duration:300,easing:'ease-out'})
    $('caption').animate([{opacity:.25,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:360})
  }
}
function setSize(){
  $('scene').style.setProperty('--square',($('scene').clientHeight+3)+'px')
  const title=year?$('headline'):$('title')
  title.style.fontSize=''
  if(title.scrollWidth>title.clientWidth+1 && title.clientWidth>0){
    title.style.fontSize=(parseFloat(getComputedStyle(title).fontSize)*title.clientWidth/title.scrollWidth*.98)+'px'
  }
}
new ResizeObserver(setSize).observe($('scene'))
document.fonts.ready.then(setSize)
function reset(focus=true){
  pause()
  sound.pause(true)
  dismiss(false)
  clearTimeout(expiry)
  year=null
  practiceFile=false
  fictional=false
  panels=[]
  index=0
  check=''
  $('file').value=''
  $('reader').hidden=true
  $('intro').hidden=false
  $('home').setAttribute('aria-label','Allworld Comics home')
  for(const id of ['progress','coverage','issue','headline','line','summary','chart']) $(id).replaceChildren()
  $('chart').removeAttribute('aria-label')
  $('book').dataset.page='cover'
  $('speech').textContent='Omo, what a year!'
  paint()
  setSize()
  if(focus) $('choose').focus({preventScroll:true})
  scrollTo(0,0)
}
$('home').onclick=()=>reset()
$('clear').onclick=()=>reset()
window.addEventListener('pagehide',()=>reset(false))
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()})
document.addEventListener('pointerdown',remind,{passive:true})
document.addEventListener('keydown',e=>{
  remind()
  if(!year||modal.open||e.altKey||e.ctrlKey||e.metaKey) return
  const nav={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:panels.length-1}
  if(Object.hasOwn(nav,e.key)) {e.preventDefault();show(nav[e.key])}
})
$('screen').hidden=!document.fullscreenEnabled
$('screen').onclick=async()=>{
  try{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{$('screen').hidden=true}
}
document.onfullscreenchange=()=>$('screen').setAttribute('aria-label',document.fullscreenElement?'Exit full screen':'Full screen')

function table(pairs){
  const dl=element('dl')
  for(const [key,value] of pairs) dl.append(element('dt',key),element('dd',value))
  return dl
}
function totals(s){
  return table([['Money in',money(s.incoming)],['Money out',money(s.outgoing)],
    ['Net movement',money(s.net)],['Transactions',number(s.count)]])
}

function review(all,verification,practice=false){
  const select=element('select')
  select.id='year'
  for(const s of all) select.add(new Option(s.year,s.year))
  const label=element('label','Year to play')
  label.append(select)
  const box=element('div')
  const display=()=>{
    const s=all[select.selectedIndex]
    const amounts=element('details')
    amounts.className='private'
    amounts.append(element('summary','Check private totals'),totals(s))
    box.replaceChildren(element('p',number(s.count)+' transactions · '+range(s)+' '+s.year,'note'),amounts)
  }
  select.onchange=display
  display()
  const unverified=verification.startsWith('Unverified')
  const basis=element('p',unverified?verification+'. Confirm the figures against your statement before playing.':verification+'.',''+(unverified?'warning':'note'))
  details('Check your year',...(practice?[element('p','Fictional practice file','note')]:[]),label,box,basis,
    element('p','Only this year counts. The comic keeps your amounts private.','note'),
    action('Play my year',()=>start(all[select.selectedIndex],false,verification,practice),'primary'),
    action('Choose another file',()=>{dismiss();$('file').click()}))
  remind()
}

function retry(file,message,bank,pass=false) {
  const input=element(pass?'input':'select')
  const label=element('label',pass?'PDF password':'Bank on this statement')
  label.append(input)
  if(pass){
    input.type='password'
    input.autocomplete='off'
    input.maxLength=128
  }else{
    for(const [id,name] of banks) input.add(new Option(name,id))
    input.value=bank==='auto'?banks[0][0]:bank
  }
  const retry=()=>{
    const next=input.value
    if(pass)input.value=''
    loadFile(file, pass?bank:next,pass?next:'')
  }
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();retry()}}
  details(pass?'Locked PDF':'Check the format',message,label,
    ...(pass?[element('p','It opens this document on your device. Never enter your bank login or PIN.','note')]:[]),
    action(pass?'Open PDF':'Try this bank',retry,'primary'),
    action('Choose another file',()=>{dismiss();$('file').click()}))
  input.focus()
  remind()
}

async function loadFile(file,bank='auto',password=''){
  if(!file||year)return
  const id=++reading
  const meter=element('progress')
  meter.max=1
  meter.setAttribute('aria-label','Statement reading progress')
  const status=element('p','Opening your file on this device…')
  status.role='status'
  details('Reading your year',status,meter,action('Cancel',()=>dismiss()))
  remind()
  const ext=file.name.split('.').at(-1).toLowerCase()
  const practice=examples.some(([id])=>file.name.startsWith('fictional-'+id+'-2026'))
  try{
    if(!file.size || file.size>15*1024*1024) throw Error('Use a non-empty file up to 15 MB.')
    if(!['pdf','csv','tsv','xlsx'].includes(ext)) throw Error('Choose a PDF, CSV or XLSX statement for one naira account.')
    await new Promise(resolve=>setTimeout(resolve,70))
    if(id!==reading)return
    status.textContent='Checking dates, amounts and balances…'
    const result=ext==='pdf'?await readPdf(file,password,f=>{
      if(id!==reading)throw Error('Cancelled')
      meter.value=f
    },bank):ext==='xlsx'?await readXlsx(file):readCsv(await file.text())
    if(id!==reading)return
    const years=summaries(result.rows)
    review(years,result.verification,practice)
  }catch(error){
    if(id!==reading)return
    if(error.code==='PASSWORD'||error.code==='PDF_UNVERIFIED')return retry(file,error.message,bank,error.code==='PASSWORD')
    const network=error.code==='PDF_READ'||error instanceof TypeError||!navigator.onLine
    const message=(!navigator.onLine && ext==='pdf')?'The PDF reader needs a connection the first time it opens. Reconnect and refresh the page.':error instanceof TypeError?'Part of the reader could not load. Check the connection and refresh the page.':error.message
    details('Couldn’t read this file',element('p',message,'warning'),
      ...(network?[action('Try again',()=>loadFile(file,bank))]:[]),
      action('Choose another file',()=>{dismiss();$('file').click()},'primary'),
      action('See supported formats',()=>$('how').click()))
  }
}
$('choose').onclick=()=>$('file').click()
$('file').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  loadFile(file)
}
$('book').ondragover=e=>{e.preventDefault();if(!year&&!modal.open)$('book').classList.add('over')}
$('book').ondragleave=()=>$('book').classList.remove('over')
document.ondrop=e=>{
  e.preventDefault()
  $('book').classList.remove('over')
  if(year||modal.open||$('choose').disabled)return
  if(e.dataTransfer.files.length!==1) return details('One file at a time','Choose one account statement to keep the totals separate.')
  loadFile(e.dataTransfer.files[0])
}

function updateToggle(){
  const label=running?'Pause':'Play'
  $('toggle').setAttribute('aria-label',label)
  $('toggle').title=label
  $('toggle').querySelector('use').setAttribute('href','#'+label.toLowerCase())
}
function pause(transition=false){
  if(!transition)sound.pause()
  if(running)elapsed+=performance.now()-started
  running=false
  cancelAnimationFrame(animation)
  updateToggle()
}
function play(){
  if(!year||running||modal.open||index===panels.length-1)return
  running=true
  sound.play()
  updateToggle()
  started=performance.now()
  const fill=$('progress').children[index].firstElementChild
  function tick(now){
    if(!running)return
    const progress=Math.max(0,(elapsed+now-started)/duration)
    if(progress>=1){show(index+1);return}
    fill.style.transform='scaleX('+progress+')'
    animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
}
function start(s,sample,verification,practice=false,atEnd=false){
  dismiss(false)
  sound.pause(true)
  year=s
  practiceFile=practice
  fictional=sample
  check=verification
  panels=comic(s)
  $('reader').hidden=false
  $('intro').hidden=true
  $('progress').replaceChildren(...panels.map((_,i)=>{
    const b=action('',()=>show(i),'')
    b.setAttribute('aria-label',i===panels.length-1?'My money type':'Scene '+(i+1))
    b.append(element('span'))
    return b
  }))
  $('home').setAttribute('aria-label',sample?'Return to cover':'Clear my recap')
  $('clear').textContent=sample?'Back to cover':'Clear my recap'
  $('issue').textContent=(sample?'Sample · ':check.startsWith('Unverified')?'Unchecked · ':'My year · ')+s.year
  show(atEnd?panels.length-1:0,!atEnd&&!motion.matches)
  $('headline').focus({preventScroll:true})
  remind()
}
let sampleNumber=0
function playSample(){
  const n=sampleNumber++%3
  let s=demo()
  if(n){
    const dates=Array.from({length:365},(_,i)=>new Date(Date.UTC(2026,0,i+1)))
    const rows=dates.filter((date,i)=>n===1 ? date.getUTCDay()===6 : i%9===0 || (date.getUTCMonth()===4 && i%2===0))
      .map((d,i)=>({date:d.toISOString().slice(0,10),credit:i%4===0?1200000+i*22005:0,debit:i%4===0?0:120000+(i*7515)%350000}))
    s=summaries(rows)[0]
  }
  start(s,true,'Fictional example')
}
$('sample').onclick=playSample
const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function weekStrip(s){
  const chart=element('div',null,'week-strip')
  chart.setAttribute('role','img')
  const peak=Math.max(...s.weekdays)
  const labels=[]
  for(const i of [1,2,3,4,5,6,0]){
    const value=s.weekdays[i]
    const day=element('span')
    const bar=element('i')
    bar.style.height=100*value/peak+'%'
    if(value===peak)day.className='peak'
    const label=dayNames[i]+' · '+number(value)
    labels.push(label)
    day.title=label
    day.append(element('strong',number(value)),bar,element('b',dayNames[i].slice(0,3)))
    chart.append(day)
  }
  chart.setAttribute('aria-label','Transactions by weekday. '+labels.join(', '))
  return chart
}

function activityDetails(s){
  const peak=Math.max(...s.weekdays)
  const days=dayNames.filter((_,i)=>s.weekdays[i]===peak)
  const top=days.length===1?days[0]:days.length+' days tied'
  const tally=(value,word)=>number(value)+' '+word+(value===1?'':'s')
  const span=1+(Date.parse(s.last)-Date.parse(s.first))/86400000
  const measures=table([
    ['Active days',number(s.days)+' of '+number(span)],
    ['Longest streak',tally(s.longest,'day')],
    ['Most on one date',tally(s.dailyPeak,'transaction')],
    ['Busiest day of the week',top+' · '+number(peak)+(days.length>1?' each':'')],
    ['Weekend transactions',number(s.weekend)+' of '+number(s.count)],
    ['Months with activity',number(s.active)+' of 12'],
    ['Busiest month',s.peaks.length===1?s.peaks[0]:s.peaks.length+' tied']
  ])
  const months=element('div',null,'calendar')
  for(const [i,m] of s.monthly.entries()){
    const dates=s.calendar.filter(d=>Number(d.date.slice(5,7))===i+1)
    const label=month(i)+' · '+tally(dates.length,'day')+' · '+tally(m.count,'move')
    if(!dates.length){
      months.append(element('p',month(i)+' · No entries'))
      continue
    }
    const list=element('details')
    list.append(element('summary',label),table(dates.map(({date,count})=>[
      dayNames[new Date(date).getUTCDay()]+' '+formatDate(date),tally(count,'move')
    ])))
    months.append(list)
  }
  details('My days in motion',
    element('p',(fictional||practiceFile?'Fictional sample · ':'')+range(s)+' '+s.year+' · '+tally(s.count,'transaction'),'note'),
    'An active day has at least one transaction. The span runs from the first to the last date in these rows.',
    measures,element('strong','Transactions by weekday'),weekStrip(s),
    element('strong','Open a month to see each active day'),months,
    element('p','Only the selected year and the rows in this file count. A zero means no entries were listed.','note'),
    action('Back to my type',()=>dismiss(),'primary'))
}

function activitySummary(s){
  const panel=element('section',null,'rhythm')
  const metrics=element('div',null,'metrics')
  const busiest=s.peaks.length===1?s.peaks[0].slice(0,3):s.peaks.length+' tied'
  for(const [value,label] of [[number(s.count),'Transactions'],[number(s.days),'Active days'],[s.longest+(s.longest===1?' day':' days'),'Longest streak'],[busiest,'Top month']]){
    const stat=element('div')
    stat.append(element('strong',value),element('span',label))
    metrics.append(stat)
  }
  const heading=element('div',null,'rhythm-head')
  const more=action('Day & month details',()=>activityDetails(s))
  more.setAttribute('aria-haspopup','dialog')
  heading.append(element('b','Moves by weekday'),more)
  panel.append(metrics,heading,weekStrip(s))
  return panel
}

// The gallery uses fictional histories and the same renderer as the PNG export.
async function openGallery(){
  if(year&&!fictional)return
  const intro=element('p','Pick a cover to explore the week, replay the story or save the image. All 26 examples use fictional 2026 statements.')
  const grid=element('div',null,'cast')
  const status=element('p','Printing the covers…','note')
  status.role='status'
  details('All 26 money types',intro,status,grid)
  try{
    await coversReady()
    if(!grid.isConnected)return
    const cast=sampleCast()
    const missing=Object.keys(art).length<5||editions.some(key=>art[key]?.dataset.edition!==key)
    if(missing){
      status.textContent='Some illustrations could not load. A few covers use alternate art. Reopen the page when your connection improves.'
    }else status.remove()
    for(const [i,name] of titles.entries()){
      if(i%4===0)await new Promise(requestAnimationFrame)
      if(!grid.isConnected)return
      const s=cast.get(name)
      if(!s)throw Error('Missing fictional example')
      const panels=comic(s)
      const full=drawCard(s,panels,art,true)
      const tile=action('',()=>{
        start(s,true,'Fictional example',false,true)
      },'issue-cover')
      tile.setAttribute('aria-label','Open '+name+' sample')
      const small=element('canvas')
      small.width=480
      small.height=600
      small.setAttribute('aria-hidden','true')
      const ctx=small.getContext('2d',{alpha:false})
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(full,0,0,small.width,small.height)
      full.width=0
      const label=element('span',name)
      tile.append(small,label)
      grid.append(tile)
    }
  }catch{
    if(!grid.isConnected)return
    grid.before(element('p','The gallery couldn’t finish loading. Close it and try again.','warning'))
    status.remove()
  }
}

$('types').onclick=openGallery
$('other').onclick=openGallery
$('other').textContent='All 26 types'
function show(n,autoplay=running){
  if(!year||n<0||n>=panels.length)return
  pause(true)
  index=n
  elapsed=0
  const p=panels[n], final=n===panels.length-1
  $('book').dataset.page=final?'final':'story'
  $('speech').textContent=p.speech
  $('headline').textContent=p.heading
  $('line').textContent=p.body
  $('issue').textContent=(fictional?'Sample · ':practiceFile?'Practice · ':check.startsWith('Unverified')?'Unchecked · ':'')+(final?'My money type · ':'')+year.year
  $('other').hidden=!(final && fictional)
  $('summary').hidden=$('meet').hidden=!final
  $('summary').replaceChildren()
  if(final) $('summary').append(activitySummary(year))
  $('coverage').textContent=range(year)
  $('chart').hidden=!(p.chart || p.frame===3 && (year.peaks.includes(p.heading)||p.heading.includes('months tied')))
  if(!$('chart').hidden){
    $('chart').setAttribute('role','img')
    $('chart').setAttribute('aria-label',year.monthly.map((m,i)=>month(i)+' '+m.count).join(', '))
    $('chart').replaceChildren(...year.monthly.map(({count},i)=>{
      const bar=element('span')
      bar.append(element('b',month(i).slice(0,1)))
      bar.style.height=(100*count/year.peak)+'%'
      bar.title=month(i)+' · '+count
      bar.classList.toggle('peak',count===year.peak)
      return bar
    }))
  }
  $('private').hidden=!final
  $('toggle').hidden=final
  $('back').hidden=n===0
  $('next').querySelector('span').textContent=final?'Share my type':n===panels.length-2?'Reveal':'Next'
  $('skip').textContent=final?'Replay':'My type'
  Array.from($('progress').children).forEach((b,i)=>{
    b.classList.toggle('past',i<n||final)
    b.setAttribute('aria-current',i===n?'step':'false')
    b.firstChild.style.transform=''
  })
  sound.scene(p.frame,autoplay&&!final)
  const portrait=final&&portraitFor(p,art)
  if(portrait)paint(portrait.frame,portrait.sheet,p.palette,portrait.description)
  else paint(p.illustration??p.frame,p.art,p.palette)
  setSize()
  if(autoplay && !final) play()
  scrollTo(0,0)
}
$('toggle').onclick=()=>running?pause():play()
$('private').onclick=()=>details('Private totals',
  element('p',range(year)+' '+year.year+' · '+check,'note'),totals(year),
  'Credits and debits include transfers. The comic and share card both hide these amounts.',
  action('Back to my type',()=>dismiss(),'primary'))
$('next').onclick=()=>index===panels.length-1?share():show(index+1)
$('back').onclick=()=>show(index-1)
$('skip').onclick=()=>index===panels.length-1?show(0,!motion.matches):show(panels.length-1)
let touch
$('scene').onpointerdown=e=>{
  if(year){touch=[e.clientX,e.clientY];$('scene').setPointerCapture(e.pointerId)}
}
$('scene').onpointerup=e=>{
  if(!touch||!year)return
  const x=e.clientX-touch[0],y=e.clientY-touch[1]
  touch=null
  if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.6)show(index+(x<0?1:-1))
}
$('scene').onpointercancel=()=>{touch=null}
motion.addEventListener?.('change',()=>{if(motion.matches)pause()})

function share(){
  let style=0, exportId=0, picture
  const label=element('label')
  const counts=element('input')
  counts.type='checkbox'
  label.append(counts,' Include activity stats')
  const status=element('p','', 'note')
  status.role='status'
  const save=action('Save image',()=>{
    const a=element('a')
    a.download=picture.name
    const url=URL.createObjectURL(picture)
    a.href=url
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  })
  const send=action('Share',async()=>{
    try{await navigator.share({files:[picture]})}
    catch(error){if(error.name!=='AbortError')status.textContent='Sharing is unavailable here. Save the image to post it.'}
  },'primary')
  const options=element('div',null,'row')
  const preview=element('figure')
  const actions=element('div',null,'row')
  const change=action('Change cover',()=>{style=(style+1)%3;update()})
  options.append(label,change)
  actions.append(send,save)
  details('Your cover',preview,options,status,actions)
  function update(){
    const id=++exportId
    picture=null
    save.disabled=send.disabled=true
    status.textContent='Money amounts, bank and account details stay off the card.'
    let card
    try{ card=drawCard(year,panels,art,fictional||practiceFile,counts.checked,style) }
    catch{ preview.replaceChildren(); status.textContent='This browser could not draw the card. Try a different browser.';return }
    preview.replaceChildren(card)
    card.toBlob(blob=>{
      if(id!==exportId||!preview.isConnected)return
      if(!blob){status.textContent='Couldn’t save an image on this device. Try a screenshot.';return}
      const type=panels.at(-1).heading.toLowerCase().replace(/[^a-z]+/g,'-')
      picture=new File([blob],'money-'+type+'-'+year.year+'-'+(style+1)+'.png',{type:'image/png'})
      send.hidden=!(navigator.share&&navigator.canShare?.({files:[picture]}))
      save.className=send.hidden?'primary':'quiet'
      save.disabled=send.disabled=false
    },'image/png')
  }
  counts.onchange=update
  status.textContent='Preparing your illustration…'
  save.disabled=send.disabled=change.disabled=counts.disabled=true
  coversReady().then(()=>{
    if(!preview.isConnected)return
    counts.disabled=change.disabled=false
    update()
  })
}

let artReady
async function coversReady(){
  // A stalled alternate sheet must not prevent a reader from saving a cover.
  let timer
  const timeout=new Promise(resolve=>{timer=setTimeout(resolve,5000)})
  try{await Promise.race([Promise.all([artReady,document.fonts.ready]),timeout])}
  finally{clearTimeout(timer)}
}
async function loadSheet(key){
  const image=new Image()
  image.src='artwork/'+key+'.webp'
  await image.decode()
  image.dataset.edition=key
  art[key]=image
  return image
}
async function loadArt(){
  const images=editions.map(loadSheet)
  let first
  try{ first=await Promise.any(images) }
  catch{ window.retryOpening();return }
  for(const key of editions)art[key]??=first
  $('boot').hidden=true
  $('choose').disabled=$('sample').disabled=false
  paint()
  setSize()
  artReady=Promise.allSettled([...images,loadSheet('spotlight'),loadSheet('encore')])
  $('types').disabled=false
  if(location.hash==='#types'&&!modal.open&&!year)openGallery()
  await artReady
  if(!year)paint()
  else if(index===panels.length-1){
    const end=panels[index], cover=portraitFor(end,art)
    if(cover)paint(cover.frame,cover.sheet,end.palette,cover.description)
  }
}
loadArt()
