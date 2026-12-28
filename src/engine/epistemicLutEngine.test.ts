/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BIT_E_STOP_HALTED,
  BIT_SCHEMA_INVALID,
  createInitialEpistemicLifecycleState,
  evaluateLut1410,
  evaluateLut1411,
  evaluateLut1412,
  run1000CaseLutFalsifier,
  stepEpistemicLifecycle,
  toggleEpistemicEStop,
} from './epistemicLutEngine';

test('RCPT-1410, 1411, and 1412 branchless constant-time LUT guards block attacks, reject NaN/null, and enforce E-Stop (HTTP 423)', () => {
  // RCPT-1410
  assert.equal(
    evaluateLut1410({ speculative_track_load: 60, memory_pinned: true, input_invalid: false }).allowed,
    true
  );
  assert.equal(
    evaluateLut1410({ speculative_track_load: 92, memory_pinned: true, input_invalid: false }).ruleId,
    'R-1410-G1'
  );
  assert.equal(
    evaluateLut1410({ speculative_track_load: 40, memory_pinned: false, input_invalid: false }).ruleId,
    'R-1410-G2'
  );
  assert.equal(
    evaluateLut1410({ speculative_track_load: Number.NaN, memory_pinned: true, input_invalid: false }).violationBitmask,
    BIT_SCHEMA_INVALID
  );

  // RCPT-1411
  assert.equal(
    evaluateLut1411({
      input_invalid: false,
      input_invalid_2: false,
      rollback_uses_ring_3_atomic_pointer_swap: true,
    }).decision,
    'ESCALATE'
  );
  assert.equal(evaluateLut1411(null).violationBitmask, BIT_SCHEMA_INVALID);

  // RCPT-1412
  const esc = evaluateLut1412({
    overlay_chain_p99_overhead: 19.5,
    tag_mismatch: false,
    epoch_switch_latency: 0.04,
  });
  assert.equal(esc.decision, 'ESCALATE');
  assert.equal(esc.ruleId, 'R-1412-G1');

  const blk = evaluateLut1412({
    overlay_chain_p99_overhead: 8.0,
    tag_mismatch: false,
    epoch_switch_latency: 1.4,
  });
  assert.equal(blk.decision, 'BLOCK');
  assert.equal(blk.ruleId, 'R-1412-G3');

  // E-Stop (HTTP 423) halts even benign inputs fail-closed
  const halted = evaluateLut1412(
    { overlay_chain_p99_overhead: 5.0, tag_mismatch: false, epoch_switch_latency: 0.03 },
    true
  );
  assert.equal(halted.allowed, false);
  assert.equal(halted.httpStatus, 423);
  assert.equal(halted.violationBitmask, BIT_E_STOP_HALTED);
});

test('1,000-case pre-mount falsifier achieves 0% bypass and 0% false positives across RCPT-1410, 1411, and 1412', () => {
  for (const id of ['RCPT-1410', 'RCPT-1411', 'RCPT-1412'] as const) {
    const run = run1000CaseLutFalsifier(id);
    assert.equal(run.totalCases, 1000);
    assert.equal(run.bypassCount, 0);
    assert.equal(run.benignFalsePositives, 0);
    assert.equal(run.verdict, 'FALSIFIED_KEEP');
  }
});

test('Two-phase paradigm-shift lifecycle enforces Calibration Gap Guard, blocks mimic bursts, and executes atomic Ring-3 cutover with 0B base mutation', () => {
  const s0 = createInitialEpistemicLifecycleState();
  assert.equal(s0.adjudicationStatus, 'CANDIDATE_UNVERIFIED');
  assert.equal(s0.archivedColdBytesMutated, 0);
  assert.equal(s0.activeTruthRootCount, 1);

  // 92 Bar rhetoric with 0.028 VCS must stay held at CANDIDATE_UNVERIFIED
  const s1 = stepEpistemicLifecycle(s0, 'rhetoric-vcs-trap');
  assert.equal(s1.adjudicationStatus, 'CANDIDATE_UNVERIFIED');
  assert.equal(s1.activeEpoch, s0.activeEpoch);
  assert.equal(s1.shadowOverlayDepth, 1);

  // CE-EPI-02 mimic burst blocked without mutating epoch
  const s2 = stepEpistemicLifecycle(s1, 'mimic-burst-ce-epi-02');
  assert.equal(s2.activeEpoch, s0.activeEpoch);
  assert.ok(s2.mimicsBlockedCount > s1.mimicsBlockedCount);

  // Verified paradigm shift executes atomic Ring-3 cutover (< 50 us), archives prior read-only
  const s3 = stepEpistemicLifecycle(s2, 'stage-verified-cutover');
  assert.equal(s3.activeEpoch, s0.activeEpoch + 1);
  assert.equal(s3.adjudicationStatus, 'PROMOTED_VERIFIED');
  assert.equal(s3.archivedColdBytesMutated, 0);
  assert.equal(s3.activeTruthRootCount, 1);
  assert.ok(s3.lastCutoverUs < 50);

  // Ring-3 rollback reverts cleanly in <= 4.4 us
  const s4 = stepEpistemicLifecycle(s3, 'rollback-ring3');
  assert.equal(s4.activeEpoch, s0.activeEpoch);
  assert.ok(s4.lastCutoverUs <= 4.4);

  // E-Stop blocks cutover
  const s5 = toggleEpistemicEStop(s4);
  const s6 = stepEpistemicLifecycle(s5, 'stage-verified-cutover');
  assert.equal(s6.activeEpoch, s4.activeEpoch);
  assert.equal(s6.lastLutVerdict.httpStatus, 423);
});
