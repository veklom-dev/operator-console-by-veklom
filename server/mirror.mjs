import {Worker,MessageChannel} from 'node:worker_threads'
import {createTelemetrySab} from './sabLayout.mjs'
export function mirror(){
 const {sab}=createTelemetrySab()
 const {port1,port2}=new MessageChannel()
 const spawn=(name,port)=>new Worker(new URL('./'+name+'.mjs',import.meta.url),{workerData:{sab,port},transferList:[port],execArgv:[]})
 const producer=spawn('ingestWorker',port1),consumer=spawn('renderConsumerWorker',port2)
 let failed=false
 for(const w of [producer,consumer])w.on('error',()=>{failed=true})
 return h=>new Promise(resolve=>{
   if(failed)return resolve({error:'Worker offline'})
   const done=value=>{clearTimeout(timer);consumer.off('message',done);resolve(value)}
   const timer=setTimeout(()=>{failed=true;done({error:'Mirror timeout'})},3000)
   consumer.once('message',done)
   const f=h.terrarium.status,a=h.audit
   producer.postMessage([h.host.usedMemPct,h.host.freeMemMb,h.host.cpuCount,h.host.uptimeSec,
    h.ledger.entryCount,h.verifyUs,h.probeLatencyUs,a.checked,a.failed,a.changed,a.handoffUs,a.ms,
    f?.promoted,f?.pending,f?.quarantine,f?.queue,h.sentinel.remaining,h.sentinel.capacity,h.sensors.tokensPerSec])
 })
}
