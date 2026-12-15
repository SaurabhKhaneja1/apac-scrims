const adminActions=['review','editTeam','suspendTeam','restoreTeam','suspendUser','restoreUser','promote','demote','moderateSlot','moderateRequest','settings']
const changes=['team','roster','post','request','accept','decline','withdraw','cancel']
const boardActions=['state',...adminActions,...changes]
class BoardError extends Error {}
function check(x,msg='Access denied'){if(!x)throw new BoardError(msg)}
function clean(x,n=80){check(typeof x==='string'&&x.trim()&&x.length<=n,'Check the form fields');return x.trim()}

function validatedPlayers(value){
 const names=clean(value,150).split(',').map(name=>name.trim())
 check(names.length===3&&names.every(Boolean)&&new Set(names.map(name=>name.toLowerCase())).size===3,'Enter three distinct player IDs')
 return names.join(',')
}

function validateReferences(b){
 for(const k of ['id','post','request','team']){
   if(k in b)check(Number.isSafeInteger(b[k])&&b[k]>=0,'Invalid reference')
 }
}

function applyBoard(d, mode, id, b, revokeSessions = () => {}){
 const {users,teams,posts,requests}=d
 const u=users[id], t=teams.find(x=>x.owner===id)
 const a=b.action
 check(boardActions.includes(a),'Unknown action')
 validateReferences(b)
 check(!u?.suspended,'Account suspended')
 const admin=u?.admin, ok=t?.status==='Verified', now=Date.now()
 const end=p=>p.start+p.duration*60000
 const busy=(team,p)=>posts.some(x=>x.status==='Booked'&&[x.team,x.opponent].includes(team)&&x.start<end(p)&&p.start<end(x))
 const levels=['Top 4','Top 8','Top 16','Top 32','Top 64','Open'], tiers=['S','A','B','C','D','U']
 const p=posts[b.post],r=requests[b.request]
 const settings=d.settings??={announcement:'',registrationPaused:false,postingPaused:false,requestsPaused:false}
 const audit=d.audit??=[]
 const administrative=adminActions.includes(a)
 if(administrative){
   check(admin)
   check(b.version===(d.version||0),'Data changed. Close this window and refresh the panel.')
 }
 if(a==='post')check(!settings.postingPaused,'New listings are paused')
 if(a==='request')check(!settings.requestsPaused,'New requests are paused')
 function cancelSlot(slot,reason){
   slot.reason=reason
   slot.status='Cancelled'
   for(const q of requests)if(q.post===slot.id&&['Accepted','Pending'].includes(q.status))q.status='Cancelled'
 }
 function freeze(team,reason){
   if(!team)return
   for(const slot of posts){
     if([slot.team,slot.opponent].includes(team.id)&&['Open','Booked'].includes(slot.status)&&end(slot)>now)cancelSlot(slot,reason)
   }
   for(const q of requests)if(q.team===team.id&&q.status==='Pending')q.status='Cancelled'
 }
 function logChange(action,target,reason=''){
   audit.unshift({at:now,by:u.name,action,target,reason})
   audit.length=Math.min(audit.length,500)
 }
 if(a==='team'){
 check(u&&(!t||t.status==='Rejected'))
 const players=validatedPlayers(b.players)
 let name=clean(b.name,32);check(!teams.some(x=>x!==t&&x.name.toLowerCase()===name.toLowerCase()),'Name already used')
 check(b.apac==='on','APAC teams only')
 teams[t?.id??teams.length]={id:t?.id??teams.length,name,players,owner:id,status:'Pending',contact:clean(b.contact),country:clean(b.country,32),proof:clean(b.proof,500)}
 }
 if(a==='roster'){
   check(t && t.id===b.team && ['Pending','Verified'].includes(t.status))
   check(b.previous===(t.proposedPlayers||t.players)&&b.current===t.players,'Roster changed. Refresh and try again.')
   const players=validatedPlayers(b.players)
   if(t.status==='Pending') t.players=players
   else if(players===validatedPlayers(t.players)) delete t.proposedPlayers
   else t.proposedPlayers=players
   delete t.rosterFeedback
   logChange(t.proposedPlayers?'Submitted roster change':'Updated roster application',t.name)
 }
 if(a==='review'){
 const x=teams[b.team]
 const changing=x?.status==='Verified'&&x.proposedPlayers
 check(typeof b.approve==='boolean'&&admin&&(x?.status==='Pending'||changing)&&tiers.includes(b.tier))
 check(!users[x.owner].suspended,'Restore this captain first')
 if(changing){
   if(b.approve)x.players=x.proposedPlayers
   x.rosterFeedback=b.approve?'':clean(b.reason,200)
   delete x.proposedPlayers
   logChange(b.approve?'Approved roster change':'Rejected roster change',x.name,x.rosterFeedback)
 }else{
 x.status=b.approve?'Verified':'Rejected';x.tier=b.tier
 x.feedback=b.approve?'':clean(b.reason,200)
 logChange(b.approve?'Approved team · '+b.tier:'Rejected team',x.name,x.feedback)
 }
 }
 if(a==='editTeam'){
   const x=teams[b.id]
   check(x&&tiers.includes(b.tier))
   const name=clean(b.name,32),players=validatedPlayers(b.players)
   if(players!==validatedPlayers(x.players)){
     delete x.proposedPlayers
     delete x.rosterFeedback
   }
   check(!teams.some(y=>y!==x&&y.name.toLowerCase()===name.toLowerCase()),'Name already used')
   logChange('Edited roster · '+b.tier,x.name===name?name:x.name+' → '+name)
   Object.assign(x,{name,players,tier:b.tier,country:clean(b.country,32),contact:clean(b.contact)})
   for(const q of requests)if(q.team===x.id&&q.status==='Pending'&&tiers.indexOf(x.tier)>levels.indexOf(posts[q.post].level))q.status='Declined'
 }
 if(['suspendTeam','restoreTeam'].includes(a)){
   const x=teams[b.id], suspend=a==='suspendTeam'
   check(x&&x.status===(suspend?'Verified':'Suspended')&&!users[x.owner].suspended)
   x.feedback=suspend?clean(b.reason,200):''
   x.status=suspend?'Suspended':'Verified'
   if(suspend)freeze(x,'Team suspended by administrator')
   logChange(suspend?'Suspended team':'Restored team',x.name,x.feedback)
 }
 if(['promote','demote','suspendUser','restoreUser'].includes(a)){
   const x=users[b.id]
   check(x&&x!==u&&(mode||x.id!==0),'This account is protected')
   if(a==='promote'||a==='demote'){
     check(!x.suspended&&!!x.admin===(a==='demote'))
     x.admin=a==='promote'
     logChange(x.admin?'Granted admin':'Removed admin',x.name)
   }else{
     check(!x.admin&&!!x.suspended===(a==='restoreUser'),'Remove admin access before suspension')
     x.suspended=a==='suspendUser'
     const reason=x.suspended?clean(b.reason,200):''
     if(x.suspended){
       freeze(teams.find(y=>y.owner===x.id),'Captain suspended by administrator')
       revokeSessions(x.id)
     }
     logChange(x.suspended?'Suspended account':'Restored account',x.name,reason)
   }
 }
 if(a==='moderateSlot'){
   const x=posts[b.id]
   check(x&&((x.status==='Open'&&x.start>now)||(x.status==='Booked'&&end(x)>now)),'Slot is no longer active')
   const reason=clean(b.reason,200)
   logChange(x.status==='Open'?'Closed listing':'Cancelled booking','#'+x.id+' · '+teams[x.team].name,reason)
   cancelSlot(x,reason)
 }
 if(a==='moderateRequest'){
   const x=requests[b.id]
   check(x?.status==='Pending'&&posts[x.post].start>now,'Request is no longer active')
   x.status='Declined'
   x.reason=clean(b.reason,200)
   logChange('Declined request','#'+x.id+' · '+teams[x.team].name,x.reason)
 }
 if(a==='settings'){
   const announcement=b.announcement===''?'':clean(b.announcement,280)
   const next={announcement}
   for(const key of ['postingPaused','requestsPaused','registrationPaused']){
     check(typeof b[key]==='boolean')
     next[key]=b[key]
   }
   check(mode||!next.registrationPaused,'Registration settings belong to the registered site')
   logChange('Updated settings',Object.keys(next).filter(k=>next[k]!==settings[k]).map(k=>k==='announcement'?'Announcement':k.replace('Paused','')+(next[k]?' paused':' resumed')).join(', ')||'No changes')
   Object.assign(settings,next)
 }
 if(a==='post'){
 check(ok);let start=Number(b.start),duration=Number(b.duration)
 check(start>now&&start<now+90*86400000,'Choose a future time within 90 days')
 check([30,60,90,120,180].includes(duration)&&['ASM','IND','JPN'].includes(b.server)&&levels.includes(b.level))
 check(!busy(t.id,{start,duration}),'Already booked at this time')
 check(!posts.some(x=>x.team===t.id&&x.status==='Open'&&x.start===start),'This slot is already listed')
 posts.push({id:posts.length,team:t.id,start,duration,server:b.server,level:b.level,status:'Open'})
 }
 if(a==='request'){
 check(ok&&p?.status==='Open'&&p.team!==t.id&&p.start>now,'Slot unavailable')
 check(tiers.indexOf(t.tier)<=levels.indexOf(p.level),'Your tier is outside the requested range')
 check(!busy(t.id,p),'You already have a booking at that time')
 check(!requests.some(x=>x.team===t.id&&x.post===p.id&&x.status==='Pending'),'Already requested')
 requests.push({id:requests.length,post:p.id,team:t.id,status:'Pending'})
 }
 if(['accept','decline','withdraw'].includes(a)){
 check(ok&&r?.status==='Pending','Request no longer pending')
 let x=posts[r.post]
 check((a==='withdraw'?r.team:x.team)===t.id)
 if(a==='accept'){
 check(teams[r.team].status==='Verified'&&!users[teams[r.team].owner].suspended)
 check(x.status==='Open'&&x.start>now&&!busy(r.team,x)&&!busy(x.team,x),'Slot unavailable')
 x.status='Booked';x.opponent=r.team;r.status='Accepted'
 for(let y of posts)if(y.status==='Open'&&busy(y.team,y))y.status='Closed'
 for(let q of requests)if(q.status==='Pending'&&(posts[q.post].status!=='Open'||busy(q.team,posts[q.post])))q.status='Declined'
 }else r.status=a==='withdraw'?'Withdrawn':'Declined'
 }
 if(a==='cancel'){
 check(ok&&p&&[p.team,p.opponent].includes(t.id)&&['Open','Booked'].includes(p.status)&&end(p)>now)
 cancelSlot(p,clean(b.reason,200))
 }
 if(a!=='state'){
   d.version=(d.version||0)+1
 }
 const mine=x=>!!t&&[x.team,x.opponent].includes(t.id)
 const visible=posts.filter(x=>mine(x)||ok&&x.status==='Open'&&x.start>now)
 const management=admin?{version:d.version||0,users:users.map(({id,name,admin,suspended})=>({id,name,admin,suspended:!!suspended})),posts,requests,audit}:undefined
 return {management,settings,actor:mode+'-'+id,demo:!mode,user:u&&{name:u.name,admin},accounts:mode?[]:users.map(x=>x.name),me:teams.find(x=>x.owner===id),
 teams:teams.filter(x=>admin||x.owner===id||x.status==='Verified'&&!users[x.owner].suspended||requests.some(q=>t&&(q.team===t.id&&posts[q.post].team===x.id||q.team===x.id&&posts[q.post].team===t.id))||visible.some(y=>mine(y)&&y.opponent!=null&&[y.team,y.opponent].includes(x.id))).map(x=>admin||x.owner===id?x:{id:x.id,name:x.name,tier:x.tier,country:x.country,players:u&&x.status==="Verified"&&!users[x.owner].suspended?x.players:undefined,status:users[x.owner].suspended?'Suspended':x.status,contact:visible.some(y=>mine(y)&&y.status==='Booked'&&[y.team,y.opponent].includes(x.id))?x.contact:undefined}),
 posts:visible,requests:requests.filter(x=>t&&(x.team===t.id||posts[x.post].team===t.id)).map(x=>({...x,slot:posts[x.post].team===t.id?posts[x.post]:{team:posts[x.post].team,start:posts[x.post].start,duration:posts[x.post].duration,server:posts[x.post].server}}))}
}

module.exports = {applyBoard, boardActions, BoardError, check, clean, validateReferences}
