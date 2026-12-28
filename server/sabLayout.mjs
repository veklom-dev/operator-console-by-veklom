/**
 * Veklom RCPT-1410 Hardware-Aligned Seqlock & SPSC SharedArrayBuffer (SAB) Layout (v2)
 *
 * Linux-kernel-style two-thread Sequence Lock (Seqlock) with configurable cache-line stride
 * (64-byte standard MESI/MOESI isolation, or 128-byte Intel x86-64 spatial prefetcher isolation):
 *
 *   Line 0 (Offset 0x00 .. stride-1):
 *     Int32 sequence counter S at byte 0x00 + explicit zero-padding to isolate S on its own line.
 *     Producer writes odd S = 2k + 1 while writing Slot_write = k mod 2, then even S = 2k + 2.
 *     Reader loads S1, derives committed slot k = (S1 >>> 1) - 1, slotIdx = k & 1, copies payload,
 *     re-loads S2, and retries if S1 is odd or S1 !== S2.
 *
 *   Line 1 (Offset stride .. 2*stride-1):     Producer-owned counters & ringHead
 *   Line 2 (Offset 2*stride .. 3*stride-1):   Consumer & authoritative E-Stop counters (ringTail, HTTP 423 latch)
 *   Slot 0 (Offset 3*stride .. +512):         Double-buffer spatial snapshot Slot A
 *   Slot 1 (Offset 3*stride+512 .. +512):     Double-buffer spatial snapshot Slot B
 *   Rolling SPSC Ring Samples:                19 channels * 60,000 Float32 (4,560,000 bytes)
 *   Rolling SPSC Ring Timestamps:             60,000 BigInt64 ns (480,000 bytes)
 */

export const CACHE_LINE_BYTES = 64;
export const PREFETCH_LINE_BYTES = 128;
export const SLOT_BYTES = 512;
export const SLOT_COUNT = 2;

export const CHANNELS = 19;
export const RING_CAPACITY = 60_000;
export const RING_SAMPLES_BYTES = CHANNELS * RING_CAPACITY * Float32Array.BYTES_PER_ELEMENT; // 4,560,000
export const RING_TIMESTAMPS_BYTES = RING_CAPACITY * BigInt64Array.BYTES_PER_ELEMENT; // 480,000

// Spatial slot payload geometry (fits comfortably inside 512 bytes)
export const POLYGON_VERTICES = 8; // 8 vertices * 2 (x, y) = 16 Float64s
export const POLYGON_FLOATS = POLYGON_VERTICES * 2; // 16
export const SCANNER_FLOATS = 4; // [x, y, z, driftCode]
export const SRAM_METRICS_FLOATS = 4; // [latencyNs, cacheHitRatio, cpuSplit, gpuSplit]
export const SPATIAL_FLOATS = POLYGON_FLOATS + SCANNER_FLOATS + SRAM_METRICS_FLOATS; // 24 Float64 = 192 bytes
export const SLOT_META_I64_OFFSET_IN_SLOT = 256; // 64-byte aligned within slot: [frameSeq, timestampNs, canary]

// Default nanosecond base strictly above Number.MAX_SAFE_INTEGER (2^53 - 1 = 9,007,199,254,740,991)
export const BASE_TIMESTAMP_NS = 18_014_398_509_481_984n;

