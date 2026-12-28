import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUYER_PACK_CARTRIDGES,
  attemptCandidatePathUnderFourPlane,
  buildContentAddressedDigest,
  buildMerkleRoot,
  computeLayerSkipBitmask,
  createInitialEngineState,
  evaluateRecoverability,
  executeEpochFenceReset,
  injectFault,
  runReasoningCycle,
  switchPipelineMode,
} from './veklomEngine';

test('deterministic Merkle root & SHA-256 receipt digests produce 0.00% cross-seed drift', () => {
  const a = buildMerkleRoot('fin-01-wire', 4, 'post');
  const b = buildMerkleRoot('fin-01-wire', 4, 'post');
  assert.equal(a, b);
  const d1 = buildContentAddressedDigest('fin-01-wire', 4, 'CL-01');
  const d2 = buildContentAddressedDigest('fin-01-wire', 4, 'CL-01');
  const d3 = buildContentAddressedDigest('fin-01-wire', 5, 'CL-01');
  assert.equal(d1, d2);
  assert.notEqual(d1, d3);
  assert.match(d1, /^sha256:[0-9a-f]{12}$/);
});

test('all 5 SHIP_PRODUCT cartridges account for 19 baseline verified proof clauses', () => {
  assert.equal(BUYER_PACK_CARTRIDGES.length, 5);
  const totalClauses = BUYER_PACK_CARTRIDGES.reduce((sum, c) => sum + c.clauseCount, 0);
  assert.equal(totalClauses, 19);
});

test('verified reasoning cycles genuinely grow neural soma nodes, generation, and proof cache', () => {
  const init = createInitialEngineState();
  const initialVerifiedNodes = init.grownNodes.filter((n) => !n.quarantined).length;
  const afterOne = runReasoningCycle(init, 'PACK-ROBO-01');
  const afterTwo = runReasoningCycle(afterOne, 'PACK-FIN-01');

  const finalVerifiedNodes = afterTwo.grownNodes.filter((n) => !n.quarantined).length;
  assert.ok(finalVerifiedNodes > initialVerifiedNodes);
  assert.equal(afterTwo.generation, init.generation + 2);
  assert.equal(afterTwo.kpis.verifiedClauses, init.kpis.verifiedClauses + 2);
  assert.equal(afterTwo.causalGate.gatePassed, true);
  assert.ok(afterTwo.causalGate.contentAttributableGainPp > 0);
});

test('RCPT-1416 quarantine isolates unverified candidates without mutating verified clauses or Merkle root', () => {
  const init = createInitialEngineState();
  const beforeClauses = init.kpis.verifiedClauses;
  const beforeQuarantined = init.kpis.quarantinedCandidates;

  const res = injectFault(init, 'quarantine-1416');
  assert.equal(res.receipts[0].status, 'QUARANTINED');
  assert.equal(res.kpis.verifiedClauses, beforeClauses);
  assert.equal(res.kpis.quarantinedCandidates, beforeQuarantined + 1);
  assert.equal(res.receipts[0].merkleRootBefore, res.receipts[0].merkleRootAfter);
});

test('First-Order Recoverability inequality detects phase-transition hazard and RCPT-1409 restores safety', () => {
  const safe = evaluateRecoverability(0.85, 0.94, 2.0);
  assert.equal(safe.recoverable, true);
  assert.ok(safe.lhsRisk < safe.rhsBoundary);

  const init = createInitialEngineState();
  const surged = injectFault(init, 'recoverability-surge');
  assert.equal(surged.recoverability.recoverable, false);
  assert.ok(surged.recoverability.lhsRisk >= surged.recoverability.rhsBoundary);

  const recovered = executeEpochFenceReset(surged);
  assert.equal(recovered.recoverability.recoverable, true);
  assert.equal(recovered.kpis.quarantinedCandidates, 0);
  assert.equal(recovered.recoverability.epochFenceResets, 1);
});

