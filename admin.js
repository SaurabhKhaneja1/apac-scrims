// Management data is returned separately so the captain's schedule stays personal.
const sections=['Overview','Applications','Teams','Accounts','Listings','Requests','Bookings','Settings','Activity']
const adminTiers=['S','A','B','C','D','U']
let section='Overview',adminQuery='',adminStatus='All'

function selectSection(name){
 section=name
 adminQuery=''
 adminStatus='All'
}
function slotStatus(p){
 if(p.status==='Booked'&&p.start+p.duration*60000<=Date.now())return 'Completed'
 if(p.status==='Open'&&p.start<=Date.now())return 'Expired'
 return p.status
}
function requestStatus(r){
 return r.status==='Pending'&&d.management.posts[r.post].start<=Date.now()?'Expired':r.status
}
function needsReview(t){
 return t.status==='Pending'||(t.status==='Verified'&&t.proposedPlayers)
}
function admin(){
 const m=d.management
 const pendingTeams=d.teams.filter(needsReview)
 const totals=[pendingTeams.length,d.teams.length,m.users.length,m.posts.filter(p=>slotStatus(p)==='Open').length,
   m.requests.filter(r=>requestStatus(r)==='Pending').length,m.posts.filter(p=>slotStatus(p)==='Booked').length]
 const cards=['Pending applications','Teams','Accounts','Open listings','Pending requests','Active bookings']
 const badge=d.demo?'Demo workspace':'Registered site'
 main.innerHTML=`<section class="management">
   <div class="title"><div><div class="kicker">${badge}</div><h2>Administration</h2></div>
   ${btn('Refresh','refreshAdmin')}</div>
   <div class="adminnav">${sections.map((s,i)=>btn(s+(i===1?count(pendingTeams.length):''),'section',s,s===section?'selected':'')).join('')}</div>
   <div id="workspace"></div></section>`
 const box=$('workspace')
 if(section==='Overview'){
   box.innerHTML=`<div class="metrics">${cards.map((c,i)=>btn('<strong>'+totals[i]+'</strong>'+c,'section',sections[i+1])).join('')}</div>
   <div class="overview"><div>${title('Applications',btn('Review all','section','Applications','plain'))}
   ${pendingTeams.slice(0,4).map(t=>row(team(t),'','Pending',btn('Review','reviewTeam',t.id))).join('')||empty('All applications reviewed.')}</div>
   <div>${title('Recent activity',btn('View log','section','Activity','plain'))}
   ${m.audit.slice(0,4).map(activity).join('')||empty('Admin changes will appear here.')}</div></div>
   <p>${d.demo?'These controls only affect sample data. Sign in as a registered admin to manage the local site.':'You are managing registered accounts and their matches.'}</p>`
   return
 }
 if(section==='Settings'){
   const s=d.settings
   const toggle=(k,label)=>'<label class="flex"><input type="checkbox" name="'+k+'" '+(s[k]?'checked':'')+'>'+label+'</label>'
   box.innerHTML=`<div class="panel stack"><h3>Site controls</h3>
     <p>${d.demo?'Demo changes apply only to sample captains. Registration controls are available on the registered site.':'These settings apply to all registered captains and the signed-out screen.'} Existing requests and bookings remain available.</p>
     <label>Announcement<textarea id="announcement" rows="3" maxlength="280" placeholder="Leave blank to remove the banner">${esc(s.announcement)}</textarea></label>
     ${d.demo?'':toggle('registrationPaused','Pause new registrations')}
     ${toggle('postingPaused','Pause new listings')}${toggle('requestsPaused','Pause new requests')}
     <div>${primary('Save changes','saveSettings')}</div></div>`
   box.oninput=()=>box.dataset.dirty='true'
   return
 }
 box.innerHTML=`<div class="adminsearch"><h3>${section}</h3><input id="adminQuery" type="search" aria-label="Search ${section}" placeholder="Search ${section.toLowerCase()}" value="${esc(adminQuery)}"><select id="adminStatus" aria-label="Filter by status"></select></div><div id="records"></div>`
 $('adminQuery').oninput=e=>{adminQuery=e.target.value;adminRows()}
 $('adminStatus').onchange=e=>{adminStatus=e.target.value;adminRows()}
 adminRows()
}
function row(name,description,status,controls=''){
 return `<div class="record"><div class="identity">${name}${description?'<p>'+esc(description)+'</p>':''}</div>
 ${status?'<span class="tag">'+esc(status)+'</span>':''}${controls?'<div class="actions">'+controls+'</div>':''}</div>`
}
function activity(entry){
 return row('<b>'+esc(entry.action)+'</b> · '+esc(entry.target),entry.by+' · '+new Date(entry.at).toLocaleString()+(entry.reason?' · '+entry.reason:''),'')
}
function adminRows(){
 const m=d.management,rows=[]
 const add=(status,text,html)=>rows.push({status,text,html})
 if(['Teams','Applications'].includes(section))for(const t of d.teams){
   if(section==='Applications'&&!needsReview(t))continue
   const captain=m.users[t.owner]
   const info=captain.name+(t.tier?' · Tier '+t.tier:'')+(captain.suspended?' · Account suspended':'')
   let controls=btn('Edit','editTeam',t.id)
   if(!captain.suspended){
     if(needsReview(t))controls+=primary(t.proposedPlayers?'Review roster':'Review','reviewTeam',t.id)
     if(t.status==='Verified')controls+=btn('Suspend','suspendTeam',t.id)
     if(t.status==='Suspended')controls+=btn('Restore','restoreTeam',t.id)
   }
   add(t.status,[t.name,t.country,t.players,t.contact,info].join(' '),row(team(t),info,t.status,controls))
 }
 if(section==='Accounts')for(const u of m.users){
   const roster=d.teams.find(t=>t.owner===u.id)
   const status=u.suspended?'Suspended':u.admin?'Admin':'Captain'
   let controls=''
   if(u.name!==d.user.name&&(!d.demo||u.id!==0)){
     if(!u.suspended)controls=btn(u.admin?'Remove admin':'Make admin',u.admin?'demote':'promote',u.id)
     if(!u.admin)controls+=btn(u.suspended?'Restore':'Suspend',u.suspended?'restoreUser':'suspendUser',u.id)
   }
   add(status,u.name+' '+(roster?.name||''),row('<b>'+esc(u.name)+'</b>'+(u.name===d.user.name?' (you)':''),roster?.name||'No team',status,controls))
 }
 if(['Listings','Bookings'].includes(section))for(const p of [...m.posts].sort((a,b)=>a.start-b.start)){
   const booked=p.opponent!=null
   if(booked!==(section==='Bookings'))continue
   const status=slotStatus(p)
   const name='#'+p.id+' · '+getTeam(p.team).name+(booked?' vs '+getTeam(p.opponent).name:'')
   const info=detail(p)+(booked?'':' · '+p.level)+(p.reason?' · '+p.reason:'')
   add(status,name+' '+info,row('<b>'+esc(name)+'</b>',info,status,['Open','Booked'].includes(status)?btn(booked?'Cancel booking':'Close listing','moderateSlot',p.id):''))
 }
 if(section==='Requests')for(const r of [...m.requests].reverse()){
   const p=m.posts[r.post],status=requestStatus(r)
   const name='#'+r.id+' · '+getTeam(r.team).name+' → '+getTeam(p.team).name
   const info=detail(p)+(r.reason?' · '+r.reason:'')
   add(status,name+' '+info,row('<b>'+esc(name)+'</b>',info,status,status==='Pending'?btn('Decline','moderateRequest',r.id):''))
 }
 if(section==='Activity')for(const e of m.audit)add('',[e.by,e.target,e.action,e.reason].join(' '),activity(e))
 const statuses=['All',...new Set(rows.map(r=>r.status).filter(Boolean))]
 if(!statuses.includes(adminStatus))adminStatus='All'
 $('adminStatus').hidden=statuses.length<3
 $('adminStatus').innerHTML=options(statuses,adminStatus)
 const matches=rows.filter(r=>(adminStatus==='All'||adminStatus===r.status)&&r.text.toLowerCase().includes(adminQuery.trim().toLowerCase()))
 $('records').innerHTML=matches.map(r=>r.html).join('')||empty(rows.length?'No matching records.':'No records yet.')
}
const adminLabels={promote:'Grant admin access',demote:'Remove admin access',suspendUser:'Suspend account',restoreUser:'Restore account',suspendTeam:'Suspend team',restoreTeam:'Restore team',moderateRequest:'Decline request',moderateSlot:'Cancel slot'}
function adminClick(a,v,id){
 if(a==='section'){selectSection(v);admin();return}
 if(a==='refreshAdmin')return api()
 const m=d.management
 if(a==='saveSettings'){
   const data={announcement:$('announcement').value.trim(),version:m.version}
   for(const key of ['registrationPaused','postingPaused','requestsPaused'])data[key]=!!main.querySelector('[name="'+key+'"]')?.checked
   return api('settings',data,'Site controls saved')
 }
 if(a==='reviewTeam'){
   const t=getTeam(id)
   if(t.proposedPlayers){
     return popup('Review roster change',team(t)+'<p>Current lineup</p>'+playerList(t.players)
       +'<p>Proposed lineup</p>'+playerList(t.proposedPlayers)
       +'<div class="stack">'+primary('Approve changes','approveTeam',id)+btn('Reject changes','rejectTeam',id)+'</div>')
   }
   return popup('Review application',team(t)+'<p>Captain · '+esc(m.users[t.owner].name)+'<br>Epic IDs · '+esc(t.players)+'<br>Discord · '+esc(t.contact)+'</p><p>Evidence · '+esc(t.proof)+'</p><div class="stack"><p>S through D correspond to top 4, 8, 16, 32 and 64. U is unseeded.</p><label>Assign tier<select id="reviewTier">'+options(adminTiers,'U')+'</select></label>'+primary('Approve team','approveTeam',id)+btn('Reject application','rejectTeam',id)+'</div>')
 }
 if(a==='approveTeam')return api('review',{approve:true,tier:$('reviewTier')?.value||getTeam(id).tier,team:id,version:m.version},getTeam(id).proposedPlayers?'Roster approved':'Team approved')
 if(a==='rejectTeam'&&getTeam(id).proposedPlayers)return popup('Reject roster change',form(a,field('Reason shown to captain','reason','text','maxlength="200"'),'Reject changes',id))
 if(a==='rejectTeam')return popup('Reject application',form(a,field('Reason shown to captain','reason','text','maxlength="200"'),'Reject team',id))
 if(a==='editTeam'){
   const t=getTeam(id)
   const edit=(label,k,n)=>field(label,k,'text','maxlength="'+n+'" value="'+esc(t[k])+'"')
   return popup('Edit team',form(a,edit('Team name','name',32)+edit('Country or territory','country',32)+edit('Epic IDs, comma separated','players',150)+edit('Discord','contact',80)+'<label>Tier<select name="tier">'+options(adminTiers,t.tier||'U')+'</select></label><p>Changing tier declines pending requests outside the new range.</p>','Save team',id))
 }
 const user=m.users[id],slot=m.posts[id],request=m.requests[id]
 let subject,warning=''
 if(a==='moderateSlot'){
   subject=getTeam(slot.team).name+(slot.opponent!=null?' vs '+getTeam(slot.opponent).name:'')+' · '+detail(slot)
   warning='This cancels the slot and its active requests. Booked captains can see the reason.'
 }else if(a==='moderateRequest'){
   subject=getTeam(request.team).name+' → '+getTeam(m.posts[request.post].team).name+' · '+detail(m.posts[request.post])
 }else subject=a.endsWith('Team')?getTeam(id).name:user.name
 if(a.startsWith('suspend'))warning='This cancels active listings, bookings and pending requests. Restoring access will not reopen them.'
 if(a==='promote')warning='This captain will be able to manage all records, settings and other accounts in this workspace.'
 const reason=/^(moderate|suspend)/.test(a)?field('Reason','reason','text','maxlength="200"'):''
 return popup(adminLabels[a],form(a,'<b>'+esc(subject)+'</b><p>'+esc(warning)+'</p>'+reason,adminLabels[a],id))
}
function submitAdmin(a,id,data){
 data.version=d.management.version
 if(a==='rejectTeam')return api('review',{...data,approve:false,team:id,tier:'U'},'Application rejected')
 return api(a,{...data,id},'Changes saved')
}
