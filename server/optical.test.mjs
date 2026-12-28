import {test} from 'node:test'
import assert from 'node:assert/strict'
import {opticalGate} from './optical.mjs'
import {schemas} from './contract.mjs'
test('Gate 3 mapping and boundaries, no instrument claims',()=>{
 const sample={detector_counts:{d0_pass:98,d1_block:0,df_discard:2},optical_metrics:{df_anomaly_detected:false,d_vio_zero:1,fringe_visibility:0.981,loss_per_cycle_epsilon:0.01},cryo_telemetry:{readout_modality:'all_optical_eo_transducer',isolation_db:62.5,t2_star_us:1.7}}
 const mapped=opticalGate(sample)
 assert.deepEqual(mapped.counterfactualProbe,{d0Pass:98,d1Block:0,dfDiscard:2,dfAnomalyDetected:false,dVioZero:1,fringeVisibility:0.981,lossPerCycleEpsilon:0.01})
 assert.equal(mapped.cryoReadout.t2StarUs,1.7)
 for(const change of [{d_vio_zero:1.001},{fringe_visibility:0.98},{fringe_visibility:NaN},{df_anomaly_detected:true},{df_anomaly_detected:undefined}]){
   assert.throws(()=>opticalGate({...sample,optical_metrics:{...sample.optical_metrics,...change}}))
 }
 assert.throws(()=>opticalGate({...sample,cryo_telemetry:{}}))
 assert.throws(()=>opticalGate({...sample,detector_counts:{...sample.detector_counts,df_discard:3}}))
})
test('strict skill contract',()=>{
 for(const schema of Object.values(schemas))assert.equal(schema.safeParse({unknown:true}).success,false)
})
import {readDecision,validateFrame} from './optical.mjs'
test('Gate 3 binds instrument time, target, cycles and the full photon population',()=>{
 const s={target_qpu_id:'q',interrogation_mode:'counterfactual_zeno_binary',provenance:{spdc_source_id:'source',observed_at:new Date(1000).toISOString()},detector_counts:{d0_pass:98,d1_block:1,df_discard:1,total_heralded_photons:100},optical_metrics:{outer_cycles_m:4,inner_cycles_n:20,df_anomaly_detected:false,d_vio_zero:1,fringe_visibility:0.99,loss_per_cycle_epsilon:0.01},cryo_telemetry:{readout_modality:'all_optical_eo_transducer',isolation_db:62.5,t2_star_us:1.7}}
 validateFrame(s,'q',1050)
 for(const time of [999,1051])assert.throws(()=>validateFrame(s,'q',time))
 for(const patch of [{target_qpu_id:'other'},{provenance:null},{post_selected:true},{optical_metrics:{...s.optical_metrics,outer_cycles_m:3}},{detector_counts:{...s.detector_counts,total_heralded_photons:101}}])assert.throws(()=>validateFrame({...s,...patch},'q',1000))
})
test('binding action must match the envelope',()=>{
 const frame=action=>({decision:action,decisionEnvelope:{action,selectedZone:'q'},decisionFrameId:'id',policyTrace:{governanceSource:'SEKED_INTERNAL_V1'}})
 for(const action of ['run_now','delay','deny','reroute','throttle'])assert.equal(readDecision(frame(action),'q').verdict,action)
 for(const d of [frame('allow'),{...frame('deny'),decision:'run_now'},frame('run_now')])assert.throws(()=>readDecision(d,'other'))
})
