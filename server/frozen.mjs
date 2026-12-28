import {readFileSync} from 'node:fs'
import {digest} from './seedling.mjs'
import {ShadowArena,seeds} from './youngling.mjs'

export function validateSuite(raw){
 const hash=digest(raw)
 if(hash!=='ef0071d0dd5a1d7d7527dce1897f73a896872fce4ab69f980aae01c56dbb0b19')throw Error('Frozen suite identity mismatch')
 const {tasks,suite_version}=JSON.parse(raw)
 const ids=new Set()
 let transfers=0
 for(const task of tasks){
  if(ids.has(task.task_id)||!task.expected_constraints.length)throw Error('Invalid frozen task')
  ids.add(task.task_id)
  for(const seed of seeds){
   const a=new ShadowArena(seed)
   try{
    const fields=[task.prompt,JSON.stringify(task.expected_constraints),task.adversarial_variant,task.known_failure_trap]
    const root=a.append(fields[0])
    const offsets=[root,...fields.slice(1).map(x=>a.append(x,root))]
    if(!offsets.every((at,i)=>Buffer.from(a.read(at)).equals(Buffer.from(fields[i]))))throw Error('Frozen frame mismatch')
    transfers++
   }finally{a.clear()}
  }
 }
 return Object.freeze({hash,version:suite_version,tasks:ids.size,transfers})
}
export const suite=validateSuite(readFileSync(new URL('./frozen-missions.json',import.meta.url)))