export function computeSabLayout(cacheLineStride = CACHE_LINE_BYTES) {
  if (cacheLineStride !== 64 && cacheLineStride !== 128) {
    throw new RangeError(`cacheLineStride must be 64 or 128, got ${cacheLineStride}`);
  }
  const line0Offset = 0; // Isolated Seqlock S at byte 0x00 + explicit zero-padding
  const line1Offset = cacheLineStride; // Producer-owned ringHead & totals
  const line2Offset = cacheLineStride * 2; // Consumer & E-Stop control plane
  const headerBytes = cacheLineStride * 3;
  const slot0Offset = headerBytes;
  const slot1Offset = headerBytes + SLOT_BYTES;
  const ringSamplesOffset = headerBytes + SLOT_BYTES * SLOT_COUNT;
  const ringTimestampsOffset = ringSamplesOffset + RING_SAMPLES_BYTES;
  const unalignedEnd = ringTimestampsOffset + RING_TIMESTAMPS_BYTES;
  const totalSabBytes = Math.ceil(unalignedEnd / cacheLineStride) * cacheLineStride;

  return {
    cacheLineStride,
    line0Offset,
    line1Offset,
    line2Offset,
    headerBytes,
    slot0Offset,
    slot1Offset,
    ringSamplesOffset,
    ringTimestampsOffset,
    totalSabBytes,
    // Int32 indices
    idxSeqCounter: 0, // Byte 0x00 (rest of Line 0 explicitly zero-padded)
    idxRingHead: line1Offset / 4,
    idxProducerEpoch: line1Offset / 4 + 1,
    i64IdxTotalPublished: line1Offset / 8 + 1,
    i64IdxLatestTimestampNs: line1Offset / 8 + 2,
    idxRingTail: line2Offset / 4,
    idxConsumerReads: line2Offset / 4 + 1,
    idxTearDetections: line2Offset / 4 + 2,
    idxEstopLatched: line2Offset / 4 + 3,
    idxHighwaterStopEpoch: line2Offset / 4 + 4,
    idxRetriesExhausted: line2Offset / 4 + 5,
    i64IdxStopTimestampNs: line2Offset / 8 + 3,
    i64IdxRingHead: line1Offset / 8 + 3,
    i64IdxRingTail: line2Offset / 8 + 4,
    // Back-compat meta offset constant stored inside ctrl line 1 padding byte? No — caller passes stride or uses views.layout
    seqPaddingBytes: cacheLineStride - 4,
  };
}

// Default 64-byte layout exported constants for concise imports
const DEFAULT_LAYOUT = computeSabLayout(CACHE_LINE_BYTES);
export const HEADER_BYTES = DEFAULT_LAYOUT.headerBytes; // 192 bytes (3 isolated 64B lines)
export const SLOT0_OFFSET = DEFAULT_LAYOUT.slot0Offset; // 192
export const SLOT1_OFFSET = DEFAULT_LAYOUT.slot1Offset; // 704
export const RING_SAMPLES_OFFSET = DEFAULT_LAYOUT.ringSamplesOffset; // 1216
export const RING_TIMESTAMPS_OFFSET = DEFAULT_LAYOUT.ringTimestampsOffset; // 4,561,216
export const TOTAL_SAB_BYTES = DEFAULT_LAYOUT.totalSabBytes; // 5,041,216 (divisible by 64, < 5 MiB)

// Export default indices matching computeSabLayout(64)
export const IDX_SEQ_COUNTER = DEFAULT_LAYOUT.idxSeqCounter;
export const IDX_RING_HEAD = DEFAULT_LAYOUT.idxRingHead;
export const IDX_PRODUCER_EPOCH = DEFAULT_LAYOUT.idxProducerEpoch;
export const I64_IDX_TOTAL_PUBLISHED = DEFAULT_LAYOUT.i64IdxTotalPublished;
export const I64_IDX_LATEST_TIMESTAMP_NS = DEFAULT_LAYOUT.i64IdxLatestTimestampNs;
export const IDX_RING_TAIL = DEFAULT_LAYOUT.idxRingTail;
export const IDX_CONSUMER_READS = DEFAULT_LAYOUT.idxConsumerReads;
export const IDX_TEAR_DETECTIONS = DEFAULT_LAYOUT.idxTearDetections;
export const IDX_ESTOP_LATCHED = DEFAULT_LAYOUT.idxEstopLatched;
export const IDX_HIGHWATER_STOP_EPOCH = DEFAULT_LAYOUT.idxHighwaterStopEpoch;
export const IDX_RETRIES_EXHAUSTED = DEFAULT_LAYOUT.idxRetriesExhausted;
export const I64_IDX_STOP_TIMESTAMP_NS = DEFAULT_LAYOUT.i64IdxStopTimestampNs;
export const I64_IDX_RING_HEAD = DEFAULT_LAYOUT.i64IdxRingHead;
export const I64_IDX_RING_TAIL = DEFAULT_LAYOUT.i64IdxRingTail;

// Hardware memory ordering profiles matching V8 lowered assembly across ISAs
export const HARDWARE_ORDERING_PROFILES = Object.freeze({
  x64: {
    architecture: 'x86-64',
    memoryModel: 'Strong (TSO — Total Store Order)',
    loweredPrimitives: 'MOV; LOCK-prefixed or XCHG for atomic RMW',
    barrierMechanism: 'Implicit load/store ordering; MFENCE for sequentially consistent stores',
    recommendedStrideBytes: 128,
  },
  arm64: {
    architecture: 'ARM64 (AArch64)',
    memoryModel: 'Weak (Relaxed Ordering)',
    loweredPrimitives: 'Load-Acquire (LDAR) and Store-Release (STLR)',
    barrierMechanism: 'One-way instruction barriers; optional DMB ISH data memory barriers',
    recommendedStrideBytes: 64,
  },
  'arm64-lse': {
    architecture: 'ARMv8.1+ LSE',
    memoryModel: 'Weak (Large System Extensions)',
    loweredPrimitives: 'Single-instruction atomics (LDADD, SWP, CAS)',
    barrierMechanism: 'Hardware atomic RMW without exclusive-monitor retry loops or livelock',
    recommendedStrideBytes: 64,
  },
});