test('RCPT-1345 AST defeater fails closed when Biscuit sync fix is off and grows proof cache when on', () => {
  const init = { ...createInitialEngineState(), biscuitSyncFixEnabled: false };
  const stalled = injectFault(init, 'rcpt-1345');
  assert.equal(stalled.receipts[0].status, 'FAIL_CLOSED');
  assert.equal(stalled.receipts[0].biscuitDelegationBlock, null);

  const synced = injectFault({ ...stalled, biscuitSyncFixEnabled: true }, 'rcpt-1345');
  assert.equal(synced.receipts[0].status, 'DELEGATED_OK');
  assert.ok(synced.receipts[0].biscuitDelegationBlock?.includes('delegate_attenuated'));
});

test('RCPT-1415-B truth-flip gate, RCPT-1418-B 2-seed replay, and Hybrid vs Linear CoT metrics hold', () => {
  const init = createInitialEngineState();
  const tf = injectFault(init, 'truth-flip');
  assert.equal(tf.receipts[0].receiptCode, 'RCPT-1415-B');
  assert.equal(tf.receipts[0].status, 'FALLBACK_SAFE');

  const gw = injectFault(tf, 'gateway-replay');
  assert.equal(gw.receipts[0].receiptCode, 'RCPT-1418-B');
  assert.equal(gw.receipts[0].status, 'VERIFIED');
  assert.ok(gw.receipts[0].watchdogUs <= 60);

  const linear = switchPipelineMode(gw, 'linear-cot');
  const mask = computeLayerSkipBitmask('linear-cot', 2, false);
  assert.equal(linear.kpis.proofLatencyMs, 42.9);
  assert.ok(mask.activeLayerCount >= 31);
});

test('core runtime integrates Epoch 1189 Adaptive Uncertainty Fence lockout and Plane 2 inhibitory scars', () => {
  const init = createInitialEngineState();
  assert.equal(init.uncertaintyFence.lastFrameBytes, 120);
  assert.equal(init.fourPlane.plane1BytesMutated, 0);

  // Fault injection evaporates Plane 2 branch (< 40 us) and emits inhibitory scar
  const afterInvalid = injectFault(init, 'invalid-module');
  assert.equal(afterInvalid.fourPlane.plane1BytesMutated, 0);
  assert.equal(afterInvalid.fourPlane.scarLedger.length, 1);
  assert.ok(afterInvalid.fourPlane.plane2LastEvaporationUs <= 40);

  // Re-attempting the exact scarred path is suppressed immediately at Plane 2
  const retry = attemptCandidatePathUnderFourPlane(
    afterInvalid,
    `${afterInvalid.selectedCartridge}:invalid-module:unsigned-splice`
  );
  assert.equal(retry.decision.allowed, false);
  assert.equal(retry.decision.planeBlocked, 'PLANE_2_SCAR_SUPPRESSED');

  // Recoverability surge engages 3-drop Adaptive Uncertainty Fence and blocks irreversible cycles
  const surged = injectFault(retry.state, 'recoverability-surge');
  assert.equal(surged.uncertaintyFence.fenceEngaged, true);
  assert.equal(surged.uncertaintyFence.irreversibleActionsLocked, true);
  assert.ok(surged.uncertaintyFence.maxObservedFencedDriftMm <= 6.8);

  const blockedCycle = runReasoningCycle(surged);
  assert.equal(blockedCycle.kpis.verifiedClauses, surged.kpis.verifiedClauses);
  assert.equal(blockedCycle.receipts[0].receiptCode, 'EPOCH-1189-LOCK');
  assert.equal(blockedCycle.uncertaintyFence.unsafeConsequencesExecuted, 0);

  // Epoch fence reset resyncs the 120B twin and restores normal verified cycles
  const restored = executeEpochFenceReset(blockedCycle);
  assert.equal(restored.uncertaintyFence.fenceEngaged, false);
  const resumed = runReasoningCycle(restored);
  assert.equal(resumed.kpis.verifiedClauses, restored.kpis.verifiedClauses + 1);
});
