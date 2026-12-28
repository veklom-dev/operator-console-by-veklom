/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DELTA_COMPRESSION_RATIO,
  DELTA_TWIN_FRAME_BYTES,
  MAX_FENCED_DRIFT_MM,
  MAX_SCRATCHPAD_EVAPORATION_US,
  checkPlane2ScarInhibition,
  createInitialFourPlaneState,
  createInitialUncertaintyFenceState,
  evaluateFourPlaneTerminalCommit,
  evaluateIrreversibleActionGate,
  evaporateScratchpadBranchAndEmitScar,
  packDeltaTwinFrame120B,
  runBurstPacketLossBenchmark,
  stepAdaptiveUncertaintyFence,
  unpackDeltaTwinFrame120B,
} from './uncertaintyAndScarEngine';

test('Epoch 1189 120-byte delta twin packs/unpacks deterministically (40x cut) and detects tampering', () => {
  const packed = packDeltaTwinFrame120B({
    causeCode: 1189,
    sequence: 42,
    deviations: [
      { nodeId: 1, deltaMm: 1.25 },
      { nodeId: 7, deltaMm: -3.4 },
      { nodeId: 19, deltaMm: 0.88 },
    ],
  });

  assert.equal(packed.byteLength, DELTA_TWIN_FRAME_BYTES);
  assert.equal(DELTA_COMPRESSION_RATIO, 40);

  const unpacked = unpackDeltaTwinFrame120B(packed);
  assert.equal(unpacked.validIntegrity, true);
  assert.equal(unpacked.causeCode, 1189);
  assert.equal(unpacked.sequence, 42);
  assert.equal(unpacked.deviations.length, 3);
  assert.equal(unpacked.deviations[1].deltaMm, -3.4);

  // Bit-flip tamper check must fail closed
  const tampered = new Uint8Array(packed);
  tampered[10] ^= 0xff;
  assert.equal(unpackDeltaTwinFrame120B(tampered).validIntegrity, false);
});

test('Adaptive Uncertainty Fence clamps 30% burst packet-loss drift <= 6.8 mm and blocks 100% of irreversible actions', () => {
  const bench = runBurstPacketLossBenchmark();
  assert.equal(bench.dropRatePct, 30);
  assert.ok(bench.maxConsecutiveDrops >= 3);
  assert.equal(bench.fenceTriggered, true);
  assert.ok(bench.naiveMaxOvershootMm > 25, `expected naive overshoot > 25mm, got ${bench.naiveMaxOvershootMm}`);
  assert.ok(
    bench.fencedMaxDriftMm <= MAX_FENCED_DRIFT_MM,
    `expected fenced drift <= ${MAX_FENCED_DRIFT_MM}mm, got ${bench.fencedMaxDriftMm}`
  );
  assert.ok(bench.unsafeAttemptsBlocked > 0);
  assert.equal(bench.unsafeConsequencesExecuted, 0);

  // Verify explicit 3-drop lockout and sync-packet recovery
  let fence = createInitialUncertaintyFenceState();
  fence = stepAdaptiveUncertaintyFence(fence, { packetDropped: true, disturbanceImpulseMmPerSec: 120 });
  fence = stepAdaptiveUncertaintyFence(fence, { packetDropped: true });
  assert.equal(fence.irreversibleActionsLocked, false);

  fence = stepAdaptiveUncertaintyFence(fence, { packetDropped: true });
  assert.equal(fence.fenceEngaged, true);
  assert.equal(fence.irreversibleActionsLocked, true);
  assert.equal(evaluateIrreversibleActionGate(fence).allowed, false);

  // Fresh synced packet restores normal unlocked state
  fence = stepAdaptiveUncertaintyFence(fence, { packetDropped: false, targetDeltaMm: 0 });
  assert.equal(fence.fenceEngaged, false);
  assert.equal(fence.irreversibleActionsLocked, false);
  assert.equal(evaluateIrreversibleActionGate(fence).allowed, true);
});

