import {parentPort,workerData} from 'node:worker_threads'
import {attachTelemetrySabViews,writeSpatialFrameAtomic,pushRingSampleSpsc,createEmptyFrameBuffer} from './sabLayout.mjs'
const v=attachTelemetrySabViews(workerData.sab)
const {floats}=createEmptyFrameBuffer()
let seq=0n
parentPort.on('message',values=>{
  floats.fill(0)
  values.forEach((n,i)=>floats[i]=Number.isFinite(n)?n:NaN)
  const ts=process.hrtime.bigint()
  pushRingSampleSpsc(v,floats.subarray(0,19),ts)
  writeSpatialFrameAtomic(v,floats,++seq,ts)
  workerData.port.postMessage(seq)
})
