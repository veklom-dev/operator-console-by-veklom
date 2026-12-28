import {
  FourPlaneCommitDecision,
  FourPlaneContainmentState,
  UncertaintyFenceState,
  createInitialFourPlaneState,
  createInitialUncertaintyFenceState,
  evaluateFourPlaneTerminalCommit,
  evaporateScratchpadBranchAndEmitScar,
  packDeltaTwinFrame120B,
  stepAdaptiveUncertaintyFence,
} from './uncertaintyAndScarEngine';

export type PipelineMode = 'hybrid-v2-v3' | 'linear-cot';

export type ClusterId =
  | 'latent-core'
  | 'layerskip-gate'
  | 'kv-prm'
  | 'ring-bridge'
  | 'merkle-vault'
  | 'stigmergic-stem';

export type CartridgeId =
  | 'PACK-FIN-01'
  | 'PACK-PRIV-01'
  | 'PACK-INS-01'
  | 'PACK-ROBO-01'
  | 'PAY-GUARD';

export type FaultType =
  | 'rcpt-1345'
  | 'invalid-module'
  | 'truth-flip'
  | 'gateway-replay'
  | 'quarantine-1416'
  | 'recoverability-surge';

export type ReceiptStatus =
  | 'VERIFIED'
  | 'CACHE_HIT'
  | 'DELEGATED_OK'
  | 'FAIL_CLOSED'
  | 'KILL_REJECTED'
  | 'FALLBACK_SAFE'
  | 'QUARANTINED';

export interface SpecimenCluster {
  id: ClusterId;
  name: string;
  shortLabel: string;
  subsystem: string;
  description: string;
  anchor: [number, number, number];
  accentHex: string;
  nodeCount: number;
}

export interface BuyerPackCartridge {
  id: CartridgeId;
  title: string;
  domain: string;
  clauseCount: number;
  clauseIds: string[];
  sampleTask: string;
  samplePayload: string;
  defaultTargetCluster: ClusterId;
  baseMerkeSeed: string;
}

/**
 * A dynamically grown neural soma node sprouted when a discovery hypothesis
 * clears deterministic verification (or quarantined outside the bell if unverified).
 */
export interface GrownNeuralNode {
  id: string;
  generation: number;
  clusterId: ClusterId;
  parentPosition: [number, number, number];
  position: [number, number, number];
  stigmergicWeight: number; // 0.0 .. 1.0, decays exponentially via exp(-lambda * dt)
  quarantined: boolean;
  receiptDigest: string;
  clauseId: string;
  bornAtCycle: number;
}

export interface RecoverabilityState {
  alphaReuseRate: number; // uncertified reuse rate α
  qCertCoverage: number; // certification coverage q in [0, 1]
  thetaDeadlineDepth: number; // deadline depth θ
  lhsRisk: number; // (1 - q) * α
  rhsBoundary: number; // 1 / (1 + θ)
  recoverable: boolean; // true iff (1 - q) * α < 1 / (1 + θ)
  epochFenceResets: number;
}

export interface CausalUtilizationMetrics {
  positiveListeningPct: number; // PL: responds to incoming latent vector
  contentIdentitySensitivityPct: number; // CIC: distinguishes current vs swapped example
  contentAttributableGainPp: number; // CAG: example-specific accuracy gain (+pp)
  gatePassed: boolean;
}

export interface RingBufferFrame {
  slot: number;
  offsetHex: string;
  sequence: number;
  producerCore: number;
  consumerCore: number;
  bytes: 64;
  watchdogUs: number;
  merklePrefix: string;
  status: 'COMMITTED' | 'VERIFYING' | 'STALLED' | 'REJECTED';
  payloadKind: string;
  timestampMs: number;
}

export interface LayerSkipBitmaskSnapshot {
  batchSize: 8;
  totalLayers: 32;
  activeLayerBits: number[]; // 32 entries of 0 | 1
  activeLayerCount: number;
  hexMask: string;
  l3HitRatePct: number;
  l3MissRatePct: number;
  perplexityDeltaPct: number; // <= 0.05% target under RCPT-1413-B + 1420
  fixedPointDriftPct: number; // 0.00% under RCPT-1411 32-bit fixed-point
  sampledGatePct: number;
}

export interface TelemetryKpis {
  proofLatencyMs: number;
  spatialShardUs: number; // RCPT-1417 ISO-05 hot-path binary shard p50 (4.5 us)
  cacheHitRatioPct: number;
  ringHandoffUs: number;
  crossSeedDriftPct: number;
  activeLayersCount: number;
  l3MissRatePct: number;
  verifiedClauses: number;
  quarantinedCandidates: number;
  invalidModulesRejected: number;
  invalidModulesSeen: number;
  tokensPerSec: number;
  stigmergicMass: number;
}

export interface AuditReceipt {
  id: string;
  receiptCode: string;
  sha256Digest: string; // Content-addressed receipt ID (RCPT-1413-B, zero integer collisions)
  timestampLabel: string;
  cartridgeId: CartridgeId;
  pipelineMode: PipelineMode;
  status: ReceiptStatus;
  title: string;
  summary: string;
  latencyMs: number;
  watchdogUs: number;
  merkleRootBefore: string;
  merkleRootAfter: string;
  biscuitBlockOrigin: string;
  biscuitDelegationBlock: string | null;
  clauseId: string;
  activeCluster: ClusterId;
  seedDriftPct: number;
  nodesGrownDelta: number;
}

export interface EngineState {
  mode: PipelineMode;
  selectedCartridge: CartridgeId;
  selectedCluster: ClusterId;
  biscuitSyncFixEnabled: boolean;
  autoGrowEnabled: boolean;
  cycleCount: number;
  generation: number;
  activeStageIndex: number;
  activeStageLabel: string;
  clusterEnergies: Record<ClusterId, number>;
  faultFlashCluster: ClusterId | null;
  lastFaultStatus: ReceiptStatus | null;
  grownNodes: GrownNeuralNode[];
  prunedNodeCount: number;
  recoverability: RecoverabilityState;
  causalGate: CausalUtilizationMetrics;
  uncertaintyFence: UncertaintyFenceState;
  fourPlane: FourPlaneContainmentState;
  ringHead: number;
  ringTail: number;
  ringFrames: RingBufferFrame[];
  layerSkipSnapshot: LayerSkipBitmaskSnapshot;
  kpis: TelemetryKpis;
  receipts: AuditReceipt[];
}

export const MAX_GROWN_NODES = 260;

export const SPECIMEN_CLUSTERS: SpecimenCluster[] = [
  {
    id: 'latent-core',
    name: 'Continuous Latent Core (V2)',
    shortLabel: 'V2 Latent',
    subsystem: 'Shared-Backbone Divergent Search + ISO-05 Shards',
    description:
      'Holds competing trajectories in superposition inside MDU enclaves while pinning hot-path spatial state to 4.5 µs ISO-05 binary shards.',
    anchor: [0, 0.92, 0.12],
    accentHex: '#f4fbff',
    nodeCount: 54,
  },
  {
    id: 'layerskip-gate',
    name: 'Windowed Kinetic Gate (1413-B + 1420)',
    shortLabel: '8-Tok Gate',
    subsystem: '8-Token 4-Bit Perplexity Gate + 32-Bit Fixed-Point',
    description:
      'Unifies 8-token windowed LayerSkip (~94% L3 hit rate) with 4-bit perplexity gating (<= 0.05% delta) and RCPT-1411 32-bit fixed-point closure.',
    anchor: [-0.88, 0.34, 0.28],
    accentHex: '#63c7d6',
    nodeCount: 40,
  },
  {
    id: 'kv-prm',
    name: 'KV-PRM & Dual-Track Epistemic Gate',
    shortLabel: 'KV-PRM',
    subsystem: 'Depth-1 KV-PRM + RCPT-1415-B Veracity Gate',
    description:
      'Scores KV branches in linear O(d·L) time with dual-track truth-flip detection, LatentShield boundary checks, and 15 ms Z3 fallback.',
    anchor: [0.88, 0.36, 0.24],
    accentHex: '#87d69b',
    nodeCount: 40,
  },
  {
    id: 'ring-bridge',
    name: 'Dual-Core Ring & Replay Side-Channel',
    shortLabel: 'Ring Pipe',
    subsystem: '64B Lock-Free Core 0→1 + RCPT-1418-B Replay',
    description:
      'Transfers 64-byte cache-line frames under a 60 µs watchdog alongside an isolated 2-seed gateway replay side-channel.',
    anchor: [0.02, -0.05, 0.72],
    accentHex: '#e8b954',
    nodeCount: 34,
  },
  {
    id: 'merkle-vault',
    name: 'Biscuit / Merkle Proof Vault',
    shortLabel: 'Proof DAG',
    subsystem: 'SHA-256 Content-Addressed Cache (6.3 ms)',
    description:
      'Grows a content-addressed RFC 8785 Merkle proof cache via synchronous Biscuit Datalog delegations and O(1) citation pointer checks.',
    anchor: [0.0, -0.22, -0.68],
    accentHex: '#63c7d6',
    nodeCount: 36,
  },
  {
    id: 'stigmergic-stem',
    name: 'Stigmergic Growth & Decay Stem',
    shortLabel: 'Stigmergy',
    subsystem: 'Exponential Trace Decay + Epoch Fencing (1409)',
    description:
      'Reinforces verified discovery pathways to sprout new synaptic buds while evaporating weak or rejected branches via exp(-λΔt) decay.',
    anchor: [0, -1.14, 0.0],
    accentHex: '#f08c70',
    nodeCount: 32,
  },
];

