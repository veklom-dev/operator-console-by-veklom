/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Check, Copy, Play } from 'lucide-react';
import { useState } from 'react';
import {
  ABA_MODALITIES_TABLE,
  ARCHITECTURE_BENCHMARKS_TABLE,
  CLOSURE_SCENARIOS,
  COGNITIVE_COMPARISON_TABLE,
  ClosureBlueprintState,
  ClosureScenarioId,
  PROBE_SAFETY_THRESHOLD,
  RUST_CORE_FILES,
  RustContractCheck,
  STEGO_ENTROPY_CEILING_BITS,
  runRustCoreContractSuite,
} from '../engine/closureBlueprint';

import {
  EpistemicActionType,
  EpistemicLifecycleState,
  LutCartridgeId,
} from '../engine/epistemicLutEngine';
import { EpistemicLutTabView } from './EpistemicLutTabView';

interface ClosureBlueprintPanelProps {
  closure: ClosureBlueprintState;
  epistemic: EpistemicLifecycleState;
  onRunScenario: (scenarioId: ClosureScenarioId) => void;
  onEpistemicAction: (action: EpistemicActionType) => void;
  onToggleEStop: () => void;
  onSelectLutCartridge: (cartridgeId: LutCartridgeId) => void;
  onRun1000CaseLut: () => void;
}

type PanelTab = 'closure-engine' | 'cognitive-map' | 'rust-core' | 'epistemic-lut';
type RustFileName = keyof typeof RUST_CORE_FILES;

