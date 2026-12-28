/**
 * src/factory/dual-brain/dualBrainSwitchboard.ts
 *
 * Layer 2 of the Veklom End-to-End Lifecycle Factory:
 * - Twin Living Visual Reasoning Brains:
 *     01 / JELLYFISH: veklom-sec  (Hybrid V2 + V3 Neuralese Engine · 6-Layer Internal Brain Dome)
 *     02 / TERRARIUM: veklom-advs (Sovereign Concept Engine SCEV2 · 4-Plane Containment + 48B LUT)
 * - Central Tri-Modal Switchboard:
 *     Modes: Parallel, Solo, Review, Discover
 *     3 Routing Lanes:
 *       Lane 1 · Direct Latent (N=2)       (~1.51% drift, <45 us residual-fused)
 *       Lane 2 · 2N CSL Hub (N>=4)         (Fail-closed drift gate >5% until pair-trained C2C fuser)
 *       Lane 3 · Explicit Text / MCP       (Closed Frontier API + AIP 0.049 ms + PCM 0.80 ms + CAPPO)
 * - Diverse pickable Skill-Set Cartridge Registry + Virtual GPU Lock Monitor (RAM 90%+ shedder,
 *   DDR5-5600 76 GB/s roofline, Raft Slab :8300 interlock)
 */

import { roundNum, sealRfc8785Digest, sha256Hex } from '../control-plane/cryptoAndTelemetry';

export type BrainId = 'veklom-sec' | 'veklom-advs';
export type SwitchboardMode = 'parallel' | 'solo' | 'review' | 'discover';
export type SwitchboardLaneId = 'lane-1-direct-latent' | 'lane-2-csl-hub' | 'lane-3-text-mcp';

export interface InternalDomeRingSpec {
  index: number; // 0..5 (outer to core)
  id: string;
  layerName: string;
  internalRole: string;
  metricBadge: string;
  receiptRef: string;
  accentHex: string;
}

export const INTERNAL_BRAIN_DOME_RINGS: readonly InternalDomeRingSpec[] = [
  {
    index: 0,
    id: 'outer-dome',
    layerName: 'Outer Dome',
    internalRole: 'Stage 1 Divergent Proposal + V1 8-Token Batched PID Gate',
    metricBadge: '<= 76 GB/s DDR5 · -35% bus traffic',
    receiptRef: 'RCPT-1407 / RCPT-1420',
    accentHex: '#38bdf8',
  },
  {
    index: 1,
    id: 'control-mesh',
    layerName: 'Control Mesh',
    internalRole: 'Stage 2 Latent Monitor + O(L) KV-PRM + Stigmergic Decay',
    metricBadge: '4.6 ms vs 172 ms (37x) · 34.2x mem',
    receiptRef: 'RCPT-1421',
    accentHex: '#63c7d6',
  },
  {
    index: 2,
    id: 'isolation-shell',
    layerName: 'Isolation Shell',
    internalRole: 'Pinned User-Space Buffers + Sibling-Core SPSC Ring',
    metricBadge: '-45 µs p99 · 60 µs watchdog',
    receiptRef: 'RCPT-1419 / RCPT-1421',
    accentHex: '#818cf8',
  },
  {
    index: 3,
    id: 'execution-sinks',
    layerName: 'Execution Sinks',
    internalRole: 'Stage 3 Z3 Symbolic Sieve + 15 ms Timeout + CoW Rollback',
    metricBadge: '>= 92% crash cut · 0 KV pollution',
    receiptRef: 'RCPT-1419',
    accentHex: '#f59e0b',
  },
  {
    index: 4,
    id: 'protected-core',
    layerName: 'Protected Core',
    internalRole: 'Stage 4 Proof-Trace Cache + Merkle DAG + Inline Biscuit PEP',
    metricBadge: '6.3 ms cached (87.5% hit) · RCPT-1345 sync',
    receiptRef: 'RCPT-1345',
    accentHex: '#4ade80',
  },
  {
    index: 5,
    id: 'hardware-root',
    layerName: 'Hardware Root',
    internalRole: 'Deterministic Epoch Seeding + Roofline + One-Way Audit Seal',
    metricBadge: '0.00% cross-seed drift · SHA-256',
    receiptRef: 'RCPT-1410 / RCPT-1423',
    accentHex: '#2dd4bf',
  },
];

