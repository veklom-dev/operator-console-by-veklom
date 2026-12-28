import {parentPort,workerData} from 'node:worker_threads'
import {attachTelemetrySabViews,readSpatialFrameAtomic,createEmptyFrameBuffer,peekLatestRingWindowSpsc} from './sabLayout.mjs'
import {downsampleLttb} from './lttb.mjs'
const v=attachTelemetrySabViews(workerData.sab),frame=createEmptyFrameBuffer()
const ts=new BigInt64Array(60000),samples=new Float64Array(60000)
const outT=new BigInt64Array(96),out=new Float64Array(96)
workerData.port.on('message',seq=>{
 const read=readSpatialFrameAtomic(v,frame)
 if(!read.ok||read.empty||frame.frameSeq!==seq)return parentPort.postMessage({error:'Frame rejected'})
 const n=peekLatestRingWindowSpsc(v,0,60000,ts,samples)
 const used=downsampleLttb(ts,samples,n,96,outT,out)
 parentPort.postMessage({seq:Number(seq),readUs:read.readUs,retries:read.retries,
  transferUs:Number(process.hrtime.bigint()-frame.timestampNs)/1000,
  channels:Array.from(frame.floats.subarray(0,19)),memoryHistory:Array.from(out.slice(0,used))})
})
