import { randomBytes, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export function opticalGate(sample) {
  const counts = sample?.detector_counts;
  const optical = sample?.optical_metrics;
  const cryo = sample?.cryo_telemetry;
  const counters = [counts?.d0_pass, counts?.d1_block, counts?.df_discard];
  if (
    !counters.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    counts.d0_pass === 0
  )
    throw Error("Missing detector observations");
  const total = counters.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(total) ||
    counts.df_discard / total > 0.02 ||
    optical?.df_anomaly_detected !== false ||
    !Number.isFinite(optical.d_vio_zero) ||
    optical.d_vio_zero < 0 ||
    optical.d_vio_zero > 1 ||
    !Number.isFinite(optical.fringe_visibility) ||
    optical.fringe_visibility <= 0.98 ||
    optical.fringe_visibility > 1 ||
    !Number.isFinite(optical.loss_per_cycle_epsilon) ||
    optical.loss_per_cycle_epsilon < 0 ||
    optical.loss_per_cycle_epsilon > 1
  )
    throw Error("Optical gate denied");
  if (
    typeof cryo?.readout_modality !== "string" ||
    !cryo.readout_modality.trim() ||
    ![cryo.isolation_db, cryo.t2_star_us].every(
      (n) => Number.isFinite(n) && n > 0,
    )
  )
    throw Error("Invalid cryogenic reading");
  return {
    counterfactualProbe: {
      d0Pass: counts.d0_pass,
      d1Block: counts.d1_block,
      dfDiscard: counts.df_discard,
      dfAnomalyDetected: optical.df_anomaly_detected,
      fringeVisibility: optical.fringe_visibility,
      dVioZero: optical.d_vio_zero,
      lossPerCycleEpsilon: optical.loss_per_cycle_epsilon,
    },
    cryoReadout: {
      modality: cryo.readout_modality,
      isolationDb: cryo.isolation_db,
      t2StarUs: cryo.t2_star_us,
    },
  };
}

export function validateFrame(sample,target,now=Date.now()){
  const p=sample?.provenance, counts=sample?.detector_counts, o=sample?.optical_metrics
  const time=Date.parse(p?.observed_at)
  if(!Number.isFinite(time)||time>now||now-time>50||
     typeof p?.spdc_source_id!=="string"||!p.spdc_source_id.trim()||
     p.post_selected===true||sample.post_selected===true||
     sample.target_qpu_id!==target||!target||sample.interrogation_mode!=="counterfactual_zeno_binary"||
     o?.outer_cycles_m!==4||o?.inner_cycles_n!==20||
     !counts||counts.total_heralded_photons!==counts.d0_pass+counts.d1_block+counts.df_discard)
      throw Error("Missing, stale or inconsistent probe provenance")
  return opticalGate(sample)
}

export function readDecision(d,target){
  if(!["run_now","delay","throttle","reroute","deny"].includes(d?.decision)||
     d.decisionEnvelope?.action!==d.decision||typeof d.decisionFrameId!=="string"||
     !d.decisionFrameId.trim()||!d.policyTrace?.governanceSource||
     (d.decision==="run_now"&&d.decisionEnvelope.selectedZone!==target))
    throw Error("Inconsistent authorization frame")
  return {decisionFrameId:d.decisionFrameId,verdict:d.decision}
}

function endpoint(value) {
  const u = new URL(value);
  if (
    u.username ||
    u.password ||
    !(
      u.protocol === "https:" ||
      (u.protocol === "http:" && u.hostname === "127.0.0.1")
    )
  )
    throw Error("Invalid endpoint");
  return u;
}

