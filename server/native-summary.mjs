import {readFileSync} from 'node:fs'
import {z} from 'zod'

const result=z.strictObject({
 id:z.string().regex(/^vbrick-int16-control-kernel-\d+$/),
 sha256:z.string().regex(/^[a-f0-9]{64}$/).nullable(),
 outcome:z.enum(['MATCHED','OS_POLICY_BLOCKED','UNVERIFIED']),
 codeIntegrity3077:z.number().int().positive().nullable()
})
const report=z.object({
 at:z.iso.datetime(),
 results:z.array(result).min(1).max(24)
})
export function nativeSummary(){
 try{
  const json=name=>JSON.parse(readFileSync(new URL('../docs/'+name,import.meta.url),'utf8').replace(/^\uFEFF/,''))
  const parsed=report.parse(json('native-integrity.json'))
  const data=json('native-replay.json')
  if(parsed.at!==data.at||data.results.length!==parsed.results.length)return null
  const ids=new Set()
  let blocked=0,matched=0
  for(const item of parsed.results){
   if(ids.has(item.id))return null
   ids.add(item.id)
   const r=data.results.find(row=>row.id===item.id)
   if(!r||item.sha256!==(r.binarySha256??null))return null
   if(item.outcome==='OS_POLICY_BLOCKED'){
     if(!item.codeIntegrity3077||r.error!=='UNKNOWN'||!item.sha256)return null
     blocked++
   }else if(item.outcome==='MATCHED'){
     if(!r.passed||r.runs.length!==2||r.runs[0].seed===r.runs[1].seed||!item.sha256)return null
     matched++
   }
  }
  return {at:parsed.at,checked:ids.size,blocked,matched,unverified:ids.size-blocked-matched}
 }catch{return null}
}
