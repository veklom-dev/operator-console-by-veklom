/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ABA_MODALITIES_TABLE,
  ARCHITECTURE_BENCHMARKS_TABLE,
  COGNITIVE_COMPARISON_TABLE,
  DISCRETE_TOKEN_BITS,
  computeIeeeCrc32,
  createInitialClosureBlueprintState,
  evaluateClosureBlueprint,
  executeDaemonClosureScenario,
  runRustCoreContractSuite,
} from './closureBlueprint';

test('nominal scenario satisfies C(S_init, A_proposed) = V_boundary ∧ V_contract ∧ P_probe = 1', () => {
  const res = evaluateClosureBlueprint('nominal-commit');
  assert.equal(res.closureValue, 1);
  assert.equal(res.verdict, 'DAEMON_COMMITTED');
  assert.equal(res.gates.every((g) => g.passed), true);
  assert.equal(res.trajectory.every((s) => s.passedProbe), true);
  assert.ok(DISCRETE_TOKEN_BITS > 16.5 && DISCRETE_TOKEN_BITS < 16.7);
});

test('covert steganographic channel and latent probe drift fail P_probe and trigger daemon rollback to S_init', () => {
  const initial = createInitialClosureBlueprintState();
  const initialHash = initial.committedStateHash;
  const initialEpoch = initial.daemonEpoch;

  const afterStego = executeDaemonClosureScenario(initial, 'stego-covert-channel');
  assert.equal(afterStego.lastEvaluation.closureValue, 0);
  assert.equal(afterStego.lastEvaluation.verdict, 'GRAPH_ROLLBACK');
  assert.equal(afterStego.lastEvaluation.gates[2].passed, false); // P_probe failed
  assert.equal(afterStego.committedStateHash, initialHash); // Rolled back to S_init
  assert.equal(afterStego.daemonEpoch, initialEpoch);

  const afterDrift = executeDaemonClosureScenario(afterStego, 'latent-probe-drift');
  assert.equal(afterDrift.lastEvaluation.closureValue, 0);
  assert.equal(afterDrift.lastEvaluation.gates[0].passed, true); // V_boundary passed
  assert.equal(afterDrift.lastEvaluation.gates[2].passed, false); // P_probe caught unfaithful latent drift
  assert.equal(afterDrift.committedStateHash, initialHash);
});

test('out-of-band boundary breach fails V_boundary and V_contract while nominal commit advances epoch', () => {
  const initial = createInitialClosureBlueprintState();
  const breach = executeDaemonClosureScenario(initial, 'boundary-escalation');
  assert.equal(breach.lastEvaluation.closureValue, 0);
  assert.equal(breach.lastEvaluation.gates[0].passed, false);
  assert.equal(breach.lastEvaluation.gates[1].passed, false);
  assert.equal(breach.committedStateHash, initial.committedStateHash);

  const committed = executeDaemonClosureScenario(breach, 'nominal-commit');
  assert.equal(committed.lastEvaluation.closureValue, 1);
  assert.equal(committed.daemonEpoch, initial.daemonEpoch + 1);
  assert.notEqual(committed.committedStateHash, initial.committedStateHash);
});

test('Rust Core v0.3.0 contract verifier & IEEE CRC32 pass deterministically alongside reference matrices', () => {
  const crcCheck = computeIeeeCrc32(new TextEncoder().encode('123456789'));
  // Standard IEEE 802.3 CRC32 check value for ASCII "123456789" is 0xCBF43926
  assert.equal(crcCheck, 0xcbf43926);

  const checks = runRustCoreContractSuite();
  assert.equal(checks.length, 6);
  assert.equal(checks.every((c) => c.passed), true);

  assert.equal(COGNITIVE_COMPARISON_TABLE.length, 6);
  assert.equal(ABA_MODALITIES_TABLE.length, 4);
  assert.equal(ARCHITECTURE_BENCHMARKS_TABLE.length, 4);
});
