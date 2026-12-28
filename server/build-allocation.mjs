import {stripTypeScriptTypes} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
const source=readFileSync(new URL('../src/factory/dual-brain/dualBrainSwitchboard.ts',import.meta.url),'utf8')
const start=source.indexOf('export function computeBrainAllocation(')
const end=source.indexOf('export function toggleBrainSkill(',start)
if(start<0||end<=start)throw Error('Allocation policy missing')
const code=stripTypeScriptTypes(source.slice(start,end),{mode:'transform'})
writeFileSync(new URL('./allocation.mjs',import.meta.url),'// Generated from dualBrainSwitchboard.ts by build-allocation.mjs\n'+code)
