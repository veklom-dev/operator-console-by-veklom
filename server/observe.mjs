import {factoryClear} from './factoryGuard.mjs'
export async function probe(url, headers = {}, read = fetch) {
  try {
    const response = await read(url, {headers, redirect:'error', signal:AbortSignal.timeout(1800)})
    if (!response.ok) return {error:'HTTP ' + response.status}
    return {data:await response.json()}
  } catch { return {error:'Unavailable'} }
}

export async function observe(factoryUrl, key, read = fetch) {
  const [factory, bucket] = await Promise.all([
    probe(factoryUrl + '/api/state', {}, read),
    key ? probe('http://127.0.0.1:8200/api/v1/backpressure/status', {'X-API-Key':key}, read)
        : {error:'Viewer key missing'}
  ])
  const f = factory.data, b = bucket.data
  const count = n => Number.isSafeInteger(n) && n >= 0
  const h=f?.heartbeat, totals=h?.counts
  const valid = Number.isFinite(Date.parse(h?.updatedAtIso)) && typeof f?.killSwitchActive === 'boolean' &&
    ['pendingHitl','promoted','quarantine','queue'].every(k=>count(totals?.[k]))
  const metered = Number.isFinite(b?.capacity_tokens) && b.capacity_tokens > 0 &&
    Number.isFinite(b.remaining_tokens) && b.remaining_tokens >= 0 && b.remaining_tokens <= b.capacity_tokens
  return {
    terrarium: valid ? {reachable:true,status:{
      updated:h.updatedAtIso,pending:totals.pendingHitl,promoted:totals.promoted,quarantine:totals.quarantine,
      queue:totals.queue,stopped:f.killSwitchActive||!factoryClear(h),gcc:h.gccAvailable===true,stale:!factoryClear(h)&&h.killSwitchActive!==true
    }} : {reachable:false,status:null,error:factory.error || 'Invalid state'},
    sentinel: metered ? {remaining:b.remaining_tokens,capacity:b.capacity_tokens}
      : {error:bucket.error || 'Invalid meter'}
  }
}