export async function opticalDecision(authorize, signal) {
  const {
    CF_MCP_GATEWAY_URL,
    CF_MCP_TOKEN,
    CO2_ROUTER_URL,
    CO2_ROUTER_TOKEN,
    TARGET_QPU_ID,
    OPTICAL_LINK_ID,
    DATA_REGION,
    WATER_PROFILE,
  } = process.env;
  if (
    ![
      CF_MCP_GATEWAY_URL,
      CO2_ROUTER_URL,
      CO2_ROUTER_TOKEN,
      TARGET_QPU_ID,
      OPTICAL_LINK_ID,
      DATA_REGION,
      WATER_PROFILE,
    ].every(Boolean)
  )
    throw Error("Missing instrument or router settings");
  const client = new Client({ name: "veklom-optical", version: "1.0.0" });
  const idempotencyKey = randomUUID();
  const traceparent =
    "00-" +
    randomBytes(16).toString("hex") +
    "-" +
    randomBytes(8).toString("hex") +
    "-01";
  const headers = { traceparent };
  if (CF_MCP_TOKEN) headers.Authorization = "Bearer " + CF_MCP_TOKEN;
  const url = new URL("/api/v1/ci/authorize", endpoint(CO2_ROUTER_URL));
  try {
    await client.connect(
      new StreamableHTTPClientTransport(endpoint(CF_MCP_GATEWAY_URL), {
        requestInit: { headers, redirect: "error" },
      }),
      { timeout: 5000 },
    );
    const start = performance.now();
    const reply = await client.callTool(
      {
        name: "probe_qpu_coherence",
        arguments: {
          target_qpu_id: TARGET_QPU_ID,
          optical_link_id: OPTICAL_LINK_ID,
          outer_cycles_m: 4,
          inner_cycles_n: 20,
          max_discard_rate_df: 0.02,
          min_fringe_visibility: 0.98,
        },
      },
      undefined,
      { timeout: 5000 },
    );
    if (reply.isError) throw Error("Probe failed");
    const sample =
      reply.structuredContent ??
      (reply.detector_counts ? reply : JSON.parse(reply.content[0].text));
    const telemetryContext = validateFrame(sample,TARGET_QPU_ID);
    const payload = {
      requestId: randomUUID(),
      idempotencyKey,
      timeoutMs: 95,
      telemetryContext,
      preferredRegions:[DATA_REGION],
      caller: {
        source: "veklom-operator-console",
        dataRegion: DATA_REGION,
        traceparent,
      },
      runtimeTarget: {
        type: "hybrid_qpu_dag",
        primaryZone: TARGET_QPU_ID,
        dagNodes: [
          { id: "A_Workspace_Trigger", durationMin: 1, dependsOn: [] },
          {
            id: "B_CF_MCP_Probe",
            durationMin: 1,
            dependsOn: ["A_Workspace_Trigger"],
          },
          {
            id: "C_QPU_Execute",
            durationMin: 5,
            dependsOn: ["B_CF_MCP_Probe"],
          },
          {
            id: "D_Classical_Batch",
            durationMin: 2,
            dependsOn: ["A_Workspace_Trigger"],
          },
          {
            id: "E_Trace_Seal",
            durationMin: 1,
            dependsOn: ["C_QPU_Execute", "D_Classical_Batch"],
          },
        ],
      },
      transport: { protocol: "mcp_streamable_http" },
      criticality: "standard",
      allowDelay: true,
      maxDelayMinutes: 4,
      waterPolicyProfile: WATER_PROFILE,
      signalPolicy: "lowest_defensible",
    };
    if (performance.now() - start > 50)
      throw Error("Probe round trip exceeded freshness budget");
    authorize(url.href, JSON.stringify(payload));
    if (performance.now() - start > 50)
      throw Error("Authorization exceeded freshness budget");
    validateFrame(sample,TARGET_QPU_ID)
    const r = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        traceparent,
        Authorization: "Bearer " + CO2_ROUTER_TOKEN,
      },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw Error("Authorization failed");
    const d = await r.json();
    return {
      trace: traceparent,
      ...readDecision(d,TARGET_QPU_ID),
      observedAt:sample.provenance.observed_at,
      source:sample.provenance.spdc_source_id,
      ...telemetryContext,
      at: new Date().toISOString(),
    };
  } finally {
    await client.close();
  }
}
