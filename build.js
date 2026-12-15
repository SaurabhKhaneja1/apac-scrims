// Produce a self-contained single-browser version for offline use.
const fs=require('fs')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8')
let src=read('server.js')
const board=read('board.js').split('module.exports =')[0]
let logic=board+src.slice(src.indexOf('const fresh'),src.indexOf('const get=id'))+src.slice(src.indexOf('if(!get(1))'),src.indexOf('function grantOwner'))
logic=logic.replace('const offline=false','const offline=true').replace(/function hash.*\n/,'').replace('function api(','async function localApi(').replaceAll('hash(pass,','await hash(pass,')
let browser=`
const token=()=>crypto.randomUUID().replaceAll('-','')
const get=id=>JSON.parse(localStorage.getItem('apac.v1.'+id)||'null')
const save=(id,d)=>localStorage.setItem('apac.v1.'+id,JSON.stringify(d))
async function hash(p,s){
 const enc=new TextEncoder()
 const key=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(s),iterations:600000,hash:'SHA-256'},key,256)
 return Array.from(new Uint8Array(bits)).join('.')
}
`+logic+`
let cookie=''
async function localRequest(action,data){
 const result=await localApi({headers:{cookie}},{setHeader:(k,v)=>cookie=v},{action,...data})
 return JSON.parse(JSON.stringify(result))
}
`
const app=require('./page').client().replace(/async function transport[\s\S]*?\n}/,'const transport=localRequest')
if(!app.includes('const transport=localRequest'))throw Error('Offline adapter missing')
fs.writeFileSync('APAC-Scrims.html',require('./page')().replace('<script src="/app.js"></script>',()=>'<script>\n'+browser+'\n'+app+'\n</script>'))
