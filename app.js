const $=id=>document.getElementById(id), main=$('main'), modal=$('modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let d,me,page='Find scrims',tab=0,filters={},timer
const paths={shield:'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 11L11 14L16 9',arrow:'M5 12H19M13 6L19 12L13 18',find:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',plus:'M12 4v16M4 12h16',down:'M6 9l6 6 6-6',close:'M5 5l14 14M5 19L19 5',time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',bars:'M4 20v-3m5 3v-8m5 8V8m5 12V3',check:'M5 12l5 5L20 7',cal:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21',box:'M3 14L6 4H18L21 14V20H3ZM3 14H8L10 17H14L16 14H21',users:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21q0-6 8-6t8 6M18 4q6 4 0 8M20 15q3 1 3 5'}
const icon=(k,c='',n=16)=>`<svg class="${c}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const btn=(title,action,id='',cls='')=>`<button type="button" data-do="${action}" data-id="${id}" class="${cls}">${title}</button>`
const primary=(title,a,id)=>btn(title,a,id,'primary')
const empty=s=>'<div class="empty panel">'+s+'</div>'
const getTeam=id=>d.teams.find(t=>t.id===id)
const logos=['M3 33L21 4H32L15 33ZM20 33L31 16L37 33Z','M2 2L16 12L20 9L24 12L38 2L33 25L20 38L7 25ZM8 16L17 26L16 20ZM32 16L23 26L24 20Z','M20 1L25 14L39 20L25 25L20 39L15 25L1 20L15 14ZM20 13L13 20L20 27L27 20Z','M17 2H36L22 16H33L7 39L15 23H5Z','M1 4L14 15L20 8L26 15L39 4L33 22L25 20L20 25L15 20L7 22ZM9 25L20 30L31 25L20 39Z','M1 32L18 4H26L10 32ZM15 32L27 12L39 32H30L27 26L24 32Z','M32 5A18 18 0 1 0 37 28Q4 31 32 5','M2 32L14 6H38L29 19L20 19L28 11H20L10 32ZM15 32L21 22L33 32Z']
function team(t){
 return `<div class="team"><svg width="37" height="37" viewBox="0 0 40 40"><path fill="${['#bbff48','#ff7652','#a996ff','#ffdc46','#ff5770','#53caff','#82e5cc','#ff914b'][t.id%8]}" fill-rule="evenodd" d="${logos[t.id%8]}"/></svg><div><b>${esc(t.name)}${t.status==='Verified'?'<svg width="14" height="14" class="check" role="img" aria-label="Verified" viewBox="0 0 16 16"><circle fill="currentColor" cx="8" cy="8" r="8"/><path d="M4 8l3 3 5-6" fill="none" stroke="#11151b" stroke-width="2"/></svg>':''}</b><small>${esc(t.country)}</small></div></div>`
}
const tier=t=>'<span class="tier '+t+'">'+t+'</span>'
const date=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'})
const time=t=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
const day=t=>new Date(t).toDateString()
const when=p=>(day(p.start)===day(Date.now())?'Today':date(p.start))+' · '+time(p.start)
const detail=p=>when(p)+' – '+time(p.start+p.duration*60000)+' · '+p.server+' · '+p.duration+' min'
const localInput=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16)
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
const options=(items,sel)=>items.map(x=>`<option ${x===sel?'selected':''}>${esc(x)}</option>`).join('')
const select=(k,items)=>`<select aria-label="${k}" data-filter="${k}">${options(items,filters[k])}</select>`
const verified=()=>me?.status==='Verified'
const incoming=r=>r.slot.team===me?.id
const pending=r=>r.status==='Pending'&&r.slot.start>Date.now()
const count=n=>n?'<span class="count">'+n+'</span>':''
const hosted = document.documentElement.dataset.hosted === 'true'
const confirmation = hosted && location.hash.includes('access_token=')
const confirmationError = hosted && location.hash.includes('error=')
if (confirmation || confirmationError) {
  // Supabase returns email confirmation in the fragment. Sign-in uses HttpOnly cookies.
  history.replaceState(null, '', location.pathname)
}
let busy=false,refreshing=false,revision=0
async function transport(action,data){
 const response=await fetch(hosted ? '/api/scrims' : '/api',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(hosted ? 30000 : 10000)})
 return response.json()
}
function notice(message){
 $('toast').textContent=message
 $('toast').hidden=false
 clearTimeout(timer)
 timer=setTimeout(()=>$('toast').hidden=true,4000)
}
async function api(action='state',data={},msg='',go,background=false){
 if(background&&$('workspace')?.dataset.dirty)return
 if(busy||background&&(refreshing||modal.open||document.hidden||document.activeElement.matches('input,select,:focus-visible')))return
 const version=++revision
 if(background)refreshing=true
 else busy=true
 try{
   const result=await transport(action,{...data,actor:d?.actor})
   if(version!==revision)return
   if(result.confirmEmail){
     auth()
     $('error').textContent='Check your inbox for a confirmation link, then sign in.'
     return
   }
   if(result.signedOut){
     modal.close()
     main.replaceChildren()
     $('head').replaceChildren()
     d=me=undefined
     notice(result.error)
     setTimeout(()=>api(),0)
     return
   }
   if(result.error){
     if(modal.open) $('error').textContent=result.error
     else notice(result.error)
     if(!d) $('connection').hidden=false
     return
   }
   $('connection').hidden=true
   if(background&&($('workspace')?.dataset.dirty||modal.open||document.activeElement.matches('input,select,:focus-visible')))return
   const firstLoad=!d
   if(d&&result.actor!==d.actor)go='Find scrims'
   d=result
   me=d.me
   if((firstLoad||action==='login')&&location.hash==='#admin'&&d.management)go='Admin'
   if(go||!d.user?.admin)selectSection('Overview')
   if((page==='Admin'||go==='Admin')&&!d.user?.admin)go='Find scrims'
   if(go){page=go;filters={};tab=0}
   if(action==='post'){filters={};tab=1}
   if(!background)modal.close()
   render()
   if(firstLoad&&!d.user&&(location.hash==='#admin'||confirmation||confirmationError)){
     auth()
     if(confirmation)notice('Email confirmed. Sign in to continue.')
     if(confirmationError)$('error').textContent='This confirmation link is invalid or expired.'
   }
   if(msg)notice(msg)
 }catch(error){
   console.error(error)
   if(version!==revision)return
   $('connection').hidden=false
   if(modal.open)$('error').textContent='Could not confirm the change. Check your connection and refresh.'
 }finally{
   if(background)refreshing=false
   else busy=false
 }
}
function render(){
 let nav=['Find scrims','Requests','Schedule','Teams',...(d.user?.admin?['Admin']:[])]
 $('head').innerHTML=`<div class="brand"><svg width="39" height="33" viewBox="0 0 40 34" fill="#c0ff48"><path d="M0 32L16 2H27L11 32ZM17 32L29 10L40 32H29L28 27L26 32Z"/></svg>APAC <em>SCRIMS</em></div><nav>${nav.map((x,i)=>btn((icon(['find','box','cal','users','shield'][i]))+x+(i===1?count(d.requests.filter(r=>incoming(r)&&pending(r)).length):''),'nav',x,page===x?'active':'')).join('')}</nav>`+(d.user?btn('<span class="avatar">'+esc(d.user.name.slice(0,2).toUpperCase())+'</span><span>'+esc(d.user.name.slice(0,17))+'<small>'+(d.demo?'Demo account':esc(me?.name||'My account'))+'</small></span>'+icon('down'),'profile','','profile'):primary('Sign in / Register','profile'))
 main.innerHTML=''
 if(page==='Find scrims')board()
 else if(page==='Teams')directory()
 else if(page==='Admin'&&d.user?.admin)admin()
 else if(!verified())gate()
 else if(page==='Requests')requests()
 else schedule()
 const s=d.settings
 const messages=[s.announcement,s.registrationPaused?'New registrations are paused.':'',s.postingPaused?'New listings are paused.':'',s.requestsPaused?'New requests are paused.':''].filter(Boolean)
 if(messages.length)main.insertAdjacentHTML('afterbegin','<aside class="announcement">'+messages.map(esc).join(' · ')+'</aside>')
 main.insertAdjacentHTML('beforeend', `<footer class="flex">
   <span class="flex">${icon('time')}${esc(zone)} · Local time</span>
   <span class="creator">Created by <strong>Gravity Killer</strong></span>
   ${btn(d.demo?'Demo mode · Sign in or register':'Account settings','profile','','plain')}
 </footer>`)
}
function gate(){
 if(me?.status==='Suspended')return main.insertAdjacentHTML('beforeend','<div class="panel"><h2>Team suspended</h2><p>'+esc(me.feedback)+'</p></div>')
 if(me?.feedback)main.insertAdjacentHTML('beforeend','<p>Review feedback · '+esc(me.feedback)+'</p>')
 main.insertAdjacentHTML('beforeend','<div class="panel stack"><h2>'+(me?'Team '+me.status.toLowerCase():'Join APAC Scrims')+'</h2><p>'+(me?.status==='Pending'?'Your roster is waiting for manual review.':'Register an APAC roster to access private scrim listings.')+'</p><div>'+primary(!d.user?'Sign in or register':me?.status==='Pending'?'My account':'Submit team',!d.user||me?.status==='Pending'?'profile':'team')+(!hosted&&!d.user?' '+btn('Explore demo','demo',0):'')+'</div></div>')
}
function openPosts(){return d.posts.filter(p=>p.status==='Open'&&p.start>Date.now()).sort((a,b)=>a.start-b.start)}
function board(){
 main.innerHTML='<section class="hero">'+$('art').innerHTML+'<div><div class="kicker">Rocket League &nbsp; / &nbsp; APAC &nbsp; / &nbsp; 3v3</div><h1>SCRIM <em>FINDER</em></h1><p>Find a practice partner across Asia.</p></div></section>'
 if(!verified())return gate()
 let all=openPosts()
 main.insertAdjacentHTML('beforeend',`<div class="bar"><div class="tabs">${['Open scrims','My listings'].map((x,i)=>btn(x+count(all.filter(p=>i?p.team===me.id:p.team!==me.id).length),'tab',i,i===tab?'active':'')).join('')}</div>${d.settings.postingPaused?'':primary(icon('plus')+'Post scrim','post')}</div>
 <div class="tools"><div class="search">${icon('find')}<input aria-label="Search teams" id="query" placeholder="Search teams..." value="${esc(filters.query)}"></div>${select('server',['All servers','ASM','JPN','IND'])}${select('tier',['All tiers','S','A','B','C','D','U'])}${select('date',['All dates','Today','Tomorrow','Next 7 days'])}<label class="eligible right"><input id="eligible" type="checkbox" ${filters.eligible?'checked':''}>Eligible only</label>${select('sort',['Earliest first','Latest first'])}</div><div class="summary flex"><span id="matches" role="status"></span><button type="button" class="plain" data-do="clear" id="resetFilters">Clear filters</button><span class="right">${icon("time")} ${esc(zone)}</span></div><div id="list"></div>`)
 $('eligible').parentElement.hidden=!!tab
 $('eligible').onchange=e=>{filters.eligible=e.target.checked;list()}
 $('query').oninput=e=>{filters.query=e.target.value;list()}
 list()
}
function blocked(p){
 if(d.settings.requestsPaused)return 'Requests paused'
 const end=x=>x.start+x.duration*60000
 if(d.posts.some(x=>x.status==='Booked'&&x.start<end(p)&&p.start<end(x)))return 'Already booked'
 if('SABCDU'.indexOf(me.tier)>['Top 4','Top 8','Top 16','Top 32','Top 64','Open'].indexOf(p.level))return 'Outside tier'
 return ''
}
function list(){
 let f=filters,now=Date.now()
 let rows=openPosts().filter(p=>{
 let t=getTeam(p.team)
 return (!f.eligible||!blocked(p))&&(tab?p.team===me.id:p.team!==me.id)&&t.name.toLowerCase().includes((f.query||'').toLowerCase())&&(!f.server||f.server==='All servers'||p.server===f.server)&&(!f.tier||f.tier==='All tiers'||t.tier===f.tier)&&(!f.date||f.date==='All dates'||(f.date==='Next 7 days'?p.start<now+604800000:day(p.start)===day(now+(f.date==='Today'?0:86400000))))
 })
 if(f.sort==='Latest first')rows.reverse()
 $('matches').textContent=rows.length+(rows.length===1?' listing':' listings')
 $('resetFilters').hidden=!Object.values(f).some(Boolean)
 $('list').innerHTML=rows.length?`<table><thead><tr>${['Team','Tier','Server','Start time','Opponent','Duration',''].map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(p=>{
 let t=getTeam(p.team),sent=d.requests.find(r=>r.team===me.id&&r.post===p.id&&pending(r))
 let reason=blocked(p)
 return `<tr><td>${team(t)}</td><td>${tier(t.tier)}</td><td>${icon('bars','signal',15)}${p.server}</td><td><strong>${time(p.start)}</strong><small class="day">${day(p.start)===day(now)?'Today':day(p.start)===day(now+86400000)?'Tomorrow':date(p.start)}</small></td><td>${p.level}</td><td class="muted">${p.duration} min</td><td>${tab?btn('Manage','manage',p.id):sent?btn('Pending · Withdraw','withdraw',sent.id):!reason?btn('Request '+icon('arrow','','15'),'request',p.id):'<small class="blocked">'+reason+'</small>'}</td></tr>`
 }).join('')}</tbody></table>`:empty(tab&&!openPosts().some(p=>p.team===me.id)?'No active listings. '+btn('Post a scrim','post','','plain'):'No matching scrims. '+btn('Reset filters','clear','','plain'))
}
function title(x,y=''){return '<div class="title"><h2>'+x+'</h2>'+y+'</div>'}
function requests(){
 main.innerHTML=title('Scrim requests')+['Incoming','Sent'].map((x,i)=>{
 let rows=d.requests.filter(r=>incoming(r)===!i).reverse().sort((a,b)=>Number(pending(b))-Number(pending(a)))
 return '<h3>'+x+'</h3>'+(rows.map(r=>'<div class="panel">'+title(team(getTeam(i?r.slot.team:r.team)),pending(r)?(i?btn('Withdraw','withdraw',r.id):'<div class="flex">'+btn('Decline','decline',r.id)+primary('Accept','accept',r.id)+'</div>'):'<span class="tag">'+(r.status==='Pending'?'Expired':r.status)+'</span>')+'<p>'+detail(r.slot)+(r.reason?' · '+esc(r.reason):'')+'</p></div>').join('')||empty('No '+x.toLowerCase()+' requests.'))
 }).join('')
}
function schedule(){
 let rows=d.posts.filter(p=>['Booked','Cancelled'].includes(p.status)&&p.opponent!=null).sort((a,b)=>a.start-b.start)
 main.innerHTML=title('Schedule',btn('Find scrims','nav','Find scrims'))+(rows.map(p=>{
 let t=getTeam(p.team===me.id?p.opponent:p.team), booked=p.status==='Booked',future=p.start+p.duration*60000>Date.now()
 return '<div class="panel">'+title(team(t),booked&&future?'<div class="flex">'+btn(icon('cal')+'Add to calendar','calendar',p.id)+btn('Cancel scrim','cancel',p.id)+'</div>':'<span class="tag">'+(booked?'Completed':'Cancelled')+'</span>')+'<p>'+detail(p)+'</p><p>'+(booked?'Discord · '+esc(t.contact):esc(p.reason))+'</p></div>'
 }).join('')||empty('Accepted scrims will appear here.'))
}
function calendar(p){
 const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const name=getTeam(p.team===me.id?p.opponent:p.team).name.replace(/[\r\n\\,;]/g,' ')
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//APAC Scrims//EN','BEGIN:VEVENT',
  'UID:'+p.id+'-'+p.start+'@apac.local','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(p.start),
  'DTEND:'+stamp(p.start+p.duration*60000),'SUMMARY:Scrim vs '+name,'LOCATION:'+p.server,'END:VEVENT','END:VCALENDAR','']
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
 link.download='scrim-'+p.id+'.ics'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
function playerList(players){
 if(!players)return '<p>Sign in to view players</p>'
 return '<ul class="players">'+players.split(',').map(name=>
   '<li><span aria-hidden="true">'+esc(name.trim().slice(0,1).toUpperCase())+'</span>'+esc(name.trim())+'</li>'
 ).join('')+'</ul>'
}
function editRosterButton(){
 if(!me||!['Verified','Pending'].includes(me.status))return ''
 return btn(me.proposedPlayers?'Edit pending changes':'Edit roster','roster')
}
function directory(){
 const teams=d.teams.filter(t=>t.status==='Verified'||(t.id===me?.id&&t.status==='Pending'))
 teams.sort((a,b)=>Number(b.id===me?.id)-Number(a.id===me?.id))
 const cards=teams.map(t=>{
   const mine=t.id===me?.id
   const status=t.status==='Verified'?tier(t.tier):'<span class="tag">Pending</span>'
   let feedback=''
   if(mine&&t.proposedPlayers)feedback='<p>Awaiting approval · '+esc(t.proposedPlayers.split(',').join(' · '))+'</p>'
   if(mine&&t.rosterFeedback)feedback='<p>Change declined · '+esc(t.rosterFeedback)+'</p>'
   return '<article class="panel roster"><div class="flex">'+team(t)+'<div class="right">'+status+'</div></div>'
     +playerList(t.players)+feedback+(mine?editRosterButton():'')+'</article>'
 }).join('')
 main.innerHTML=title('APAC teams',!me&&d.user?primary('Register team','team'):'')
   +(cards?'<div class="grid">'+cards+'</div>':empty('No verified teams yet.'))
}
function editRoster(){
 const fields=(me.proposedPlayers||me.players).split(',').map((name,i)=>
   field('Player '+(i+1)+' · Epic ID','player'+i,'text','maxlength="148" pattern="[^,]+" value="'+esc(name.trim())+'"')
 ).join('')
 const hint=me.status==='Verified'?'Your current lineup stays active until an admin approves the changes.':'An admin will review the updated lineup with your application.'
 return popup('Edit roster',team(me)+form('roster','<p>'+hint+'</p>'+fields,me.status==='Verified'?'Submit for review':'Update application'))
}
function popup(name,body){modal.innerHTML=title(name,btn(icon('close'),'close','','plain'))+body+'<p class="error" role="alert" id="error"></p>';modal.setAttribute('aria-label',modal.querySelector('h2').textContent);modal.querySelector('[data-do=close]').setAttribute('aria-label','Close');modal.showModal()}
function field(label,name,type='text',extra=''){return '<label>'+label+'<input required name="'+name+'" type="'+type+'" '+extra+'></label>'}
function form(a,body,submit,id=''){return `<form data-action="${a}" data-id="${id}">${body}<button class="primary">${submit}</button></form>`}
function dropdown(label,name,values){return '<label>'+label+'<select name="'+name+'">'+options(values)+'</select></label>'}
function auth(register=false){
 if(hosted){
   const heading=register?'Create account':'Sign in'
   const username=register?field('Captain name','name','text','maxlength="32" autocomplete="nickname"'):''
   const email=field('Email','email','email','maxlength="254" autocomplete="email"')
   const password=field('Password','password','password',
     'minlength="8" maxlength="128" autocomplete="'+(register?'new-password':'current-password')+'"')
   const alternate=register?btn('Already registered? Sign in','auth'):
     d.settings.registrationPaused?'':btn('Create account','signup')
   return popup(heading,form(register?'register':'login',username+email+password,heading)
     +'<br><div class="stack">'+alternate+'</div>')
 }
 popup(register?'Create local account':'Local sign in',form(register?'register':'login',(d.first?'<p>The first offline account becomes the administrator.</p>':register?'<p>After registration, submit your roster for review by a local administrator.</p>':'')+field('Username','name','text','maxlength="32"')+field('Password','password','password','minlength="8" maxlength="128"'),register?'Register':'Sign in')+'<br><div class="stack">'+btn(register?'Already registered? Sign in':'Create account',register?'auth':'signup')+btn('Explore demo','demo',0,'plain')+'</div>')
}
document.addEventListener('change',e=>{let k=e.target.dataset.filter;if(k){filters[k]=e.target.value;list()}})
document.addEventListener('click',e=>{
 let b=e.target.closest('button[data-do]');if(!b)return
 let a=b.dataset.do,v=b.dataset.id,id=Number(v)
 if(busy)return
 if(a==='calendar')return calendar(d.posts.find(p=>p.id===id))
 if(a==='retry')return api()
 if(page==='Admin'&&d.management&&(Object.hasOwn(adminLabels,a)||['section','refreshAdmin','saveSettings','reviewTeam','approveTeam','rejectTeam','editTeam'].includes(a)))return adminClick(a,v,id)
 if(a==='close')return modal.close()
 if(a==='nav'){
   if(location.hash==='#admin'&&v!=='Admin')location.hash=''
   return api('state',{},'',v)
 }
 if(a==='tab'||a==='clear'){if(a==='tab')tab=id;filters={};return render()}
 if(a==='roster')return editRoster()
 if(a==='profile'){
 if(!d.user)return auth()
 return popup(esc(d.user.name),'<div class="stack">'+(me?team(me)+'<p>'+esc(me.players)+'<br>'+me.status+' '+(me.tier?tier(me.tier):'')+'</p>':'')+editRosterButton()+(!me||me.status==='Rejected'?primary('Register APAC team','team'):'')+(d.demo?'<p>Demo accounts use fictional teams. Switch captains to review a request.</p><label>View as<select id="switch">'+d.accounts.map((x,i)=>'<option value="'+i+'" '+(x===d.user.name?'selected':'')+'>'+esc(d.teams.find(t=>t.owner===i)?.name||x)+'</option>').join('')+'</select></label>'+btn('Switch captain','switch')+primary('Sign in or register','auth')+(d.user.name===d.accounts[0]?btn('Reset sample data','reset','','plain'):''):btn('Sign out','logout'))+'</div>')
 }
 if(a==='auth'||a==='signup')return auth(a==='signup')
 if(a==='demo'||a==='switch')return api('demo',{id:a==='switch'?Number($('switch').value):id},'Demo captain selected','Find scrims')
 if(a==='logout'||a==='reset'){if(a==='reset'&&!confirm('Reset all demo activity?'))return;return api(a,{},'','Find scrims')}
 if(a==='team')return popup('Register team',form(a,field('Team name','name')+field('Country or territory','country')+field('Three Epic IDs, comma separated','players')+field('Captain Discord username','contact')+'<label>RLCS results, tracker links or roster evidence<textarea required name="proof" maxlength="500"></textarea></label><label class="flex"><input type="checkbox" required name="apac">Our roster competes in APAC</label>','Submit for review'))

 if(a==='post')return popup('Post a scrim',form(a,field('Local start · '+esc(zone),'start','datetime-local','min="'+localInput(Date.now()+60000)+'" max="'+localInput(Date.now()+90*86400000)+'" value="'+localInput(Math.ceil((Date.now()+3600000)/1800000)*1800000)+'"')+dropdown('Duration in minutes','duration',[60,90,120,30,180])+dropdown('Server','server',['ASM','JPN','IND'])+dropdown('Opponent placement','level',['Open','Top 4','Top 8','Top 16','Top 32','Top 64']),'Publish listing'))
 if(a==='request'||a==='manage'){
 let p=d.posts.find(p=>p.id===id)
 return popup(a==='manage'?'My listing':'Request scrim',team(getTeam(p.team))+'<p>'+detail(p)+'</p><br><div class="stack">'+(a==='manage'?primary('View requests','nav','Requests')+btn('Close listing','cancel',id):'<p>The host must accept before this slot is booked.</p>'+primary('Send request','send',id))+'</div>')
 }
 if(a==='send')return api('request',{post:id},'Request sent')
 if(a==='cancel')return popup('Cancel slot',form(a,field('Reason for cancellation','reason'),'Confirm cancellation',id))
 if(['accept','decline','withdraw'].includes(a))return api(a,{request:id},a==='accept'?'Scrim booked':'Request updated',a==='accept'?'Schedule':undefined)
})
modal.onsubmit=e=>{
 e.preventDefault()
 let f=e.target,a=f.dataset.action,data=Object.fromEntries(new FormData(f))
 if(d.management&&(Object.hasOwn(adminLabels,a)||a==='editTeam'||a==='rejectTeam'))return submitAdmin(a,Number(f.dataset.id),data)
 if(a==='roster'){
   const players=[data.player0,data.player1,data.player2].map(name=>name.trim()).join(',')
   const previous=me.proposedPlayers||me.players
   const normalize=value=>value.split(',').map(name=>name.trim()).join(',')
   if(players===normalize(previous))return modal.close()
   let msg='Application updated'
   if(me.status==='Verified')msg=players===normalize(me.players)?'Roster change withdrawn':'Roster sent for review'
   return api(a,{players,team:me.id,previous,current:me.players},msg,'Teams')
 }
 if(a==='post')data.start=new Date(data.start).getTime()
 if(a==='cancel')data.post=Number(f.dataset.id)
 
 api(a,data,{post:'Listing published',cancel:'Slot cancelled',team:'Application submitted'}[a]||'Signed in',['login','register','team'].includes(a)?'Find scrims':undefined)
}
api()
window.addEventListener('hashchange',()=>{
 if(location.hash!=='#admin'||modal.open||!d)return
 if(d.user)api('state',{},'','Admin')
 else auth()
})
setInterval(()=>{if(!hosted||d?.user)api('state',{},'',undefined,true)},hosted?60000:30000)