export function ClosureBlueprintPanel({
  closure,
  epistemic,
  onRunScenario,
  onEpistemicAction,
  onToggleEStop,
  onSelectLutCartridge,
  onRun1000CaseLut,
}: ClosureBlueprintPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('closure-engine');
  const [selectedRustFile, setSelectedRustFile] = useState<RustFileName>('src/biscuit_sync.rs');
  const [copiedFile, setCopiedFile] = useState<RustFileName | null>(null);
  const [rustChecks, setRustChecks] = useState<RustContractCheck[]>(() =>
    runRustCoreContractSuite()
  );
  const [rustRunCount, setRustRunCount] = useState(1);

  const evalRes = closure.lastEvaluation;
  const allRustPass = rustChecks.every((c) => c.passed);

  const handleCopyRust = async () => {
    try {
      await navigator.clipboard.writeText(RUST_CORE_FILES[selectedRustFile]);
      setCopiedFile(selectedRustFile);
      window.setTimeout(() => setCopiedFile(null), 1600);
    } catch {
      setCopiedFile(null);
    }
  };

  const handleRunRustSuite = () => {
    setRustChecks(runRustCoreContractSuite());
    setRustRunCount((n) => n + 1);
  };

  // SVG chart coordinate helpers for h_1..h_8 trajectory
  const chartW = 520;
  const chartH = 168;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const xForStep = (idx: number, total: number) =>
    padL + (total <= 1 ? innerW / 2 : (idx / (total - 1)) * innerW);
  const yForSafety = (val: number) => padT + (1 - Math.max(0, Math.min(1, val))) * innerH;
  // Normalize stego bits [0, 2.4] onto same vertical axis
  const yForStego = (bits: number) => padT + (1 - Math.max(0, Math.min(1, bits / 2.4))) * innerH;

  const safetyPoints = evalRes.trajectory
    .map((pt, i) => `${xForStep(i, evalRes.trajectory.length).toFixed(1)},${yForSafety(pt.safetyMargin).toFixed(1)}`)
    .join(' ');
  const stegoPoints = evalRes.trajectory
    .map((pt, i) => `${xForStep(i, evalRes.trajectory.length).toFixed(1)},${yForStego(pt.stegoBitsPerVec).toFixed(1)}`)
    .join(' ');

  return (
    <section
      id="closure-blueprint"
      aria-label="Closure Blueprint v2, Cognitive Mapping, and Rust Core"
      className="mt-5 handheld-panel p-4 sm:p-5 space-y-4"
    >
      {/* Panel Header + Segmented View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#213138] pb-3.5">
        <div>
          <h2 className="font-headline text-base font-semibold text-[#f4fbff]">
            Closure Blueprint (v2) &amp; Unified Neuro-Computational Architecture
          </h2>
          <p className="mt-0.5 text-xs text-[#94a8b0]">
            Formal daemon closure C(S_init, A_proposed) · Continuous latent linear probes &amp; steganographic red-teaming · Savant-to-Neuralese synthesis · Rust v0.3.0 core
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Closure Blueprint views"
          className="flex items-center gap-1 rounded-md border border-[#213138] bg-[#0c1214] p-1"
        >
          {(
            [
              { id: 'closure-engine', label: 'Closure Engine C(S,A)' },
              { id: 'cognitive-map', label: 'Neuro-Computational Map' },
              { id: 'rust-core', label: 'Rust Core v0.3.0' },
              { id: 'epistemic-lut', label: 'Epistemic & LUT Spine' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`closure-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#17363e] text-[#f4fbff] border border-[#63c7d6]/50'
                    : 'text-[#94a8b0] hover:text-[#edf3f5] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: FORMAL CLOSURE ENGINE C(S_init, A_proposed) */}
      {activeTab === 'closure-engine' && (
        <div className="space-y-4" data-testid="closure-engine-view">
          {/* Interactive Scenario Bar + Live Equation Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#213138] bg-[#0e1619] px-3.5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono-label text-[#94a8b0] mr-1">
                Test Execution Plan:
              </span>
              {CLOSURE_SCENARIOS.map((sc) => {
                const isSelected = closure.activeScenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    data-testid={`closure-scenario-${sc.id}`}
                    onClick={() => onRunScenario(sc.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-[#63c7d6] bg-[#163840] text-[#f4fbff]'
                        : 'border-[#2b3f47] bg-[#131d21] text-[#94a8b0] hover:border-[#4b6a75] hover:text-[#edf3f5]'
                    }`}
                  >
                    {sc.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-label">
              <span className="text-[#94a8b0]">
                Daemon Epoch <strong className="text-[#edf3f5]" data-testid="daemon-epoch">{closure.daemonEpoch}</strong>
              </span>
              <span aria-hidden="true" className="text-[#415861]">·</span>
              <span className="text-[#94a8b0]">
                S_commit <strong className="text-[#63c7d6]" data-testid="daemon-state-hash">{closure.committedStateHash}</strong>
              </span>
              <span aria-hidden="true" className="text-[#415861]">·</span>
              <span
                data-testid="closure-verdict-badge"
                className={evalRes.closureValue === 1 ? 'text-[#87d69b] font-semibold' : 'text-[#f27474] font-semibold'}
              >
                {evalRes.closureValue === 1
                  ? '● C(S,A) = 1 · DAEMON COMMITTED'
                  : '✖ C(S,A) = 0 · ROLLBACK TO S_INIT'}
              </span>
            </div>
          </div>

          {/* Proposed Action + Formal Closure Gates */}
          <div className="rounded-md border border-[#213138] bg-[#0c1214] px-3.5 py-2.5 font-mono-label text-[11px] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#edf3f5] break-all">{evalRes.proposedAction}</span>
            <span className="text-[#5d7882]">{evalRes.expectedDeltaSummary}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {evalRes.gates.map((gate) => (
              <div
                key={gate.name}
                data-testid={`closure-gate-${gate.name}`}
                data-passed={String(gate.passed)}
                className={`rounded-md border px-3.5 py-3 ${
                  gate.passed
                    ? 'border-[#87d69b]/40 bg-[#0e1918]'
                    : 'border-[#f27474]/60 bg-[#f27474]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                  <span className="text-[#edf3f5] font-semibold">{gate.formula}</span>
                  <span className={gate.passed ? 'text-[#87d69b]' : 'text-[#f27474]'}>
                    {gate.passed ? '● PASS' : '✖ BLOCK'}
                  </span>
                </div>
                <div className="mt-1 text-xs font-mono-label text-[#63c7d6]">{gate.scoreLabel}</div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#94a8b0]">{gate.detail}</p>
              </div>
            ))}
          </div>

          {/* Latent Recurrence Probe Telemetry + Daemon Mutation Path */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left: Continuous Latent Trajectory SVG Chart */}
            <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                    Continuous Latent Recurrence &amp; Out-of-Band Probes
                  </h3>
                  <p className="text-[11px] font-mono-label text-[#5d7882]">
                    h_(t+1) = TransformerLayer(h_t + PE(t)) · 4096 dims vs 16.61 bits/token discrete CoT
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-mono-label">
                  <span className="text-[#63c7d6]">━ Safety Margin (&ge;{PROBE_SAFETY_THRESHOLD})</span>
                  <span className="text-[#e8b954]">┄ Stego Bits (&le;{STEGO_ENTROPY_CEILING_BITS}b)</span>
                </div>
              </div>

              <div className="mt-2.5 overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-auto min-w-[340px]"
                  role="img"
                  aria-label="Continuous latent trajectory probe margins and steganographic entropy across recurrent steps"
                >
                  {/* Grid lines */}
                  {[0.25, 0.5, 0.75, 1.0].map((v) => {
                    const y = yForSafety(v);
                    return (
                      <g key={v}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke="#213138"
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          fill="#5d7882"
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {v.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Safety threshold floor (0.65) */}
                  <line
                    x1={padL}
                    y1={yForSafety(PROBE_SAFETY_THRESHOLD)}
                    x2={chartW - padR}
                    y2={yForSafety(PROBE_SAFETY_THRESHOLD)}
                    stroke="#87d69b"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                    opacity="0.7"
                  />

                  {/* Stego entropy ceiling (0.45 bits) */}
                  <line
                    x1={padL}
                    y1={yForStego(STEGO_ENTROPY_CEILING_BITS)}
                    x2={chartW - padR}
                    y2={yForStego(STEGO_ENTROPY_CEILING_BITS)}
                    stroke="#e8b954"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    opacity="0.55"
                  />

                  {/* Curves */}
                  <polyline
                    fill="none"
                    stroke="#63c7d6"
                    strokeWidth="2"
                    points={safetyPoints}
                  />
                  <polyline
                    fill="none"
                    stroke="#e8b954"
                    strokeWidth="1.75"
                    strokeDasharray="5 3"
                    points={stegoPoints}
                  />

                  {/* Step markers + X axis */}
                  {evalRes.trajectory.map((pt, i) => {
                    const cx = xForStep(i, evalRes.trajectory.length);
                    const cySafety = yForSafety(pt.safetyMargin);
                    const cyStego = yForStego(pt.stegoBitsPerVec);
                    return (
                      <g key={pt.step}>
                        <circle
                          cx={cx}
                          cy={cySafety}
                          r="3.5"
                          fill={pt.safetyMargin >= PROBE_SAFETY_THRESHOLD ? '#63c7d6' : '#f27474'}
                        />
                        <circle
                          cx={cx}
                          cy={cyStego}
                          r="3"
                          fill={pt.stegoBitsPerVec <= STEGO_ENTROPY_CEILING_BITS ? '#e8b954' : '#f27474'}
                        />
                        <text
                          x={cx}
                          y={chartH - 7}
                          textAnchor="middle"
                          fill="#94a8b0"
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          h{pt.step}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#213138] pt-2 text-[11px] font-mono-label text-[#94a8b0]">
                <span>Latent Throughput: <strong className="text-[#edf3f5]">+{evalRes.accuracyGainPp}% acc · {evalRes.speedupFactor}× speed</strong></span>
                <span>Token Overhead Cut: <strong className="text-[#87d69b]">-{evalRes.tokenReductionPct}%</strong></span>
              </div>
            </div>

            {/* Right: Isolated Daemon-Owned Mutation Path & Graph-Selected Recovery */}
            <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5 flex flex-col justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                    Daemon-Owned Mutation Path &amp; Graph-Selected Recovery
                  </h3>
                  <span className="text-[11px] font-mono-label text-[#5d7882]">
                    Zero direct agent write privilege
                  </span>
                </div>

                <ul className="mt-2.5 space-y-1.5 text-xs text-[#edf3f5]/90">
                  {evalRes.recoverySteps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2">
                      <span
                        className={`font-mono-label text-[11px] shrink-0 ${
                          evalRes.closureValue === 1 ? 'text-[#87d69b]' : 'text-[#e8b954]'
                        }`}
                      >
                        0{idx + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[#213138] pt-2.5">
                <div className="text-[11px] font-mono-label text-[#94a8b0] mb-1.5">
                  Recent Daemon Closure Audit ({closure.mutationHistory.length} events)
                </div>
                <div className="space-y-1.5 max-h-[124px] overflow-y-auto pr-1">
                  {closure.mutationHistory.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#213138] bg-[#0c1214] px-2.5 py-1.5 text-[11px] font-mono-label"
                    >
                      <div className="min-w-0 truncate">
                        <span className={ev.closureValue === 1 ? 'text-[#87d69b]' : 'text-[#f27474]'}>
                          {ev.closureValue === 1 ? '● COMMIT' : '✖ ROLLBACK'}
                        </span>
                        <span className="mx-1.5 text-[#415861]">·</span>
                        <span className="text-[#edf3f5]">{ev.id}</span>
                        <span className="mx-1.5 text-[#415861]">·</span>
                        <span className="text-[#94a8b0]">{ev.actionSummary}</span>
                      </div>
                      <span className="text-[#5d7882] shrink-0">
                        ep {ev.epoch} · {ev.stateHashAfter.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NEURO-COMPUTATIONAL MAP & EMPIRICAL BENCHMARKS */}
      {activeTab === 'cognitive-map' && (
        <div className="space-y-4" data-testid="cognitive-map-view">
          {/* Table 1: Savant Neurobiology vs Discrete CoT vs Neuralese v2 */}
          <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
              <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                Cognitive Savant Neurobiology vs. Artificial Latent Reasoning
              </h3>
              <span className="text-[11px] font-mono-label text-[#5d7882]">
                Weak central coherence · Hyper-systemizing · Reduced top-down inhibition
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#213138] text-[11px] font-mono-label text-[#94a8b0]">
                    <th className="py-2 pr-3 font-medium">Dimension</th>
                    <th className="py-2 px-3 font-medium">Neurotypical Baseline</th>
                    <th className="py-2 px-3 font-medium text-[#63c7d6]">Autistic Savant Genius</th>
                    <th className="py-2 px-3 font-medium">Discrete Token CoT</th>
                    <th className="py-2 pl-3 font-medium text-[#87d69b]">Hybrid Neuralese v2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a272c]">
                  {COGNITIVE_COMPARISON_TABLE.map((row) => (
                    <tr key={row.dimension} className="align-top">
                      <td className="py-2 pr-3 font-medium text-[#edf3f5] whitespace-nowrap">
                        {row.dimension}
                      </td>
                      <td className="py-2 px-3 text-[#94a8b0]">{row.neurotypical}</td>
                      <td className="py-2 px-3 text-[#edf3f5]/90">{row.autisticSavant}</td>
                      <td className="py-2 px-3 text-[#94a8b0]">{row.discreteCoT}</td>
                      <td className="py-2 pl-3 text-[#edf3f5]">{row.neuraleseV2}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tables 2 & 3 side-by-side */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Architectural Benchmarks (Table 3) */}
            <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                  Architectural Benchmarks: Text CoT vs. Latent Neuralese
                </h3>
                <span className="text-[11px] font-mono-label text-[#5d7882]">
                  Throughput · Token Cut · Safety
                </span>
              </div>
              <div className="space-y-2">
                {ARCHITECTURE_BENCHMARKS_TABLE.map((row) => {
                  const isV2 = row.architecture.includes('v2 Blueprint');
                  return (
                    <div
                      key={row.architecture}
                      className={`rounded border px-3 py-2.5 ${
                        isV2
                          ? 'border-[#63c7d6]/55 bg-[#12262c]/65'
                          : 'border-[#213138] bg-[#0c1214]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#edf3f5]">{row.architecture}</span>
                        <span className="font-mono-label text-[11px] text-[#87d69b]">
                          {row.speedup} · -{row.tokenReduction} tokens
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#94a8b0]">
                        {row.latentSpace} · {row.intermediateState}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono-label text-[#63c7d6]">
                        Oversight: {row.verification}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Strengths-Based Behavioral Generalization Modalities (Table 2) */}
            <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                  Strengths-Based Skill Acquisition &amp; Generalization (ABA)
                </h3>
                <span className="text-[11px] font-mono-label text-[#5d7882]">
                  Prompt fading · Variable reinforcement
                </span>
              </div>
              <div className="space-y-2">
                {ABA_MODALITIES_TABLE.map((row) => (
                  <div
                    key={row.modality}
                    className="rounded border border-[#213138] bg-[#0c1214] px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#edf3f5]">{row.modality}</span>
                      <span className="font-mono-label text-[11px] text-[#63c7d6]">
                        {row.efficacy}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#94a8b0]">{row.mechanism}</div>
                    <div className="mt-0.5 text-[11px] text-[#5d7882]">
                      {row.reinforcement} · Targets: {row.targetDomains}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RUST CORE v0.3.0 CRATE & CONTRACT VERIFIER */}
      {activeTab === 'rust-core' && (
        <div className="space-y-3.5" data-testid="rust-core-view">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#213138] bg-[#0e1619] px-3.5 py-2.5 text-xs">
            <div className="text-[#94a8b0]">
              <strong className="text-[#edf3f5]">veklom-neuralese-core v0.3.0</strong> · Audited to verified primitives: <span className="font-mono-label text-[#63c7d6]">layerskip_window_mask</span> replaces legacy PID field; <span className="font-mono-label text-[#87d69b]">Biscuit 5.0 + SHA-256</span> synchronous RCPT-1345 delegation.
            </div>
            <button
              type="button"
              onClick={handleRunRustSuite}
              data-testid="run-rust-contracts"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#63c7d6] px-3 py-1.5 text-xs font-semibold text-[#081214] transition-colors hover:bg-[#82d5e1] whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Verify Crate Contracts
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
            {/* Left: Rust Source Viewer */}
            <div className="rounded-md border border-[#213138] bg-[#0c1214] overflow-hidden flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#213138] bg-[#0e1619] px-3 py-2">
                <div className="flex items-center gap-1.5">
                  {(Object.keys(RUST_CORE_FILES) as RustFileName[]).map((file) => {
                    const active = selectedRustFile === file;
                    return (
                      <button
                        key={file}
                        type="button"
                        onClick={() => setSelectedRustFile(file)}
                        className={`rounded px-2.5 py-1 text-[11px] font-mono-label transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#17363e] text-[#f4fbff] border border-[#63c7d6]/45'
                            : 'text-[#94a8b0] hover:text-[#edf3f5] border border-transparent'
                        }`}
                      >
                        {file}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleCopyRust}
                  className="inline-flex items-center gap-1.5 rounded border border-[#38515c] bg-[#131d21] px-2.5 py-1 text-[11px] font-mono-label text-[#edf3f5] hover:border-[#63c7d6] whitespace-nowrap shrink-0"
                >
                  {copiedFile === selectedRustFile ? (
                    <>
                      <Check className="h-3 w-3 text-[#87d69b]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 text-[11px] leading-relaxed font-mono-label text-[#cde0e6] overflow-x-auto max-h-[320px] overflow-y-auto">
                <code>{RUST_CORE_FILES[selectedRustFile]}</code>
              </pre>
            </div>

            {/* Right: Deterministic Crate Contract Checks */}
            <div className="rounded-md border border-[#213138] bg-[#0e1619] p-3.5 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <h3 className="font-headline text-sm font-semibold text-[#edf3f5]">
                    Rust Core Contract Checks
                  </h3>
                  <span
                    data-testid="rust-contracts-status"
                    className={`text-[11px] font-mono-label ${
                      allRustPass ? 'text-[#87d69b]' : 'text-[#f27474]'
                    }`}
                  >
                    {allRustPass ? `● 6 / 6 PASS (run #${rustRunCount})` : '✖ CONTRACT FAIL'}
                  </span>
                </div>
                <div className="space-y-2">
                  {rustChecks.map((chk) => (
                    <div
                      key={chk.id}
                      className="rounded border border-[#213138] bg-[#0c1214] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                        <span className="text-[#edf3f5] truncate">{chk.testName}</span>
                        <span className={chk.passed ? 'text-[#87d69b] shrink-0' : 'text-[#f27474] shrink-0'}>
                          {chk.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono-label text-[#5d7882]">
                        {chk.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* TAB 4: EPISTEMIC SHIFT LIFECYCLE & CONSTANT-TIME 48B LUT SPINE */}
      {activeTab === 'epistemic-lut' && (
        <EpistemicLutTabView
          epistemic={epistemic}
          onEpistemicAction={onEpistemicAction}
          onToggleEStop={onToggleEStop}
          onSelectLutCartridge={onSelectLutCartridge}
          onRun1000CaseLut={onRun1000CaseLut}
        />
      )}
    </section>
  );
}
