import {invoke} from './client.mjs'
import {spec,schemas} from './contract.mjs'
import {readOperatorToken} from './operator-token.mjs'
const [resource,action,...args]=process.argv.slice(2)
const machine=args.includes('--json')
const write=obj=>process.stdout.write(JSON.stringify(obj,null,machine?0:2)+'\n')
if(resource==='skills'&&action==='list'){
 if(machine)write(spec)
 else for(const [name,item] of Object.entries(spec))process.stdout.write(name.padEnd(12)+item.method+' '+item.path+'\n')
}else if(resource==='skills'&&Object.hasOwn(spec,action)){
 try{
  const input=schemas[action].parse(JSON.parse(args[0]||'{}'))
  if(args.includes('--dry-run'))write({operation:action,path:spec[action].path,fields:Object.keys(input),dispatched:false})
  else{
   if(!args.includes('--yes'))throw Object.assign(Error('Use --yes to confirm the audited call'),{status:400})
   write(await invoke(action,input,readOperatorToken()))
  }
 }catch(e){
  process.exitCode=e.status===401?3:[403,409,423].includes(e.status)?4:e.status===400||e.name==='ZodError'||e.name==='SyntaxError'?2:5
  const message=e.name==='SyntaxError'?'Malformed JSON':e.message
  process.stderr.write((machine?JSON.stringify({code:e.code||process.exitCode,message,requestId:e.requestId}):message)+'\n')
 }
}else{
 process.stdout.write('node server/cli.mjs skills list --json | skills policy \'{"text":"hello"}\' --dry-run | skills policy \'{"text":"hello"}\' --yes --json\n')
 if(resource!=='--help')process.exitCode=2
}