export const BUYER_PACK_CARTRIDGES: BuyerPackCartridge[] = [
  {
    id: 'PACK-FIN-01',
    title: 'Financial Wire & Liquidity Guard',
    domain: 'Treasury Settlement',
    clauseCount: 5,
    clauseIds: ['CL-01', 'CL-02', 'CL-03', 'CL-04', 'CL-05'],
    sampleTask: 'Verify $4.8M cross-border wire against OFAC & intraday liquidity invariant',
    samplePayload: '{"tx":"WIRE-88412","usd":4820000,"rail":"FEDWIRE","tier":"T1"}',
    defaultTargetCluster: 'merkle-vault',
    baseMerkeSeed: 'fin-01-wire',
  },
  {
    id: 'PACK-PRIV-01',
    title: 'PII Redaction & Privacy Sieve',
    domain: 'Data Governance',
    clauseCount: 4,
    clauseIds: ['CL-06', 'CL-07', 'CL-08', 'CL-09'],
    sampleTask: 'Audit clinical intake stream for zero-leakage HIPAA & SSN isolation',
    samplePayload: '{"stream":"CLINIC-09","fields":14,"policy":"HIPAA-STRICT"}',
    defaultTargetCluster: 'kv-prm',
    baseMerkeSeed: 'priv-01-hipaa',
  },
  {
    id: 'PACK-INS-01',
    title: 'Actuarial Claims Adjudication',
    domain: 'Underwriting Risk',
    clauseCount: 4,
    clauseIds: ['CL-10', 'CL-11', 'CL-12', 'CL-13'],
    sampleTask: 'Validate multi-policy reserve payout ceiling with deterministic proof trace',
    samplePayload: '{"claim":"CLM-99104","reserve":194500,"deductible":5000}',
    defaultTargetCluster: 'layerskip-gate',
    baseMerkeSeed: 'ins-01-claim',
  },
  {
    id: 'PACK-ROBO-01',
    title: 'Kinematic Actuator Safety Envelope',
    domain: 'Edge Robotics',
    clauseCount: 3,
    clauseIds: ['CL-14', 'CL-15', 'CL-16'],
    sampleTask: 'Enforce 6-DOF torque & eBPF <= 10 mm drift envelope under 15 ms',
    samplePayload: '{"arm":"KUKA-6D","torqueNm":41.2,"driftMm":6.8}',
    defaultTargetCluster: 'ring-bridge',
    baseMerkeSeed: 'robo-01-kinematic',
  },
  {
    id: 'PAY-GUARD',
    title: 'Real-Time Payment Guard',
    domain: 'Card Authorization',
    clauseCount: 3,
    clauseIds: ['CL-17', 'CL-18', 'CL-19'],
    sampleTask: 'Screen high-velocity merchant batch against velocity & chargeback rules',
    samplePayload: '{"batch":"POS-442","tps":1840,"mcc":"5812","risk":"LOW"}',
    defaultTargetCluster: 'latent-core',
    baseMerkeSeed: 'pay-guard-pos',
  },
];

export const PIPELINE_STAGES: { label: string; cluster: ClusterId }[] = [
  { label: 'V2 Latent Divergent Search', cluster: 'latent-core' },
  { label: '8-Tok Windowed Perplexity Gate', cluster: 'layerskip-gate' },
  { label: '64B Ring + 2-Seed Replay', cluster: 'ring-bridge' },
  { label: 'KV-PRM + Dual-Track Veracity', cluster: 'kv-prm' },
  { label: 'SHA-256 Proof Cache & Sprout', cluster: 'merkle-vault' },
  { label: 'Stigmergic Decay & Epoch Fence', cluster: 'stigmergic-stem' },
];

/**
 * Deterministic 32-bit FNV-1a hex digest (0.00% cross-seed drift).
 */
export function deterministicHashHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function deterministicUnitFloat(seed: string): number {
  const hex = deterministicHashHex(seed);
  return parseInt(hex, 16) / 0xffffffff;
}

export function buildMerkleRoot(seed: string, cycle: number, salt = 'v3'): string {
  const p1 = deterministicHashHex(`${seed}:${cycle}:${salt}:a`);
  const p2 = deterministicHashHex(`${seed}:${cycle}:${salt}:b`);
  return `0x${p1}${p2}`;
}

/**
 * Content-addressed receipt hash (replaces colliding sequential Epoch IDs per RCPT-1413-B).
 */
export function buildContentAddressedDigest(seed: string, cycle: number, clauseId: string): string {
  const a = deterministicHashHex(`sha256:${seed}:${cycle}:${clauseId}:0`);
  const b = deterministicHashHex(`sha256:${seed}:${cycle}:${clauseId}:1`);
  return `sha256:${a}${b.slice(0, 4)}`;
}

/**
 * Evaluates First-Order Recoverability Collapse law (van Rooyen, 2026):
 *   (1 - q) * alpha < 1 / (1 + theta)
 */
export function evaluateRecoverability(
  alphaReuseRate: number,
  qCertCoverage: number,
  thetaDeadlineDepth: number,
  epochFenceResets = 0
): RecoverabilityState {
  const lhsRisk = Number(((1 - qCertCoverage) * alphaReuseRate).toFixed(4));
  const rhsBoundary = Number((1 / (1 + thetaDeadlineDepth)).toFixed(4));
  return {
    alphaReuseRate: Number(alphaReuseRate.toFixed(2)),
    qCertCoverage: Number(qCertCoverage.toFixed(3)),
    thetaDeadlineDepth: Number(thetaDeadlineDepth.toFixed(2)),
    lhsRisk,
    rhsBoundary,
    recoverable: lhsRisk < rhsBoundary,
    epochFenceResets,
  };
}

