import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'

export function verify(obj){
  const {cartridgeHash,...body}=obj
  if(!body.autoPromoted && body.hitlDecision==='APPROVE_RCU_PROMOTE'){
    body.status='PENDING_HITL'
    delete body.hitlDecision
    delete body.hitlSignedOffAtIso
  }
  const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex')
  return cartridgeHash==='sha256:'+hash.slice(0,16) && obj.status==='PROMOTED' &&
    obj.vcsScore>=0.95 && obj.contractCard?.readyForHumanSignOff===true &&
    obj.contractCard?.allAutomatedGuardsPassed===true
}
function replay(root){
 const dir=join(root,'promoted')
 const names=readdirSync(dir).filter(n=>n.endsWith('.vbrick.json')).sort()
 if(!names.length || names.length>16384) throw Error('Outside four-frame capacity')
 const rows=names.map(n=>JSON.parse(readFileSync(join(dir,n),'utf8')))
 const frames=Array.from({length:Math.ceil(rows.length/4096)},()=>Buffer.alloc(65536))
 const families={}, gates={}
 let changed=0,failed=0
 const start=performance.now()
 for(const seed of [1343001,1426001]){
   const order=rows.map((_,i)=>i)
   let state=seed
   for(let i=rows.length-1;i>0;i--){
     state=(Math.imul(state,1664525)+1013904223)>>>0
     const j=state%(i+1)
     ;[order[i],order[j]]=[order[j],order[i]]
   }
   for(const i of order){
     const r=rows[i], ok=verify(r), slab=frames[i>>>12], off=(i%4096)*16
     if(seed===1343001){
       slab.writeUInt32LE(i*16,off)
       slab.writeUInt32LE(+ok,off+4)
       slab.writeDoubleLE(r.vcsScore,off+8)
       if(!ok){failed++;continue}
       families[r.family]=(families[r.family]||0)+1
       if(['POLICY_ROUTING_GATE','AST_SCHEMA_VERIFIER'].includes(r.family) && names[i]===r.modelId+'.vbrick.json' && (!gates[r.family] || r.createdAtIso>gates[r.family].date))
          gates[r.family]={id:r.modelId,hash:r.cartridgeHash,date:r.createdAtIso,digest:createHash('sha256').update(JSON.stringify(r)).digest('hex')}
     }else if(slab.readUInt32LE(off)!==i*16 || slab.readUInt32LE(off+4)!==+ok || slab.readDoubleLE(off+8)!==r.vcsScore) changed++
   }
 }
 return {checked:rows.length,failed,changed,families,gates,frames:frames.length,ms:performance.now()-start,at:new Date().toISOString()}
}
if(!isMainThread) parentPort.on('message',({root,sent})=>{
 const handoffUs=Number(process.hrtime.bigint()-sent)/1000
 try{parentPort.postMessage({...replay(root),handoffUs})}catch(e){parentPort.postMessage({error:e.code||'Replay unavailable'})}
})
export function monitor(root){
 const worker=new Worker(new URL(import.meta.url),{execArgv:[]})
 let pending
 worker.on('error',()=>{worker.dead=true})
 return ()=>{
   if(pending)return pending
   if(worker.dead)return Promise.resolve({error:'Worker offline'})
   pending=new Promise(resolve=>{
     const done=value=>{clearTimeout(timer);worker.off('message',done);resolve(value)}
     const timer=setTimeout(()=>{worker.dead=true;worker.terminate();done({error:'Replay timeout'})},10000)
     worker.once('message',done)
     worker.postMessage({root,sent:process.hrtime.bigint()})
   }).finally(()=>pending=null)
   return pending
 }
}
