// Allworld Comics. Optional disclosure-gated Chowdeck OTP recap, plus local order-file and sample modes.
(()=>{
'use strict'
const $=id=>document.getElementById(id)
const sheets=['regular','midnight','explorer','weekend'].map(id=>{const img=new Image();img.src=id+'.'+window.comicFormat;return img})
const people=['Explorer','Weekend','Night owl','Regular']
const books=[2,3,1,0]
const colors=[['#fff5db','#ffce46','#a42b16'],['#fff0f6','#80eae0','#532087'],['#fff8e4','#bae868','#006145'],['#fff4ec','#ffb476','#75237d']]
const poses=[
 ['You promised.','All of this?','Again?','Still awake?','Party time.','On leave.','That’s a wrap.'],
 ['Again?','A bedsheet?','Another bag?','Go to bed.','Breakfast?','Night, Lagos.','Lights out.'],
 ['Pack my lid!','Is this\\nour route?','Here too?','Still open!','Try a bite.','Window seat!','What a trip.'],
 ['It’s Saturday!','Check the\\ndates!','Play it again.','Five more\\nminutes.','Pass the zobo.','On leave!','Alarm off.']
]
const descriptions=[
 ['A red pot peers over a plate of jollof.','The lid flies off as a receipt unfurls.','The kitchen fills with takeaway bags.','A sleepy pot checks its phone.','The pot surveys a party spread.','The pot takes a hammock break.'],
 ['A turquoise pot eyes a box of suya.','A long receipt curls round the pot.','Pink takeaway bags arrive.','The pot nods off beside a clock.','Fireworks light a rooftop feast.','The pot sleeps in a moonlit hammock.'],
 ['A yellow pot peeks over grilled fish and plantain.','The receipt becomes a road full of yellow buses.','Food pins cover a folded map.','A red lantern lights a bowl of noodles.','A market table fills with puff-puff.','The pot travels with a stack of suitcases.'],
 ['A purple pot eyes eggs and akara.','A calendar flies off the table.','Takeaway boxes spin on a turntable.','The pot sleeps by a plate of puff-puff.','Jollof and fish fill a sunset table.','The pot floats on a flamingo ring.']
]
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let edition="Private issue"
let sample=0,step=-1,year=null,panels=[],personal=false,ready=false,idle,cleared=false
let active=document.createElement('canvas')
active.width=active.height=768
$('ink').append(active)
const paint=(c,s,n)=>{
 const ctx=c.getContext('2d',{alpha:false})
 ctx.drawImage(sheets[s],512*(n%3)+3,512*Math.floor(n/3)+3,506,506,0,0,c.width,c.height)
}
function picture(s,n,animate=true){
 const colorsNow=colors[s]
 ;['--paper','--mark','--hero'].forEach((k,i)=>document.documentElement.style.setProperty(k,colorsNow[i]))
 const speech=poses[s][step===6?6:n].replace('\\n','\n')
 $('bubble').textContent=speech
 $('ink').setAttribute('aria-label',(window.comicFormat==='webp'?descriptions[s][n]:'An illustrated cooking pot.')+' The pot says “'+speech.replace('\n',' ')+'”')
 $('ink').style.setProperty('--crop',['32%','60%','61%','42%','48%','48%'][n])
 paint(active,s,n)
 if(!motion.matches&&animate){
   const options={duration:390,easing:'cubic-bezier(.22,1,.36,1)'}
   active.animate([{transform:'scale(1.06)'},{transform:'scale(1)'}],options)
   $('bubble').animate([{transform:'scale(.8) rotate(-12deg)',opacity:0},{transform:'scale(1) rotate(-6deg)',opacity:1}],{...options,delay:100,fill:'backwards'})
   $('content').animate([{transform:'translateY(8px)',opacity:.55},{transform:'translateY(0)',opacity:1}],options)
 }
}
function fit(){
 const title=$('headline')
 title.style.fontSize=''
 const size=parseFloat(getComputedStyle(title).fontSize)
 if(title.scrollWidth>title.clientWidth+1)title.style.fontSize=(size*title.clientWidth/title.scrollWidth*.98)+'px'
}
function headline(lines){
 $('headline').replaceChildren(...lines.map(line=>{const span=document.createElement('span');span.textContent=line;return span}))
 fit()
}
function meter(s){
 const dl=document.createElement('dl')
 const pairs=[['Completed orders',s.orders],['Different spots',s.vendors],['Most at one spot',s.repeats],['Weekend orders',s.weekend],['Late orders',s.afterDark],[s.peak.length===1?'Peak month':'Peak months',s.peak.map(m=>m.slice(0,3)).join(', ')+' · '+s.busiest]]
 for(const [label,value] of pairs){
   const dt=document.createElement('dt'),dd=document.createElement('dd')
   dt.textContent=label;dd.textContent=value.toLocaleString('en');dl.append(dt,dd)
 }
 const bars=document.createElement('div')
 bars.id='graph';bars.setAttribute('role','img');bars.setAttribute('aria-label','January to December, '+s.months.join(', '))
 s.months.forEach((v,i)=>{
  const el=document.createElement('span');el.textContent='JFMAMJJASOND'[i]
  el.style.setProperty('--count',(74*v/s.busiest)+'%')
  if(v===s.busiest)el.className='high'
  bars.append(el)
 })
 $('numbers').replaceChildren(dl,bars)
}
let shareCard=null
function prepareCard(){
 const info=year,title=panels[5].heading,paper=colors[panels[5].sheet]
 const canvas=document.createElement('canvas')
 canvas.width=1080;canvas.height=1350;canvas.className='shareCard'
 canvas.role='img'
 canvas.setAttribute('aria-label',[$('mode').textContent,title,info.orders+' completed orders',info.vendors+' spots',info.weekend+' weekend orders',info.afterDark+' late orders'].join(', '))
 const c=canvas.getContext('2d')
 const ink='#15150e'
 function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function type(value,x,y,size,color=ink,max=970,face='Press, Impact, sans-serif'){
  c.font='800 '+size+'px '+face;c.fillStyle=color;c.fillText(String(value),x,y,max)
 }
 const body='Letter, Arial, sans-serif'
 box(0,0,1080,1350,paper[0])
 c.save()
 c.beginPath();c.moveTo(0,0);c.lineTo(1080,0);c.lineTo(1080,530);c.lineTo(0,595);c.closePath();c.clip()
 c.drawImage(active,0,-218,1080,1080)
 c.restore()
 c.beginPath();c.moveTo(0,595);c.lineTo(1080,530);c.lineWidth=10;c.strokeStyle=ink;c.stroke()
 box(46,48,366,88,ink);box(40,42,366,88,paper[1])
 type($('mode').textContent.toUpperCase(),64,102,40,ink,319,body)
 type('MY 2026 ON CHOWDECK',56,674,62)
 type(title.toUpperCase(),51,807,147,paper[2])
 const values=[[info.orders,'Completed orders'],[info.vendors,'Different spots'],[info.weekend,'Weekend orders'],[info.afterDark,'Late orders']]
 values.forEach(([value,label],i)=>{
  const x=i%2?564:56,y=i<2?842:1019
  box(x,y,459,4,ink)
  type(value,x,y+99,104,ink,433)
  type(label,x,y+149,36,ink,438,body)
 })
 box(0,1211,1080,139,ink)
 type('MADE BY ALLWORLD',56,1279,52,paper[0])
 type('joinallworld.com/chowdeck',555,1278,33,paper[1],465,body)
 type('Independent recap. Not an official Chowdeck year in review.',56,1322,26,paper[0],960,body)
 const card={canvas,file:null,ready:false}
 shareCard=card
 const complete=blob=>{
  if(shareCard!==card||year!==info)return
  card.ready=true
  if(blob)card.file=new File([blob],personal?'my-2026.png':'sample-2026.png',{type:'image/png'})
  if(canvas.isConnected&&$('modal').open)enableSave(card)
 }
 try{canvas.toBlob(complete,'image/png')}catch{complete(null)}
}
function enableSave(card){
 const save=$('saveCard')
 if(!save||!card.ready)return
 if(!card.file){
  save.hidden=true
  $('saveStatus').textContent='Take a screenshot to keep this card.'
  return
 }
 save.disabled=false
 save.onclick=()=>{
  const a=document.createElement('a')
  a.download=card.file.name;a.href=URL.createObjectURL(card.file)
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }
}
async function sharePreview(){
 const card=shareCard
 if(!card||step!==6||!year)return
 try{
  if(card.file&&navigator.canShare?.({files:[card.file]})){
   await navigator.share({files:[card.file]})
   return
  }
 }catch(error){if(error.name==='AbortError'||card!==shareCard)return}
 modal('Save my card',[])
 const status=text('Save this image to post or send to friends.')
 status.id='saveStatus';status.role='status'
 const actions=document.createElement('div');actions.className='shareActions'
 const save=button('Save image',()=>{},true)
 save.id='saveCard';save.disabled=true
 const again=button('Read again',()=>{$('modal').close();show(0);$('next').focus()})
 actions.append(save,again)
 $('details').append(card.canvas,status,actions)
 $('modal').scrollTop=0
 enableSave(card)
}
function actionLabel(title){$('next').querySelector('span').textContent=title}
function drop(){
  shareCard=null
  clearTimeout(idle)
  personal=false;year=null;panels=[];step=-1
  if($('details').querySelector('.shareCard'))$('details').replaceChildren()
  $('numbers').replaceChildren()
}
function cover(animate=true){
 if(ready&&$('next').hidden){clearTimeout(wait);cleared=true;$('next').hidden=false}
 const prev=personal
 if(prev)cleared=true
 if(prev&&$('modal').open)$('modal').close()
 drop(); $('spread').dataset.view='cover'
 $('progress').hidden=$('back').hidden=$('stats').hidden=$('numbers').hidden=true
 $('cast').hidden=$('mine').hidden=false
 $('mode').textContent='Your recap';$('issue').textContent='2026'
 headline(['My year on','Chowdeck'])
 $('narrative').textContent=['I said I’d cook more. My pot kept the receipts.','I promised to cook on Saturdays. My pot set an alarm.','I put the kitchen to bed at ten. My appetite had other plans.','My pot knows the sound of that takeaway bag.'][sample]
 Array.from($('cast').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===sample)))
 actionLabel('No, read sample')
 $('home').setAttribute('aria-label','Allworld Comics cover')
 if(ready)picture(books[sample],0,animate)
 if(animate)scrollTo(0,0)
 if(prev)$('connectAccount').focus({preventScroll:true})
}
function show(n){
 if(n<0||n>6||!year)return
 step=n
 if(personal){clearTimeout(idle);idle=setTimeout(()=>cover(false),300000)}
 const p=panels[n],stats=n===6
 $('spread').dataset.view=stats?'stats':'story'
 $('mode').textContent=personal?edition:'Sample issue'
 $('issue').textContent='0'+(n+1)+' / 07'
 $('cast').hidden=$('mine').hidden=true
 $('numbers').hidden=!stats
 $('progress').hidden=false
 $('back').hidden=n===0&&personal
 $('back').setAttribute('aria-label',n?'Previous panel':'Back to cover')
 $('stats').hidden=!personal&&stats
 $('stats').textContent=personal?'Clear recap':'My stats'
 $('home').setAttribute('aria-label',personal?'Clear private recap':'Allworld Comics cover')
 Array.from($('progress').children).forEach((b,i)=>{b.setAttribute('aria-current',i===n?'step':'false');b.toggleAttribute('data-past',i<n)})
 const lines=p.heading.split(' ')
 const split=Math.ceil(lines.length/2)
 headline(stats?[p.heading]:lines.length>1?[lines.slice(0,split).join(' '),lines.slice(split).join(' ')]:[p.heading])
 $('narrative').textContent=p.body
 if(stats)meter(year)
 actionLabel(stats?'Share stats':n===5?'See my stats':'Next panel')
 picture(p.sheet,p.panel)
 shareCard=null
 if(stats)prepareCard()
 scrollTo(0,0)
}
function begin(candidate,privateMode,label="Private issue"){
 edition=label
 const verified=checkedYear(candidate)
 if(!verified.orders){modal('A quiet year',['No completed orders were found for 2026.']);return}
 year=verified;personal=privateMode;panels=makePanels(year)
 if(privateMode)$('modal').close()
 show(0)
}
function next(){if(!ready||$('next').hidden)return;if(step<0)begin(samples[sample],false);else show((step+1)%7)}
function previous(){if(step===0&&!personal)cover();else if(step>0)show(step-1)}
function modal(title,paras){
 $('modalTitle').textContent=title
 $('details').replaceChildren(...paras.map(text=>{const p=document.createElement('p');p.textContent=text;return p}))
 if(!$('modal').open)$('modal').showModal()
}
let job=null
function stopJob(){
 if(job){job.abort();job=null}
}
const connectState={consent:false,countryCode:'NG',phone:'',maskedPhone:'',resendTimer:null,resendLeft:0}
function clearResendTimer(){
 if(connectState.resendTimer){clearInterval(connectState.resendTimer);connectState.resendTimer=null}
 connectState.resendLeft=0
}
function resetConnect(){
 clearResendTimer()
 connectState.consent=false
 connectState.phone=''
 connectState.maskedPhone=''
}
async function apiPost(endpoint,payload,signal){
 const res=await fetch('/chowdeck/api/'+endpoint,{
  method:'POST',
  credentials:'omit',
  cache:'no-store',
  referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/json','X-Requested-With':'AllworldComics'},
  body:JSON.stringify(payload),
  signal
 })
 let data=null
 try{data=await res.json()}catch{}
 if(!res.ok){
  const err=new Error(data?.message||'Could not reach the recap service. Please try again.')
  err.code=data?.error||'request_failed'
  throw err
 }
 return data
}
function noticeEl(msg,isError=false){
 const el=text(msg)
 el.className=isError?'notice error':'notice'
 el.role=isError?'alert':'status'
 return el
}
function openConnectDisclosure(){
 stopJob()
 resetConnect()
 modal('Connect your Chowdeck account',[])
 const details=$('details')
 const box=document.createElement('div')
 box.className='riskBox'
 const p1=document.createElement('p')
 const s1=document.createElement('strong');s1.textContent='Independent app: '
 p1.append(s1,'Built by Allworld, not an official Chowdeck feature.')
 const p2=document.createElement('p')
 const s2=document.createElement('strong');s2.textContent='Account & terms risk: '
 p2.append(s2,'Signing in with your Chowdeck phone and code temporarily creates a full customer session. Chowdeck’s ',link('Terms of Use','https://www.chowdeck.com/terms'),' require keeping login details confidential and make you responsible for account activity.')
 const p3=document.createElement('p')
 const s3=document.createElement('strong');s3.textContent='Zero retention: '
 p3.append(s3,'Our server reads completed 2026 orders in memory, calculates summary counts only, and immediately discards your phone, code, token, and orders. Nothing is stored or logged. Audit the code in View source.')
 box.append(p1,p2,p3)

 const checkLabel=document.createElement('label')
 checkLabel.className='consentCheck'
 const checkbox=document.createElement('input')
 checkbox.type='checkbox';checkbox.id='consentAck'
 const checkText=document.createElement('span')
 checkText.textContent='I understand these risks and want to connect my Chowdeck account.'
 checkLabel.append(checkbox,checkText)

 const proceed=button('Continue to login',()=>{
  if(!checkbox.checked)return
  connectState.consent=true
  openPhoneStep()
 },true)
 proceed.id='consentContinue'
 proceed.disabled=true
 checkbox.onchange=()=>{proceed.disabled=!checkbox.checked}

 const fallbacks=document.createElement('div')
 fallbacks.className='connectActions'
 fallbacks.append(
  button('Use order file',()=>{$('modal').close();help()}),
  button('No, read sample',()=>{$('modal').close();$('next').click();$('headline').focus()})
 )

 details.append(box,checkLabel,proceed,fallbacks)
 $('modal').scrollTop=0
 checkbox.focus({preventScroll:true})
}
function openPhoneStep(note='',isError=false){
 if(!connectState.consent){openConnectDisclosure();return}
 stopJob()
 clearResendTimer()
 modal('Enter your Chowdeck phone',[])
 const details=$('details')
 if(note)details.append(noticeEl(note,isError))

 const intro=text('Chowdeck will send a one-time login code to this number. We discard it right after generating your 2026 recap.')
 const form=document.createElement('form')
 form.className='connectForm'
 form.noValidate=true

 const label=text('Chowdeck phone number','label')
 label.className='fieldLabel'
 label.htmlFor='connectPhone'

 const row=document.createElement('div')
 row.className='phoneRow'

 const select=document.createElement('select')
 select.id='connectCountry'
 select.className='comicSelect'
 select.setAttribute('aria-label','Country code')
 for(const [code,name] of [['NG','NG (+234)'],['GH','GH (+233)']]){
  const opt=document.createElement('option')
  opt.value=code;opt.textContent=name
  if(code===connectState.countryCode)opt.selected=true
  select.append(opt)
 }

 const input=document.createElement('input')
 input.id='connectPhone'
 input.className='comicInput'
 input.type='tel'
 input.inputMode='tel'
 input.autocomplete='tel-national'
 input.maxLength=24
 input.value=connectState.phone
 const syncPlaceholder=()=>{input.placeholder=select.value==='GH'?'024 123 4567':'0801 234 5678'}
 syncPlaceholder()
 select.onchange=()=>{connectState.countryCode=select.value;syncPlaceholder()}

 row.append(select,input)

 const submit=document.createElement('button')
 submit.type='submit'
 submit.className='comicAction'
 submit.textContent='Send login code'

 form.append(label,row,submit)

 const actions=document.createElement('div')
 actions.className='connectActions'
 actions.append(
  button('Back to notice',openConnectDisclosure),
  button('Use order file',()=>{$('modal').close();help()})
 )

 form.onsubmit=async e=>{
  e.preventDefault()
  const rawPhone=input.value.trim()
  const countryCode=select.value
  connectState.countryCode=countryCode
  connectState.phone=rawPhone
  if(!rawPhone||rawPhone.replace(/\D/g,'').length<9){
   openPhoneStep('Enter a valid Chowdeck phone number.',true)
   return
  }
  stopJob()
  const task=job=new AbortController()
  submit.disabled=true
  input.disabled=true
  select.disabled=true
  submit.textContent='Sending code…'
  try{
   const res=await apiPost('auth/request-otp',{phone:rawPhone,countryCode,consentAcknowledged:true},task.signal)
   if(job!==task)return
   connectState.maskedPhone=res.maskedPhone||rawPhone
   startResendCooldown()
   openOtpStep()
  }catch(err){
   if(job!==task||task.signal.aborted)return
   openPhoneStep(err.message||'Could not send a login code. Please try again.',true)
  }finally{
   if(job===task)job=null
  }
 }

 details.append(intro,form,actions)
 $('modal').scrollTop=0
 input.focus({preventScroll:true})
}
function startResendCooldown(seconds=30){
 clearResendTimer()
 connectState.resendLeft=seconds
 connectState.resendTimer=setInterval(()=>{
  connectState.resendLeft=Math.max(0,connectState.resendLeft-1)
  const btn=$('resendOtpBtn')
  if(btn){
   btn.disabled=connectState.resendLeft>0
   btn.textContent=connectState.resendLeft>0?'Resend code ('+connectState.resendLeft+'s)':'Resend code'
  }
  if(connectState.resendLeft<=0)clearResendTimer()
 },1000)
}
function openOtpStep(note='',isError=false){
 if(!connectState.consent||!connectState.phone){openConnectDisclosure();return}
 stopJob()
 modal('Enter your login code',[])
 const details=$('details')
 const statusSlot=document.createElement('div')
 if(note)statusSlot.append(noticeEl(note,isError))

 const intro=text('Enter the one-time code Chowdeck sent to '+connectState.maskedPhone+'.')
 const form=document.createElement('form')
 form.className='connectForm'
 form.noValidate=true

 const label=text('Login code','label')
 label.className='fieldLabel'
 label.htmlFor='connectOtp'

 const input=document.createElement('input')
 input.id='connectOtp'
 input.className='comicInput otpInput'
 input.type='text'
 input.inputMode='numeric'
 input.autocomplete='one-time-code'
 input.maxLength=8
 input.placeholder='••••'

 const submit=document.createElement('button')
 submit.type='submit'
 submit.className='comicAction'
 submit.textContent='Verify & generate recap'

 form.append(label,input,submit)

 const actions=document.createElement('div')
 actions.className='connectActions'

 const resendBtn=button(connectState.resendLeft>0?'Resend code ('+connectState.resendLeft+'s)':'Resend code',async()=>{
  if(connectState.resendLeft>0)return
  stopJob()
  const task=job=new AbortController()
  resendBtn.disabled=true
  resendBtn.textContent='Resending…'
  try{
   await apiPost('auth/resend-otp',{phone:connectState.phone,countryCode:connectState.countryCode,consentAcknowledged:true},task.signal)
   if(job!==task)return
   startResendCooldown(30)
   statusSlot.replaceChildren(noticeEl('A new login code was sent to '+connectState.maskedPhone+'.',false))
   resendBtn.textContent='Resend code (30s)'
  }catch(err){
   if(job!==task||task.signal.aborted)return
   resendBtn.disabled=false
   resendBtn.textContent='Resend code'
   statusSlot.replaceChildren(noticeEl(err.message||'Could not resend code. Please try again.',true))
  }finally{
   if(job===task)job=null
  }
 })
 resendBtn.id='resendOtpBtn'
 resendBtn.disabled=connectState.resendLeft>0

 const changeBtn=button('Change number',()=>openPhoneStep())
 const fileBtn=button('Use order file',()=>{$('modal').close();help()})
 actions.append(resendBtn,changeBtn,fileBtn)

 form.onsubmit=async e=>{
  e.preventDefault()
  const code=input.value.trim().replace(/[\s-]/g,'')
  if(!/^\d{4,8}$/.test(code)){
   statusSlot.replaceChildren(noticeEl('Enter the 4-digit login code sent by Chowdeck.',true))
   input.focus()
   return
  }
  stopJob()
  const task=job=new AbortController()
  submit.disabled=true
  input.disabled=true
  resendBtn.disabled=true
  changeBtn.disabled=true
  submit.textContent='Reading your 2026 orders…'
  statusSlot.replaceChildren(noticeEl('Verifying your code and tallying completed 2026 orders. Your temporary session is discarded immediately after.',false))
  const cancelBtn=button('Cancel',()=>{
   stopJob()
   openOtpStep('Cancelled. Nothing was saved.',false)
  })
  actions.replaceChildren(cancelBtn)
  try{
   const res=await apiPost('recap',{
    phone:connectState.phone,
    countryCode:connectState.countryCode,
    otp:code,
    consentAcknowledged:true
   },task.signal)
   if(job!==task)return
   input.value=''
   resetConnect()
   const verified=checkedYear(res.summary)
   if(!verified.orders){
    modal('A quiet year',[
     'We checked your Chowdeck history and immediately discarded your temporary session.',
     'No completed orders were found for 2026 on this account.'
    ])
    const qActions=document.createElement('div')
    qActions.className='connectActions'
    qActions.append(
     button('Try another account',openConnectDisclosure),
     button('Use order file',()=>{$('modal').close();help()}),
     button('No, read sample',()=>{$('modal').close();$('next').click();$('headline').focus()})
    )
    $('details').append(qActions)
    $('modal').scrollTop=0
    return
   }
   begin(verified,true,'Your 2026 recap')
   $('headline').focus({preventScroll:true})
  }catch(err){
   if(job!==task||task.signal.aborted)return
   openOtpStep(err.message||'Could not generate your recap. Check the code and try again.',true)
  }finally{
   if(job===task)job=null
  }
 }

 details.append(statusSlot,intro,form,actions)
 $('modal').scrollTop=0
 input.focus({preventScroll:true})
}
function link(label,url){
 const a=document.createElement('a')
 a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer'
 return a
}
function button(label,run,primary=false){
 const b=document.createElement('button')
 b.textContent=label;b.className=primary?'comicAction':'textAction';b.onclick=run
 return b
}
function text(value,tag='p'){
 const el=document.createElement(tag);el.textContent=value;return el
}
function help(note){
 modal('Open my history',[])
 const details=$('details')
 if(typeof note==='string'){
  const notice=text(note)
  notice.className='notice';notice.role='status';details.append(notice)
 }
 const label=text('Choose order history','label')
 label.className='comicAction'
 const input=document.createElement('input')
 input.type='file';input.accept='.csv,.tsv,.json';input.id='orderFile'
 input.onchange=()=>{
  const file=input.files[0];input.value=''
  if(file)void readYear(file)
 }
 label.append(input)
 const how=document.createElement('details')
 how.append(text('How do I get my history?','summary'),
  text('Ask Chowdeck Support for a 2026 order summary with order ID, date and time, vendor and status. Their export format may vary.'),
  link('Read Chowdeck’s instructions','https://help.chowdeck.com/en/articles/11895163-how-to-view-your-order-history-and-receipts'),
  text('Use CSV, TSV or JSON up to 5 MB. Use one row per order with a date like 2026-04-21 19:30. Times without a time zone use Lagos time.'),
  link('View a fictional CSV example','example.csv'))
 details.append(text('Choose a 2026 order file. It stays on this device.'),label,how)
 $('modal').scrollTop=0
 $('close').focus({preventScroll:true})
}
async function readYear(file){
 stopJob()
 const task=job=new AbortController()
 const limit=setTimeout(()=>task.abort(),60000)
 const status=text('Counting your orders…')
 status.role='status'
 modal('One moment',[])
 $('details').append(status,button('Cancel',()=>{$('modal').close();stopJob()}))
 try{
  const result=await orderSummary.fromFile(file)
  if(job!==task)return
  if(task.signal.aborted)throw Error('timeout')
  if(!result.orders){help('No completed 2026 orders appeared in this history. Check the dates and order status.');return}
  begin(result,true,'From your file')
  $('headline').focus({preventScroll:true})
 }catch(error){
  if(job!==task)return
  const reason={
   format:'Check for missing columns, repeated order IDs, invalid times or unknown statuses. See the example below.'
  }[error.message]
  help(reason || 'This file couldn’t be read. Try a UTF-8 CSV or JSON file.')
 }finally{
  clearTimeout(limit)
  if(job===task)job=null
 }
}
$('source').onclick=()=>{
 modal('View source code',['An independent Allworld comic. The sample issues use fictional totals. When you connect your Chowdeck account, the Worker uses your one-time code to read completed 2026 orders in memory, returns only summary counts, and immediately discards your phone number, code, token, and order rows. Order files stay in this tab. Nothing is stored or logged. Only share a card if you want others to see its numbers.','We count successful, completed and delivered orders by Lagos time. Late orders fall between 10 pm and 5 am. Spots are grouped by vendor name.'])
 $('details').prepend(link('View the project on GitHub','https://github.com/kromate/chowdeck-wrapped'))
 for(const [file,src] of window.readerSource){
   const d=document.createElement('details'),label=document.createElement('summary'),pre=document.createElement('pre')
   label.textContent=file;pre.tabIndex=0;pre.textContent=src;d.append(label,pre);$('details').append(d)
 }
}
$('modal').addEventListener('close',()=>{if(!$('modal').open){stopJob();resetConnect();$('details').replaceChildren()}})
$('close').onclick=()=>{stopJob();resetConnect();$('modal').close()}
$('connectAccount').onclick=openConnectDisclosure
$('mine').onclick=help
$('expand').hidden=!document.fullscreenEnabled
$('expand').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('expand').hidden=true}
}
document.addEventListener('fullscreenchange',()=>{
 const max=!!document.fullscreenElement
 $('expand').querySelector('use').setAttribute('href',max?'#min':'#max')
 $('expand').title=max?'Exit full screen':'Full screen'
 $('expand').setAttribute('aria-label',$('expand').title)
})
$('home').onclick=()=>cover()
$('next').onclick=()=>step===6?sharePreview():next()
$('back').onclick=previous
$('stats').onclick=()=>personal?cover():show(6)
document.addEventListener('keydown',e=>{
 if(!ready||$('next').hidden||e.altKey||e.ctrlKey||e.metaKey||$('modal').open)return
 const nav={ArrowLeft:previous,ArrowRight:next,Home:()=>step>=0&&show(0),End:()=>step>=0&&show(6)}
 if(Object.hasOwn(nav,e.key)){e.preventDefault();nav[e.key]()}
})
let touch
$('stage').onpointerdown=e=>{touch=[e.clientX,e.clientY];$('stage').setPointerCapture(e.pointerId)}
$('stage').onpointerup=e=>{
 if(!touch||!ready||$('next').hidden)return
 const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null
 if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){if(dx<0)next();else previous()}
}
$('stage').onpointercancel=()=>{touch=null}
window.addEventListener('pagehide',()=>{stopJob();resetConnect();clearTimeout(wait);cleared=true;$('modal').close();cover(false)})
new ResizeObserver(fit).observe($('content'))
function init(){
 people.forEach((name,i)=>{
   const button=document.createElement('button'),c=document.createElement('canvas')
   c.width=c.height=248;paint(c,books[i],0)
   c.setAttribute('aria-hidden','true')
   button.append(c,name);button.onclick=()=>{sample=i;cover()};$('cast').append(button)
 })
 for(let i=0;i<7;i++){
   const b=document.createElement('button')
   b.setAttribute('aria-label',i===6?'My stats':'Panel '+(i+1))
   b.onclick=()=>show(i);$('progress').append(b)
 }
 ready=true;cover(false)
 document.documentElement.dataset.ready='yes'
 if(location.hash==='#private'){
   if(!window.opener){help();return}
   $('mode').textContent='Private issue'
   $('narrative').textContent='Opening your comic from the reader on your Mac…'
   $('cast').hidden=$('mine').hidden=$('next').hidden=true
   wait=setTimeout(()=>{if(!personal&&!cleared){cleared=true;$('next').hidden=false;cover();help()}},16000)
 }
}
$('next').disabled=true
Promise.all([...sheets.map(s=>s.decode()),document.fonts.ready]).then(()=>{init();$('next').disabled=false}).catch(()=>{
 $('narrative').textContent='The illustrations didn’t load. Refresh to try again.'
})
// The sender is the one local window that opened this viewer. No data in any URL.
let attached=false,wait
window.addEventListener('message',e=>{
 if(!ready||cleared||attached||personal||job||location.hash!=='#private'||!window.opener||e.source!==window.opener||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(e.origin)||e.data!=='comic:connect:2026'||e.ports.length!==1)return
 const port=e.ports[0]
 attached=true
 port.onmessage=event=>{
   try{
     if(cleared||typeof event.data!=='string'||event.data.length>1024)throw Error()
     const summary=checkedYear(JSON.parse(event.data))
     if(!summary.orders)throw Error()
     clearTimeout(wait);$('next').hidden=false
     begin(summary,true);port.postMessage('shown')
   }catch{clearTimeout(wait);$('next').hidden=false;cover();port.postMessage('rejected');modal('Recap unavailable',['The numbers didn’t match. Close this tab and try again from your Mac.'])}
   finally{port.onmessage=null;port.close();window.opener=null}
 }
 port.postMessage('ready')
})
})()
