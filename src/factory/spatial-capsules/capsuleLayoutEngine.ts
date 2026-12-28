/**
 * src/factory/spatial-capsules/capsuleLayoutEngine.ts
 *
 * Layer 5 of the Veklom End-to-End Lifecycle Factory ("CapCut for Operating Systems"):
 * - Pure-CSS Drafting Grid surface presets (Midnight Slate, Drafting Green, Clean Obsidian, Blueprint Steel)
 * - Freeform Draggable, Resizable, Swappable Spatial Capsules:
 *     grab & move (x, y with 20px grid snap), shrink/expand (compact/standard/expanded or corner resize),
 *     swap capsule kind on the fly, A/B slot flipping, cloning, minimize, and Zone-1 Admin-Pinned protection
 * - Spatial Sticky Notes & Ink-Aware Annotation Palette for pencil-as-cursor workflows
 */

export type DraftingThemeId =
  | 'midnight-slate'
  | 'drafting-green'
  | 'clean-obsidian'
  | 'blueprint-steel';

export interface DraftingThemeSpec {
  id: DraftingThemeId;
  label: string;
  bgHex: string;
  panelHex: string;
  borderHex: string;
  dotColor: string;
  gridColor: string;
  glowColor: string;
  accentHex: string;
}

export const DRAFTING_THEMES: Record<DraftingThemeId, DraftingThemeSpec> = {
  'midnight-slate': {
    id: 'midnight-slate',
    label: 'Midnight Slate',
    bgHex: '#0b1218',
    panelHex: '#0f1921',
    borderHex: '#1f323d',
    dotColor: 'rgba(99, 199, 214, 0.14)',
    gridColor: 'rgba(99, 199, 214, 0.055)',
    glowColor: 'rgba(99, 199, 214, 0.11)',
    accentHex: '#63c7d6',
  },
  'drafting-green': {
    id: 'drafting-green',
    label: 'Drafting Green',
    bgHex: '#091512',
    panelHex: '#0e1f1a',
    borderHex: '#1f3b31',
    dotColor: 'rgba(135, 214, 155, 0.16)',
    gridColor: 'rgba(135, 214, 155, 0.06)',
    glowColor: 'rgba(135, 214, 155, 0.12)',
    accentHex: '#87d69b',
  },
  'clean-obsidian': {
    id: 'clean-obsidian',
    label: 'Clean Obsidian',
    bgHex: '#0a0c0e',
    panelHex: '#12161a',
    borderHex: '#242b33',
    dotColor: 'rgba(203, 213, 225, 0.11)',
    gridColor: 'rgba(203, 213, 225, 0.045)',
    glowColor: 'rgba(148, 163, 184, 0.09)',
    accentHex: '#94a3b8',
  },
  'blueprint-steel': {
    id: 'blueprint-steel',
    label: 'Blueprint Steel',
    bgHex: '#0a1322',
    panelHex: '#101d32',
    borderHex: '#20385a',
    dotColor: 'rgba(96, 165, 250, 0.16)',
    gridColor: 'rgba(96, 165, 250, 0.065)',
    glowColor: 'rgba(56, 189, 248, 0.12)',
    accentHex: '#60a5fa',
  },
};

export type InkColorId = 'ocean-blue' | 'warm-gold' | 'mint-green' | 'bright-pink' | 'chalk-white';

export const INK_PALETTE: readonly { id: InkColorId; label: string; hex: string }[] = [
  { id: 'ocean-blue', label: 'Ocean Blue', hex: '#38bdf8' },
  { id: 'warm-gold', label: 'Warm Gold', hex: '#f59e0b' },
  { id: 'mint-green', label: 'Mint Green', hex: '#4ade80' },
  { id: 'bright-pink', label: 'Bright Pink', hex: '#f472b6' },
  { id: 'chalk-white', label: 'Chalk White', hex: '#f8fafc' },
];

export type CapsuleKind =
  | 'factory-flow'
  | 'host-memory'
  | 'verification'
  | 'worker-handoff'
  | 'model-inference'
  | 'fabric-watchdog'
  | 'sentinel-capacity'
  | 'optical-gate'
  | 'tri-modal-switchboard'
  | 'two-plane-lut'
  | 'pqc-agility'
  | 'dual-lease'
  | 'governed-substrate'
  | 'triad-seked'
  | 'semmelweis-sieve'
  | 'breed-chat'
  | 'diode-os'
  | 'warm-hot-cache';

