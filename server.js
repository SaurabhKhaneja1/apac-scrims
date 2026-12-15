const http=require('node:http'), fs=require('node:fs'), crypto=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
process.chdir(__dirname)
const port=Number(process.env.SCRIM_PORT||3867), host='127.0.0.1:'+port
const db=new DatabaseSync(process.env.SCRIM_DB||'apac.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS data(id INTEGER PRIMARY KEY, json TEXT)')
const {applyBoard, boardActions, BoardError, check, clean, validateReferences}=require('./board')
const token=()=>crypto.randomBytes(24).toString('hex')
const fresh=()=>({users:[],teams:[],posts:[],requests:[]})
function seed(){
 let d=fresh()
 ;['Gravity FC','Kitsune','Orion Esports','Volt','Shogun','Aether','Nightfall','Rift Gaming','Zenith','Horizon'].forEach((name,i)=>{
 d.users.push({id:i,name:i?'captain'+i:'Gravity Killer',admin:i===0})
 d.teams.push({id:i,name,owner:i,country:['India','Japan','Singapore','Indonesia','Japan','Thailand','India','Malaysia','Korea','Philippines'][i],tier:['A','S','A','B','A','S','B','C','A','B'][i],players:'Player One, Player Two, Player Three',proof:'Sample roster',contact:'demo_'+i,status:i===9?'Pending':'Verified'})
 })
 const start=Math.ceil((Date.now()+3600000)/1800000)*1800000
 for(let i=0;i<17;i++)d.posts.push({id:i,team:i===8?0:i%8+1,start:start+i*3600000,duration:[60,90,60,120][i%4],server:['ASM','JPN','ASM','IND'][i%4],level:['Top 8','Top 16','Open','Top 32'][i%4],status:'Open'})
 d.requests.push({id:0,post:8,team:3,status:'Pending'})
 return d
}
const get=id=>JSON.parse(db.prepare('SELECT json FROM data WHERE id=?').get(id)?.json||'null')
const save=(id,d)=>db.prepare('INSERT OR REPLACE INTO data VALUES(?,?)').run(id,JSON.stringify(d))
if(!get(1))save(1,fresh())
if(!get(0)||!get(0).posts.some(p=>p.start>Date.now()))save(0,seed())
const sessions=new Map()
const attempts=new Map()
const offline=false
const actions=[...boardActions,'demo','reset','register','login','logout']
function hash(p,s){return crypto.scryptSync(p,s,64).toString('hex')}
function api(req,res,b){
 let sid=req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1]
 const nowMs=Date.now()
 for(const [key,s] of sessions)if(s.expires<=nowMs)sessions.delete(key)
 let session=sessions.get(sid)||{mode:1,id:-1}
 const login=(mode,id)=>{
 sessions.delete(sid);sid=token();session={mode,id,expires:nowMs+12*3600000};sessions.set(sid,session)
 res.setHeader('Set-Cookie','sid='+sid+'; HttpOnly; SameSite=Strict; Path=/')
 }
 check(b && actions.includes(b.action),'Unknown action')
 const a=b.action
 if(!sid && a==='state')login(0,0)
 if(!['state','demo','login','register','logout'].includes(a)){
   check(sessions.has(sid)&&session.id>=0,'Session expired. Reload and sign in again.')
   check(b.actor===session.mode+'-'+session.id,'Account changed. Reload before continuing.')
 }
 validateReferences(b)
 if(a==='logout')login(1,-1)
 if(a==='demo'){check(get(0).users[b.id]&&!get(0).users[b.id].suspended,'Captain suspended');login(0,b.id)}
 if(a==='reset'){check(!session.mode&&session.id===0);save(0,seed());login(0,0)}
 if(['register','login'].includes(a)){
 let d=get(1),name=clean(b.name,32),pass=clean(b.password,128)
 for(const [key,entry] of attempts)if(entry.until<=nowMs)attempts.delete(key)
 const key=name.toLowerCase()
 const entry=attempts.get(key)||{count:0,until:nowMs+60000}
 check(entry.count<6,'Too many attempts. Try again in a minute.')
 entry.count++
 attempts.set(key,entry)
 let u=d.users.find(x=>x.name.toLowerCase()===name.toLowerCase())
 if(a==='register'){
 check(!d.settings?.registrationPaused,'New registrations are paused')
 check(!u,'Username already taken');check(pass.length>=8,'Use 8 or more characters')
 let salt=token();u={name,id:d.users.length,admin:offline&&!d.users.length,salt,hash:hash(pass,salt)}
 d.users.push(u);d.version=(d.version||0)+1;save(1,d)
 }else check(u&&u.hash===hash(pass,u.salt),'Invalid username or password')
 check(!u.suspended,'Account suspended. Contact an administrator.')
 attempts.delete(key)
 login(1,u.id)
 }
 const {mode,id}=session
 const data=get(mode)
 const result=applyBoard(data,mode,id,{...b,action:boardActions.includes(a)?a:'state'},userId=>{
   for(const [key,s] of sessions)if(s.mode===mode&&s.id===userId)sessions.delete(key)
 })
 if(boardActions.includes(a)&&a!=='state')save(mode,data)
 return {...result,first:offline&&!get(1).users.length}
}
function grantOwner(name){
 const data=get(1)
 const owner=data.users.find(u=>u.name===name)
 check(owner,'Supply the exact username of an existing registered captain.')
 owner.admin=true
 owner.suspended=false
 data.version=(data.version||0)+1
 ;(data.audit??=[]).unshift({at:Date.now(),by:'Local console',action:'Granted admin',target:owner.name})
 save(1,data)
 console.log('Admin access granted to',owner.name)
}
if(require.main===module && process.argv[2]==='--grant-admin'){
 grantOwner(process.argv[3])
 db.close()
}else http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
 try{
 check(req.headers.host===host)
 if(req.url==='/'||req.url==='/app.js'){
 res.setHeader('Content-Type',req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
 return res.end(req.url==='/'?require('./page')():require('./page').client())
 }
 check(req.url==='/api'&&req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json')
 let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;check(body.length<10000)}
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(api(req,res,JSON.parse(body))))
 }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e instanceof BoardError?e.message:'Invalid request or unavailable storage'}))}
}).listen(port,'127.0.0.1',()=>console.log('APAC Scrims running at http://'+host))