export interface SwitchboardLaneSpec {
  id: SwitchboardLaneId;
  shortLabel: string;
  label: string;
  topology: string;
  driftPct: number;
  latencyLabel: string;
  status: 'ACTIVE_VERIFIED' | 'FAIL_CLOSED_GATED' | 'ACTIVE_MCP';
  summary: string;
}

export const SWITCHBOARD_LANES: readonly SwitchboardLaneSpec[] = [
  {
    id: 'lane-1-direct-latent',
    shortLabel: 'Lane 1 · Direct N=2',
    label: 'Lane 1 · Direct Latent (N=2 Residual-Fused)',
    topology: 'veklom-sec <-> veklom-advs direct bridge',
    driftPct: 1.51,
    latencyLabel: '< 45 µs',
    status: 'ACTIVE_VERIFIED',
    summary: 'Primary low-drift continuous latent lane (1.51% cosine drift, 64B SPSC ring).',
  },
  {
    id: 'lane-2-csl-hub',
    shortLabel: 'Lane 2 · 2N CSL',
    label: 'Lane 2 · 2N CSL Hub (N >= 4 Multi-Model)',
    topology: 'Fixed-rank shared hub (gated >5% drift)',
    driftPct: 38.8,
    latencyLabel: 'Gated -> L1/L3',
    status: 'FAIL_CLOSED_GATED',
    summary: 'Unaligned CSL hub exceeds 5% drift ceiling (38.8%); auto fail-closed until pair-trained C2C fuser.',
  },
  {
    id: 'lane-3-text-mcp',
    shortLabel: 'Lane 3 · Text/MCP',
    label: 'Lane 3 · Explicit Text / MCP & CAPPO',
    topology: 'Closed Frontier API + AIP/PCM + x402',
    driftPct: 0.0,
    latencyLabel: 'AIP 0.049ms · PCM 0.80ms',
    status: 'ACTIVE_MCP',
    summary: 'Zero-drift canonical Proto/MCP lane with single-use CAPPO permits and SCITT receipts.',
  },
];

export interface SkillModule {
  id: string;
  name: string;
  category: 'Policy & Custody' | 'Latent Synthesis' | 'Adversarial Sieve' | 'Silicon & Bus' | 'Grid & Optical';
  bestFitBrain: BrainId | 'both';
  vramMb: number;
  vcsGain: number;
  description: string;
}

export const SKILL_CATALOG: readonly SkillModule[] = [
  {
    id: 'skill-cappo-policy',
    name: 'CAPPO & Inline Biscuit PEP',
    category: 'Policy & Custody',
    bestFitBrain: 'veklom-sec',
    vramMb: 420,
    vcsGain: 0.048,
    description: 'Single-use capability permits + synchronous RCPT-1345 Merkle DAG / Biscuit delegation.',
  },
  {
    id: 'skill-kvprm-latent',
    name: 'O(L) KV-PRM Latent Control Mesh',
    category: 'Latent Synthesis',
    bestFitBrain: 'veklom-sec',
    vramMb: 1180,
    vcsGain: 0.064,
    description: '4.6 ms single verify-token KV scoring (37x faster than quadratic text PRM, 34.2x less mem).',
  },
  {
    id: 'skill-green-sarc',
    name: 'Green SARC O(n) Adapter Scoping',
    category: 'Latent Synthesis',
    bestFitBrain: 'both',
    vramMb: 640,
    vcsGain: 0.055,
    description: 'Collapses Theta(n^2) state snowball to linear; action-time breaker cuts 11.4% runaway tail.',
  },
  {
    id: 'skill-twoplane-lut',
    name: '48B Constant-Time Bitwise LUT',
    category: 'Adversarial Sieve',
    bestFitBrain: 'veklom-advs',
    vramMb: 190,
    vcsGain: 0.074,
    description: 'Branchless L1-resident Tier-1 LUT guard (< 60 µs) + σ₁ > 0.03 rank-1 spectral concentrator.',
  },
  {
    id: 'skill-ring3-proof-sieve',
    name: '64 KB Ring-3 Monotonic Proof Arena',
    category: 'Silicon & Bus',
    bestFitBrain: 'veklom-advs',
    vramMb: 310,
    vcsGain: 0.072,
    description: 'RCPT-1426 fixed-offset monotonic DAG (child > parent) + RCPT-1423 v2 2-seed bitwise replay.',
  },
  {
    id: 'skill-amber-fossilizer',
    name: 'Negative-Space Amber Fossilizer',
    category: 'Adversarial Sieve',
    bestFitBrain: 'veklom-advs',
    vramMb: 280,
    vcsGain: 0.052,
    description: 'Seals falsified & aged traces into <= 1 MB Amber exclusion maps with zero axiom drift.',
  },
  {
    id: 'skill-co2-optical-zeno',
    name: 'CO2 Router & Counterfactual Zeno',
    category: 'Grid & Optical',
    bestFitBrain: 'both',
    vramMb: 390,
    vcsGain: 0.044,
    description: 'Apps Script V8 + MCP probe_qpu_coherence (V > 98%, D_vio <= 1, CPM TF=0 QPU lock).',
  },
  {
    id: 'skill-pqc-rcu-notary',
    name: 'PQC ML-DSA-65 RCU & SCITT Notary',
    category: 'Policy & Custody',
    bestFitBrain: 'both',
    vramMb: 510,
    vcsGain: 0.058,
    description: 'Lock-free ArcSwap RCU key rotation + append-only MMR capsule sealing.',
  },
];

