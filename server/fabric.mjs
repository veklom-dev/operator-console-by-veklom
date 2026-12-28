import { probe } from "./observe.mjs";
import { checkFabric } from "./dispatch.mjs";
export async function fabricStatus() {
  const { data, error } = await probe(
    "http://127.0.0.1:8300/api/fabric/state",
    process.env.VGPU_TOKEN
      ? { Authorization: "Bearer " + process.env.VGPU_TOKEN }
      : {},
  );
  if (error || !data?.switchboard)
    return { state: "unavailable", reason: error || "Missing switchboard" };
  let state = "hold";
  try {
    checkFabric(data);
    state = "verified";
  } catch {}
  return {
    state,
    epoch: data.switchboard.registers?.CR4,
    mode: data.runtimeProbe?.executionMode,
    leases: data.virtualDb?.leases?.filter((l) => l.active === true).length,
    at: new Date().toISOString(),
    records: data.auditChain?.checkedRecords,
    stopped: data.switchboard.estopEngaged,
  };
}