export function getHardwareOrderingProfile(arch = (typeof process !== 'undefined' ? process.arch : 'x64')) {
  if (arch === 'arm64') return HARDWARE_ORDERING_PROFILES.arm64;
  if (arch === 'arm64-lse') return HARDWARE_ORDERING_PROFILES['arm64-lse'];
  return HARDWARE_ORDERING_PROFILES.x64;
}

// Reusable scratch buffer for Float64 -> BigInt64 bit inspection (no heap alloc in hot loop)
const scratchF64 = new Float64Array(1);
const scratchU64 = new BigUint64Array(scratchF64.buffer);

function float64ToBits(val) {
  scratchF64[0] = val;
  return scratchU64[0];
}

// 64-bit SplitMix finalizer for deterministic frame canary mixing
const MASK_64 = (1n << 64n) - 1n;
export function computeFrameCanary(frameSeqBigInt, timestampNsBigInt, firstCoordFloat, lastCoordFloat) {
  const b0 = BigInt.asUintN(64, frameSeqBigInt);
  const b1 = BigInt.asUintN(64, timestampNsBigInt);
  const b2 = float64ToBits(firstCoordFloat);
  const b3 = float64ToBits(lastCoordFloat);

  let z = (b0 ^ (b1 * 0x9e3779b97f4a7c15n) ^ (b2 << 1n) ^ (b3 >> 1n) ^ 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
  z = (z ^ (z >> 31n)) & MASK_64;
  return BigInt.asIntN(64, z);
}

export function attachTelemetrySabViews(sab, { cacheLineStride = CACHE_LINE_BYTES } = {}) {
  if (!(sab instanceof SharedArrayBuffer)) {
    throw new TypeError('Expected a SharedArrayBuffer instance');
  }
  const layout = computeSabLayout(cacheLineStride);
  if (sab.byteLength < layout.totalSabBytes) {
    throw new RangeError(`SAB too small: got ${sab.byteLength}, need ${layout.totalSabBytes} (stride ${cacheLineStride}B)`);
  }
  const ctrlI32 = new Int32Array(sab, 0, layout.headerBytes / 4);
  const ctrlI64 = new BigInt64Array(sab, 0, layout.headerBytes / 8);

  const slots = [0, 1].map((idx) => {
    const base = layout.headerBytes + idx * SLOT_BYTES;
    return {
      floats: new Float64Array(sab, base, SPATIAL_FLOATS),
      metaI64: new BigInt64Array(sab, base + SLOT_META_I64_OFFSET_IN_SLOT, 3), // [frameSeq, timestampNs, canary]
    };
  });

  const ringSamples = new Float32Array(sab, layout.ringSamplesOffset, CHANNELS * RING_CAPACITY);
  const ringTimestamps = new BigInt64Array(sab, layout.ringTimestampsOffset, RING_CAPACITY);

  return {
    sab,
    layout,
    cacheLineStride,
    byteLength: sab.byteLength,
    ctrlI32,
    ctrlI64,
    slots,
    ringSamples,
    ringTimestamps,
  };
}

export function createTelemetrySab({ cacheLineStride = CACHE_LINE_BYTES } = {}) {
  const layout = computeSabLayout(cacheLineStride);
  const sab = new SharedArrayBuffer(layout.totalSabBytes);
  // Explicit zero-padding already guaranteed by SharedArrayBuffer spec, re-confirmed cleanly on Line 0
  const views = attachTelemetrySabViews(sab, { cacheLineStride });
  Atomics.store(views.ctrlI32, layout.idxSeqCounter, 0);
  Atomics.store(views.ctrlI32, layout.idxRingHead, 0);
  Atomics.store(views.ctrlI32, layout.idxRingTail, 0);
  Atomics.store(views.ctrlI32, layout.idxProducerEpoch, 1);
  Atomics.store(views.ctrlI32, layout.idxConsumerReads, 0);
  Atomics.store(views.ctrlI32, layout.idxTearDetections, 0);
  Atomics.store(views.ctrlI32, layout.idxEstopLatched, 0);
  Atomics.store(views.ctrlI32, layout.idxHighwaterStopEpoch, 0);
  Atomics.store(views.ctrlI32, layout.idxRetriesExhausted, 0);
  Atomics.store(views.ctrlI64, layout.i64IdxTotalPublished, 0n);
  Atomics.store(views.ctrlI64, layout.i64IdxLatestTimestampNs, BASE_TIMESTAMP_NS);
  Atomics.store(views.ctrlI64, layout.i64IdxStopTimestampNs, 0n);
  Atomics.store(views.ctrlI64, layout.i64IdxRingHead, 0n);
  Atomics.store(views.ctrlI64, layout.i64IdxRingTail, 0n);
  return views;
}

export function createEmptyFrameBuffer() {
  return {
    floats: new Float64Array(SPATIAL_FLOATS),
    frameSeq: 0n,
    timestampNs: 0n,
    canary: 0n,
    committedSlot: 0,
    seqlockS: 0,
  };
}

/**
 * Pure Linux-style Two-Thread Seqlock Producer Write (Slot_write = k mod 2)
 * - Sequence S lives alone on Cache Line 0 (offset 0x00, padded to 64/128 bytes)
 * - Transitions S from even 2k -> odd (2k + 1) -> write Slot_write -> even (2k + 2)
 */
export function writeSpatialFrameAtomic(views, frameFloats, frameSeqBigInt, timestampNsBigInt) {
  const t0 = performance.now();
  const L = views.layout;
  const currentS = Atomics.load(views.ctrlI32, L.idxSeqCounter) >>> 0;
  const k = currentS >>> 1;
  const writeSlotIdx = k & 1; // Slot_write = k mod 2
  const slot = views.slots[writeSlotIdx];

  const canary = computeFrameCanary(
    frameSeqBigInt,
    timestampNsBigInt,
    frameFloats[0],
    frameFloats[SPATIAL_FLOATS - 1]
  );

  // Flip S to odd (2k + 1): writer active fence
  Atomics.store(views.ctrlI32, L.idxSeqCounter, (currentS + 1) | 0);

  slot.floats.set(frameFloats);
  slot.metaI64[0] = frameSeqBigInt;
  slot.metaI64[1] = timestampNsBigInt;
  slot.metaI64[2] = canary;

  // Flip S to even (2k + 2): commit fence (no separate activeSlot atomic needed!)
  Atomics.store(views.ctrlI32, L.idxSeqCounter, (currentS + 2) | 0);
  Atomics.store(views.ctrlI64, L.i64IdxLatestTimestampNs, timestampNsBigInt);
  Atomics.store(views.ctrlI64, L.i64IdxTotalPublished, frameSeqBigInt);

  return (performance.now() - t0) * 1000;
}

/**
 * Unsafe single-slot writer used strictly by MUT-01 adversarial mutation audit.
 * Writes directly into slot 0 without slot alternation or sequence fencing.
 */
export function writeSpatialFrameUnsafeSingleSlot(views, frameFloats, frameSeqBigInt, timestampNsBigInt) {
  const slot = views.slots[0];
  const canary = computeFrameCanary(
    frameSeqBigInt,
    timestampNsBigInt,
    frameFloats[0],
    frameFloats[SPATIAL_FLOATS - 1]
  );
  slot.metaI64[0] = frameSeqBigInt;
  for (let i = 0; i < 12; i += 1) {
    slot.floats[i] = frameFloats[i];
  }
  slot.metaI64[1] = timestampNsBigInt;
  for (let i = 12; i < SPATIAL_FLOATS; i += 1) {
    slot.floats[i] = frameFloats[i];
  }
  slot.metaI64[2] = canary;
}

/**
 * Pure Seqlock Optimistic Reader with deterministic canary check.
 * Checks S1 before reading committed slot ((S1 >>> 1) - 1) & 1, then checks S2 after.
 * Retries if S1 is odd or S1 !== S2. Guarantees 0% tearing with zero mutexes.
 */
export function readSpatialFrameAtomic(views, outFrame, maxRetries = 128) {
  const t0 = performance.now();
  const L = views.layout;
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const s1 = Atomics.load(views.ctrlI32, L.idxSeqCounter) >>> 0;
    if ((s1 & 1) !== 0) {
      continue;
    }
    if (s1 === 0 && Atomics.load(views.ctrlI64, L.i64IdxTotalPublished) === 0n) {
      return { ok: true, empty: true, torn: false, retries: attempt, readUs: (performance.now() - t0) * 1000, seqlockS: 0 };
    }

    const committedK = (s1 >>> 1) - 1;
    const readSlotIdx = committedK & 1;
    const slot = views.slots[readSlotIdx];

    outFrame.floats.set(slot.floats);
    outFrame.frameSeq = slot.metaI64[0];
    outFrame.timestampNs = slot.metaI64[1];
    outFrame.canary = slot.metaI64[2];
    outFrame.committedSlot = readSlotIdx;
    outFrame.seqlockS = s1;

    const s2 = Atomics.load(views.ctrlI32, L.idxSeqCounter) >>> 0;
    if (s1 !== s2) {
      continue;
    }

    const expectedCanary = computeFrameCanary(
      outFrame.frameSeq,
      outFrame.timestampNs,
      outFrame.floats[0],
      outFrame.floats[SPATIAL_FLOATS - 1]
    );
    const torn = outFrame.canary !== expectedCanary;
    if (torn) {
      Atomics.add(views.ctrlI32, L.idxTearDetections, 1);
    }
    Atomics.add(views.ctrlI32, L.idxConsumerReads, 1);
    return {
      ok: !torn,
      empty: false,
      torn,
      retries: attempt,
      seqlockS: s1,
      committedSlot: readSlotIdx,
      readUs: (performance.now() - t0) * 1000,
    };
  }
  Atomics.add(views.ctrlI32, L.idxRetriesExhausted, 1);
  return {
    ok: false,
    empty: false,
    torn: false,
    retries: maxRetries,
    readUs: (performance.now() - t0) * 1000,
  };
}

