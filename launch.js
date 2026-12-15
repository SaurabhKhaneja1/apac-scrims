const url='http://127.0.0.1:'+Number(process.env.SCRIM_PORT||3867)
async function ready(){
 try {
  const r=await fetch(url,{signal:AbortSignal.timeout(2000)})
  if(!r.ok || !(await r.text()).includes('<title>APAC Scrims'))return false
  const a=await fetch(url+'/api',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:'{"action":"state"}',signal:AbortSignal.timeout(2500)})
  return a.ok && Array.isArray((await a.json()).posts)
 }catch{return false}
}
async function launch(){
 if(!await ready()){
  require('./server.js')
  if(!await ready())throw Error('APAC Scrims did not respond. Close any older server window and retry.')
 }
 console.log('Verified APAC Scrims at '+url)
 if(!process.argv.includes('--no-browser'))require('node:child_process').execFile('explorer.exe',[url])
}
launch().catch(e=>{console.error(e.message);process.exit(1)})