export type CapsuleSizePreset = 'compact' | 'standard' | 'expanded';

export const CAPSULE_KIND_OPTIONS: readonly { kind: CapsuleKind; title: string }[] = [
  { kind: 'factory-flow', title: 'Factory flow' },
  { kind: 'host-memory', title: 'Host memory' },
  { kind: 'verification', title: 'Verification' },
  { kind: 'worker-handoff', title: 'Worker handoff' },
  { kind: 'model-inference', title: 'Model inference' },
  { kind: 'fabric-watchdog', title: 'Fabric watchdog' },
  { kind: 'sentinel-capacity', title: 'Sentinel capacity' },
  { kind: 'optical-gate', title: 'Optical gate' },
  { kind: 'tri-modal-switchboard', title: 'Tri-Modal lanes' },
  { kind: 'two-plane-lut', title: 'Two-Plane LUT' },
  { kind: 'pqc-agility', title: 'PQC RCU & MicroVM' },
  { kind: 'dual-lease', title: 'Dual-Lease Shift' },
  { kind: 'governed-substrate', title: 'TEE & AIR Attest' },
  { kind: 'triad-seked', title: 'Triad SEKED & Locks' },
  { kind: 'semmelweis-sieve', title: 'Semmelweis Sieve & DDR5' },
  { kind: 'breed-chat', title: 'Live Multi-Breed Chat' },
  { kind: 'diode-os', title: 'VKLM Diode OS 1460B' },
  { kind: 'warm-hot-cache', title: 'Warm & Hot Cache Chain' },
];

export const SIZE_PRESET_DIMS: Record<CapsuleSizePreset, { width: number; height: number }> = {
  compact: { width: 224, height: 112 },
  standard: { width: 296, height: 152 },
  expanded: { width: 396, height: 224 },
};

export interface SpatialCapsule {
  instanceId: string;
  kind: CapsuleKind;
  title: string;
  slot: 'A' | 'B';
  minimized: boolean;
  zone: 'ADMIN_PINNED' | 'BOUNDED_SLOT' | 'STUDIO_OPEN';
  wiredToIds: string[];
  clonedFrom?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  sizePreset: CapsuleSizePreset;
  zIndex: number;
}

export interface SpatialStickyNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: string;
}

export const BOARD_SNAP_PX = 20;

export function snapToGrid(val: number, step = BOARD_SNAP_PX): number {
  return Math.round(val / step) * step;
}

// 4-column balanced initial layout fitting cleanly inside ~1240px desktop board
export const DEFAULT_SPATIAL_CAPSULES: readonly SpatialCapsule[] = [
  {
    instanceId: 'cap-factory-flow',
    kind: 'factory-flow',
    title: 'Factory flow',
    slot: 'A',
    minimized: false,
    zone: 'BOUNDED_SLOT',
    wiredToIds: ['cap-verification'],
    x: 0,
    y: 0,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 1,
  },
  {
    instanceId: 'cap-host-memory',
    kind: 'host-memory',
    title: 'Host memory',
    slot: 'A',
    minimized: false,
    zone: 'ADMIN_PINNED',
    wiredToIds: ['cap-worker-handoff'],
    x: 320,
    y: 0,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 2,
  },
  {
    instanceId: 'cap-two-plane-lut',
    kind: 'two-plane-lut',
    title: 'Two-Plane LUT',
    slot: 'A',
    minimized: false,
    zone: 'ADMIN_PINNED',
    wiredToIds: ['cap-verification'],
    x: 640,
    y: 0,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 3,
  },
  {
    instanceId: 'cap-tri-modal',
    kind: 'tri-modal-switchboard',
    title: 'Tri-Modal lanes',
    slot: 'A',
    minimized: false,
    zone: 'BOUNDED_SLOT',
    wiredToIds: ['cap-model-inference'],
    x: 960,
    y: 0,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 4,
  },
  {
    instanceId: 'cap-verification',
    kind: 'verification',
    title: 'Verification',
    slot: 'A',
    minimized: false,
    zone: 'ADMIN_PINNED',
    wiredToIds: ['cap-model-inference'],
    x: 0,
    y: 172,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 5,
  },
  {
    instanceId: 'cap-worker-handoff',
    kind: 'worker-handoff',
    title: 'Worker handoff',
    slot: 'A',
    minimized: false,
    zone: 'BOUNDED_SLOT',
    wiredToIds: ['cap-fabric-watchdog'],
    x: 320,
    y: 172,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 6,
  },
  {
    instanceId: 'cap-model-inference',
    kind: 'model-inference',
    title: 'Model inference',
    slot: 'A',
    minimized: false,
    zone: 'BOUNDED_SLOT',
    wiredToIds: [],
    x: 640,
    y: 172,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 7,
  },
  {
    instanceId: 'cap-warm-hot-cache',
    kind: 'warm-hot-cache',
    title: 'Warm & Hot Cache Chain',
    slot: 'A',
    minimized: false,
    zone: 'ADMIN_PINNED',
    wiredToIds: ['cap-model-inference'],
    x: 960,
    y: 172,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: 8,
  },
];