/**
 * Unsafe single-slot reader used strictly by MUT-01 adversarial mutation audit.
 */
export function readSpatialFrameUnsafeSingleSlot(views, outFrame) {
  const t0 = performance.now();
  const slot = views.slots[0];
  outFrame.floats.set(slot.floats);
  outFrame.frameSeq = slot.metaI64[0];
  outFrame.timestampNs = slot.metaI64[1];
  outFrame.canary = slot.metaI64[2];

  const expectedCanary = computeFrameCanary(
    outFrame.frameSeq,
    outFrame.timestampNs,
    outFrame.floats[0],
    outFrame.floats[SPATIAL_FLOATS - 1]
  );
  const invariantBroken = outFrame.floats[0] !== -outFrame.floats[SPATIAL_FLOATS - 1];
  const torn = outFrame.frameSeq > 0n && (outFrame.canary !== expectedCanary || invariantBroken);
  return {
    ok: !torn,
    torn,
    readUs: (performance.now() - t0) * 1000,
  };
}

const RING_CAPACITY_BIG = BigInt(RING_CAPACITY);

/**
 * Push one 19-channel sample + BigInt64 nanosecond timestamp into the SPSC ring buffer.
 * Uses monotonic BigInt64 ring cursor to prevent 32-bit wraparound over 4-6h Watch-Mode shifts.
 */
