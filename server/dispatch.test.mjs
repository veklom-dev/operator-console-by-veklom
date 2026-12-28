import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCarbon, checkFabric, checkCartridge } from "./dispatch.mjs";
import { overlapMs } from "./concurrent.mjs";
test("two-plane runtime rejects every missing or failed input and fenced stop", () => {
  const facts = {
    policyAllowed: true,
    factoryValid: true,
    modelsInstalled: true,
    withinBudget: true,
    fabricValid: true,
    carbonAuthorized: true,
  };
  assert.match(checkCartridge(facts, false), /^[a-f0-9]{64}$/);
  for (const k of Object.keys(facts))
    for (const value of [undefined, 0, false])
      assert.throws(() => checkCartridge({ ...facts, [k]: value }, false));
  assert.throws(() => checkCartridge(facts, true));
});
test("fabric requires audit integrity, active lease, falsification and clear switchboard", () => {
  const s = {
    switchboard: { estopEngaged: false, registers: { CR4: 14 } },
    auditChain: { valid: true, sqliteIntegrity: "ok" },
    falsification: { passed: true },
    virtualDb: { leases: [{ active: true }] },
  };
  assert.equal(checkFabric(s), 14);
  for (const k of Object.keys(s))
    assert.throws(() => checkFabric({ ...s, [k]: null }));
  assert.throws(() =>
    checkFabric({
      ...s,
      switchboard: { ...s.switchboard, estopEngaged: true },
    }),
  );
});
test("only bound current CO2 run_now evidence permits this local target", () => {
  const d = {
    decisionMode: "runtime_authorization",
    decision: "run_now",
    decisionFrameId: "f",
    proofHash: "p",
    notBefore: null,
    fallbackUsed: false,
    signalMode: "marginal",
    waterAuthority: { scenario: "current", authorityMode: "basin" },
    selectedRegion: "r",
    proofEnvelope: {
      proofHash: "p",
      posture: "operational",
      mssSnapshotId: "s",
      selected: { region: "r" },
    },
    decisionEnvelope: {
      requestId: "i",
      decisionFrameId: "f",
      action: "run_now",
      selectedTarget: { region: "r", runtime: "http", provider: "ollama" },
    },
  };
  assert.equal(checkCarbon(d, "i", "r").decisionFrameId, "f");
  for (const action of ["delay", "throttle", "reroute", "deny"])
    assert.throws(() =>
      checkCarbon(
        {
          ...d,
          decision: action,
          decisionEnvelope: { ...d.decisionEnvelope, action },
        },
        "i",
        "r",
      ),
    );
  for (const change of [
    { fallbackUsed: true },
    { proofHash: "other" },
    { decisionMode: "scenario_planning" },
    { selectedRegion: "other" },
    { decisionFrameId: "other" },
    { waterAuthority: null },
  ])
    assert.throws(() => checkCarbon({ ...d, ...change }, "i", "r"));
  assert.throws(() => checkCarbon(d, "wrong", "r"));
});
test("submission alone is not stream overlap", () => {
  assert.equal(
    overlapMs([
      { first: 2, last: 8 },
      { first: 10, last: 20 },
    ]),
    0,
  );
  assert.equal(
    overlapMs([
      { first: 2, last: 8 },
      { first: 7, last: 20 },
    ]),
    1,
  );
});
import { computeBrainAllocation } from "./allocation.mjs";
test("archive switchboard policy preserves RAM thresholds, lead reversal and stop", () => {
  const a = (mode, pct, stop = false) =>
    computeBrainAllocation(mode, "veklom-advs", pct, stop);
  assert.equal(a("parallel", 89.99).secPct, 52);
  assert.equal(a("parallel", 90).secPct, 42);
  assert.equal(a("review", 84).advsPct, 60);
  assert.equal(a("discover", 90).advsPct, 55);
  assert.equal(a("solo", 83).advsPct, 100);
  assert.equal(a("parallel", 75, true).advsPct, 0);
});
