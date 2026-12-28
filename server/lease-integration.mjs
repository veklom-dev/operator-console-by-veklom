import {spawn} from 'node:child_process'
import {createServer, connect} from 'node:net'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,cpSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {withLease,Locked} from './triad.mjs'
const cwd=mkdtempSync(join(tmpdir(),'veklom-lock-test-'))
cpSync('../triaidnewzip/redis-lock-module/scripts',join(cwd,'redis-lock-module/scripts'),{recursive:true})
process.chdir(cwd)
const free=createServer().listen(0,'127.0.0.1')
await once(free,'listening')
const port=free.address().port
await new Promise(done=>free.close(done))
const secret=()=>randomBytes(32).toString('hex')
const password=secret()
const redis=spawn('redis-server',['-'],{cwd,windowsHide:true,stdio:['pipe','ignore','ignore']})
redis.stdin.end(['bind 127.0.0.1','port '+port,'save ""','appendonly no','requirepass '+password].join('\n')+'\n')
process.once('exit',()=>redis.kill())
try{
 await new Promise((resolve,reject)=>{
   const tick=()=>{
     const c=connect(port,'127.0.0.1',()=>{c.end();resolve()})
     c.once('error',()=>redis.exitCode!==null?reject(Error('Redis failed')):setTimeout(tick,100))
   }
   setTimeout(()=>reject(Error('Redis startup timeout')),7000).unref()
   tick()
 })
 const passcode='Run!9'+secret()
 Object.assign(process.env,{NODE_ENV:'test',TRIAD_DB_FILENAME:'isolated.db',TRIAD_KMS_PROVIDER:'env-kms',TRIAD_SESSION_HMAC_KEY:secret(),TRIAD_LICENSE_VERIFY_KEY:secret(),REDIS_URL:'redis://:'+password+'@127.0.0.1:'+port,TRIAD_ADMIN_PASSCODE:passcode})
 const {createTriadApp}=await import('../../triaidnewzip/server.ts')
 const {EnvKeyProvider}=await import('../../triaidnewzip/server/kms.ts')
 const kms=new EnvKeyProvider(process.env)
 await kms.init()
 const ctx=createTriadApp({kms})
 const server=ctx.app.listen(0,'127.0.0.1')
 await once(server,'listening')
 const p=server.address().port
 const auth=await fetch('http://127.0.0.1:'+p+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({operatorId:'test-operator',passcode})})
 assert.equal(auth.status,200)
 const {token}=await auth.json()
 const run=fn=>withLease(fn,AbortSignal.timeout(20000),p,token)
 await run(async()=>{
   await assert.rejects(run(async()=>assert.fail('duplicate dispatch')),Locked)
   await new Promise(resolve=>setTimeout(resolve,4200))
 })
 await run(async()=>{})
 console.log('Triad + Redis verified authenticated acquisition, contention, renewal, release and reacquisition')
 process.env.TRIAD_TOKEN=token
 process.env.VEKLOM_TEST_TRIAD_PORT=String(p)
 await import('./integration.mjs')
}catch(e){console.error(e.message,e.stack?.split('\n').slice(1,3));process.exit(1)}