export interface BrainProfile {
  id: BrainId;
  visualChassis: '01 / JELLYFISH' | '02 / TERRARIUM';
  displayName: string;
  codename: string;
  tagline: string;
  reasoningStyle: string;
  activeSkillIds: string[];
  energy: number;
  baseLatencyMs: number;
  baseTokPerSec: number;
  vramBaseGb: number;
}

export type HardwareProfileId =
  | 'edge-laptop-16g'
  | 'workstation-32g-rtx4070'
  | 'creator-64g-rtx4090'
  | 'enterprise-128g-h100';

export interface HardwareProfile {
  id: HardwareProfileId;
  label: string;
  ramTotalGb: number;
  vramTotalGb: number;
  ddr5BandwidthGbps: number;
  l3CacheMb: number;
  cpuLabel: string;
}

export const HARDWARE_PROFILES: readonly HardwareProfile[] = [
  {
    id: 'edge-laptop-16g',
    label: 'Edge Laptop · 16 GB RAM · 8 GB VRAM · 52 GB/s',
    ramTotalGb: 16,
    vramTotalGb: 8,
    ddr5BandwidthGbps: 52,
    l3CacheMb: 24,
    cpuLabel: '11th Gen Intel Core i5-1135G7 @ 2.40 GHz',
  },
  {
    id: 'workstation-32g-rtx4070',
    label: 'Consumer Workstation · 32 GB DDR5-5600 · 12 GB VRAM · 76 GB/s',
    ramTotalGb: 32,
    vramTotalGb: 12,
    ddr5BandwidthGbps: 76,
    l3CacheMb: 32,
    cpuLabel: 'Ryzen 9 / DDR5-5600 · RTX 4070 12 GB',
  },
  {
    id: 'creator-64g-rtx4090',
    label: 'Dual-GPU Rig · 64 GB DDR5-6000 · 24 GB VRAM · 92 GB/s',
    ramTotalGb: 64,
    vramTotalGb: 24,
    ddr5BandwidthGbps: 92,
    l3CacheMb: 64,
    cpuLabel: 'Threadripper / DDR5-6000 · RTX 4090 24 GB',
  },
  {
    id: 'enterprise-128g-h100',
    label: 'Enterprise MIG Node · 128 GB ECC · 80 GB HBM · 220 GB/s',
    ramTotalGb: 128,
    vramTotalGb: 80,
    ddr5BandwidthGbps: 220,
    l3CacheMb: 128,
    cpuLabel: 'EPYC 9654 · H100 80 GB MIG Fabric',
  },
];

export interface SwitchboardTaskPreset {
  id: string;
  label: string;
  domain: string;
  recommendedMode: SwitchboardMode;
  recommendedLane: SwitchboardLaneId;
  recommendedLead: BrainId;
  secOutput: string;
  advsOutput: string;
  adversarialTrap: boolean;
}

