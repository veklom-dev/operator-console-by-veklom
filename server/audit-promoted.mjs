import {readFileSync,readdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
const root=join(process.argv[2] || join(homedir(),'Downloads','veklom-factory'),'promoted')
const rows=[]
for(const name of readdirSync(root).filter(n=>n.endsWith('.vbrick.json'))){
 const obj=JSON.parse(readFileSync(join(root,name),'utf8'))
 const {cartridgeHash,...body}=obj
 if(!body.autoPromoted && body.hitlDecision==='APPROVE_RCU_PROMOTE'){
   body.status='PENDING_HITL'
   delete body.hitlDecision
   delete body.hitlSignedOffAtIso
 }
 const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex')
 rows.push({name,matching:cartridgeHash==='sha256:'+digest.slice(0,16),promoted:obj.status==='PROMOTED',score:obj.vcsScore,automatic:!!obj.autoPromoted,ready:obj.contractCard?.readyForHumanSignOff===true})
}
const failures=rows.filter(r=>!r.matching||!r.promoted||!(r.score>=0.95)||!r.ready)
console.log(JSON.stringify({checked:rows.length,automatic:rows.filter(r=>r.automatic).length,matching:rows.filter(r=>r.matching).length,failures:failures.length,rows},null,2))
if(!rows.length||failures.length)process.exitCode=1