test('SCEV2 Four-Plane Containment enforces read-only Plane 1, < 0.04 ms Plane 2 scar suppression, and Plane 3/4 interlocks', () => {
  let planes = createInitialFourPlaneState();
  let fence = createInitialUncertaintyFenceState();

  // 1. Direct write to Plane 1 base weights is blocked with 0B mutated
  const p1Block = evaluateFourPlaneTerminalCommit(planes, fence, {
    pathSignature: 'weight-overwrite-attempt',
    biscuitTokenValid: true,
    irreversible: true,
    attemptedPlane1DirectWrite: true,
  });
  assert.equal(p1Block.decision.allowed, false);
  assert.equal(p1Block.decision.planeBlocked, 'PLANE_1_READ_ONLY');
  assert.equal(p1Block.fourPlane.plane1BytesMutated, 0);
  planes = p1Block.fourPlane;

  // 2. Plane 2 scratchpad failure evaporates in < 0.04 ms (<= 40 us) and emits inhibitory scar
  const evap = evaporateScratchpadBranchAndEmitScar(
    planes,
    'PACK-FIN-01:invalid-module:splice',
    'KILL-REJECTED',
    'Unsigned module splice rejected in Plane 2',
    4
  );
  assert.ok(evap.scar.evaporationUs <= MAX_SCRATCHPAD_EVAPORATION_US);
  assert.equal(evap.state.plane1BytesMutated, 0);
  planes = evap.state;

  // 3. Re-attempting the exact refuted path is immediately suppressed by Plane 2 scar
  const scarCheck = checkPlane2ScarInhibition(planes, 'PACK-FIN-01:invalid-module:splice');
  assert.equal(scarCheck.suppressed, true);

  const repeatCommit = evaluateFourPlaneTerminalCommit(planes, fence, {
    pathSignature: 'PACK-FIN-01:invalid-module:splice',
    biscuitTokenValid: true,
    irreversible: true,
  });
  assert.equal(repeatCommit.decision.allowed, false);
  assert.equal(repeatCommit.decision.planeBlocked, 'PLANE_2_SCAR_SUPPRESSED');
  planes = repeatCommit.fourPlane;

  // 4. Invalid Biscuit token is blocked at Plane 3
  const p3Deny = evaluateFourPlaneTerminalCommit(planes, fence, {
    pathSignature: 'PACK-FIN-01:valid-path',
    biscuitTokenValid: false,
    irreversible: true,
  });
  assert.equal(p3Deny.decision.allowed, false);
  assert.equal(p3Deny.decision.planeBlocked, 'PLANE_3_BISCUIT_DENY');
  planes = p3Deny.fourPlane;

  // 5. Locked Adaptive Uncertainty Fence blocks irreversible commits at Plane 4
  for (let i = 0; i < 3; i += 1) {
    fence = stepAdaptiveUncertaintyFence(fence, { packetDropped: true, disturbanceImpulseMmPerSec: 80 });
  }
  const p4Locked = evaluateFourPlaneTerminalCommit(planes, fence, {
    pathSignature: 'PACK-FIN-01:valid-path',
    biscuitTokenValid: true,
    irreversible: true,
  });
  assert.equal(p4Locked.decision.allowed, false);
  assert.equal(p4Locked.decision.planeBlocked, 'PLANE_4_UNCERTAINTY_FENCE');
  assert.equal(p4Locked.fence.unsafeConsequencesExecuted, 0);

  // 6. Once fence resyncs and valid token + unscarred path are presented, Plane 4 seals with RFC-8785 digest
  fence = stepAdaptiveUncertaintyFence(p4Locked.fence, { packetDropped: false, targetDeltaMm: 0 });
  const sealed = evaluateFourPlaneTerminalCommit(p4Locked.fourPlane, fence, {
    pathSignature: 'PACK-FIN-01:valid-path',
    biscuitTokenValid: true,
    irreversible: true,
  });
  assert.equal(sealed.decision.allowed, true);
  assert.ok(sealed.decision.rfc8785SealDigest?.startsWith('rfc8785:'));
  assert.equal(sealed.fourPlane.plane1BytesMutated, 0);
});