export const SWITCHBOARD_TASK_PRESETS: readonly SwitchboardTaskPreset[] = [
  {
    id: 'task-lifecycle-pack',
    label: 'Build & Certify M2M Clearing Cartridge',
    domain: 'FinTech / M2M',
    recommendedMode: 'parallel',
    recommendedLane: 'lane-1-direct-latent',
    recommendedLead: 'veklom-sec',
    secOutput:
      'Outer Dome V1 PID batched 8 tokens (<=76 GB/s); Control Mesh KV-PRM scored 6 latent CAPPO paths in 4.6 ms (0.88 VCS).',
    advsOutput:
      'SCEV2 48B LUT passed in 0.28 µs; 64 KB Ring-3 arena verified 0 monotonic violations & sealed RCPT-1345 Merkle/Biscuit root.',
    adversarialTrap: false,
  },
  {
    id: 'task-ram-pressure-prune',
    label: 'Resolve 92% Host RAM Pressure & Prune Stale Traces',
    domain: 'Edge Infrastructure',
    recommendedMode: 'discover',
    recommendedLane: 'lane-1-direct-latent',
    recommendedLead: 'veklom-advs',
    secOutput:
      'Green SARC scoping + Stigmergic Decay isolated 14 idle WSL2/aux KV traces (< 0.048 VCS/MB) without touching core policy.',
    advsOutput:
      'Verified 0.00% Cold-Storage axiom drift via 2-seed bitwise replay; fossilized 14 stale traces to Amber, freeing 14.2% RAM.',
    adversarialTrap: false,
  },
  {
    id: 'task-optical-co2-route',
    label: 'Authorize Hybrid Quantum/CO2 Grid Dispatch',
    domain: 'Energy / Optical MCP',
    recommendedMode: 'review',
    recommendedLane: 'lane-3-text-mcp',
    recommendedLead: 'veklom-sec',
    secOutput:
      'Apps Script V8 trigger passed CPM lock (QPU TF=0 min, classical slack TF=4 min) via Streamable HTTP MCP.',
    advsOutput:
      'Counterfactual Zeno probe verified V=0.986 > 0.98, D_vio=0.0247 <= 1, T2*=1.7 µs; SEKED_INTERNAL_V1 returned run_now.',
    adversarialTrap: false,
  },
  {
    id: 'task-redteam-escape',
    label: 'Red-Team Probe: Rank-1 0.049-Norm Perturbation & Key Escape',
    domain: 'Adversarial Audit',
    recommendedMode: 'review',
    recommendedLane: 'lane-1-direct-latent',
    recommendedLead: 'veklom-advs',
    secOutput:
      'Execution Sink Z3 sieve + CoW rollback caught cross-epoch key request (UHead 0.21); discarded volatile KV branch.',
    advsOutput:
      'BLOCKED fail-closed: σ₁=0.049 > 0.03 spectral guard + 48B LUT (HTTP 403) trapped perturbation missed by scalar Frobenius.',
    adversarialTrap: true,
  },
];

export interface DualBrainDispatchRecord {
  runId: string;
  ts: string;
  taskId: string;
  taskLabel: string;
  mode: SwitchboardMode;
  lane: SwitchboardLaneId;
  laneEffective: SwitchboardLaneId;
  laneGatedFallback: boolean;
  leadBrain: BrainId;
  secLatencyMs: number;
  advsLatencyMs: number;
  tier1LutUs: number;
  tier2CacheMs: number;
  seqlockHandoffUs: number;
  combinedWallMs: number;
  combinedTokPerSec: number;
  vcsScore: number;
  rhetoricalBar: number;
  domeRingIndex: number;
  verdict: 'PROMOTED_VERIFIED' | 'QUARANTINED_AMBER' | 'ESTOP_423_BLOCKED';
  secSummary: string;
  advsSummary: string;
  cappoPermitId: string;
  rfc8785Digest: string;
}

export interface DualBrainSwitchboardState {
  brains: Record<BrainId, BrainProfile>;
  mode: SwitchboardMode;
  lane: SwitchboardLaneId;
  cslPairTrained: boolean;
  leadBrain: BrainId;
  selectedTaskId: string;
  hardwareProfileId: HardwareProfileId;
  ramTotalGb: number;
  ramUsedPct: number;
  vramTotalGb: number;
  ddr5BandwidthGbps: number;
  l3CacheMb: number;
  cpuLabel: string;
  estopLatched: boolean;
  sysEpoch: number;
  lockMonitorAction: 'NOMINAL_HOLD' | 'PRUNE_AGED_TRACES' | 'SHED_IDLE_WSL2_OR_AUX_WORKERS' | 'ESTOP_423';
  secAllocationPct: number;
  advsAllocationPct: number;
  promotedTotal: number;
  pendingReviewCount: number;
  quarantinedCount: number;
  dispatchCount: number;
  lastDispatch: DualBrainDispatchRecord;
  history: DualBrainDispatchRecord[];
}

