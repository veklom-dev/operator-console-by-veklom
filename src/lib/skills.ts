import type {z} from 'zod'
import {schemas} from '../../server/contract.mjs'
import {invoke} from '../../server/client.mjs'
export type Skill = keyof typeof schemas
export type SkillInput<K extends Skill> = z.input<typeof schemas[K]>
export function callSkill<K extends Skill>(name:K,input:SkillInput<K>,token:string){
 return invoke(name,input,token) as Promise<{result:unknown,receipt:{skill:K,ms:number,at:string,hash:string}}>
}

