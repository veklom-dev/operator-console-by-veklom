import {specialists} from './triad.mjs'
import {z} from 'zod'
const text=z.string().trim().min(1).max(8192)
export const schemas={
 stop:z.strictObject({confirm:z.literal('stop')}),
 resume:z.strictObject({confirm:z.literal('resume')}),
 route:z.strictObject({text,task:z.enum(Object.keys(specialists)),mode:z.enum(["solo","parallel","review","discover"]).optional()}),
 policy:z.strictObject({text}),
 code:z.strictObject({text}),
 chat:z.strictObject({text,model:z.string().min(1).max(160)}),
 optical:z.strictObject({})
}
export const spec=Object.fromEntries(Object.entries(schemas).map(([name,schema])=>[name,{
 path:'/api/v1/skills/'+name,method:'POST',inputSchema:z.toJSONSchema(schema)
}]))