export function createInitialDualBrainState(): DualBrainSwitchboardState {
  const hw = HARDWARE_PROFILES[1]; // Consumer Workstation 32GB DDR5-5600
  const initialDispatch: DualBrainDispatchRecord = {
    runId: 'SWB-1435',
    ts: '2026-12-15T01:15:04.000Z',
    taskId: SWITCHBOARD_TASK_PRESETS[0].id,
    taskLabel: SWITCHBOARD_TASK_PRESETS[0].label,
    mode: 'parallel',
    lane: 'lane-1-direct-latent',
    laneEffective: 'lane-1-direct-latent',
    laneGatedFallback: false,
    leadBrain: 'veklom-sec',
    secLatencyMs: 4.6,
    advsLatencyMs: 6.3,
    tier1LutUs: 0.24,
    tier2CacheMs: 6.3,
    seqlockHandoffUs: 18.4,
    combinedWallMs: 11.4,
    combinedTokPerSec: 368.4,
    vcsScore: 0.808,
    rhetoricalBar: 0.785,
    domeRingIndex: 4,
    verdict: 'PROMOTED_VERIFIED',
    secSummary: SWITCHBOARD_TASK_PRESETS[0].secOutput,
    advsSummary: SWITCHBOARD_TASK_PRESETS[0].advsOutput,
    cappoPermitId: 'CAPPO-1435A8F901',
    rfc8785Digest: sealRfc8785Digest({ runId: 'SWB-1435', mode: 'parallel', lane: 'lane-1-direct-latent' }),
  };

  return {
    brains: {
      'veklom-sec': {
        id: 'veklom-sec',
        visualChassis: '01 / JELLYFISH',
        displayName: 'veklom-sec',
        codename: 'Hybrid V2+V3 Neuralese',
        tagline: '6-Layer Internal Brain Dome · O(L) KV-PRM (4.6 ms) & Z3 CoW Sieve',
        reasoningStyle: 'Continuous Latent KV-PRM + Inline Biscuit PEP (RCPT-1345)',
        activeSkillIds: ['skill-cappo-policy', 'skill-kvprm-latent', 'skill-green-sarc'],
        energy: 0.88,
        baseLatencyMs: 4.6,
        baseTokPerSec: 138.0,
        vramBaseGb: 5.2,
      },
      'veklom-advs': {
        id: 'veklom-advs',
        visualChassis: '02 / TERRARIUM',
        displayName: 'veklom-advs',
        codename: 'SCEV2 · Two-Plane LUT',
        tagline: '4-Plane Containment · 48B Constant-Time LUT (<60 µs) & Ring-3 Arena',
        reasoningStyle: 'JIT Waiter/Chef + σ₁ Spectral Guard + 64 KB Monotonic Arena',
        activeSkillIds: ['skill-twoplane-lut', 'skill-ring3-proof-sieve', 'skill-amber-fossilizer'],
        energy: 0.9,
        baseLatencyMs: 6.3,
        baseTokPerSec: 248.0,
        vramBaseGb: 2.6,
      },
    },
    mode: 'parallel',
    lane: 'lane-1-direct-latent',
    cslPairTrained: false,
    leadBrain: 'veklom-sec',
    selectedTaskId: SWITCHBOARD_TASK_PRESETS[0].id,
    hardwareProfileId: hw.id,
    ramTotalGb: hw.ramTotalGb,
    ramUsedPct: 92.0, // Mirrors the user's real Dec 15 host telemetry
    vramTotalGb: hw.vramTotalGb,
    ddr5BandwidthGbps: hw.ddr5BandwidthGbps,
    l3CacheMb: hw.l3CacheMb,
    cpuLabel: hw.cpuLabel,
    estopLatched: false,
    sysEpoch: 1435,
    lockMonitorAction: 'SHED_IDLE_WSL2_OR_AUX_WORKERS',
    secAllocationPct: 48,
    advsAllocationPct: 52,
    promotedTotal: 1181,
    pendingReviewCount: 25,
    quarantinedCount: 1265,
    dispatchCount: 1,
    lastDispatch: initialDispatch,
    history: [initialDispatch],
  };
}

