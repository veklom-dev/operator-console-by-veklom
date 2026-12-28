import test from 'node:test'
import assert from 'node:assert/strict'
import {observe} from './observe.mjs'
test('heartbeat totals, restricted key and no log forwarding',async()=>{
 const result=await observe('http://127.0.0.1:7070','test',async(url,opts)=>{
   const factory=url.endsWith('/api/state')
   assert.equal(opts.headers['X-API-Key'],factory?undefined:'test')
   assert.equal(opts.redirect,'error')
   return Response.json(factory?{logs:['private'],counts:{promoted:50},killSwitchActive:false,heartbeat:{updatedAtIso:new Date().toISOString(),counts:{promoted:632,pendingHitl:25,queue:0,quarantine:632}}}:{remaining_tokens:0,capacity_tokens:20})
 })
 assert.equal(result.terrarium.status.promoted,632)
 assert.equal(result.sentinel.remaining,0)
 assert.ok(!JSON.stringify(result).includes('private'))
})
test('missing key and malformed state',async()=>{
 const r=await observe('local','',async()=>Response.json({}))
 assert.equal(r.terrarium.reachable,false)
 assert.equal(r.sentinel.error,'Viewer key missing')
})
test('reject denied requests',async()=>{
 const r=await observe('local','test',async()=>new Response('',{status:403}))
 assert.equal(r.sentinel.error,'HTTP 403')
 assert.equal(r.terrarium.status,null)
})
