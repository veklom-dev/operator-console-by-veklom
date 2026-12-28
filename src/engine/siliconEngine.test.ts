import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_INT32,
  MIN_INT32,
  UserSpaceTawaArefRing,
  createInitialSiliconEngineState,
  encodeTransmitterFrame0x51,
  evaluateFalsificationSuite,
  evaluateRcpt1302Escalation,
  evaluateSiliconInvariants,
  evaluateSollyaMinimaxMaxError,
  executeAllFourBuildPhases,
  executeBuildPhase,
  fixedPointAccumulateSat,
  isStrictLoopbackEndpoint,
  runTwoSeedReplayGate,
  strip0x51ManifestAndParseJson,
  validateConsequencePermit,
} from './siliconEngine.ts';

test('all six siliconEngine.ts hard invariants pass by default and detect violations', () => {
  const passInv = evaluateSiliconInvariants();
  assert.equal(passInv.length, 6);
  assert.ok(passInv.every((inv) => inv.passed), 'All 6 baseline invariants should pass');
  assert.ok(evaluateSollyaMinimaxMaxError() < 1e-3, 'Sollya minimax error must stay < 1e-3');

  // Violation checks
  const badInv = evaluateSiliconInvariants({
    inPlaceEdits: 1,
    ringDepth: 32,
    ue5m3Scale: 70000,
    thermalHeadroomPct: 12,
    l3CatMaskA: 0x00ff,
    l3CatMaskB: 0x000f,
  });
  assert.equal(badInv.filter((i) => !i.passed).length, 5, 'Violated invariants must fail closed');
});

test('UserSpaceTawaArefRing enforces copy-on-write, parity verification, and TypedArray.fill zeroing', () => {
  const ring = new UserSpaceTawaArefRing(8);
  const snap1 = ring.commitFrameCopyOnWrite(2, 1001, 0xabc123);
  const snap2 = ring.commitFrameCopyOnWrite(3, 1002, 0xdef456);
  assert.notEqual(snap1, snap2, 'Commit must produce new copy-on-write arena snapshot');
  assert.equal(ring.verifyParity(2), true);
  assert.equal(ring.verifyParity(3), true);

  const zeroUs = ring.zeroUserSpaceArena();
  assert.ok(zeroUs > 0 && zeroUs < 10, 'User-space zeroing should stay well under kernel mprotect latency');
  assert.equal(ring.getMetrics().mprotectCalls, 0);
  assert.equal(ring.getMetrics().inPlaceEdits, 0);
});

test('RCPT-1411 32-bit fixed-point accumulator saturates at MAX_INT32 / MIN_INT32 without float fallback', () => {
  assert.equal(fixedPointAccumulateSat(MAX_INT32 - 10, 50), MAX_INT32);
  assert.equal(fixedPointAccumulateSat(MIN_INT32 + 10, -50), MIN_INT32);
  assert.equal(fixedPointAccumulateSat(1024, 512), 1536);
});

test('Phase 2 patches: ConsequencePermit epoch/holder validation and 0x51 binary manifest stripping', () => {
  const ok = validateConsequencePermit(
    {
      permitId: 'PRM-1',
      epoch: 4,
      holderId: 'enclave-core1',
      action: 'COMMIT',
      merkleRoot: '0x1234',
    },
    4
  );
  assert.equal(ok.valid, true);

  const badEpoch = validateConsequencePermit(
    {
      permitId: 'PRM-2',
      epoch: 3,
      holderId: 'enclave-core1',
      action: 'COMMIT',
      merkleRoot: '0x1234',
    },
    4
  );
  assert.equal(badEpoch.valid, false);

  const packet = encodeTransmitterFrame0x51('VCHIP-HDR-01', { tx: 'WIRE-9', ok: true });
  assert.equal(packet[0], 0x51);
  const decoded = strip0x51ManifestAndParseJson(packet);
  assert.equal(decoded.strippedMagicHex, '0x51');
  assert.equal(decoded.manifestTag, 'VCHIP-HDR-01');
  assert.equal(decoded.payload.tx, 'WIRE-9');
  assert.equal(decoded.payload.ok, true);
});

test('RCPT-1418-B 2-seed deterministic replay gate matches across seeds within 60 us ceiling', () => {
  const res = runTwoSeedReplayGate('{"clause":"CL-01","amount":4820000}', 1418, 9999);
  assert.equal(res.deterministicMatch, true);
  assert.equal(res.digestA, res.digestB);
  assert.ok(res.serializationUs <= 60);
  assert.equal(res.passed, true);
});

test('Strict 4-phase build sequence blocks skipping phases and passes sequentially 1 -> 2 -> 3 -> 4', () => {
  let state = createInitialSiliconEngineState();
  assert.equal(state.highestCompletedPhase, 0);

  // Attempting to skip straight to Phase 3 must be ignored
  const skipped = executeBuildPhase(state, 3);
  assert.equal(skipped.highestCompletedPhase, 0);
  assert.equal(skipped.phases[2].status, 'LOCKED');

  // Execute all 4 phases strictly in order
  state = executeAllFourBuildPhases(state);
  assert.equal(state.highestCompletedPhase, 4);
  assert.ok(state.phases.every((p) => p.status === 'PASSED'));
});

test('Phase 4 loopback validation, RCPT-1302 escalation, and KEEP / REVISE / KILL falsification gates', () => {
  assert.equal(isStrictLoopbackEndpoint('http://127.0.0.1:11434'), true);
  assert.equal(isStrictLoopbackEndpoint('https://api.external-host.com/v1'), false);

  const escHigh = evaluateRcpt1302Escalation(0.95);
  assert.equal(escHigh.escalated, false);
  assert.equal(escHigh.selectedModel, 'qwen2.5:3b');

  const escLow = evaluateRcpt1302Escalation(0.82);
  assert.equal(escLow.escalated, true);
  assert.equal(escLow.selectedModel, 'qwen2.5:14b');

  const keepSuite = evaluateFalsificationSuite();
  assert.equal(keepSuite.overallVerdict, 'KEEP');

  const killSuite = evaluateFalsificationSuite({ zombieLeaks: 1 });
  assert.equal(killSuite.overallVerdict, 'KILL');
});