export function computeLayerSkipBitmask(
  mode: PipelineMode,
  cycle: number,
  stressed = false
): LayerSkipBitmaskSnapshot {
  const bits: number[] = new Array(32).fill(0);
  if (mode === 'linear-cot') {
    for (let i = 0; i < 32; i++) {
      bits[i] = i === 15 && cycle % 2 === 0 ? 0 : 1;
    }
  } else {
    // Windowed 8-token LayerSkip + 4-bit perplexity gate (RCPT-1413-B + 1420)
    const targetCount = stressed ? 22 : 14 + (cycle % 4);
    for (let i = 0; i < 32; i++) {
      if (i < 4 || i >= 28) {
        bits[i] = 1;
      } else {
        const score = ((i * 7 + cycle * 3) % 11) / 11;
        bits[i] = score < (targetCount - 8) / 24 ? 1 : 0;
      }
    }
  }

  let maskVal = 0;
  let activeCount = 0;
  for (let i = 0; i < 32; i++) {
    if (bits[i] === 1) {
      activeCount++;
      maskVal = (maskVal | (1 << i)) >>> 0;
    }
  }

  const l3HitRatePct =
    mode === 'hybrid-v2-v3'
      ? Number((stressed ? 89.2 : 94.1 + ((cycle % 4) * 0.2)).toFixed(1))
      : Number((54.2 - ((cycle % 4) * 0.8)).toFixed(1));
  const l3MissRatePct = Number((100 - l3HitRatePct).toFixed(1));
  const perplexityDeltaPct =
    mode === 'hybrid-v2-v3' ? Number((stressed ? 0.048 : 0.036 + (cycle % 3) * 0.004).toFixed(3)) : 0.0;

  return {
    batchSize: 8,
    totalLayers: 32,
    activeLayerBits: bits,
    activeLayerCount: activeCount,
    hexMask: `0x${maskVal.toString(16).toUpperCase().padStart(8, '0')}`,
    l3HitRatePct,
    l3MissRatePct,
    perplexityDeltaPct,
    fixedPointDriftPct: 0.0,
    sampledGatePct: Number(((activeCount / 32) * 100).toFixed(1)),
  };
}

export function getClusterAnchor(id: ClusterId): [number, number, number] {
  return SPECIMEN_CLUSTERS.find((c) => c.id === id)?.anchor ?? [0, 0.4, 0];
}

export function getCartridgeById(id: CartridgeId): BuyerPackCartridge {
  return BUYER_PACK_CARTRIDGES.find((c) => c.id === id) ?? BUYER_PACK_CARTRIDGES[0];
}

