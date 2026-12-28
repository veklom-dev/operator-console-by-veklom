import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import assert from 'node:assert/strict'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {callSkill} from '../src/lib/skills.ts'
const key=randomUUID()
Object.assign(process.env,{VEKLOM_OPERATOR_TOKEN:key,VEKLOM_DATA_DIR:mkdtempSync(join(tmpdir(),'operator-parity-')),VEKLOM_API_PORT:'0'})
const {server}=await import('./index.mjs')
if(!server.listening)await once(server,'listening')
const port=String(server.address().port)
process.env.VEKLOM_API_PORT=port
const env={VEKLOM_API_PORT:port,VEKLOM_OPERATOR_TOKEN:key}
const cli=(...args)=>promisify(execFile)(process.execPath,['server/cli.mjs','skills',...args,'--json'],{timeout:30000,windowsHide:true})
const client=new Client({name:'contract-check',version:'1.0.0'})
const base='http://127.0.0.1:'+port
const get=async path=>(await fetch(base+path)).json()
try{
 const api=await get('/api/spec')
 assert.deepEqual(JSON.parse((await cli('list')).stdout),api)
 const input={text:'Review the completion evidence'}
 assert.equal(JSON.parse((await cli('policy',JSON.stringify(input),'--dry-run')).stdout).dispatched,false)
 await assert.rejects(cli('policy','{','--yes'),e=>e.code===2)
 assert.equal((await get('/api/ledger')).entries.length,0)
 await client.connect(new StdioClientTransport({command:process.execPath,args:['server/mcp.mjs'],env,stderr:'inherit'}))
 const {tools}=await client.listTools()
 assert.deepEqual(tools.map(t=>t.name).sort(),['veklom_chat','veklom_code','veklom_policy','veklom_route'])
 for(const t of tools){
  const schema=api[t.name.slice(7)].inputSchema
  assert.equal(t.inputSchema.additionalProperties,false)
  assert.deepEqual(t.inputSchema.required,schema.required)
  assert.deepEqual(t.inputSchema.properties,schema.properties)
  assert.equal(t.annotations.readOnlyHint,false)
 }
 console.log('PASS CLI dry run and API/CLI/MCP schema parity for exposed tools')
 const mcp=async()=>client.callTool({name:'veklom_policy',arguments:input})
 const sdk=await callSkill('policy',input,key)
 const cmd=JSON.parse((await cli('policy',JSON.stringify(input),'--yes')).stdout)
 const reply=await mcp()
 assert.ok(!reply.isError)
 const rpc=JSON.parse(reply.content[0].text)
 const log=await get('/api/ledger')
 assert.equal(log.entries.length,6)
 assert.equal(new Set([sdk,cmd,rpc].map(r=>r.receipt.hash)).size,3)
 for(const r of [sdk,cmd,rpc]){
   assert.equal(r.result.verdict,'ALLOW')
   assert.equal(r.result.modelId,sdk.result.modelId)
   assert.ok(log.entries.some(e=>e.hash===r.receipt.hash&&e.kind==='SKILL_RESULT'))
 }
 console.log('PASS three audited calls with distinct receipts via TS, CLI, stdio MCP',sdk.result.modelId)
 await callSkill('stop',{confirm:'stop'},key)
 await assert.rejects(callSkill('policy',input,key),e=>e.status===423)
 await assert.rejects(cli('policy',JSON.stringify(input),'--yes'),e=>e.code===4)
 assert.equal((await mcp()).isError,true)
 await callSkill('resume',{confirm:'resume'},key)
 assert.equal((await get('/api/ledger/verify')).valid,true)
 console.log('PASS stop across SDK, CLI and MCP, resume and chain verification')
}catch(e){console.error(e);process.exitCode=1}
finally{await client.close();server.close();process.exit(process.exitCode||0)}
