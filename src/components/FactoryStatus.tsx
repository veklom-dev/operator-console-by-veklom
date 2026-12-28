import {useEffect,useState} from 'react'
import {fetchRealHealth,type RealHealthSnapshot} from '../lib/realTelemetry'

export function FactoryStatus(){
  const [snapshot,set] = useState<RealHealthSnapshot|null|undefined>()
  useEffect(()=>{
    let active=true, timer:number
    async function refresh(){
      const next=await fetchRealHealth()
      if(active){set(next); timer=window.setTimeout(refresh,5000)}
    }
    refresh()
    return ()=>{active=false;window.clearTimeout(timer)}
  },[])
  const f=snapshot?.terrarium?.status, b=snapshot?.sentinel
  return <section className="handheld-panel mt-4 p-4 text-sm" aria-label="Factory observations">
    <div className="flex flex-wrap justify-between gap-2">
      <strong>Factory watch · read only</strong>
      <a className="underline" href="http://127.0.0.1:5173/" target="_blank" rel="noreferrer">Open Terrarium ↗</a>
    </div>
    {!snapshot ? <p>{snapshot===undefined?'Connecting…':'Console API unavailable'}</p> : <>
      <p className="my-2">{f ? [f.stopped?'Kill switch active':'Kill switch inactive','Heartbeat '+new Date(f.updated).toLocaleString(),f.pending+' pending review',f.promoted+' promoted',f.quarantine+' quarantined',f.queue+' queued'].join(' · ') : snapshot.terrarium?.error || 'Factory unavailable'}</p>
      <p>Sentinel · {b?.error ?? (b?.capacity ? b.remaining+' / '+b.capacity+' tokens remaining':'Meter unavailable')}</p>
      <p>Console ledger · {snapshot.ledger.chainValid?'Chain intact':'Verification failed'} · {new Date(snapshot.timestamp).toLocaleTimeString()}</p>
    </>}
  </section>
}