function maxZ(capsules: readonly SpatialCapsule[]): number {
  return capsules.reduce((m, c) => Math.max(m, c.zIndex), 1);
}

export function flipCapsuleSlot(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
): SpatialCapsule[] {
  return capsules.map((c) =>
    c.instanceId === instanceId ? { ...c, slot: c.slot === 'A' ? 'B' : 'A' } : c,
  );
}

export function toggleCapsuleMinimized(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
): SpatialCapsule[] {
  return capsules.map((c) =>
    c.instanceId === instanceId ? { ...c, minimized: !c.minimized } : c,
  );
}

export function bringCapsuleToFront(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
): SpatialCapsule[] {
  const nextZ = maxZ(capsules) + 1;
  return capsules.map((c) => (c.instanceId === instanceId ? { ...c, zIndex: nextZ } : c));
}

export function moveCapsulePosition(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
  x: number,
  y: number,
  snap = true,
): SpatialCapsule[] {
  const clampedX = Math.max(0, Math.min(1040, snap ? snapToGrid(x) : Math.round(x)));
  const clampedY = Math.max(0, Math.min(720, snap ? snapToGrid(y) : Math.round(y)));
  const nextZ = maxZ(capsules) + 1;
  return capsules.map((c) =>
    c.instanceId === instanceId ? { ...c, x: clampedX, y: clampedY, zIndex: nextZ } : c,
  );
}

export function resizeCapsule(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
  width: number,
  height: number,
): SpatialCapsule[] {
  const w = Math.max(210, Math.min(520, snapToGrid(width, 10)));
  const h = Math.max(104, Math.min(340, snapToGrid(height, 10)));
  const sizePreset: CapsuleSizePreset =
    w <= 250 ? 'compact' : w >= 360 || h >= 200 ? 'expanded' : 'standard';
  const nextZ = maxZ(capsules) + 1;
  return capsules.map((c) =>
    c.instanceId === instanceId ? { ...c, width: w, height: h, sizePreset, zIndex: nextZ } : c,
  );
}

export function cycleCapsuleSizePreset(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
  targetPreset?: CapsuleSizePreset,
): SpatialCapsule[] {
  const order: CapsuleSizePreset[] = ['compact', 'standard', 'expanded'];
  const nextZ = maxZ(capsules) + 1;
  return capsules.map((c) => {
    if (c.instanceId !== instanceId) return c;
    const nextPreset =
      targetPreset ?? order[(order.indexOf(c.sizePreset) + 1) % order.length];
    const dims = SIZE_PRESET_DIMS[nextPreset];
    return {
      ...c,
      minimized: false,
      sizePreset: nextPreset,
      width: dims.width,
      height: dims.height,
      zIndex: nextZ,
    };
  });
}

export function swapCapsuleKind(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
  nextKind: CapsuleKind,
): SpatialCapsule[] {
  const meta = CAPSULE_KIND_OPTIONS.find((o) => o.kind === nextKind);
  return capsules.map((c) =>
    c.instanceId === instanceId
      ? {
          ...c,
          kind: nextKind,
          title: meta ? meta.title : c.title,
        }
      : c,
  );
}

