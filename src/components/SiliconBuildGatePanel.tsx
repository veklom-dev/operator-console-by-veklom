import React from 'react';
import {
  BuildPhaseNumber,
  SiliconEngineState,
} from '../engine/siliconEngine';

interface SiliconBuildGatePanelProps {
  silicon: SiliconEngineState;
  onExecutePhase: (phase: BuildPhaseNumber) => void;
  onRunAllPhases: () => void;
  onResetPhases: () => void;
}

export const SiliconBuildGatePanel: React.FC<SiliconBuildGatePanelProps> = ({
  silicon,
  onExecutePhase,
  onRunAllPhases,
  onResetPhases,
}) => {
  const verdictColor =
    silicon.overallVerdict === 'KEEP'
      ? 'text-[#87d69b]'
      : silicon.overallVerdict === 'REVISE'
        ? 'text-[#e8b954]'
        : 'text-[#f27474]';

  return (
    <section
      id="build-gates"
      aria-label="Verified Four-Phase Build Sequence and siliconEngine Invariants"
      className="mt-5 handheld-panel flex flex-col gap-5 p-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#213138] pb-4">
        <div>
          <h2 className="font-headline text-base font-semibold text-[#f4fbff]">
            siliconEngine.ts Invariants &amp; Four-Phase Verified Build Sequence
          </h2>
          <p className="mt-0.5 text-xs text-[#94a8b0]">
            No closed-loop PID · No custom SRAM assumptions · User-space TypedArray.fill (
            {silicon.userSpaceArena.zeroingUs.toFixed(1)} µs · 0 mprotect) · RCPT-1411 MAX_INT32 saturation
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="text-xs font-mono-label text-[#94a8b0] mr-1"
            data-testid="build-phase-progress"
          >
            Phase <strong className="text-[#63c7d6]">{silicon.highestCompletedPhase}</strong> / 4
          </span>
          <button
            type="button"
            onClick={onRunAllPhases}
            data-testid="btn-run-all-phases"
            className="rounded-md bg-[#63c7d6] px-3.5 py-2 text-xs font-semibold text-[#081214] transition-colors hover:bg-[#82d5e1] whitespace-nowrap shrink-0"
          >
            Execute Phases 1–4
          </button>
          <button
            type="button"
            onClick={onResetPhases}
            data-testid="btn-reset-phases"
            className="rounded-md border border-[#38515c] bg-[#0e1619] px-3 py-2 text-xs font-medium text-[#94a8b0] transition-colors hover:border-[#63c7d6] hover:text-[#edf3f5] whitespace-nowrap shrink-0"
          >
            Reset Gates
          </button>
        </div>
      </div>

      {/* 1. Six Mandatory siliconEngine.ts Hard Invariants */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
            Six siliconEngine.ts Hard Invariants
          </h3>
          <span
            className={`text-xs font-mono-label ${
              silicon.allInvariantsPass ? 'text-[#87d69b]' : 'text-[#f27474]'
            }`}
            data-testid="silicon-invariants-status"
          >
            {silicon.allInvariantsPass ? '● 6 / 6 Enforced' : '✖ Invariant Violation'}
          </span>
        </div>

        <div
          className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
          data-testid="silicon-invariants-grid"
        >
          {silicon.invariants.map((inv) => (
            <div
              key={inv.id}
              className={`rounded-md border px-3.5 py-2.5 ${
                inv.passed
                  ? 'border-[#213138] bg-[#0e1619]'
                  : 'border-[#f27474]/65 bg-[#f27474]/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                <span className="text-[#94a8b0]">{inv.label}</span>
                <span className={inv.passed ? 'text-[#87d69b] shrink-0' : 'text-[#f27474] shrink-0'}>
                  {inv.passed ? '●' : '✖'}
                </span>
              </div>
              <div className="mt-1 text-xs font-semibold font-mono-label text-[#edf3f5]">
                {inv.measured}
              </div>
              <div className="mt-0.5 text-[10px] font-mono-label text-[#5d7882]">
                {inv.spec}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Strict Sequential Four-Phase Build Sequence */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
            Strict Four-Phase Build Order (Sequential Lock)
          </h3>
          <span className="text-[11px] font-mono-label text-[#5d7882]">
            Phase N+1 unlocks only after Phase N passes
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {silicon.phases.map((phase) => {
            const isPassed = phase.status === 'PASSED';
            const isReady = phase.status === 'READY';
            const isLocked = phase.status === 'LOCKED';

            return (
              <div
                key={phase.phase}
                data-testid={`build-phase-${phase.phase}`}
                data-status={phase.status}
                className={`flex flex-col justify-between rounded-md border p-3.5 transition-colors ${
                  isPassed
                    ? 'border-[#87d69b]/45 bg-[#0e1918]'
                    : isReady
                      ? 'border-[#63c7d6]/55 bg-[#12262c]/70'
                      : 'border-[#213138] bg-[#0c1214]/85 opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                    <span
                      className={
                        isPassed
                          ? 'text-[#87d69b]'
                          : isReady
                            ? 'text-[#63c7d6]'
                            : 'text-[#5d7882]'
                      }
                    >
                      {isPassed ? '● PASSED' : isReady ? '○ READY' : '▪ LOCKED'}
                    </span>
                    <span className="text-[#5d7882]">P0{phase.phase}</span>
                  </div>

                  <h4 className="mt-1 font-headline text-xs font-semibold text-[#edf3f5]">
                    {phase.title}
                  </h4>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#94a8b0]">
                    {phase.subtitle}
                  </p>

                  <ul className="mt-2.5 flex flex-col gap-1.5 border-t border-[#213138] pt-2.5">
                    {phase.checks.map((chk) => (
                      <li key={chk.id} className="text-[11px]">
                        <div className="flex items-start gap-1.5">
                          <span
                            className={`mt-0.5 shrink-0 font-mono-label ${
                              chk.passed ? 'text-[#87d69b]' : 'text-[#5d7882]'
                            }`}
                          >
                            {chk.passed ? '●' : '○'}
                          </span>
                          <div className="min-w-0">
                            <div className="font-medium text-[#edf3f5]/95 leading-tight">
                              {chk.label}
                            </div>
                            <div className="mt-0.5 font-mono-label text-[10px] text-[#94a8b0] break-words">
                              {chk.evidence}
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => onExecutePhase(phase.phase)}
                  data-testid={`btn-exec-phase-${phase.phase}`}
                  className={`mt-3 w-full rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isLocked
                      ? 'cursor-not-allowed border-[#213138] bg-[#0e1619] text-[#415861]'
                      : isPassed
                        ? 'border-[#87d69b]/45 bg-[#87d69b]/12 text-[#87d69b] hover:bg-[#87d69b]/22'
                        : 'border-[#63c7d6]/60 bg-[#163840] text-[#c7f0f7] hover:bg-[#1e4b55]'
                  }`}
                >
                  {isLocked
                    ? `Requires Phase ${phase.phase - 1}`
                    : isPassed
                      ? `Re-Verify Phase ${phase.phase}`
                      : `Run Phase ${phase.phase}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Phase 4 Loopback Routing (127.0.0.1) & KEEP / REVISE / KILL Falsification Suite */}
      <div className="grid grid-cols-1 gap-4 border-t border-[#213138] pt-4 lg:grid-cols-2">
        {/* Local Loopback Routing & MDU Handoff Policy */}
        <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
              Loopback Routing (127.0.0.1) &amp; MDU Handoff Policy
            </h3>
            <span className="text-[11px] font-mono-label text-[#87d69b]">
              ● 3 / 3 Loopback-Only
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#94a8b0]">
            Same-weight <strong className="text-[#edf3f5]">LatentMAS</strong> shares KV caches; cross-family Triad crosses MDU boundaries via{' '}
            <strong className="text-[#63c7d6]">LatentShield</strong> discrete tokens or trained pair-specific <strong className="text-[#edf3f5]">C2C</strong> Fuser (raw linear projection collapses to 20.70%).
          </p>

          <div className="mt-2.5 flex flex-col gap-2">
            {silicon.loopbackRoutes.map((route) => (
              <div
                key={route.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#213138] bg-[#0c1214] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono-label text-[11px]">
                    <span className="text-[#63c7d6] font-semibold">{route.endpoint}</span>
                    <span aria-hidden="true" className="text-[#415861]">·</span>
                    <span className="text-[#edf3f5]">{route.provider}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#94a8b0]">{route.model}</div>
                </div>
                <span className="shrink-0 font-mono-label text-[10px] text-[#87d69b]">
                  {route.handoffMode.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2.5 rounded border border-[#213138] bg-[#0c1214] px-3 py-2 text-[11px] font-mono-label text-[#94a8b0]">
            <span className="text-[#63c7d6]">RCPT-1302 Escalation:</span>{' '}
            {silicon.escalationSample.reason}
          </div>
        </div>

        {/* KEEP / REVISE / KILL Falsification Matrix */}
        <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
              KEEP / REVISE / KILL Falsification Gates
            </h3>
            <span
              className={`text-xs font-mono-label font-semibold ${verdictColor}`}
              data-testid="falsification-verdict"
            >
              ● VERDICT: {silicon.overallVerdict}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#94a8b0]">
            External deterministic falsification guarantees validity independently of which coding model generates code or proposals.
          </p>

          <div className="mt-2.5 flex flex-col gap-1.5">
            {silicon.falsificationChecks.map((chk) => {
              const cColor =
                chk.verdict === 'KEEP'
                  ? 'text-[#87d69b]'
                  : chk.verdict === 'REVISE'
                    ? 'text-[#e8b954]'
                    : 'text-[#f27474]';
              return (
                <div
                  key={chk.id}
                  className="flex items-center justify-between gap-2 rounded border border-[#213138] bg-[#0c1214] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#edf3f5]">{chk.metric}</div>
                    <div className="mt-0.5 text-[10px] font-mono-label text-[#5d7882]">
                      {chk.detail}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono-label">
                    <div className="text-[11px] text-[#edf3f5]">
                      {chk.measured}{' '}
                      <span className="text-[#5d7882]">({chk.threshold})</span>
                    </div>
                    <div className={`text-[10px] font-semibold ${cColor}`}>{chk.verdict}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