export function pushRingSampleSpsc(views, channelValues, timestampNsBigInt) {
  const L = views.layout;
  const head = Atomics.load(views.ctrlI64, L.i64IdxRingHead);
  const slotIdx = Number(head % RING_CAPACITY_BIG);
  for (let ch = 0; ch < CHANNELS; ch += 1) {
    views.ringSamples[ch * RING_CAPACITY + slotIdx] = channelValues[ch];
  }
  views.ringTimestamps[slotIdx] = timestampNsBigInt;
  const nextHead = head + 1n;
  Atomics.store(views.ctrlI64, L.i64IdxRingHead, nextHead);
  Atomics.store(views.ctrlI32, L.idxRingHead, Number(nextHead & 0xffffffffn) | 0);
}

/**
 * Drain up to maxCount samples for a selected channel into pre-allocated output arrays.
 */
export function drainRingChannelSpsc(views, channelIdx, maxCount, outTimestampsNs, outValues) {
  if (!Number.isInteger(channelIdx) || channelIdx < 0 || channelIdx >= CHANNELS) {
    throw new RangeError(`Invalid channelIdx ${channelIdx}: expected 0..${CHANNELS - 1}`);
  }
  if (!Number.isFinite(maxCount) || maxCount <= 0) return 0;
  const L = views.layout;
  const head = Atomics.load(views.ctrlI64, L.i64IdxRingHead);
  const tail = Atomics.load(views.ctrlI64, L.i64IdxRingTail);
  let available = head - tail;
  if (available <= 0n) return 0;
  if (available > RING_CAPACITY_BIG) {
    available = RING_CAPACITY_BIG;
  }
  const toRead = Math.min(Number(available), maxCount, outTimestampsNs.length, outValues.length);
  if (toRead <= 0) return 0;
  const start = head - BigInt(toRead);
  const chOffset = channelIdx * RING_CAPACITY;
  for (let i = 0; i < toRead; i += 1) {
    const idx = Number((start + BigInt(i)) % RING_CAPACITY_BIG);
    outTimestampsNs[i] = views.ringTimestamps[idx];
    outValues[i] = views.ringSamples[chOffset + idx];
  }
  Atomics.store(views.ctrlI64, L.i64IdxRingTail, head);
  Atomics.store(views.ctrlI32, L.idxRingTail, Number(head & 0xffffffffn) | 0);
  return toRead;
}