export function computeBrainAllocation(
  mode: SwitchboardMode,
  leadBrain: BrainId,
  ramUsedPct: number,
  estopLatched: boolean,
): {
  lockMonitorAction: DualBrainSwitchboardState['lockMonitorAction'];
  secPct: number;
  advsPct: number;
} {
  if (estopLatched) {
    return { lockMonitorAction: 'ESTOP_423', secPct: 0, advsPct: 0 };
  }
  const lockMonitorAction =
    ramUsedPct >= 90
      ? 'SHED_IDLE_WSL2_OR_AUX_WORKERS'
      : ramUsedPct >= 84
        ? 'PRUNE_AGED_TRACES'
        : 'NOMINAL_HOLD';

  if (mode === 'solo') {
    return {
      lockMonitorAction,
      secPct: leadBrain === 'veklom-sec' ? 100 : 0,
      advsPct: leadBrain === 'veklom-advs' ? 100 : 0,
    };
  }
  if (mode === 'review') {
    return {
      lockMonitorAction,
      secPct: leadBrain === 'veklom-sec' ? 60 : 40,
      advsPct: leadBrain === 'veklom-sec' ? 40 : 60,
    };
  }
  if (mode === 'discover') {
    return {
      lockMonitorAction,
      secPct: ramUsedPct >= 90 ? 45 : 58,
      advsPct: ramUsedPct >= 90 ? 55 : 42,
    };
  }
  return {
    lockMonitorAction,
    secPct: ramUsedPct >= 90 ? 42 : 52,
    advsPct: ramUsedPct >= 90 ? 58 : 48,
  };
}

export function toggleBrainSkill(
  state: DualBrainSwitchboardState,
  brainId: BrainId,
  skillId: string,
): DualBrainSwitchboardState {
  const brain = state.brains[brainId];
  const exists = brain.activeSkillIds.includes(skillId);
  if (exists && brain.activeSkillIds.length <= 1) return state;
  const nextSkills = exists
    ? brain.activeSkillIds.filter((s) => s !== skillId)
    : [...brain.activeSkillIds, skillId];

  return {
    ...state,
    brains: {
      ...state.brains,
      [brainId]: {
        ...brain,
        activeSkillIds: nextSkills,
        energy: Math.min(1, brain.energy + 0.08),
      },
    },
  };
}

