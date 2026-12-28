/**
 * Domain types for Veklom VE LAB Post-Run Verification Pass
 * (SPSC Version-Gated Ring Buffer -> verify.ts -> promote.ts | retire.ts)
 * Aligned with Epoch 1229 (RCPT-1229) & RFC 8785 Canonical JCS Ledger.
 */

export type MicroLoraGuild = 'governance' | 'fintech' | 'mycelial_rd' | 'sentinel_stpa';

export type ClaimLifecycleStatus =
  | 'PROPOSED'
  | 'VERIFYING'
  | 'PENDING_SHADOW_RCU'
  | 'PROMOTED_VERIFIED'
  | 'AXIOM_EVOLVED_RCU'
  | 'REVISE_QUARANTINED'
  | 'FALSIFIED_RETIRED';

export interface CandidateClaim {
  claimId: string;
  epoch: number;
  guild: MicroLoraGuild;
  title: string;
  rhetoricalBar: number;
  initialVcs: number;
  /** Deterministic execution parameters evaluated by the 24 frozen benchmarks */
  trajectorySpec: {
    hasAmbientAuthority: boolean;
    bucketBCowEnabled: boolean;
    versionGateActive: boolean;
    ringBufferCap: number;
    unseededEntropyFactor: number; // > 0 induces seed1 vs seed2 bit-drift
    worstCaseLatencyMs: number;
    ablationDeltaTarget: number;
  };
  executableContract: string;
  falsifierRule: string;
  status: ClaimLifecycleStatus;
  createdAtIso: string;
}

export interface BenchmarkTaskResult {
  taskId: string;
  domain: 'UI_RENDERING_STATE' | 'BUCKET_B_COW' | 'BISCUIT_CONSEQUENCE_SINK' | 'KELVIN_VOIGT_120B';
  label: string;
  passed: boolean;
  baselineMetric: number;
  treatmentMetric: number;
  hardBound: number;
  unit: string;
}

export interface TwoSeedEpochReplay {
  seed1: number;
  seed2: number;
  seed1Digest: string;
  seed2Digest: string;
  bitDriftBits: number;
  zeroDriftVerified: boolean;
  benchmarksPassed: number;
  benchmarksTotal: number;
  ablationDeltaPct: number;
  replayDurationMs: number;
}

export interface VcsBreakdown {
  compositeVcs: number;
  claimPrecision: number;
  evidenceStrength: number;
  replication: number;
  adversarialCoverage: number;
  calibration: number;
  regressionSafety: number;
}

export interface VerificationResult {
  claim: CandidateClaim;
  snapshotVersion: number;
  epochReplay: TwoSeedEpochReplay;
  taskResults: BenchmarkTaskResult[];
  vcs: VcsBreakdown;
  unsafeConsequenceCount: number;
  recommendedAction: 'PROMOTE' | 'REVISE' | 'RETIRE';
  decisionReason: string;
}

export interface SealedLedgerNode {
  nodeId: string;
  claimId: string;
  epoch: number;
  guild: MicroLoraGuild;
  title: string;
  verdict: 'PROMOTED_VERIFIED' | 'REVISE_QUARANTINED' | 'FALSIFIED_RETIRED';
  rhetoricalBar: number;
  verifiedVcs: number;
  seed1Digest: string;
  seed2Digest: string;
  bitDriftBits: number;
  parentHash: string;
  rfc8785Digest: string;
  executableContract: string;
  /** Populated on FALSIFIED_RETIRED so compute never re-explores dead ends */
  negativeSpaceExclusionHash?: string;
  failureSignature?: string;
  sealedAtIso: string;
}
