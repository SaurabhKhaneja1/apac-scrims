process.env.SCRIM_DB=':memory:'
process.env.SCRIM_PORT=3981
const http=require('http'),assert=require('assert/strict')
const create=http.createServer
let handler
http.createServer=fn=>{handler=fn;return {listen(){}}}
require('./server.js')
let cookie='',actor
async function call(action,x={}){
const req=require('stream').Readable.from([JSON.stringify({action,actor,...x})])
Object.assign(req,{url:'/api',method:'POST',headers:{origin:'http://127.0.0.1:3981',host:'127.0.0.1:3981','content-type':'application/json',cookie}})
let out
await handler(req,{setHeader(k,v){if(k==='Set-Cookie')cookie=v},end(t){out=JSON.parse(t)}})
if(out.actor)actor=out.actor
return out
}
;(async()=>{

let panel=await call('state')
const adminCall=async(action,data={})=>{
 const result=await call(action,{version:panel.management.version,...data})
 assert(!result.error,action+' '+result.error)
 panel=result
 return result.management
}
assert.equal(panel.management.users.length,10)
assert(!('hash' in panel.management.users[0]))
assert((await call('promote',{id:1,version:99})).error)
assert((await call('demote',{id:0,version:0})).error)
await adminCall('review',{team:9,approve:true,tier:'B'})
assert.equal(panel.teams[9].status,'Verified')
await adminCall('editTeam',{id:9,name:'Aurora',country:'India',contact:'tester',players:'One,Two,Three',tier:'A'})
assert.equal(panel.teams[9].name,'Aurora')
await adminCall('promote',{id:9})
assert(panel.management.users[9].admin)
await adminCall('demote',{id:9})
await adminCall('suspendUser',{id:9,reason:'test'})
assert((await call('demo',{id:9})).error)
await adminCall('restoreUser',{id:9})
await adminCall('moderateRequest',{id:0,reason:'Ineligible'})
assert.equal(panel.management.requests[0].status,'Declined')
await adminCall('moderateSlot',{id:8,reason:'Event'})
assert.equal(panel.management.posts[8].status,'Cancelled')
await adminCall('settings',{announcement:'Hello',registrationPaused:false,postingPaused:true,requestsPaused:true})
assert((await call('post')).error)
assert((await call('request',{post:0})).error)
assert(panel.management.audit.length>=9)
let captain=await call('demo',{id:2})
assert.equal(captain.management,undefined)
assert.equal(captain.settings.announcement,'Hello')
for(const action of ['settings','editTeam','review','promote','demote','suspendUser','moderateSlot','moderateRequest','suspendTeam','reset']){
 assert((await call(action,{id:1,version:panel.management.version})).error,action)
}
await call('demo',{id:0})
await call('reset')

assert((await call('request',{post:0,actor:'1-0'})).error)
assert((await call('request',{post:'0'})).error)
await call('request',{post:0})
await call('demo',{id:2})
await call('request',{post:0})
await call('demo',{id:1})
let d=await call('accept',{request:1})
assert.deepEqual(d.requests.map(x=>x.status),['Accepted','Declined'])
await call('demo',{id:2})
assert(!(await call('state')).posts.find(p=>p.id===0))

panel=await call('demo',{id:0})
await adminCall('suspendTeam',{id:1,reason:'Review'})
assert.equal(panel.management.posts[0].status,'Cancelled')
assert.equal(panel.management.requests[1].status,'Cancelled')
await adminCall('restoreTeam',{id:1})
assert.equal(panel.management.posts[0].status,'Cancelled')
let creds={name:'owner',password:'examplepass'}
assert.equal((await call('register',creds)).user.admin,false)
assert((await call('review',{team:0,approve:true,tier:'S'})).error)
const roster={name:'Club',players:'a,b,c,c',contact:'captain',country:'India',proof:'test',apac:'on'}
assert((await call('team',roster)).error)
assert.equal((await call('team',{...roster,players:'a,b,c'})).me.status,'Pending')
await call('logout')
assert(!(await call('state')).user)
assert.equal((await call('login',creds)).me.name,'Club')
cookie='sid=abcd'
assert(!(await call('state')).user)
assert((await call('reset')).error)
console.log('SQLite and request handler passed')
})()