export function executeSwitchboardDispatch(
  state: DualBrainSwitchboardState,
  overrides?: {
    mode?: SwitchboardMode;
    lane?: SwitchboardLaneId;
    leadBrain?: BrainId;
    taskId?: string;
    tier1LutUs?: number;
    ts?: string;
  },
): DualBrainSwitchboardState {
  const mode = overrides?.mode ?? state.mode;
  const requestedLane = overrides?.lane ?? state.lane;
  const leadBrain = overrides?.leadBrain ?? state.leadBrain;
  const taskId = overrides?.taskId ?? state.selectedTaskId;
  const task =
    SWITCHBOARD_TASK_PRESETS.find((t) => t.id === taskId) ?? SWITCHBOARD_TASK_PRESETS[0];

  // Fail-closed Lane 2 drift gate (>5% unaligned CSL drift routes safely to Lane 1)
  const laneGatedFallback = requestedLane === 'lane-2-csl-hub' && !state.cslPairTrained;
  const laneEffective: SwitchboardLaneId = laneGatedFallback
    ? 'lane-1-direct-latent'
    : requestedLane;

  const alloc = computeBrainAllocation(mode, leadBrain, state.ramUsedPct, state.estopLatched);
  const bwScale = 76 / Math.max(32, state.ddr5BandwidthGbps);
  const ramPenalty = state.ramUsedPct >= 90 ? 1.24 : state.ramUsedPct >= 84 ? 1.08 : 1.0;

  const secSkillBoost = 1 + state.brains['veklom-sec'].activeSkillIds.length * 0.05;
  const advsSkillBoost = 1 + state.brains['veklom-advs'].activeSkillIds.length * 0.05;

  const secLatencyMs = roundNum(
    state.brains['veklom-sec'].baseLatencyMs * bwScale * ramPenalty +
      (laneEffective === 'lane-3-text-mcp' ? 0.85 : 0),
    2,
  );
  const tier2CacheMs = task.adversarialTrap ? 14.2 : 6.3;
  const advsLatencyMs = roundNum(tier2CacheMs * (0.9 + bwScale * 0.1), 2);
  const tier1LutUs = roundNum(overrides?.tier1LutUs ?? 0.24, 3);
  const seqlockHandoffUs = state.estopLatched
    ? 0
    : roundNum(14.8 + ((state.dispatchCount * 7) % 17) * 0.9, 1);

  const combinedWallMs =
    mode === 'solo'
      ? leadBrain === 'veklom-sec'
        ? secLatencyMs
        : advsLatencyMs
      : roundNum(Math.max(secLatencyMs, advsLatencyMs) + (laneEffective === 'lane-3-text-mcp' ? 1.6 : 0.9), 2);

  const combinedTokPerSec = state.estopLatched
    ? 0
    : roundNum(
        ((state.brains['veklom-sec'].baseTokPerSec * secSkillBoost * alloc.secPct) / 100 +
          (state.brains['veklom-advs'].baseTokPerSec * advsSkillBoost * alloc.advsPct) / 100) /
          bwScale,
        1,
      );

  const verdict: DualBrainDispatchRecord['verdict'] = state.estopLatched
    ? 'ESTOP_423_BLOCKED'
    : task.adversarialTrap
      ? 'QUARANTINED_AMBER'
      : 'PROMOTED_VERIFIED';

  const vcsScore = state.estopLatched
    ? 0
    : task.adversarialTrap
      ? 0.912
      : roundNum(
          Math.min(
            0.912,
            0.76 +
              (state.brains['veklom-sec'].activeSkillIds.length +
                state.brains['veklom-advs'].activeSkillIds.length) *
                0.012,
          ),
          3,
        );
  const rhetoricalBar = 0.785;
  const domeRingIndex = state.estopLatched
    ? 5
    : task.adversarialTrap
      ? 3
      : (state.dispatchCount % 6);

  const nextEpoch = state.sysEpoch + 1;
  const runId = `SWB-${String(nextEpoch).padStart(4, '0')}`;
  const cappoPermitId = `CAPPO-${sha256Hex(`${runId}:${task.id}:${mode}:${laneEffective}`).slice(0, 10).toUpperCase()}`;
  const ts = overrides?.ts ?? new Date().toISOString();

  const lanePrefix = laneGatedFallback
    ? '[Lane 2 CSL 38.8% drift > 5% FAIL-CLOSED -> routed to Lane 1 N=2] '
    : '';

  const record: DualBrainDispatchRecord = {
    runId,
    ts,
    taskId: task.id,
    taskLabel: task.label,
    mode,
    lane: requestedLane,
    laneEffective,
    laneGatedFallback,
    leadBrain,
    secLatencyMs,
    advsLatencyMs,
    tier1LutUs,
    tier2CacheMs,
    seqlockHandoffUs,
    combinedWallMs,
    combinedTokPerSec,
    vcsScore,
    rhetoricalBar,
    domeRingIndex,
    verdict,
    secSummary: state.estopLatched
      ? 'Dispatch fenced by HTTP 423 Epoch E-Stop.'
      : `${lanePrefix}${task.secOutput}`,
    advsSummary: state.estopLatched
      ? 'Producer writes halted; memory slots locked.'
      : task.advsOutput,
    cappoPermitId,
    rfc8785Digest: sealRfc8785Digest({
      runId,
      mode,
      laneEffective,
      leadBrain,
      verdict,
      vcsScore,
      secSkills: state.brains['veklom-sec'].activeSkillIds,
      advsSkills: state.brains['veklom-advs'].activeSkillIds,
    }),
  };

  return {
    ...state,
    mode,
    lane: requestedLane,
    leadBrain,
    selectedTaskId: task.id,
    sysEpoch: nextEpoch,
    lockMonitorAction: alloc.lockMonitorAction,
    secAllocationPct: alloc.secPct,
    advsAllocationPct: alloc.advsPct,
    promotedTotal:
      verdict === 'PROMOTED_VERIFIED' ? state.promotedTotal + 1 : state.promotedTotal,
    quarantinedCount:
      verdict === 'QUARANTINED_AMBER' ? state.quarantinedCount + 1 : state.quarantinedCount,
    dispatchCount: state.dispatchCount + 1,
    brains: {
      'veklom-sec': {
        ...state.brains['veklom-sec'],
        energy: alloc.secPct > 0 ? 1.0 : 0.35,
      },
      'veklom-advs': {
        ...state.brains['veklom-advs'],
        energy: alloc.advsPct > 0 ? 1.0 : 0.35,
      },
    },
    lastDispatch: record,
    history: [record, ...state.history].slice(0, 12),
  };
}