export function cloneSpatialCapsule(
  capsules: readonly SpatialCapsule[],
  sourceInstanceId: string,
): SpatialCapsule[] {
  const source = capsules.find((c) => c.instanceId === sourceInstanceId);
  if (!source) return [...capsules];
  const cloneNum = capsules.filter((c) => c.kind === source.kind).length + 1;
  const cloneId = `${source.kind}-clone-${cloneNum}-${Date.now().toString(36).slice(-3)}`;
  const clone: SpatialCapsule = {
    ...source,
    instanceId: cloneId,
    title: `${source.title} (${source.slot === 'A' ? 'B' : 'A'})`,
    slot: source.slot === 'A' ? 'B' : 'A',
    minimized: false,
    zone: 'STUDIO_OPEN',
    wiredToIds: [source.instanceId],
    clonedFrom: source.instanceId,
    x: Math.min(960, source.x + 40),
    y: Math.min(540, source.y + 40),
    zIndex: maxZ(capsules) + 1,
  };
  return [...capsules, clone];
}

export function spawnSpatialCapsule(
  capsules: readonly SpatialCapsule[],
  kind: CapsuleKind = 'fabric-watchdog',
): SpatialCapsule[] {
  const meta = CAPSULE_KIND_OPTIONS.find((o) => o.kind === kind) ?? CAPSULE_KIND_OPTIONS[0];
  const idx = capsules.length;
  const col = idx % 4;
  const row = Math.floor(idx / 4);
  const spawned: SpatialCapsule = {
    instanceId: `cap-${kind}-${Date.now().toString(36).slice(-4)}`,
    kind,
    title: meta.title,
    slot: 'A',
    minimized: false,
    zone: 'STUDIO_OPEN',
    wiredToIds: [],
    x: col * 320,
    y: row * 172,
    width: 296,
    height: 152,
    sizePreset: 'standard',
    zIndex: maxZ(capsules) + 1,
  };
  return [...capsules, spawned];
}

export function removeClonedCapsule(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
): SpatialCapsule[] {
  const target = capsules.find((c) => c.instanceId === instanceId);
  if (!target || target.zone === 'ADMIN_PINNED') return [...capsules];
  return capsules.filter((c) => c.instanceId !== instanceId);
}

export function resetCapsuleBoardLayout(): SpatialCapsule[] {
  return DEFAULT_SPATIAL_CAPSULES.map((c) => ({ ...c, wiredToIds: [...c.wiredToIds] }));
}

export function moveCapsuleOrder(
  capsules: readonly SpatialCapsule[],
  instanceId: string,
  direction: 'up' | 'down',
): SpatialCapsule[] {
  const idx = capsules.findIndex((c) => c.instanceId === instanceId);
  if (idx === -1) return [...capsules];
  const nextIdx = direction === 'up' ? Math.max(0, idx - 1) : Math.min(capsules.length - 1, idx + 1);
  if (nextIdx === idx) return [...capsules];
  const copy = [...capsules];
  const [item] = copy.splice(idx, 1);
  copy.splice(nextIdx, 0, item);
  return copy;
}

/* --- Section 2.1: Magnetic Orthogonal Bus Wiring (195px snap threshold) --- */

export const MAGNETIC_SNAP_DISTANCE_PX = 195;

export interface MagneticBusLink {
  id: string;
  fromId: string;
  toId: string;
  source: 'explicit' | 'magnetic';
  distancePx: number;
  pathD: string;
  midX: number;
  midY: number;
}

function capsuleEdgeGapPx(a: SpatialCapsule, b: SpatialCapsule): number {
  const aRight = a.x + a.width;
  const aBottom = a.y + (a.minimized ? 42 : a.height);
  const bRight = b.x + b.width;
  const bBottom = b.y + (b.minimized ? 42 : b.height);

  const dx = Math.max(0, Math.max(b.x - aRight, a.x - bRight));
  const dy = Math.max(0, Math.max(b.y - aBottom, a.y - bBottom));
  return Math.round(Math.hypot(dx, dy));
}

