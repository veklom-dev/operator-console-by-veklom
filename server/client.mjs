import {schemas,spec} from './contract.mjs'
export function localBase(){
 const port=typeof process==='undefined'?'4000':(process.env.VEKLOM_API_PORT||'4000')
 if(!/^[1-9][0-9]{0,4}$/.test(port)||Number(port)>65535)throw Error('Invalid loopback port')
 return 'http://127.0.0.1:'+port
}
export async function invoke(name,input,key,id=crypto.randomUUID()){
 if(!Object.hasOwn(schemas,name))throw Error('Unknown skill')
 if(!key)throw Object.assign(Error('Operator token required'),{status:401})
 const response=await fetch(localBase()+spec[name].path,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(name==='route' && ['parallel','discover','review'].includes(input?.mode)?255000:135000),
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':id},
   body:JSON.stringify(schemas[name].parse(input))
 })
 const data=await response.json()
 if(!response.ok)throw Object.assign(Error(data.message||data.error),{status:response.status,code:data.code,requestId:data.requestId})
 return data
}
