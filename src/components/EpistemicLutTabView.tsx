/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { OctagonAlert, Play, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  EpistemicActionType,
  EpistemicLifecycleState,
  LUT_CARTRIDGES,
  LutCartridgeId,
} from '../engine/epistemicLutEngine';

interface EpistemicLutTabViewProps {
  epistemic: EpistemicLifecycleState;
  onEpistemicAction: (action: EpistemicActionType) => void;
  onToggleEStop: () => void;
  onSelectLutCartridge: (cartridgeId: LutCartridgeId) => void;
  onRun1000CaseLut: () => void;
}

const CARTRIDGE_IDS: LutCartridgeId[] = ['RCPT-1410', 'RCPT-1411', 'RCPT-1412'];

const CONSUMER_CATCHES = [
  {
    id: 'CATCH-01',
    title: '0.8 ms vs. 6.3 ms Latency Collision Solved',
    detail:
      'Hot path executes only the 48B constant-time bitwise LUT (~1.2 µs) + pinned 3σ check (< 60 µs). Heavy Z3 (6.3 ms) & KV-PRM (4.6 ms) run asynchronously off-path.',
  },
  {
    id: 'CATCH-02',
    title: 'Calibration Gap Guard (Bar ≠ Empirical VCS)',
    detail:
      'Blocks auto-promotion when rhetorical pressure hits 89–92 Bar while VCS is still 0.028–0.033 (CANDIDATE_UNVERIFIED) until 2-seed 0-drift benchmarks clear.',
  },
  {
    id: 'CATCH-03',
    title: 'Depth-1 Staging + Ring-3 Atomic Pointer Swap',
    detail:
      'Eliminates overlay chain drag (>15% p99) & split-brain routing. Cutover swaps 1 active root in <50 µs (rollback <=4.4 µs) with 0B mutated in archived Cold-Storage.',
  },
] as const;