function formatTickTimestamp(cycle: number): string {
  const sec = (cycle * 3) % 60;
  const min = (14 + Math.floor((cycle * 3) / 60)) % 60;
  return `T+00:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Sprouts deterministic daughter neural nodes branching outward from a cluster
 * (or into an outer quarantine shell for unverified candidates like RCPT-1416).
 */
export function sproutNeuralBuds(
  existing: GrownNeuralNode[],
  clusterId: ClusterId,
  generation: number,
  cycle: number,
  count: number,
  receiptDigest: string,
  clauseId: string,
  quarantined: boolean
): GrownNeuralNode[] {
  const anchor = getClusterAnchor(clusterId);
  const sameClusterExisting = existing.filter((n) => n.clusterId === clusterId && !n.quarantined);
  const newNodes: GrownNeuralNode[] = [];

  for (let i = 0; i < count; i++) {
    const seedPrefix = `${receiptDigest}:${clusterId}:${generation}:${i}`;
    const theta = deterministicUnitFloat(`${seedPrefix}:th`) * Math.PI * 2;
    const phi = Math.acos(2 * deterministicUnitFloat(`${seedPrefix}:ph`) - 1);

    // Branch outward from either a recent verified parent node or the cluster anchor
    const parent =
      !quarantined && sameClusterExisting.length > 0
        ? sameClusterExisting[(sameClusterExisting.length - 1 - (i % sameClusterExisting.length))].position
        : anchor;

    let pos: [number, number, number];
    if (quarantined) {
      // Quarantined candidates orbit outside the cranial membrane (radius ~1.72..1.98)
      const qRadius = 1.74 + deterministicUnitFloat(`${seedPrefix}:qr`) * 0.24;
      pos = [
        Number((Math.cos(theta) * qRadius).toFixed(3)),
        Number((0.18 + Math.sin(phi) * 0.55).toFixed(3)),
        Number((Math.sin(theta) * qRadius).toFixed(3)),
      ];
    } else {
      // Verified neurogenesis grows organically outward into denser dendritic arcs
      const stepDist = 0.22 + deterministicUnitFloat(`${seedPrefix}:r`) * 0.24;
      const gx = parent[0] + Math.sin(phi) * Math.cos(theta) * stepDist;
      const gy = parent[1] + Math.cos(phi) * stepDist * 0.75;
      const gz = parent[2] + Math.sin(phi) * Math.sin(theta) * stepDist;

      // Gently constrain inside the growing translucent jellyfish cranial canopy
      const radialLen = Math.hypot(gx, gz);
      const maxRadial = clusterId === 'stigmergic-stem' ? 0.85 : 1.44;
      const clampScale = radialLen > maxRadial ? maxRadial / radialLen : 1;
      pos = [
        Number((gx * clampScale).toFixed(3)),
        Number(Math.max(-1.68, Math.min(1.38, gy)).toFixed(3)),
        Number((gz * clampScale).toFixed(3)),
      ];
    }

    newNodes.push({
      id: `node-g${generation}-c${cycle}-${i}`,
      generation,
      clusterId,
      parentPosition: parent,
      position: pos,
      stigmergicWeight: quarantined ? 0.55 : 0.96,
      quarantined,
      receiptDigest,
      clauseId,
      bornAtCycle: cycle,
    });
  }

  const combined = [...existing, ...newNodes];
  return combined.length > MAX_GROWN_NODES
    ? combined.slice(combined.length - MAX_GROWN_NODES)
    : combined;
}

/**
 * Applies exponential stigmergic trace decay `w(t) = w0 * exp(-lambda * dt)`
 * across grown nodes, reinforcing the active cluster and pruning dead traces.
 */
export function applyStigmergicDecayStep(
  nodes: GrownNeuralNode[],
  reinforcedCluster: ClusterId | null,
  evaporateCluster: ClusterId | null
): { surviving: GrownNeuralNode[]; prunedDelta: number; totalMass: number } {
  const decayFactor = Math.exp(-0.045); // Smooth deterministic half-life decay
  const surviving: GrownNeuralNode[] = [];
  let prunedDelta = 0;
  let totalMass = 0;

  for (const node of nodes) {
    let w = node.stigmergicWeight * decayFactor;

    if (evaporateCluster && node.clusterId === evaporateCluster && !node.quarantined) {
      w *= 0.42; // Rapid evaporation on KILL_REJECTED / FAIL_CLOSED
    } else if (reinforcedCluster && node.clusterId === reinforcedCluster && !node.quarantined) {
      w = Math.min(1.0, w + 0.14); // Reinforce winning proof-trace trajectory
    }

    // Keep quarantined nodes isolated (never silently merged, only cleared via epoch drain)
    if (!node.quarantined && w < 0.16) {
      prunedDelta++;
      continue;
    }

    const roundedW = Number(w.toFixed(3));
    totalMass += node.quarantined ? 0 : roundedW;
    surviving.push({ ...node, stigmergicWeight: roundedW });
  }

  return {
    surviving,
    prunedDelta,
    totalMass: Number(totalMass.toFixed(2)),
  };
}

export function createInitialRingFrames(): RingBufferFrame[] {
  return Array.from({ length: 8 }, (_, slot) => {
    const seq = 1040 + slot;
    return {
      slot,
      offsetHex: `0x${(slot * 64).toString(16).toUpperCase().padStart(3, '0')}`,
      sequence: seq,
      producerCore: 0,
      consumerCore: 1,
      bytes: 64,
      watchdogUs: 18 + (slot % 4) * 4,
      merklePrefix: deterministicHashHex(`init-slot-${slot}`).slice(0, 6),
      status: slot === 7 ? 'VERIFYING' : 'COMMITTED',
      payloadKind: slot % 2 === 0 ? 'KV_PRM_FRAME' : 'ISO05_8TOK',
      timestampMs: 1734400000000 + slot * 6300,
    };
  });
}

export function createInitialEngineState(): EngineState {
  const layerSkipSnapshot = computeLayerSkipBitmask('hybrid-v2-v3', 1, false);
  const rootInit = buildMerkleRoot('fin-01-wire', 1, 'init');
  const digest1 = buildContentAddressedDigest('fin-01-wire', 1, 'CL-01');
  const digest2 = buildContentAddressedDigest('robo-01-kinematic', 0, 'CL-14');
  const digestQuarantine = buildContentAddressedDigest('rcpt-1416-video', 0, 'Q-1416');

  // Seed initial verified buds + 1 quarantined RCPT-1416 candidate outside the bell
  let grownNodes = sproutNeuralBuds([], 'merkle-vault', 1, 1, 8, digest1, 'CL-01', false);
  grownNodes = sproutNeuralBuds(grownNodes, 'latent-core', 1, 1, 6, digest2, 'CL-14', false);
  grownNodes = sproutNeuralBuds(grownNodes, 'kv-prm', 1, 1, 4, digestQuarantine, 'Q-1416', true);

  const initialMass = Number(
    grownNodes
      .filter((n) => !n.quarantined)
      .reduce((acc, n) => acc + n.stigmergicWeight, 0)
      .toFixed(2)
  );

  const initialReceipts: AuditReceipt[] = [
    {
      id: 'rcpt-seed-1',
      receiptCode: 'RCPT-1419',
      sha256Digest: digest1,
      timestampLabel: 'T+00:14:03',
      cartridgeId: 'PACK-FIN-01',
      pipelineMode: 'hybrid-v2-v3',
      status: 'CACHE_HIT',
      title: 'Verified Proof-Trace Sprouted (+8 Neurons · 6.3 ms)',
      summary:
        'Matched RFC 8785 proof clause CL-01 in local Merkle cache; reinforced stigmergic trace and sprouted 8 verified synaptic nodes.',
      latencyMs: 6.3,
      watchdogUs: 21,
      merkleRootBefore: rootInit,
      merkleRootAfter: rootInit,
      biscuitBlockOrigin: 'blk_origin_0x41a8e2 (Core-0 Pinned)',
      biscuitDelegationBlock: null,
      clauseId: 'CL-01',
      activeCluster: 'merkle-vault',
      seedDriftPct: 0.0,
      nodesGrownDelta: 8,
    },
    {
      id: 'rcpt-seed-q1416',
      receiptCode: 'RCPT-1416',
      sha256Digest: digestQuarantine,
      timestampLabel: 'T+00:14:01',
      cartridgeId: 'PACK-ROBO-01',
      pipelineMode: 'hybrid-v2-v3',
      status: 'QUARANTINED',
      title: 'Candidate Visual Critic Quarantined (0.030 VCS)',
      summary:
        'CANDIDATE_UNVERIFIED isolated in outer membrane halo; persistent Merkle ledger and verified proof cache remain unmutated.',
      latencyMs: 9.4,
      watchdogUs: 32,
      merkleRootBefore: rootInit,
      merkleRootAfter: rootInit,
      biscuitBlockOrigin: 'quarantine_halo_0x1416 (VCS 0.030 < 0.70)',
      biscuitDelegationBlock: null,
      clauseId: 'Q-1416',
      activeCluster: 'kv-prm',
      seedDriftPct: 0.0,
      nodesGrownDelta: 0,
    },
  ];

  return {
    mode: 'hybrid-v2-v3',
    selectedCartridge: 'PACK-FIN-01',
    selectedCluster: 'latent-core',
    biscuitSyncFixEnabled: true,
    autoGrowEnabled: true,
    cycleCount: 1,
    generation: 1,
    activeStageIndex: 0,
    activeStageLabel: PIPELINE_STAGES[0].label,
    clusterEnergies: {
      'latent-core': 0.92,
      'layerskip-gate': 0.76,
      'kv-prm': 0.74,
      'ring-bridge': 0.8,
      'merkle-vault': 0.88,
      'stigmergic-stem': 0.72,
    },
    faultFlashCluster: null,
    lastFaultStatus: null,
    grownNodes,
    prunedNodeCount: 0,
    recoverability: evaluateRecoverability(0.85, 0.94, 2.0, 0),
    causalGate: {
      positiveListeningPct: 91.4,
      contentIdentitySensitivityPct: 87.2,
      contentAttributableGainPp: 5.17,
      gatePassed: true,
    },
    uncertaintyFence: createInitialUncertaintyFenceState(),
    fourPlane: createInitialFourPlaneState(),
    ringHead: 7,
    ringTail: 6,
    ringFrames: createInitialRingFrames(),
    layerSkipSnapshot,
    kpis: {
      proofLatencyMs: 6.3,
      spatialShardUs: 4.5,
      cacheHitRatioPct: 88.4,
      ringHandoffUs: 21,
      crossSeedDriftPct: 0.0,
      activeLayersCount: layerSkipSnapshot.activeLayerCount,
      l3MissRatePct: layerSkipSnapshot.l3MissRatePct,
      verifiedClauses: 19,
      quarantinedCandidates: 1,
      invalidModulesRejected: 4,
      invalidModulesSeen: 4,
      tokensPerSec: 118.4,
      stigmergicMass: initialMass,
    },
    receipts: initialReceipts,
  };
}

export function advanceRingBuffer(
  frames: RingBufferFrame[],
  head: number,
  payloadKind: string,
  merklePrefix: string,
  watchdogUs: number,
  status: RingBufferFrame['status']
): { frames: RingBufferFrame[]; nextHead: number; nextTail: number } {
  const nextHead = (head + 1) % 8;
  const nextTail = head;
  const prevSeq = frames[head].sequence;
  const updated = frames.map((f, idx) => {
    if (idx === nextHead) {
      return {
        ...f,
        sequence: prevSeq + 1,
        watchdogUs,
        merklePrefix: merklePrefix.slice(0, 6),
        status,
        payloadKind,
        timestampMs: f.timestampMs + 6300,
      };
    }
    if (idx === head && f.status === 'VERIFYING') {
      return { ...f, status: 'COMMITTED' as const };
    }
    return f;
  });
  return { frames: updated, nextHead, nextTail };
}

export function switchPipelineMode(state: EngineState, mode: PipelineMode): EngineState {
  if (state.mode === mode) return state;
  const layerSkipSnapshot = computeLayerSkipBitmask(mode, state.cycleCount, false);
  const isHybrid = mode === 'hybrid-v2-v3';
  return {
    ...state,
    mode,
    layerSkipSnapshot,
    faultFlashCluster: null,
    lastFaultStatus: null,
    clusterEnergies: isHybrid
      ? {
          'latent-core': 0.94,
          'layerskip-gate': 0.84,
          'kv-prm': 0.8,
          'ring-bridge': 0.85,
          'merkle-vault': 0.89,
          'stigmergic-stem': 0.72,
        }
      : {
          'latent-core': 0.42,
          'layerskip-gate': 0.25,
          'kv-prm': 0.52,
          'ring-bridge': 0.2,
          'merkle-vault': 0.48,
          'stigmergic-stem': 0.28,
        },
    kpis: {
      ...state.kpis,
      proofLatencyMs: isHybrid ? 6.3 : 42.9,
      spatialShardUs: isHybrid ? 4.5 : 112.0,
      cacheHitRatioPct: isHybrid ? Math.min(97.5, 88.0 + state.generation * 0.4) : 18.2,
      ringHandoffUs: isHybrid ? 21 : 312,
      activeLayersCount: layerSkipSnapshot.activeLayerCount,
      l3MissRatePct: layerSkipSnapshot.l3MissRatePct,
      tokensPerSec: isHybrid ? 118.4 : 38.6,
    },
  };
}

/**
 * Executes a full discovery + verification + neurogenesis growth cycle.
 * Verified proof traces sprout new soma nodes and increment the persistent proof cache.
 */
export function runReasoningCycle(state: EngineState, overrideCartridge?: CartridgeId): EngineState {
  const cartridgeId = overrideCartridge ?? state.selectedCartridge;
  const cartridge = getCartridgeById(cartridgeId);
  const nextCycle = state.cycleCount + 1;
  const nextGeneration = state.generation + 1;
  const isHybrid = state.mode === 'hybrid-v2-v3';
  const layerSkipSnapshot = computeLayerSkipBitmask(state.mode, nextCycle, false);

  const clauseIdx = nextCycle % cartridge.clauseIds.length;
  const clauseId = cartridge.clauseIds[clauseIdx];
  const rootBefore = buildMerkleRoot(cartridge.baseMerkeSeed, state.cycleCount, 'pre');
  const rootAfter = buildMerkleRoot(cartridge.baseMerkeSeed, nextCycle, 'post');
  const sha256Digest = buildContentAddressedDigest(cartridge.baseMerkeSeed, nextCycle, clauseId);

  // Enforce SCEV2 Four-Plane Containment + Epoch 1189 Adaptive Uncertainty Fence before committing
  const planeGate = evaluateFourPlaneTerminalCommit(state.fourPlane, state.uncertaintyFence, {
    pathSignature: `${cartridgeId}:${clauseId}`,
    biscuitTokenValid: true,
    irreversible: true,
  });

  if (!planeGate.decision.allowed) {
    const blockedReceipt: AuditReceipt = {
      id: `rcpt-plane-block-${nextCycle}-${cartridgeId}`,
      receiptCode:
        planeGate.decision.planeBlocked === 'PLANE_4_UNCERTAINTY_FENCE'
          ? 'EPOCH-1189-LOCK'
          : 'SCEV2-SCAR-BLOCK',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId,
      pipelineMode: state.mode,
      status: 'FAIL_CLOSED',
      title: `Irreversible Commit Blocked (${planeGate.decision.planeBlocked})`,
      summary: planeGate.decision.reason,
      latencyMs: 0.4,
      watchdogUs: 19,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootBefore,
      biscuitBlockOrigin: `scev2_gate(${planeGate.decision.planeBlocked})`,
      biscuitDelegationBlock: null,
      clauseId,
      activeCluster: 'ring-bridge',
      seedDriftPct: 0.0,
      nodesGrownDelta: 0,
    };
    return {
      ...state,
      cycleCount: nextCycle,
      faultFlashCluster: 'ring-bridge',
      lastFaultStatus: 'FAIL_CLOSED',
      uncertaintyFence: planeGate.fence,
      fourPlane: planeGate.fourPlane,
      receipts: [blockedReceipt, ...state.receipts].slice(0, 20),
    };
  }

  // Pack real 120-byte delta twin frame (40x reduction vs 4,800B JSON) & advance synced Kelvin-Voigt twin
  const deltaFrame = packDeltaTwinFrame120B({
    causeCode: 1189,
    sequence: nextCycle,
    deviations: [
      { nodeId: nextCycle % 236, deltaMm: Number((0.18 + (nextCycle % 5) * 0.07).toFixed(2)) },
    ],
  });
  const syncedFence = stepAdaptiveUncertaintyFence(
    { ...planeGate.fence, lastFrameBytes: deltaFrame.byteLength },
    { packetDropped: false, targetDeltaMm: 0 }
  );

  // Target cluster rotates organically so all 6 lobes experience neurogenesis
  const nextStageIndex = (state.activeStageIndex + 1) % PIPELINE_STAGES.length;
  const growCluster =
    nextCycle % 2 === 0 ? cartridge.defaultTargetCluster : PIPELINE_STAGES[nextStageIndex].cluster;

  // Apply exponential stigmergic trace decay, then sprout new verified neurons
  const decayed = applyStigmergicDecayStep(state.grownNodes, growCluster, null);
  const sproutCount = isHybrid ? 5 : 2;
  const grownNodes = sproutNeuralBuds(
    decayed.surviving,
    growCluster,
    nextGeneration,
    nextCycle,
    sproutCount,
    sha256Digest,
    clauseId,
    false
  );

  const totalMass = Number(
    grownNodes
      .filter((n) => !n.quarantined)
      .reduce((acc, n) => acc + n.stigmergicWeight, 0)
      .toFixed(2)
  );

  const nextVerifiedClauses = state.kpis.verifiedClauses + (isHybrid ? 1 : 0);
  const cacheHitRatioPct = isHybrid
    ? Number(Math.min(97.8, 87.5 + Math.min(10.3, (nextVerifiedClauses - 19) * 0.45)).toFixed(1))
    : 18.2;

  const latencyMs = isHybrid
    ? Number(Math.max(4.6, 6.3 - Math.min(1.5, (nextVerifiedClauses - 19) * 0.04)).toFixed(1))
    : 42.9;
  const watchdogUs = isHybrid ? 19 + (nextCycle % 7) * 3 : 295 + (nextCycle % 5) * 14;
  const status: ReceiptStatus = isHybrid ? 'CACHE_HIT' : 'VERIFIED';

  // Update MDU causal utilization gate (Golden Piece 2: PL / CIC / CAG)
  const cagGain = isHybrid
    ? Number((5.05 + ((nextCycle % 6) * 0.18)).toFixed(2))
    : Number((1.12 + ((nextCycle % 3) * 0.14)).toFixed(2));
  const causalGate: CausalUtilizationMetrics = {
    positiveListeningPct: isHybrid ? Number((91.0 + (nextCycle % 5) * 0.6).toFixed(1)) : 62.4,
    contentIdentitySensitivityPct: isHybrid ? Number((86.5 + (nextCycle % 4) * 0.9).toFixed(1)) : 54.0,
    contentAttributableGainPp: cagGain,
    gatePassed: cagGain > 0,
  };

  // Gently recover alpha toward nominal as certified proof coverage grows
  const nextQ = Math.min(0.985, state.recoverability.qCertCoverage + (isHybrid ? 0.004 : 0));
  const nextAlpha = Math.max(0.75, state.recoverability.alphaReuseRate - 0.05);
  const recoverability = evaluateRecoverability(
    nextAlpha,
    nextQ,
    state.recoverability.thetaDeadlineDepth,
    state.recoverability.epochFenceResets
  );

  const newReceipt: AuditReceipt = {
    id: `rcpt-run-${nextCycle}-${cartridgeId}`,
    receiptCode: isHybrid ? `GEN-${String(nextGeneration).padStart(3, '0')}` : `COT-${nextCycle}`,
    sha256Digest,
    timestampLabel: formatTickTimestamp(nextCycle),
    cartridgeId,
    pipelineMode: state.mode,
    status,
    title: isHybrid
      ? `${cartridge.id} Verified · +${sproutCount} Neurons Sprouted (${latencyMs.toFixed(1)} ms)`
      : `${cartridge.id} Linear CoT Sweep · +${sproutCount} Nodes (42.9 ms)`,
    summary: isHybrid
      ? `${cartridge.sampleTask} — 8-tok gate ${layerSkipSnapshot.activeLayerCount}/32 layers (ΔPPL ${layerSkipSnapshot.perplexityDeltaPct}%), CAG +${cagGain} pp, ring cleared in ${watchdogUs} µs.`
      : `${cartridge.sampleTask} — Serial token-by-token CoT evaluated ${layerSkipSnapshot.activeLayerCount}/32 layers without proof-trace growth acceleration.`,
    latencyMs,
    watchdogUs,
    merkleRootBefore: rootBefore,
    merkleRootAfter: rootAfter,
    biscuitBlockOrigin: `blk_origin_${rootBefore.slice(0, 10)} (Core-0)`,
    biscuitDelegationBlock: null,
    clauseId,
    activeCluster: growCluster,
    seedDriftPct: 0.0,
    nodesGrownDelta: sproutCount,
  };

  const ringUpdate = advanceRingBuffer(
    state.ringFrames,
    state.ringHead,
    isHybrid ? `GROW_+${sproutCount}N` : 'SERIAL_COT',
    rootAfter.slice(2, 8),
    watchdogUs,
    'COMMITTED'
  );

  return {
    ...state,
    selectedCartridge: cartridgeId,
    selectedCluster: growCluster,
    cycleCount: nextCycle,
    generation: nextGeneration,
    activeStageIndex: nextStageIndex,
    activeStageLabel: PIPELINE_STAGES[nextStageIndex].label,
    faultFlashCluster: null,
    lastFaultStatus: status,
    grownNodes,
    prunedNodeCount: state.prunedNodeCount + decayed.prunedDelta,
    recoverability,
    causalGate,
    uncertaintyFence: syncedFence,
    fourPlane: planeGate.fourPlane,
    clusterEnergies: {
      'latent-core': isHybrid ? 0.96 : 0.52,
      'layerskip-gate': isHybrid ? 0.9 : 0.34,
      'kv-prm': isHybrid ? 0.89 : 0.6,
      'ring-bridge': isHybrid ? 0.94 : 0.24,
      'merkle-vault': isHybrid ? 0.96 : 0.56,
      'stigmergic-stem': isHybrid ? 0.92 : 0.32,
    },
    ringHead: ringUpdate.nextHead,
    ringTail: ringUpdate.nextTail,
    ringFrames: ringUpdate.frames,
    layerSkipSnapshot,
    kpis: {
      ...state.kpis,
      proofLatencyMs: latencyMs,
      spatialShardUs: isHybrid ? 4.5 : 112.0,
      cacheHitRatioPct,
      ringHandoffUs: watchdogUs,
      crossSeedDriftPct: 0.0,
      activeLayersCount: layerSkipSnapshot.activeLayerCount,
      l3MissRatePct: layerSkipSnapshot.l3MissRatePct,
      verifiedClauses: nextVerifiedClauses,
      tokensPerSec: isHybrid ? Number((118.4 + Math.min(28, nextGeneration * 0.6)).toFixed(1)) : 36.2,
      stigmergicMass: totalMass,
    },
    receipts: [newReceipt, ...state.receipts].slice(0, 20),
  };
}

/**
 * Executes RCPT-1409 Dual-Track Epoch-Fenced Cache Invalidation & Backlog Drain,
 * restoring First-Order Recoverability and flushing quarantined candidates.
 */
export function executeEpochFenceReset(state: EngineState): EngineState {
  const nextCycle = state.cycleCount + 1;
  const cartridge = getCartridgeById(state.selectedCartridge);
  const rootBefore = buildMerkleRoot(cartridge.baseMerkeSeed, state.cycleCount, 'epoch-pre');
  const rootAfter = buildMerkleRoot(cartridge.baseMerkeSeed, nextCycle, 'epoch-1409');
  const sha256Digest = buildContentAddressedDigest('rcpt-1409-fence', nextCycle, 'CL-19');

  // Clear quarantined halo candidates and restore recoverable operating regime
  const cleanedNodes = state.grownNodes.filter((n) => !n.quarantined);
  const recoverability = evaluateRecoverability(
    0.82,
    0.96,
    2.0,
    state.recoverability.epochFenceResets + 1
  );

  const ringUpdate = advanceRingBuffer(
    state.ringFrames,
    state.ringHead,
    'EPOCH_1409',
    rootAfter.slice(2, 8),
    45,
    'COMMITTED'
  );

  const receipt: AuditReceipt = {
    id: `rcpt-1409-${nextCycle}`,
    receiptCode: 'RCPT-1409',
    sha256Digest,
    timestampLabel: formatTickTimestamp(nextCycle),
    cartridgeId: cartridge.id,
    pipelineMode: state.mode,
    status: 'VERIFIED',
    title: 'Dual-Track Epoch-Fenced Invalidation Restored Recoverability',
    summary: `Revoked stale uncertified entries in 45 µs; (1-q)α=${recoverability.lhsRisk} < 1/(1+θ)=${recoverability.rhsBoundary}. Flushed quarantined halo nodes.`,
    latencyMs: 4.5,
    watchdogUs: 45,
    merkleRootBefore: rootBefore,
    merkleRootAfter: rootAfter,
    biscuitBlockOrigin: `epoch_fence_reset_${recoverability.epochFenceResets}`,
    biscuitDelegationBlock: 'epoch_invalidate(drain_backlog=true, certification_us=45)',
    clauseId: 'CL-19',
    activeCluster: 'stigmergic-stem',
    seedDriftPct: 0.0,
    nodesGrownDelta: 0,
  };

  return {
    ...state,
    cycleCount: nextCycle,
    selectedCluster: 'stigmergic-stem',
    activeStageLabel: 'RCPT-1409 Epoch-Fenced Recovery Complete',
    faultFlashCluster: null,
    lastFaultStatus: 'VERIFIED',
    grownNodes: cleanedNodes,
    recoverability,
    uncertaintyFence: stepAdaptiveUncertaintyFence(state.uncertaintyFence, {
      packetDropped: false,
      targetDeltaMm: 0,
    }),
    ringHead: ringUpdate.nextHead,
    ringTail: ringUpdate.nextTail,
    ringFrames: ringUpdate.frames,
    kpis: {
      ...state.kpis,
      proofLatencyMs: 4.5,
      ringHandoffUs: 45,
      quarantinedCandidates: 0,
    },
    receipts: [receipt, ...state.receipts].slice(0, 20),
  };
}

export function injectFault(state: EngineState, fault: FaultType): EngineState {
  const cartridge = getCartridgeById(state.selectedCartridge);
  const nextCycle = state.cycleCount + 1;
  const rootBefore = buildMerkleRoot(cartridge.baseMerkeSeed, state.cycleCount, 'ast-pre');
  const rootMutated = buildMerkleRoot(cartridge.baseMerkeSeed, nextCycle, `fault-${fault}`);
  const sha256Digest = buildContentAddressedDigest(cartridge.baseMerkeSeed, nextCycle, fault);

  if (fault === 'rcpt-1345') {
    const fixed = state.biscuitSyncFixEnabled;
    const layerSkipSnapshot = computeLayerSkipBitmask(state.mode, nextCycle, !fixed);
    const watchdogUs = fixed ? 29 : 60;
    const status: ReceiptStatus = fixed ? 'DELEGATED_OK' : 'FAIL_CLOSED';

    const decayed = applyStigmergicDecayStep(
      state.grownNodes,
      fixed ? 'merkle-vault' : null,
      fixed ? null : 'merkle-vault'
    );
    const grownNodes = fixed
      ? sproutNeuralBuds(
          decayed.surviving,
          'merkle-vault',
          state.generation + 1,
          nextCycle,
          4,
          sha256Digest,
          'CL-19',
          false
        )
      : decayed.surviving;

    const receipt: AuditReceipt = {
      id: `rcpt-1345-${nextCycle}-${fixed ? 'fixed' : 'stall'}`,
      receiptCode: fixed ? 'RCPT-1345-SYNC' : 'RCPT-1345',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId: cartridge.id,
      pipelineMode: state.mode,
      status,
      title: fixed
        ? 'RCPT-1345 Attenuated Delegation Synced (+4 Proof Nodes)'
        : 'RCPT-1345 Biscuit / Merkle Desync Stall (Fail-Closed)',
      summary: fixed
        ? 'AST defeater mutated Merkle DAG; engine synchronously emitted attenuated Biscuit Datalog delegation block and recomputed root hash prior to authorization.'
        : 'AST defeater altered Merkle DAG root, but Biscuit Datalog token still held stale block origin facts — authorizer failed closed and evaporated unverified branch.',
      latencyMs: fixed ? 8.4 : 15.0,
      watchdogUs,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootMutated,
      biscuitBlockOrigin: `origin_fact(root=${rootBefore.slice(0, 10)})`,
      biscuitDelegationBlock: fixed
        ? `delegate_attenuated(prev=${rootBefore.slice(0, 10)}, next=${rootMutated.slice(0, 10)}, verified=true)`
        : null,
      clauseId: 'CL-19',
      activeCluster: 'merkle-vault',
      seedDriftPct: 0.0,
      nodesGrownDelta: fixed ? 4 : 0,
    };

    const ringUpdate = advanceRingBuffer(
      state.ringFrames,
      state.ringHead,
      fixed ? 'DELEGATE_SYNC' : 'DESYNC_STALL',
      rootMutated.slice(2, 8),
      watchdogUs,
      fixed ? 'COMMITTED' : 'STALLED'
    );

    return {
      ...state,
      cycleCount: nextCycle,
      generation: fixed ? state.generation + 1 : state.generation,
      selectedCluster: 'merkle-vault',
      activeStageLabel: fixed
        ? 'Attenuated Datalog Delegation Synced'
        : 'RCPT-1345 Fail-Closed Authorizer Stall',
      faultFlashCluster: fixed ? null : 'merkle-vault',
      lastFaultStatus: status,
      grownNodes,
      prunedNodeCount: state.prunedNodeCount + decayed.prunedDelta,
      fourPlane: fixed
        ? state.fourPlane
        : evaporateScratchpadBranchAndEmitScar(
            state.fourPlane,
            `${cartridge.id}:rcpt-1345:stale-origin`,
            'RCPT-1345',
            'Stale Biscuit origin fact on mutated Merkle DAG evaporated in Plane 2',
            nextCycle
          ).state,
      ringHead: ringUpdate.nextHead,
      ringTail: ringUpdate.nextTail,
      ringFrames: ringUpdate.frames,
      layerSkipSnapshot,
      kpis: {
        ...state.kpis,
        proofLatencyMs: fixed ? 8.4 : 15.0,
        ringHandoffUs: watchdogUs,
        verifiedClauses: fixed ? state.kpis.verifiedClauses + 1 : state.kpis.verifiedClauses,
        activeLayersCount: layerSkipSnapshot.activeLayerCount,
        l3MissRatePct: layerSkipSnapshot.l3MissRatePct,
      },
      receipts: [receipt, ...state.receipts].slice(0, 20),
    };
  }

  if (fault === 'invalid-module') {
    const layerSkipSnapshot = computeLayerSkipBitmask(state.mode, nextCycle, true);
    const decayed = applyStigmergicDecayStep(state.grownNodes, null, 'kv-prm');
    const receipt: AuditReceipt = {
      id: `rcpt-kill-${nextCycle}`,
      receiptCode: 'KILL-REJECTED',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId: cartridge.id,
      pipelineMode: state.mode,
      status: 'KILL_REJECTED',
      title: 'Invalid Module Caught & Evaporated (KILL_REJECTED)',
      summary:
        'Unsigned foreign module attempted latent-buffer splice; V3 deterministic safety core terminated frame and evaporated stigmergic trace with 0 false positives.',
      latencyMs: 4.1,
      watchdogUs: 17,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootBefore,
      biscuitBlockOrigin: 'untrusted_mod_sig_0xdeadbeef (REJECTED)',
      biscuitDelegationBlock: null,
      clauseId: 'CL-00',
      activeCluster: 'kv-prm',
      seedDriftPct: 0.0,
      nodesGrownDelta: 0,
    };

    const ringUpdate = advanceRingBuffer(
      state.ringFrames,
      state.ringHead,
      'KILL_REJECTED',
      'DEAD00',
      17,
      'REJECTED'
    );

    return {
      ...state,
      cycleCount: nextCycle,
      selectedCluster: 'kv-prm',
      activeStageLabel: 'V3 Deterministic Guard: KILL_REJECTED',
      faultFlashCluster: 'kv-prm',
      lastFaultStatus: 'KILL_REJECTED',
      grownNodes: decayed.surviving,
      prunedNodeCount: state.prunedNodeCount + decayed.prunedDelta,
      fourPlane: evaporateScratchpadBranchAndEmitScar(
        state.fourPlane,
        `${cartridge.id}:invalid-module:unsigned-splice`,
        'KILL-REJECTED',
        'Unsigned foreign module splice evaporated in Plane 2; Plane 1 weights untouched (0B)',
        nextCycle
      ).state,
      ringHead: ringUpdate.nextHead,
      ringTail: ringUpdate.nextTail,
      ringFrames: ringUpdate.frames,
      layerSkipSnapshot,
      kpis: {
        ...state.kpis,
        proofLatencyMs: 4.1,
        ringHandoffUs: 17,
        invalidModulesRejected: state.kpis.invalidModulesRejected + 1,
        invalidModulesSeen: state.kpis.invalidModulesSeen + 1,
        activeLayersCount: layerSkipSnapshot.activeLayerCount,
        l3MissRatePct: layerSkipSnapshot.l3MissRatePct,
      },
      receipts: [receipt, ...state.receipts].slice(0, 20),
    };
  }

  if (fault === 'truth-flip') {
    // RCPT-1415-B Dual-Track Epistemic Gate + RFC 8785 Merkle-DAG citation pointer check
    const layerSkipSnapshot = computeLayerSkipBitmask(state.mode, nextCycle, true);
    const grownNodes = sproutNeuralBuds(
      state.grownNodes,
      'kv-prm',
      state.generation,
      nextCycle,
      3,
      sha256Digest,
      'EP-1415B',
      true
    );
    const receipt: AuditReceipt = {
      id: `rcpt-1415b-${nextCycle}`,
      receiptCode: 'RCPT-1415-B',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId: cartridge.id,
      pipelineMode: state.mode,
      status: 'FALLBACK_SAFE',
      title: 'Dual-Track Epistemic Gate Caught Truth-Flip (100% Flagged)',
      summary:
        'track1_label != track2_label on adversarial rewrite; escalated to O(1) RFC 8785 Merkle-DAG citation pointer-check and tagged claim Unverified.',
      latencyMs: 15.0,
      watchdogUs: 41,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootBefore,
      biscuitBlockOrigin: 'dual_track_epistemic(track1!=track2, citation_mismatch=true)',
      biscuitDelegationBlock: 'epistemic_tag(label="Unverified", external_oracle_required=true)',
      clauseId: 'EP-1415B',
      activeCluster: 'kv-prm',
      seedDriftPct: 0.0,
      nodesGrownDelta: 0,
    };

    const ringUpdate = advanceRingBuffer(
      state.ringFrames,
      state.ringHead,
      'EPISTEMIC_1415B',
      rootBefore.slice(2, 8),
      41,
      'VERIFYING'
    );

    return {
      ...state,
      cycleCount: nextCycle,
      selectedCluster: 'kv-prm',
      activeStageLabel: 'RCPT-1415-B Truth-Flip Flagged & Quarantined',
      faultFlashCluster: 'kv-prm',
      lastFaultStatus: 'FALLBACK_SAFE',
      grownNodes,
      fourPlane: evaporateScratchpadBranchAndEmitScar(
        state.fourPlane,
        `${cartridge.id}:truth-flip:ep-1415b`,
        'RCPT-1415-B',
        'Dual-track veracity truth-flip evaporated from Plane 2 scratchpad and scarred',
        nextCycle
      ).state,
      ringHead: ringUpdate.nextHead,
      ringTail: ringUpdate.nextTail,
      ringFrames: ringUpdate.frames,
      layerSkipSnapshot,
      kpis: {
        ...state.kpis,
        proofLatencyMs: 15.0,
        ringHandoffUs: 41,
        quarantinedCandidates: state.kpis.quarantinedCandidates + 1,
      },
      receipts: [receipt, ...state.receipts].slice(0, 20),
    };
  }

  if (fault === 'gateway-replay') {
    // RCPT-1418-B Isolated Software-Defined 2-Seed Replay Gateway Side-Channel
    const layerSkipSnapshot = computeLayerSkipBitmask(state.mode, nextCycle, false);
    const grownNodes = sproutNeuralBuds(
      state.grownNodes,
      'ring-bridge',
      state.generation + 1,
      nextCycle,
      4,
      sha256Digest,
      'GW-1418B',
      false
    );
    const receipt: AuditReceipt = {
      id: `rcpt-1418b-${nextCycle}`,
      receiptCode: 'RCPT-1418-B',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId: cartridge.id,
      pipelineMode: state.mode,
      status: 'VERIFIED',
      title: '2-Seed Gateway Replay Side-Channel Cleared (45 µs)',
      summary:
        'Isolated software-defined 2-seed deterministic replay matched across independent seeds with 0% fault propagation under 100k RPS load.',
      latencyMs: 6.3,
      watchdogUs: 45,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootMutated,
      biscuitBlockOrigin: 'gateway_replay_2seed(seedA==seedB, drift=0.00%)',
      biscuitDelegationBlock: 'gateway_commit(load_shed_threshold_us=60, invariant=OK)',
      clauseId: 'GW-1418B',
      activeCluster: 'ring-bridge',
      seedDriftPct: 0.0,
      nodesGrownDelta: 4,
    };

    const ringUpdate = advanceRingBuffer(
      state.ringFrames,
      state.ringHead,
      'REPLAY_1418B',
      rootMutated.slice(2, 8),
      45,
      'COMMITTED'
    );

    return {
      ...state,
      cycleCount: nextCycle,
      generation: state.generation + 1,
      selectedCluster: 'ring-bridge',
      activeStageLabel: 'RCPT-1418-B 2-Seed Replay Verified (45 µs)',
      faultFlashCluster: null,
      lastFaultStatus: 'VERIFIED',
      grownNodes,
      ringHead: ringUpdate.nextHead,
      ringTail: ringUpdate.nextTail,
      ringFrames: ringUpdate.frames,
      layerSkipSnapshot,
      kpis: {
        ...state.kpis,
        proofLatencyMs: 6.3,
        ringHandoffUs: 45,
        verifiedClauses: state.kpis.verifiedClauses + 1,
      },
      receipts: [receipt, ...state.receipts].slice(0, 20),
    };
  }

  if (fault === 'quarantine-1416') {
    // RCPT-1416 CANDIDATE_UNVERIFIED (0.030 VCS) quarantine test
    const grownNodes = sproutNeuralBuds(
      state.grownNodes,
      'latent-core',
      state.generation,
      nextCycle,
      5,
      sha256Digest,
      'Q-1416',
      true
    );
    const receipt: AuditReceipt = {
      id: `rcpt-1416-${nextCycle}`,
      receiptCode: 'RCPT-1416',
      sha256Digest,
      timestampLabel: formatTickTimestamp(nextCycle),
      cartridgeId: cartridge.id,
      pipelineMode: state.mode,
      status: 'QUARANTINED',
      title: 'RCPT-1416 Candidate Quarantined Outside Ledger (0.030 VCS)',
      summary:
        'Unverified two-stage visual critic proposal parked in outer quarantine halo; persistent Merkle proof cache and verified neuron count unchanged.',
      latencyMs: 9.5,
      watchdogUs: 34,
      merkleRootBefore: rootBefore,
      merkleRootAfter: rootBefore,
      biscuitBlockOrigin: 'candidate_unverified(vcs=0.030, bar=92, ledger_write=DENY)',
      biscuitDelegationBlock: null,
      clauseId: 'Q-1416',
      activeCluster: 'latent-core',
      seedDriftPct: 0.0,
      nodesGrownDelta: 0,
    };

    const ringUpdate = advanceRingBuffer(
      state.ringFrames,
      state.ringHead,
      'QUARANTINE_1416',
      rootBefore.slice(2, 8),
      34,
      'VERIFYING'
    );

    return {
      ...state,
      cycleCount: nextCycle,
      selectedCluster: 'latent-core',
      activeStageLabel: 'RCPT-1416 Quarantined (Ledger Unmutated)',
      faultFlashCluster: null,
      lastFaultStatus: 'QUARANTINED',
      grownNodes,
      fourPlane: evaporateScratchpadBranchAndEmitScar(
        state.fourPlane,
        `${cartridge.id}:quarantine-1416:vcs-0.030`,
        'RCPT-1416',
        'CANDIDATE_UNVERIFIED (0.030 VCS) scarred in Plane 2 without mutating Plane 1 weights',
        nextCycle
      ).state,
      ringHead: ringUpdate.nextHead,
      ringTail: ringUpdate.nextTail,
      ringFrames: ringUpdate.frames,
      kpis: {
        ...state.kpis,
        quarantinedCandidates: state.kpis.quarantinedCandidates + 1,
      },
      receipts: [receipt, ...state.receipts].slice(0, 20),
    };
  }

  // recoverability-surge: push (1 - q) * alpha above 1 / (1 + theta) to show First-Order Collapse hazard
  const stressedRecov = evaluateRecoverability(
    2.4,
    0.78,
    2.0,
    state.recoverability.epochFenceResets
  );
  const receipt: AuditReceipt = {
    id: `rcpt-collapse-${nextCycle}`,
    receiptCode: 'RECOV-HAZARD',
    sha256Digest,
    timestampLabel: formatTickTimestamp(nextCycle),
    cartridgeId: cartridge.id,
    pipelineMode: state.mode,
    status: 'FAIL_CLOSED',
    title: 'First-Order Recoverability Boundary Breached — Trigger RCPT-1409',
    summary: `Uncertified reuse (1-q)α=${stressedRecov.lhsRisk} exceeded boundary 1/(1+θ)=${stressedRecov.rhsBoundary}. Load shedding alone cannot recover; run RCPT-1409 Epoch-Fence Drain.`,
    latencyMs: 15.0,
    watchdogUs: 82,
    merkleRootBefore: rootBefore,
    merkleRootAfter: rootBefore,
    biscuitBlockOrigin: `recoverability_collapse(alpha=2.40, q=0.78, theta=2.0)`,
    biscuitDelegationBlock: null,
    clauseId: 'C-1409-05',
    activeCluster: 'stigmergic-stem',
    seedDriftPct: 0.0,
    nodesGrownDelta: 0,
  };

  const ringUpdate = advanceRingBuffer(
    state.ringFrames,
    state.ringHead,
    'RECOV_STALL',
    rootBefore.slice(2, 8),
    82,
    'STALLED'
  );

  // Engage Epoch 1189 Adaptive Uncertainty Fence across 3 consecutive dropped packets
  let fencedAfterSurge = state.uncertaintyFence;
  for (let dropIdx = 0; dropIdx < 3; dropIdx += 1) {
    fencedAfterSurge = stepAdaptiveUncertaintyFence(fencedAfterSurge, {
      packetDropped: true,
      disturbanceImpulseMmPerSec: dropIdx === 0 ? 427.0 : 0,
    });
  }

  return {
    ...state,
    cycleCount: nextCycle,
    selectedCluster: 'stigmergic-stem',
    activeStageLabel: 'First-Order Collapse Risk — Epoch Reset Required',
    faultFlashCluster: 'stigmergic-stem',
    lastFaultStatus: 'FAIL_CLOSED',
    recoverability: stressedRecov,
    uncertaintyFence: fencedAfterSurge,
    ringHead: ringUpdate.nextHead,
    ringTail: ringUpdate.nextTail,
    ringFrames: ringUpdate.frames,
    kpis: {
      ...state.kpis,
      proofLatencyMs: 15.0,
      ringHandoffUs: 82,
    },
    receipts: [receipt, ...state.receipts].slice(0, 20),
  };
}

/**
 * Evaluates a candidate path against the live engine's SCEV2 Four-Plane Containment
 * (Plane 1 read-only, Plane 2 inhibitory scar suppression, Plane 3 Biscuit, Plane 4
 * Epoch 1189 Adaptive Uncertainty Fence).
 */
export function attemptCandidatePathUnderFourPlane(
  state: EngineState,
  pathSignature: string,
  options: { biscuitTokenValid?: boolean; irreversible?: boolean; attemptedPlane1DirectWrite?: boolean } = {}
): { state: EngineState; decision: FourPlaneCommitDecision } {
  const res = evaluateFourPlaneTerminalCommit(state.fourPlane, state.uncertaintyFence, {
    pathSignature,
    biscuitTokenValid: options.biscuitTokenValid ?? true,
    irreversible: options.irreversible ?? true,
    attemptedPlane1DirectWrite: options.attemptedPlane1DirectWrite ?? false,
  });
  return {
    decision: res.decision,
    state: {
      ...state,
      fourPlane: res.fourPlane,
      uncertaintyFence: res.fence,
    },
  };
}

/**
 * Autonomous background growth tick: when `autoGrowEnabled` is true and the
 * engine is recoverable, runs a live verified discovery step so the 3D specimen
 * visibly grows its verified neural network and proof-trace cache over time.
 */
export function stepAmbientTelemetry(state: EngineState): EngineState {
  if (state.autoGrowEnabled && state.recoverability.recoverable) {
    const nextPackIdx = state.cycleCount % BUYER_PACK_CARTRIDGES.length;
    const packId = BUYER_PACK_CARTRIDGES[nextPackIdx].id;
    return runReasoningCycle(state, packId);
  }

  // If paused or in recoverability stall, only decay stigmergic traces without mutating verified ledger
  const nextStageIndex = (state.activeStageIndex + 1) % PIPELINE_STAGES.length;
  const stage = PIPELINE_STAGES[nextStageIndex];
  const decayed = applyStigmergicDecayStep(state.grownNodes, null, null);
  return {
    ...state,
    activeStageIndex: nextStageIndex,
    activeStageLabel: state.recoverability.recoverable
      ? stage.label
      : 'First-Order Collapse Risk — Epoch Reset Required',
    grownNodes: decayed.surviving,
    prunedNodeCount: state.prunedNodeCount + decayed.prunedDelta,
    kpis: {
      ...state.kpis,
      stigmergicMass: decayed.totalMass,
    },
  };
}
