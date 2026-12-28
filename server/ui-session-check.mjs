import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync,readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

if(process.argv[2]==='isolated'){
 const {server}=await import('./index.mjs')
 if(!server.listening)await once(server,'listening')
 process.send(server.address().port)
 process.on('disconnect',()=>process.exit(0))
}else{
 const {chromium}=await import('playwright-core')
 const dir=mkdtempSync(join(tmpdir(),'veklom-ui-'))
 const token=randomUUID()
 let child
 async function boot(){
  child=fork(new URL(import.meta.url),['isolated'],{env:{...process.env,VEKLOM_DATA_DIR:dir,VEKLOM_API_PORT:'0',VEKLOM_OPERATOR_TOKEN:token},windowsHide:true})
  const [port]=await once(child,'message',{signal:AbortSignal.timeout(20000)})
  assert.ok(Number.isInteger(port)&&port!==4000)
  return 'http://127.0.0.1:'+port
 }
 async function close(){
  if(child?.connected){
   const exit=once(child,'exit')
   child.disconnect()
   await exit
  }
 }
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(45000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  const input='Local contract verification '+randomUUID()
  const action=async(label,name)=>{
   const reply=page.waitForResponse(r=>r.url()===base+'/api/v1/skills/'+name)
   await page.getByRole('button',{name:label,exact:true}).click()
   const res=await reply
   if(!res.ok())console.error((await res.json()).message);assert.equal(res.status(),200)
   return res
  }
  let base=await boot()
  await page.goto(base)
  await page.getByRole('button',{name:'Control plane'}).click()
  await page.getByLabel('Operator token').fill(token)
  await page.locator('aside select').selectOption('policy')
  await page.locator('textarea').fill(input)
  const call=await action('Run skill','policy')
  assert.equal((await call.json()).result.verdict,'ALLOW')
  const id=call.request().headers()['idempotency-key']
  await page.getByText(/"verdict": "ALLOW"/).waitFor()
  await action('Stop dispatch','stop')
  await page.getByRole('button',{name:'Resume dispatch'}).waitFor()
  assert.ok(await page.getByRole('button',{name:'Run skill'}).isDisabled())
  await page.goto('about:blank')
  await close()
  base=await boot()
  await page.goto(base)
  await page.getByRole('button',{name:'Control plane'}).click()
  await page.getByRole('button',{name:'Resume dispatch'}).waitFor()
  assert.equal(await page.getByLabel('Operator token').inputValue(),'')
  const retry=async()=>fetch(base+'/api/v1/skills/policy',{method:'POST',headers:{Authorization:'Bearer '+token,'Idempotency-Key':id,'Content-Type':'application/json'},body:JSON.stringify({text:input})})
  assert.equal((await retry()).status,423)
  await page.getByLabel('Operator token').fill(token)
  await action('Resume dispatch','resume')
  assert.equal((await retry()).status,409)
  const ledger=await (await fetch(base+'/api/ledger/verify')).json()
  assert.ok(ledger.valid)
  const raw=readFileSync(join(dir,'veklom-ledger.jsonl'),'utf8')
  assert.ok(!raw.includes(token)&&!raw.includes(input))
  assert.deepEqual(errors,[])
  console.log('PASS Chrome authenticated policy check and receipt, local stop, API process restart, HTTP 423, resume, replay HTTP 409, ledger verification, no raw input or token in ledger')
 }finally{await browser.close();await close()}
}