export function EpistemicLutTabView({
  epistemic,
  onEpistemicAction,
  onToggleEStop,
  onSelectLutCartridge,
  onRun1000CaseLut,
}: EpistemicLutTabViewProps) {
  const activeCartridge = LUT_CARTRIDGES[epistemic.selectedCartridge];
  const verdict = epistemic.lastLutVerdict;
  const falsifier = epistemic.lastFalsifierRun;

  const eventToneClass =
    epistemic.lastEventOutcome === 'ATOMIC_CUTOVER'
      ? 'border-[#87d69b]/50 bg-[#0e1918]'
      : epistemic.lastEventOutcome === 'RING3_ROLLBACK'
        ? 'border-[#63c7d6]/50 bg-[#11242a]/60'
        : epistemic.lastEventOutcome === 'BLOCKED_MIMIC'
          ? 'border-[#f27474]/55 bg-[#f27474]/10'
          : 'border-[#e8b954]/50 bg-[#e8b954]/8';

  const eventLabelClass =
    epistemic.lastEventOutcome === 'ATOMIC_CUTOVER'
      ? 'text-[#87d69b]'
      : epistemic.lastEventOutcome === 'RING3_ROLLBACK'
        ? 'text-[#63c7d6]'
        : epistemic.lastEventOutcome === 'BLOCKED_MIMIC'
          ? 'text-[#f27474]'
          : 'text-[#e8b954]';

  return (
    <div className="space-y-4" data-testid="epistemic-lut-view">
      {/* Top Lifecycle & Hardware E-Stop Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-[#213138] bg-[#0e1619] px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono-label text-[#94a8b0] mr-0.5">
            Shift Lifecycle:
          </span>
          <button
            type="button"
            data-testid="epistemic-btn-rhetoric-trap"
            onClick={() => onEpistemicAction('rhetoric-vcs-trap')}
            className="rounded-md border border-[#2b3f47] bg-[#131d21] px-2.5 py-1.5 text-xs font-medium text-[#e8b954] transition-colors hover:border-[#e8b954]/70 hover:bg-[#1a262b] whitespace-nowrap shrink-0"
          >
            Test 92 Bar / 0.028 VCS Hold
          </button>
          <button
            type="button"
            data-testid="epistemic-btn-mimic-burst"
            onClick={() => onEpistemicAction('mimic-burst-ce-epi-02')}
            className="rounded-md border border-[#2b3f47] bg-[#131d21] px-2.5 py-1.5 text-xs font-medium text-[#f27474] transition-colors hover:border-[#f27474]/70 hover:bg-[#1a262b] whitespace-nowrap shrink-0"
          >
            Inject 6× Mimic Burst
          </button>
          <button
            type="button"
            data-testid="epistemic-btn-cutover"
            onClick={() => onEpistemicAction('stage-verified-cutover')}
            className="rounded-md border border-[#63c7d6]/60 bg-[#163840] px-2.5 py-1.5 text-xs font-medium text-[#f4fbff] transition-colors hover:bg-[#1d4852] whitespace-nowrap shrink-0"
          >
            Atomic Ring-3 Cutover
          </button>
          <button
            type="button"
            data-testid="epistemic-btn-rollback"
            onClick={() => onEpistemicAction('rollback-ring3')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2b3f47] bg-[#131d21] px-2.5 py-1.5 text-xs font-medium text-[#94a8b0] transition-colors hover:border-[#63c7d6] hover:text-[#edf3f5] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Ring-3 Rollback (&le;4.4 µs)
          </button>
        </div>

        <button
          type="button"
          data-testid="epistemic-btn-estop"
          aria-pressed={epistemic.eStopHalted}
          onClick={onToggleEStop}
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            epistemic.eStopHalted
              ? 'border-[#f27474] bg-[#f27474]/20 text-[#ffd7d7] hover:bg-[#f27474]/30'
              : 'border-[#f27474]/45 bg-[#171214] text-[#f27474] hover:border-[#f27474] hover:bg-[#f27474]/15'
          }`}
        >
          <OctagonAlert className="h-3.5 w-3.5" aria-hidden="true" />
          {epistemic.eStopHalted ? 'Release E-Stop (HTTP 423)' : 'Engage E-Stop (HTTP 423)'}
        </button>
      </div>

      {/* Calibration Gap & Lifecycle Telemetry Strip */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Active Epoch</div>
          <div
            className="mt-0.5 text-base font-semibold font-mono-label text-[#63c7d6]"
            data-testid="epistemic-active-epoch"
          >
            {epistemic.activeEpoch}
          </div>
          <div className="text-[10px] font-mono-label text-[#5d7882] truncate">
            {epistemic.activeRootHash.slice(0, 17)}
          </div>
        </div>

        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Active Truth Roots</div>
          <div className="mt-0.5 text-base font-semibold font-mono-label text-[#87d69b]">
            {epistemic.activeTruthRootCount}
          </div>
          <div className="text-[10px] font-mono-label text-[#5d7882]">0 split-brain · depth {epistemic.shadowOverlayDepth}/1</div>
        </div>

        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Cold-Storage Archived</div>
          <div
            className="mt-0.5 text-base font-semibold font-mono-label text-[#87d69b]"
            data-testid="epistemic-bytes-mutated"
          >
            {epistemic.archivedColdBytesMutated}B
          </div>
          <div className="text-[10px] font-mono-label text-[#5d7882]">mutated (read-only)</div>
        </div>

        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Bar vs. Empirical VCS</div>
          <div className="mt-0.5 text-base font-semibold font-mono-label text-[#edf3f5]">
            {epistemic.rhetoricalBar} /{' '}
            <span
              className={
                epistemic.adjudicationStatus === 'PROMOTED_VERIFIED'
                  ? 'text-[#87d69b]'
                  : 'text-[#e8b954]'
              }
            >
              {epistemic.empiricalVcs.toFixed(3)}
            </span>
          </div>
          <div
            data-testid="epistemic-adjudication-status"
            className={`text-[10px] font-mono-label truncate ${
              epistemic.adjudicationStatus === 'PROMOTED_VERIFIED'
                ? 'text-[#87d69b]'
                : 'text-[#e8b954]'
            }`}
          >
            {epistemic.adjudicationStatus}
          </div>
        </div>

        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Last Cutover / Swap</div>
          <div className="mt-0.5 text-base font-semibold font-mono-label text-[#63c7d6]">
            {epistemic.lastCutoverUs.toFixed(1)} µs
          </div>
          <div className="text-[10px] font-mono-label text-[#5d7882]">budget &lt; 50 µs Ring-3</div>
        </div>

        <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3 py-2.5">
          <div className="text-[10px] font-mono-label text-[#94a8b0]">Mimics Blocked</div>
          <div
            className="mt-0.5 text-base font-semibold font-mono-label text-[#edf3f5]"
            data-testid="epistemic-mimics-blocked"
          >
            {epistemic.mimicsBlockedCount}
          </div>
          <div className="text-[10px] font-mono-label text-[#5d7882]">CE-EPI-02 95% gate</div>
        </div>
      </div>

      {/* Latest Lifecycle Event Callout */}
      <div className={`rounded-md border px-3.5 py-2.5 ${eventToneClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className={`font-semibold font-mono-label ${eventLabelClass}`} data-testid="epistemic-event-title">
            {epistemic.lastEventTitle}
          </span>
          <span className="text-[11px] font-mono-label text-[#94a8b0]">
            {epistemic.eStopHalted ? 'E-STOP ACTIVE · HTTP 423' : 'Hot-path LUT armed'}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#edf3f5]/90">{epistemic.lastEventDetail}</p>
      </div>

      {/* 2-Column Main Body: Constant-Time LUT Guard Spine + Immutable Archive & Catches */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        {/* Left: Constant-Time 48B Bitwise LUT Guard Spine */}
        <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#213138] pb-2.5">
            <div>
              <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                Constant-Time 48B Bitwise LUT Guard Spine
              </h3>
              <p className="text-[11px] font-mono-label text-[#5d7882]">
                8-byte aligned L1-resident · Zero JSON parsing · Branchless equality masks
              </p>
            </div>
            <button
              type="button"
              data-testid="run-1000-case-lut"
              onClick={onRun1000CaseLut}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#63c7d6] px-3 py-1.5 text-xs font-semibold text-[#081214] transition-colors hover:bg-[#82d5e1] whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Run 1,000-Case Falsifier
            </button>
          </div>

          {/* Cartridge Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {CARTRIDGE_IDS.map((cid) => {
                const active = epistemic.selectedCartridge === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    data-testid={`lut-select-${cid}`}
                    onClick={() => onSelectLutCartridge(cid)}
                    className={`rounded border px-2.5 py-1 text-[11px] font-mono-label transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#63c7d6]/65 bg-[#17363e] text-[#f4fbff]'
                        : 'border-[#213138] bg-[#0c1214] text-[#94a8b0] hover:border-[#38515c] hover:text-[#edf3f5]'
                    }`}
                  >
                    {cid}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono-label text-[#63c7d6]">
              {activeCartridge.lutBytes}B LUT · {activeCartridge.parityHash}
            </span>
          </div>

          {/* Cartridge Title & Rules */}
          <div className="rounded border border-[#213138] bg-[#0c1214] p-3 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[#edf3f5]">{activeCartridge.title}</span>
              <span className="text-[10px] font-mono-label text-[#5d7882]">
                RFC-8785 {activeCartridge.rfc8785Digest.slice(0, 17)}
              </span>
            </div>
            <div className="space-y-1.5">
              {activeCartridge.rules.map((rule) => (
                <div
                  key={rule.ruleId}
                  className="flex items-start justify-between gap-2 border-t border-[#1a272c] pt-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <span className="font-mono-label text-[#63c7d6] mr-2">{rule.ruleId}</span>
                    <span className="text-[#cde0e6]">{rule.summary}</span>
                  </div>
                  <span
                    className={`font-mono-label shrink-0 ${
                      rule.action === 'ESCALATE' ? 'text-[#e8b954]' : 'text-[#f27474]'
                    }`}
                  >
                    {rule.action}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Live LUT Verdict + 1,000-Case Pre-Mount Falsifier Output */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div
              data-testid="lut-live-verdict"
              className={`rounded border px-3 py-2.5 ${
                verdict.httpStatus === 423
                  ? 'border-[#f27474] bg-[#f27474]/12'
                  : verdict.allowed
                    ? 'border-[#87d69b]/45 bg-[#0e1918]'
                    : 'border-[#e8b954]/55 bg-[#e8b954]/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                <span className="text-[#94a8b0]">Live LUT Verdict</span>
                <span
                  className={
                    verdict.httpStatus === 423
                      ? 'text-[#f27474] font-semibold'
                      : verdict.allowed
                        ? 'text-[#87d69b] font-semibold'
                        : 'text-[#e8b954] font-semibold'
                  }
                >
                  HTTP {verdict.httpStatus} · {verdict.ruleId}
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono-label text-[#edf3f5]">
                mask 0x{verdict.violationBitmask.toString(16).padStart(8, '0')} · idx {verdict.lutStateIndex}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#94a8b0]">
                {verdict.plainEnglishReason}
              </p>
            </div>

            <div
              data-testid="lut-1000-summary"
              className="rounded border border-[#213138] bg-[#0c1214] px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                <span className="text-[#94a8b0]">1,000-Case Pre-Mount</span>
                <span
                  className={
                    falsifier.verdict === 'FALSIFIED_KEEP'
                      ? 'text-[#87d69b] font-semibold'
                      : 'text-[#f27474] font-semibold'
                  }
                >
                  ● {falsifier.verdict}
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono-label text-[#edf3f5]">
                {falsifier.adversarialCaught}/{falsifier.adversarialCases} blocked ·{' '}
                {falsifier.bypassRatePct.toFixed(1)}% bypass · {falsifier.benignFpRatePct.toFixed(1)}% FP
              </div>
              <div className="mt-1 text-[11px] font-mono-label text-[#63c7d6]">
                {falsifier.cartridgeId} · avg {falsifier.measuredAvgUs.toFixed(2)} µs / eval (JS VM)
              </div>
            </div>
          </div>
        </div>

        {/* Right: Immutable Cold-Storage Epoch Archive + Consumer-Hardware Catches */}
        <div className="space-y-3.5">
          {/* Immutable Cold-Storage Archive */}
          <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
            <div className="flex items-baseline justify-between gap-2 mb-2.5">
              <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                Immutable Cold-Storage Epoch Archive
              </h3>
              <span className="text-[11px] font-mono-label text-[#87d69b]">
                0B archived mutated
              </span>
            </div>
            <div className="space-y-1.5">
              {epistemic.epochs.map((ep) => {
                const isActive = ep.status === 'ACTIVE_ROOT';
                return (
                  <div
                    key={`${ep.epoch}-${ep.rootHash}`}
                    className={`rounded border px-3 py-2 ${
                      isActive
                        ? 'border-[#63c7d6]/55 bg-[#12262c]/60'
                        : 'border-[#213138] bg-[#0c1214]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                      <span className="text-[#edf3f5] font-semibold">
                        Epoch {ep.epoch} · {ep.rootHash.slice(0, 17)}
                      </span>
                      <span className={isActive ? 'text-[#87d69b]' : 'text-[#5d7882]'}>
                        {isActive ? '● ACTIVE_ROOT' : 'ARCHIVED_RO · 0B'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#94a8b0] truncate">{ep.axiomLabel}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Consumer-Hardware Catches Hardened */}
          <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="font-headline text-sm font-semibold text-[#edf3f5] inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#63c7d6]" aria-hidden="true" />
                Consumer-Hardware Catches Hardened
              </h3>
              <span className="text-[10px] font-mono-label text-[#5d7882]">
                RCPT-1410–1412
              </span>
            </div>
            <div className="space-y-2">
              {CONSUMER_CATCHES.map((item) => (
                <div
                  key={item.id}
                  className="rounded border border-[#213138] bg-[#0c1214] px-3 py-2"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#edf3f5]">{item.title}</span>
                    <span className="text-[10px] font-mono-label text-[#63c7d6] shrink-0">
                      {item.id}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#94a8b0]">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
