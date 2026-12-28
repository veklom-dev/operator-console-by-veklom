import React from 'react';
import {
  LayerSkipBitmaskSnapshot,
  PipelineMode,
  RingBufferFrame,
} from '../engine/veklomEngine';

interface RingBufferInspectorProps {
  mode: PipelineMode;
  ringHead: number;
  ringTail: number;
  ringFrames: RingBufferFrame[];
  layerSkipSnapshot: LayerSkipBitmaskSnapshot;
}

export const RingBufferInspector: React.FC<RingBufferInspectorProps> = ({
  mode,
  ringHead,
  ringTail,
  ringFrames,
  layerSkipSnapshot,
}) => {
  const isHybrid = mode === 'hybrid-v2-v3';

  return (
    <section
      id="hardware-bus"
      aria-label="Hardware Substrate Inspectors"
      className="handheld-panel flex flex-col gap-5 p-5"
    >
      {/* Part 1: 64-Byte Lock-Free Dual-Core User-Space Ring Buffer */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-headline text-base font-semibold text-[#edf3f5]">
              Dual-Core Lock-Free Ring Buffer
            </h2>
            <p className="mt-0.5 text-xs text-[#94a8b0]">
              64B user-space pinned frames (TypedArray.fill · 0 mprotect) · 60 µs watchdog · RCPT-1421
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono-label text-[#94a8b0]">
            <span>
              HEAD <strong className="text-[#63c7d6]">[{ringHead}]</strong>
            </span>
            <span aria-hidden="true">/</span>
            <span>
              TAIL <strong className="text-[#87d69b]">[{ringTail}]</strong>
            </span>
          </div>
        </div>

        <div
          className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
          data-testid="ring-buffer-grid"
        >
          {ringFrames.map((frame) => {
            const isHead = frame.slot === ringHead;
            const isTail = frame.slot === ringTail;
            const isAlert = frame.status === 'STALLED' || frame.status === 'REJECTED';
            const overBudget = frame.watchdogUs >= 60;

            return (
              <div
                key={frame.slot}
                className={`rounded-md border p-2.5 transition-colors ${
                  isAlert
                    ? 'border-[#f27474]/60 bg-[#f27474]/10'
                    : isHead
                      ? 'border-[#63c7d6]/65 bg-[#163840]/70'
                      : 'border-[#213138] bg-[#0e1619]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono-label">
                  <span className="text-[#edf3f5]">
                    S{frame.slot} · {frame.offsetHex}
                  </span>
                  <span
                    className={
                      isAlert
                        ? 'text-[#f27474]'
                        : isHead
                          ? 'text-[#63c7d6]'
                          : isTail
                            ? 'text-[#87d69b]'
                            : 'text-[#5d7882]'
                    }
                  >
                    {isAlert
                      ? frame.status === 'REJECTED'
                        ? 'KILL'
                        : 'STALL'
                      : isHead
                        ? 'WRITE'
                        : isTail
                          ? 'READ'
                          : '64B'}
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline justify-between font-mono-label">
                  <span className="text-xs font-semibold text-[#edf3f5]">
                    #{frame.sequence}
                  </span>
                  <span
                    className={`text-[11px] ${
                      overBudget ? 'text-[#e8b954]' : 'text-[#87d69b]'
                    }`}
                  >
                    {frame.watchdogUs} µs
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px] font-mono-label text-[#94a8b0]">
                  <span className="truncate">{frame.payloadKind}</span>
                  <span className="ml-1 shrink-0 text-[#5d7882]">{frame.merklePrefix}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <hr className="border-t border-[#213138]" />

      {/* Part 2: 8-Token Windowed LayerSkip / FlexiDepth Bitmask (RCPT-1412-B + 1413-B + 1420) */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-headline text-base font-semibold text-[#edf3f5]">
              8-Token Windowed LayerSkip / FlexiDepth Bitmask
            </h2>
            <p className="mt-0.5 text-xs text-[#94a8b0]">
              RCPT-1412-B/1413-B/1420 · MiSTiQ/HBQ FP8/NVFP4 · 32-bit fixed-point (RCPT-1411)
            </p>
          </div>
          <div className="text-xs font-mono-label text-[#63c7d6]" data-testid="layerskip-hex-mask">
            {layerSkipSnapshot.hexMask}
          </div>
        </div>

        {/* 32-Layer Discrete Bit Grid */}
        <div
          className="mt-3 grid grid-cols-8 gap-1.5 sm:grid-cols-16"
          aria-label="32-layer windowed LayerSkip activation bitmask"
        >
          {layerSkipSnapshot.activeLayerBits.map((bit, idx) => {
            const active = bit === 1;
            const isAnchor = idx < 4 || idx >= 28;
            return (
              <div
                key={idx}
                title={`Layer ${idx}: ${active ? 'Active' : 'Skipped by 8-token windowed LayerSkip'}`}
                className={`flex flex-col items-center justify-center rounded border py-1.5 text-[10px] font-mono-label transition-colors ${
                  active
                    ? isHybrid
                      ? isAnchor
                        ? 'border-[#63c7d6]/60 bg-[#163840] text-[#c7f0f7]'
                        : 'border-[#87d69b]/50 bg-[#87d69b]/15 text-[#87d69b]'
                      : 'border-[#e8b954]/55 bg-[#e8b954]/15 text-[#e8b954]'
                    : 'border-[#213138] bg-[#0c1214] text-[#415861]'
                }`}
              >
                <span>L{String(idx).padStart(2, '0')}</span>
                <span className="mt-0.5 text-[9px]">{active ? '1' : '0'}</span>
              </div>
            );
          })}
        </div>

        {/* Windowed LayerSkip & Fixed-Point Readouts */}
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3 py-2">
            <div className="text-[11px] text-[#94a8b0]">Active Layers</div>
            <div className="mt-0.5 text-sm font-semibold font-mono-label text-[#edf3f5]">
              {layerSkipSnapshot.activeLayerCount} / {layerSkipSnapshot.totalLayers}
            </div>
          </div>
          <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3 py-2">
            <div className="text-[11px] text-[#94a8b0]">L3 Hit / Miss</div>
            <div
              className={`mt-0.5 text-sm font-semibold font-mono-label ${
                layerSkipSnapshot.l3MissRatePct > 8 ? 'text-[#e8b954]' : 'text-[#87d69b]'
              }`}
            >
              {layerSkipSnapshot.l3HitRatePct.toFixed(1)}% / {layerSkipSnapshot.l3MissRatePct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3 py-2">
            <div className="text-[11px] text-[#94a8b0]">Perplexity Δ (4-bit)</div>
            <div
              className={`mt-0.5 text-sm font-semibold font-mono-label ${
                layerSkipSnapshot.perplexityDeltaPct <= 0.05 ? 'text-[#63c7d6]' : 'text-[#e8b954]'
              }`}
            >
              {layerSkipSnapshot.perplexityDeltaPct.toFixed(3)}%
            </div>
          </div>
          <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3 py-2">
            <div className="text-[11px] text-[#94a8b0]">Fixed-Point Drift</div>
            <div className="mt-0.5 text-sm font-semibold font-mono-label text-[#87d69b]">
              {layerSkipSnapshot.fixedPointDriftPct.toFixed(2)}% ({layerSkipSnapshot.batchSize}-tok)
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
