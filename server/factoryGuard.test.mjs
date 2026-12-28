import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {assertFactory,watchDispatch,factoryClear} from './factoryGuard.mjs'
import {Locked} from './triad.mjs'

test('heartbeat rejects missing flags, future and old samples',()=>{
 const now=Date.now()
 const beat={updatedAtIso:new Date(now).toISOString(),killSwitchActive:false}
 assert.equal(factoryClear(beat,now),true)
 assert.equal(factoryClear(beat,now-1),false)
 assert.equal(factoryClear(beat,now+600001),false)
 assert.equal(factoryClear({...beat,killSwitchActive:true},now),false)
 assert.equal(factoryClear({},now),false)
})
test('isolated filesystem interlock cancels active work and latches stop',async()=>{
 const root=mkdtempSync(join(tmpdir(),'factory-stop-'))
 const beat=join(root,'heartbeat.json')
 const input={updatedAtIso:new Date().toISOString(),killSwitchActive:false,factoryRoot:root}
 assert.throws(()=>assertFactory(root),Locked)
 writeFileSync(beat,JSON.stringify({...input,factoryRoot:tmpdir()}))
 assert.throws(()=>assertFactory(root),Locked)
 writeFileSync(beat,JSON.stringify(input))
 assertFactory(root)
 const active=new AbortController()
 const close=watchDispatch(root,active)
 try{
  assert.equal(active.signal.aborted,false)
  const event=once(active.signal,'abort',{signal:AbortSignal.timeout(5000)})
  const keepAlive=setTimeout(()=>{},5500)
  try{
   const start=performance.now()
   writeFileSync(join(root,'KILL_SWITCH'),'stop')
   await event
   console.log('Filesystem stop observation ms',performance.now()-start)
   assert.ok(active.signal.reason instanceof Locked)
   assert.throws(()=>assertFactory(root),Locked)
  }finally{clearTimeout(keepAlive)}
 }finally{close()}
})
