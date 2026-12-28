import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,readdirSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {verify} from './replay.mjs'
import assert from 'node:assert/strict'
// This host requires a trusted publisher. Do not compile or launch unsigned test executables.
if(process.platform==='win32'||!process.argv.includes('--run-native')){
 console.error('Native execution disabled. Read docs/native-integrity.json for the previous run. Windows requires an approved signed build process.')
 process.exit(2)
}
const dir=process.env.VEKLOM_FACTORY_ROOT||join(import.meta.dirname,'../../veklom-factory')
const hash=b=>createHash('sha256').update(b).digest('hex')
const base=readFileSync(new URL('./reference-int16.c',import.meta.url),'utf8')
assert.equal(hash(base),'ae87b3fec8cf0326813dc79ab1b39692fa0cb9fc269775c9455f2aa5f7693252')
function reference(seed,decay,cap,dead){
 let x=seed>>>0,error=0,velocity=120,blocks=0,max=0
 for(let i=0;i<200000;i++){
  x^=x<<13;x^=x>>>17;x^=x<<5;x>>>=0
  if(x%256===0){blocks++;velocity=0;continue}
  if(x%100<30){
   velocity=Math.floor(velocity*decay/256)
   error+=Math.floor(velocity/8)+x%2
   if(error>cap){error=cap;velocity=0}
  }else{velocity=x%160-80;error=Math.floor(error/4)}
  if(Math.abs(error)<=dead)error=0
  max=Math.max(max,Math.abs(error))
 }
 return {peakErrMm:max/100,bitmaskBlocks:blocks}
}
const candidates=readdirSync(join(dir,'promoted')).filter(s=>/^vbrick-int16-control-kernel-\d+\.vbrick\.json$/.test(s)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true})).slice(0,24)
const results=[]
const opts={windowsHide:true,timeout:30000,encoding:'utf8'}
const compiler=execFileSync('gcc',['--version'],opts).split('\n')[0]
for(const file of candidates){
 const id=file.split('.')[0]
 const row={id,runs:[]}
 results.push(row)
 let work,exe
 try{
  const obj=JSON.parse(readFileSync(join(dir,'promoted',file),'utf8'))
  assert.ok(obj.modelId===id&&obj.family==='INT16_CONTROL_KERNEL'&&verify(obj))
  const raw=readFileSync(join(dir,'builds',id+'.c'),'utf8')
  const seed=Number(raw.match(/: (\d+)U;/)?.[1])
  assert.ok(Number.isInteger(seed)&&seed>0&&seed<=0xffffffff)
  const decay=192+seed%29,cap=96+(seed>>>4)%28,dead=(seed>>>8)%3
  const reviewed=base.replace('10323146U',seed+'U').replace('* 208)','* '+decay+')').replaceAll('116',String(cap)).replace('>= -1 && err_q <= 1','>= -'+dead+' && err_q <= '+dead).replace('208, 1.16);',decay+', '+(cap/100).toFixed(2)+');')
  if(raw!==reviewed)throw Error('Unrecognized source template')
  row.sourceSha256=hash(raw)
  work=mkdtempSync(join(tmpdir(),'veklom-kernel-'))
  exe=join(work,process.platform==='win32'?'kernel.exe':'kernel')
  execFileSync('gcc',['-O3','-march=native','-x','c','-','-o',exe],{...opts,input:reviewed})
  row.binarySha256=hash(readFileSync(exe))
  for(const value of [seed,(seed^0x5a5a5a5a)>>>0]){
   const expected=reference(value,decay,cap,dead)
   const data=JSON.parse(execFileSync(exe,[String(value),'30','200000'],opts))
   assert.equal(data.ticks,200000)
   assert.equal(data.dropPct,30)
   assert.equal(data.decayQ,decay)
   assert.equal(data.clampMm,cap/100)
   assert.equal(data.peakErrMm,expected.peakErrMm)
   assert.equal(data.bitmaskBlocks,expected.bitmaskBlocks)
   if(value===seed){
    assert.equal(expected.peakErrMm,obj.verifiedMetrics.peakErrMm)
    assert.equal(expected.bitmaskBlocks,obj.verifiedMetrics.bitmaskBlocks)
   }
   row.runs.push({seed:value,...expected,meanTickUs:data.meanTickUs})
  }
  row.passed=true
 }catch(e){row.passed=false;row.error=e.code||e.message.slice(0,160)}
 finally{
   if(work){try{unlinkSync(exe)}catch{};try{rmdirSync(work)}catch{}}
 }
 console.log(id,row.passed?'PASS':row.error)
 if(!row.passed)break
}
const passed=results.filter(r=>r.passed).length
const summary={at:new Date().toISOString(),compiler,selected:results.length,passed,results}
writeFileSync(new URL('../docs/native-replay.json',import.meta.url),JSON.stringify(summary,null,2))
console.log('Verified',passed,'of',results.length)
if(passed!==24)process.exitCode=1
