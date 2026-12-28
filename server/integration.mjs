import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import WebSocket from 'ws'
const key=randomUUID()
process.env.VEKLOM_OPERATOR_TOKEN=key
process.env.VEKLOM_DATA_DIR=mkdtempSync(join(tmpdir(),'operator-integration-'))
process.env.VEKLOM_API_PORT='0'
const {server}=await import('./index.mjs')
if(!server.listening)await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
let currentSession
async function call(name,body,expected,id=randomUUID(),token=key){
 const r=await fetch(base+'/api/v1/skills/'+name,{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+token,...(currentSession?{'X-Triad-Session':currentSession}:{}),'Idempotency-Key':id},body:JSON.stringify(body)})
 const value=await r.json()
 console.log(name,r.status,value.message||value.result?.verdict||value.result?.output)
 assert.equal(r.status,expected)
 return value
}
try{
 const socket=new WebSocket(base.replace('http','ws')+'/ws/receipts')
 const [msg]=await once(socket,'message')
 assert.equal(JSON.parse(msg).valid,true)
 socket.close()
 console.log('WS connected')
 const id=randomUUID()
 await call('policy',{text:'hello'},401,id,'')
 await call('policy',{text:'hello',extra:true},400)
 await call('policy',{text:'hello'},200,id)
 await call('policy',{text:'hello'},409,id)
 await call('code',{text:'const total = 1 + 2'},200)
 await call('stop',{confirm:'stop'},200)
 await call('policy',{text:'hello'},423)
 await call('resume',{confirm:'resume'},200)
 const old=process.env.TRIAD_TOKEN
 delete process.env.TRIAD_TOKEN
 await call('route',{task:'python',text:'Reply READY'},423)
 const pair=process.env.TEST_PAIR==='1'
 const connected=!!(process.env.CO2_ROUTER_URL&&process.env.CO2_ROUTER_TOKEN&&process.env.DATA_REGION)
 if(old&&!connected){
  if(process.env.NODE_ENV==='test'&&process.env.VEKLOM_TEST_TRIAD_PORT){
    const login=await fetch(base+'/api/triad/login',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify({operatorId:'test-operator',passcode:process.env.TRIAD_ADMIN_PASSCODE})})
    assert.equal(login.status,200)
    currentSession=(await login.json()).token
    assert.ok(currentSession)
    console.log('Console login issued a Triad session for isolated lease test')
  }else process.env.TRIAD_TOKEN=old
  const blocked=await call('route',{task:'compliance',mode:'parallel',text:'Check for missing readings'},423)
  assert.match(blocked.message,/fabric|Fabric|CO2/)
 }
 if(old&&connected){
  process.env.TRIAD_TOKEN=old
  const answer=await call('route',pair?{task:'reliability',mode:process.env.TEST_MODE||'discover',text:'Detect missed sensor readings in a timed stream'}:{task:'python',text:'Reply with the word READY only.'},200)
  if(pair)console.log(answer.result.status)
  if(pair)assert.deepEqual(answer.result.passes.map(p=>p.model),['veklom-advs:latest','veklom-sec:latest'])
  else assert.equal(answer.result.model,'llama3.2:latest')
 }
 const health=await (await fetch(base+'/api/health')).json()
 console.log(health.router.inference,health.audit.checked,health.audit.handoffUs,health.ledger)
 assert.ok(health.ledger.chainValid)
 assert.equal(health.ledger.boundReceipts,old&&connected?(pair?5:4):3)
 assert.equal(health.ledger.permitCount,health.ledger.boundReceipts)
 assert.match(health.ledger.permitRoot,/^[0-9a-f]{64}$/)
 assert.equal(health.mirror.channels[7],health.audit.checked)
 assert.equal(health.mirror.channels.length,19)
 assert.equal(health.mirror.memoryHistory.length,1)
 if(old&&connected)assert.ok(health.router.inference.tokensPerSec>0)
 console.log('Live RCPT-1410 frame',health.mirror.seq,'read us',health.mirror.readUs)
 process.exit(0)
}catch(e){console.error(e);process.exit(1)}