function buildOrthogonalBusPath(a: SpatialCapsule, b: SpatialCapsule): {
  pathD: string;
  midX: number;
  midY: number;
} {
  const ax = a.x + a.width / 2;
  const ay = a.y + (a.minimized ? 21 : a.height / 2);
  const bx = b.x + b.width / 2;
  const by = b.y + (b.minimized ? 21 : b.height / 2);
  const midX = Math.round((ax + bx) / 2);
  const midY = Math.round((ay + by) / 2);
  const pathD = `M ${Math.round(ax)} ${Math.round(ay)} L ${midX} ${Math.round(ay)} L ${midX} ${Math.round(by)} L ${Math.round(bx)} ${Math.round(by)}`;
  return { pathD, midX, midY };
}

/**
 * Computes animated orthogonal bus connectors between capsules:
 * - Honors explicit wiredToIds links
 * - Auto-snaps magnetic orthogonal buses whenever two non-minimized capsules
 *   come within MAGNETIC_SNAP_DISTANCE_PX (195px edge gap) on the drafting stage
 */
export function computeMagneticBusLinks(
  capsules: readonly SpatialCapsule[],
  snapThresholdPx = MAGNETIC_SNAP_DISTANCE_PX,
): MagneticBusLink[] {
  const links: MagneticBusLink[] = [];
  const seenPairs = new Set<string>();
  const byId = new Map(capsules.map((c) => [c.instanceId, c]));

  const addPair = (a: SpatialCapsule, b: SpatialCapsule, source: 'explicit' | 'magnetic', dist: number) => {
    const key = a.instanceId < b.instanceId ? `${a.instanceId}::${b.instanceId}` : `${b.instanceId}::${a.instanceId}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    const { pathD, midX, midY } = buildOrthogonalBusPath(a, b);
    links.push({
      id: `bus-${key}`,
      fromId: a.instanceId,
      toId: b.instanceId,
      source,
      distancePx: dist,
      pathD,
      midX,
      midY,
    });
  };

  for (const cap of capsules) {
    for (const targetId of cap.wiredToIds) {
      const target = byId.get(targetId);
      if (target) {
        addPair(cap, target, 'explicit', capsuleEdgeGapPx(cap, target));
      }
    }
  }

  // Magnetic proximity snap (limit to nearest 1 magnetic neighbor per capsule for clean visual clarity)
  for (let i = 0; i < capsules.length; i++) {
    const a = capsules[i];
    if (a.minimized) continue;
    let bestNeighbor: { cap: SpatialCapsule; dist: number } | null = null;
    for (let j = i + 1; j < capsules.length; j++) {
      const b = capsules[j];
      if (b.minimized) continue;
      const dist = capsuleEdgeGapPx(a, b);
      if (dist <= snapThresholdPx && (!bestNeighbor || dist < bestNeighbor.dist)) {
        bestNeighbor = { cap: b, dist };
      }
    }
    if (bestNeighbor) {
      addPair(a, bestNeighbor.cap, 'magnetic', bestNeighbor.dist);
    }
  }

  return links;
}

export function buildVerticalPackCapsules(
  packId: 'ai-worker-fleet' | 'sre-overnight-watch' | 'payment-rails-control',
): SpatialCapsule[] {
  const base = resetCapsuleBoardLayout();
  if (packId === 'ai-worker-fleet') return base;

  const packKinds: CapsuleKind[] =
    packId === 'sre-overnight-watch'
      ? [
          'host-memory',
          'worker-handoff',
          'pqc-agility',
          'dual-lease',
          'verification',
          'triad-seked',
          'factory-flow',
          'optical-gate',
        ]
      : [
          'two-plane-lut',
          'verification',
          'pqc-agility',
          'dual-lease',
          'tri-modal-switchboard',
          'host-memory',
          'worker-handoff',
          'optical-gate',
        ];

  return base.map((cap, idx) => {
    const nextKind = packKinds[idx] ?? cap.kind;
    const meta = CAPSULE_KIND_OPTIONS.find((o) => o.kind === nextKind);
    return {
      ...cap,
      kind: nextKind,
      title: meta ? meta.title : cap.title,
      slot: packId === 'sre-overnight-watch' && idx % 3 === 1 ? 'B' : 'A',
    };
  });
}

