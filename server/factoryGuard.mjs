import {watch, lstatSync,readFileSync,realpathSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {Locked} from './triad.mjs'

export function factoryClear(h, now=Date.now()){
 const age=now-Date.parse(h?.updatedAtIso)
 return h?.killSwitchActive===false&&age>=0&&age<=600000
}

export function assertFactory(root){
 try{
  if(lstatSync(join(root,'KILL_SWITCH'),{throwIfNoEntry:false}))throw new Locked('Factory stop active')
  const h=JSON.parse(readFileSync(join(root,'heartbeat.json'),'utf8'))
  if(!factoryClear(h)||realpathSync(root)!==realpathSync(resolve(h.factoryRoot)))throw new Locked('Factory heartbeat invalid, stale or mismatched')
 }catch(err){
  if(err instanceof Locked)throw err
  throw new Locked('Factory heartbeat unavailable')
 }
}

export function watchDispatch(root,controller){
 const fail=()=>controller.abort(new Locked('Factory stopped or unavailable'))
 const check=()=>{try{assertFactory(root)}catch{fail()}}
 let watcher
 try{
  watcher=watch(root,{persistent:false},(_,file)=>{
   if(file?.toUpperCase()==='KILL_SWITCH')fail()
   else if(!file||file.toLowerCase()==='heartbeat.json')check()
  })
  watcher.on('error',fail)
 }catch{fail()}
 check()
 const timer=setInterval(check,250)
 timer.unref()
 return ()=>{clearInterval(timer);watcher?.close()}
}