/**
 * Non-blocking snapshot peek for HTTP / SSE coalesced mirrors without advancing ring tail.
 */
export function peekLatestRingWindowSpsc(views, channelIdx, maxCount, outTimestampsNs, outValues) {
  if (!Number.isInteger(channelIdx) || channelIdx < 0 || channelIdx >= CHANNELS) {
    throw new RangeError(`Invalid channelIdx ${channelIdx}: expected 0..${CHANNELS - 1}`);
  }
  if (!Number.isFinite(maxCount) || maxCount <= 0) return 0;
  const L = views.layout;
  const head = Atomics.load(views.ctrlI64, L.i64IdxRingHead);
  const available = head < RING_CAPACITY_BIG ? head : RING_CAPACITY_BIG;
  if (available <= 0n) return 0;
  const toRead = Math.min(Number(available), maxCount, outTimestampsNs.length, outValues.length);
  if (toRead <= 0) return 0;
  const start = head - BigInt(toRead);
  const chOffset = channelIdx * RING_CAPACITY;
  for (let i = 0; i < toRead; i += 1) {
    const idx = Number((start + BigInt(i)) % RING_CAPACITY_BIG);
    outTimestampsNs[i] = views.ringTimestamps[idx];
    outValues[i] = views.ringSamples[chOffset + idx];
  }
  return toRead;
}

/**
 * Tracks browser WebGL context cap (8–16 active contexts) and explicit capsule teardown.
 */
export class CapsuleLifecycleTracker {
  constructor(maxContexts = 16) {
    this.maxContexts = maxContexts;
    this.active = new Map();
    this.peakActive = 0;
    this.totalAllocated = 0;
    this.totalDisposed = 0;
    this.peakRetainedBytes = 0;
    this.retainedBytes = 0;
  }

  mountCapsule(id, vramBytes = 0) {
    if (!Number.isFinite(vramBytes) || vramBytes < 0) {
      throw new RangeError(`Invalid vramBytes: ${vramBytes}`);
    }
    if (this.active.has(id)) {
      throw new Error(`Capsule already mounted: ${id}`);
    }
    if (this.active.size >= this.maxContexts) {
      throw new RangeError(`WEBGL_CONTEXT_CAP_EXCEEDED: max ${this.maxContexts} simultaneous contexts`);
    }
    const entry = {
      id,
      vramBytes,
      contextLostCalled: false,
      loopStopped: false,
      ref: { alive: true },
    };
    this.active.set(id, entry);
    this.totalAllocated += 1;
    this.retainedBytes += vramBytes;
    if (this.active.size > this.peakActive) this.peakActive = this.active.size;
    if (this.retainedBytes > this.peakRetainedBytes) this.peakRetainedBytes = this.retainedBytes;
    return entry;
  }

  suspendCapsule(id) {
    const entry = this.active.get(id);
    if (!entry) return false;
    entry.loopStopped = true;
    return true;
  }

  unmountCapsule(id) {
    const entry = this.active.get(id);
    if (!entry) return false;
    entry.loopStopped = true;
    entry.contextLostCalled = true;
    entry.ref = null;
    this.retainedBytes -= entry.vramBytes;
    this.active.delete(id);
    this.totalDisposed += 1;
    return true;
  }

  stats() {
    return {
      activeContexts: this.active.size,
      peakActive: this.peakActive,
      maxContexts: this.maxContexts,
      totalAllocated: this.totalAllocated,
      totalDisposed: this.totalDisposed,
      retainedBytes: this.retainedBytes,
      peakRetainedBytes: this.peakRetainedBytes,
      leakedContexts: this.active.size,
    };
  }
}
