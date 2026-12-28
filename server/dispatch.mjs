import { createHash, randomUUID } from "node:crypto";
import {
  compileCartridgeLUT,
  evaluateCartridgeLUT,
} from "./two-plane/lutEngine.mjs";
import { Locked } from "./triad.mjs";

const fields = [
  "policyAllowed",
  "factoryValid",
  "modelsInstalled",
  "fabricValid",
  "carbonAuthorized",
  "withinBudget",
];
const ir = {
  schema_version: "veklom.cartridge.ir.v1",
  cartridge_id: "veklom-local-dispatch-v1",
  source_receipt: { receipt_id: "LOCAL-DISPATCH", epoch: 1 },
  inputs: Object.fromEntries(fields.map((k) => [k, { type: "bool" }])),
  rules: fields.map((field) => ({
    rule_id: field,
    predicate: { op: "EQ", field, value: false },
    action: "BLOCK",
    plain_english: "Requires " + field,
  })),
};
const hash = createHash("sha256").update(JSON.stringify(ir)).digest("hex");
const compiled = compileCartridgeLUT(ir);
export function checkCartridge(facts, stop) {
  const v = evaluateCartridgeLUT(compiled, facts, stop);
  if (!v.allowed || fields.some((k) => facts[k] !== true) || stop !== false)
    throw new Locked("Two-plane dispatch blocked");
  return hash;
}
export function checkFabric(s) {
  const epoch = s?.switchboard?.registers?.CR4;
  if (
    s?.switchboard?.estopEngaged !== false ||
    !Number.isSafeInteger(epoch) ||
    epoch < 0 ||
    s.auditChain?.valid !== true ||
    s.auditChain?.sqliteIntegrity !== "ok" ||
    s.falsification?.passed !== true ||
    !Array.isArray(s.virtualDb?.leases) ||
    !s.virtualDb.leases.some((l) => l.active === true)
  )
    throw new Locked("Fabric switchboard, audit or cache lease unavailable");
  return epoch;
}
export async function inspectFabric(signal) {
  try {
    const response = await fetch("http://127.0.0.1:8300/api/fabric/state", {
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
      headers: process.env.VGPU_TOKEN
        ? { Authorization: "Bearer " + process.env.VGPU_TOKEN }
        : {},
    });
    if (response.ok) return checkFabric(await response.json());
  } catch (e) {
    if (e instanceof Locked) throw e;
  }
  throw new Locked("vGPU fabric unavailable");
}
export function checkCarbon(d, id, region) {
  const frame = d?.decisionEnvelope,
    proof = d?.proofEnvelope;
  if (
    typeof d?.proofHash !== "string" ||
    !d.proofHash.trim() ||
    typeof d.decisionFrameId !== "string" ||
    !d.decisionFrameId.trim() ||
    !["marginal", "average"].includes(d.signalMode) ||
    !["basin", "facility_overlay"].includes(d.waterAuthority?.authorityMode) ||
    d?.decisionMode !== "runtime_authorization" ||
    !d.decisionFrameId ||
    !frame ||
    frame.requestId !== id ||
    frame.decisionFrameId !== d.decisionFrameId ||
    frame.action !== d.decision ||
    !["run_now", "delay", "reroute", "throttle", "deny"].includes(d.decision) ||
    !d.proofHash ||
    proof?.proofHash !== d.proofHash ||
    !["operational", "assurance_ready"].includes(proof.posture) ||
    !proof.mssSnapshotId ||
    d.fallbackUsed !== false ||
    d.signalMode === "fallback" ||
    d.waterAuthority?.scenario !== "current" ||
    d.waterAuthority.authorityMode === "fallback" ||
    (d.decision === "run_now" && d.notBefore !== null)
  )
    throw new Locked("Invalid CO2 authorization evidence");
  if (d.decision !== "run_now") {
    const hold = new Locked("CO2 decision · " + d.decision);
    hold.frame = {
      decisionFrameId: d.decisionFrameId,
      action: d.decision,
      proofHash: d.proofHash,
      requestId: id,
    };
    throw hold;
  }
  if (
    d.selectedRegion !== region ||
    frame.selectedTarget?.region !== region ||
    proof.selected?.region !== region ||
    frame.selectedTarget.provider !== "ollama" ||
    frame.selectedTarget.runtime !== "http"
  )
    throw new Locked("CO2 target mismatch");
  return { decisionFrameId: d.decisionFrameId, proofHash: d.proofHash, region };
}
export function configured() {
  const { DATA_REGION, CO2_ROUTER_URL, CO2_ROUTER_TOKEN } = process.env;
  return !!(DATA_REGION && CO2_ROUTER_URL && CO2_ROUTER_TOKEN);
}
export async function authorizeCompute({
  signal,
  models,
  policyAllowed,
  factoryValid,
  modelsInstalled,
  withinBudget,
  stopped,
  report,
}) {
  const {
    DATA_REGION: region,
    CO2_ROUTER_URL: base,
    CO2_ROUTER_TOKEN: token,
  } = process.env;
  report("Fabric switchboard");
  const epoch = await inspectFabric(signal);
  report("CO₂ authorization");
  if (!configured()) throw new Locked("CO2 Router configuration required");
  const url = new URL("/api/v1/ci/authorize", base);
  if (
    url.username ||
    url.password ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1")
    )
  )
    throw new Locked("Invalid CO2 Router endpoint");
  const requestId = randomUUID();
  const payload = {
    requestId,
    idempotencyKey: requestId,
    timeoutMs: 5000,
    decisionMode: "runtime_authorization",
    caller: { id: "veklom-operator-console", type: "service" },
    workload: { name: models.join("+"), type: "inference", runtime: "http" },
    runtimeTarget: {
      runtime: "http",
      provider: "ollama",
      region,
      identifier: models.join("+"),
    },
    preferredRegions: [region],
    allowDelay: true,
    signalPolicy: "marginal_first",
    waterPolicyProfile: process.env.WATER_PROFILE || "default",
  };
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      "Idempotency-Key": requestId,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (!response.ok) throw new Locked("CO2 authorization unavailable");
  const evidence = checkCarbon(await response.json(), requestId, region);
  report("Two-plane cartridge");
  const cartridge = checkCartridge(
    {
      policyAllowed,
      factoryValid,
      modelsInstalled,
      withinBudget,
      fabricValid: true,
      carbonAuthorized: true,
    },
    stopped,
  );
  if ((await inspectFabric(signal)) !== epoch)
    throw new Locked("Switchboard epoch changed");
  return { ...evidence, epoch, cartridge, requestId };
}
