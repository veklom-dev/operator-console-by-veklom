/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FactoryStatus } from './components/FactoryStatus';
import { useCallback, useEffect, useState } from 'react';
import { ClosureBlueprintPanel } from './components/ClosureBlueprintPanel';
import { ControlDeck } from './components/ControlDeck';
import { EvidenceFeed } from './components/EvidenceFeed';
import { HandheldShell } from './components/HandheldShell';
import { JellyfishBrainViewport } from './components/JellyfishBrainViewport';
import { RingBufferInspector } from './components/RingBufferInspector';
import { SiliconBuildGatePanel } from './components/SiliconBuildGatePanel';
import {
  ClosureBlueprintState,
  ClosureScenarioId,
  createInitialClosureBlueprintState,
  executeDaemonClosureScenario,
} from './engine/closureBlueprint';
import {
  EpistemicActionType,
  EpistemicLifecycleState,
  LutCartridgeId,
  createInitialEpistemicLifecycleState,
  run1000CaseLutFalsifier,
  selectLutCartridgeAndVerify,
  stepEpistemicLifecycle,
  toggleEpistemicEStop,
} from './engine/epistemicLutEngine';
import {
  BuildPhaseNumber,
  SiliconEngineState,
  createInitialSiliconEngineState,
  executeAllFourBuildPhases,
  executeBuildPhase,
} from './engine/siliconEngine';
import {
  CartridgeId,
  ClusterId,
  EngineState,
  FaultType,
  PIPELINE_STAGES,
  PipelineMode,
  SPECIMEN_CLUSTERS,
  createInitialEngineState,
  executeEpochFenceReset,
  injectFault,
  runReasoningCycle,
  stepAmbientTelemetry,
  switchPipelineMode,
} from './engine/veklomEngine';

const BASE_SPECIMEN_NEURONS = SPECIMEN_CLUSTERS.reduce((sum, c) => sum + c.nodeCount, 0);

export default function App() {
  const [engine, setEngine] = useState<EngineState>(() => createInitialEngineState());
  const [silicon, setSilicon] = useState<SiliconEngineState>(() =>
    createInitialSiliconEngineState()
  );
  const [closure, setClosure] = useState<ClosureBlueprintState>(() =>
    createInitialClosureBlueprintState()
  );
  const [epistemic, setEpistemic] = useState<EpistemicLifecycleState>(() =>
    createInitialEpistemicLifecycleState()
  );
  const [pulseNonce, setPulseNonce] = useState(1);

  // Autonomous verified growth & stigmergic decay heartbeat (~0.45 Hz)
  useEffect(() => {
    const id = window.setInterval(() => {
      setEngine((prev) => stepAmbientTelemetry(prev));
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  const handleModeChange = useCallback((mode: PipelineMode) => {
    setEngine((prev) => switchPipelineMode(prev, mode));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleSelectCartridge = useCallback((cartridgeId: CartridgeId) => {
    setEngine((prev) => ({ ...prev, selectedCartridge: cartridgeId }));
  }, []);

  const handleRunCycle = useCallback(() => {
    setEngine((prev) => runReasoningCycle(prev));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleToggleBiscuitFix = useCallback((enabled: boolean) => {
    setEngine((prev) => ({
      ...prev,
      biscuitSyncFixEnabled: enabled,
    }));
  }, []);

  const handleToggleAutoGrow = useCallback(() => {
    setEngine((prev) => ({
      ...prev,
      autoGrowEnabled: !prev.autoGrowEnabled,
    }));
  }, []);

  const handleInjectFault = useCallback((fault: FaultType) => {
    setEngine((prev) => injectFault(prev, fault));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleEpochFenceReset = useCallback(() => {
    setEngine((prev) => executeEpochFenceReset(prev));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleResetGrowth = useCallback(() => {
    setEngine(createInitialEngineState());
    setPulseNonce((n) => n + 1);
  }, []);

  const handleExecuteBuildPhase = useCallback((phase: BuildPhaseNumber) => {
    setSilicon((prev) => executeBuildPhase(prev, phase));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleRunAllBuildPhases = useCallback(() => {
    setSilicon((prev) => executeAllFourBuildPhases(prev));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleResetBuildPhases = useCallback(() => {
    setSilicon(createInitialSiliconEngineState());
  }, []);

  const handleRunClosureScenario = useCallback((scenarioId: ClosureScenarioId) => {
    setClosure((prev) => executeDaemonClosureScenario(prev, scenarioId));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleEpistemicAction = useCallback((action: EpistemicActionType) => {
    setEpistemic((prev) => stepEpistemicLifecycle(prev, action));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleToggleEStop = useCallback(() => {
    setEpistemic((prev) => toggleEpistemicEStop(prev));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleSelectLutCartridge = useCallback((cartridgeId: LutCartridgeId) => {
    setEpistemic((prev) => selectLutCartridgeAndVerify(prev, cartridgeId));
  }, []);

  const handleRun1000CaseLut = useCallback(() => {
    setEpistemic((prev) => ({
      ...prev,
      lastFalsifierRun: run1000CaseLutFalsifier(prev.selectedCartridge),
    }));
    setPulseNonce((n) => n + 1);
  }, []);

  const handleSelectCluster = useCallback((cluster: ClusterId) => {
    setEngine((prev) => ({
      ...prev,
      selectedCluster: cluster,
      clusterEnergies: {
        ...prev.clusterEnergies,
        [cluster]: 1.0,
      },
    }));
    setPulseNonce((n) => n + 1);
  }, []);

  const selectedClusterMeta =
    SPECIMEN_CLUSTERS.find((c) => c.id === engine.selectedCluster) ?? SPECIMEN_CLUSTERS[0];
  const selectedEnergyPct = Math.round((engine.clusterEnergies[engine.selectedCluster] ?? 0.6) * 100);
  const verifiedGrownCount = engine.grownNodes.filter((n) => !n.quarantined).length;
  const quarantinedNodeCount = engine.grownNodes.filter((n) => n.quarantined).length;

  return (
    <div className="min-h-screen bg-[#0c1214] text-[#edf3f5] px-3 py-4 sm:px-5 sm:py-6">
      <HandheldShell>
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="flex items-center justify-between gap-8 border-b border-[#213138] pb-4">
          <a
            href="#specimen"
            className="font-headline text-lg font-bold tracking-tight text-[#f4fbff] whitespace-nowrap shrink-0"
          >
            Veklom Console
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#94a8b0]"
          >
            <a
              href="#specimen"
              className="transition-colors hover:text-[#edf3f5] whitespace-nowrap shrink-0"
            >
              Specimen
            </a>
            <a
              href="#build-gates"
              className="transition-colors hover:text-[#edf3f5] whitespace-nowrap shrink-0"
            >
              Build Gates
            </a>
            <a
              href="#hardware-bus"
              className="transition-colors hover:text-[#edf3f5] whitespace-nowrap shrink-0"
            >
              Hardware Bus
            </a>
            <a
              href="#proof-audit"
              className="transition-colors hover:text-[#edf3f5] whitespace-nowrap shrink-0"
            >
              Proof Audit
            </a>
            <a
              href="#closure-blueprint"
              className="transition-colors hover:text-[#edf3f5] whitespace-nowrap shrink-0"
            >
              Closure v2
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleRunCycle}
              data-testid="run-cycle-cta"
              className="rounded-md bg-[#63c7d6] px-4 py-2 text-xs font-semibold text-[#081214] transition-colors hover:bg-[#82d5e1] whitespace-nowrap shrink-0"
            >
              Discover &amp; Grow
            </button>
          </div>
        </header>

        <FactoryStatus />
        <h2 className='mt-5 text-sm'>Local engine simulation</h2>
        <section
          aria-label="Local engine simulation"
          className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          <div className="handheld-panel px-4 py-3">
            <div className="text-[11px] font-medium text-[#94a8b0]">Proof-Trace Latency</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono-label">
              <span
                className={`text-2xl font-semibold ${
                  engine.kpis.proofLatencyMs <= 10
                    ? 'text-[#63c7d6]'
                    : engine.kpis.proofLatencyMs <= 15
                      ? 'text-[#e8b954]'
                      : 'text-[#f08c70]'
                }`}
                data-testid="kpi-latency"
              >
                {engine.kpis.proofLatencyMs.toFixed(1)}
              </span>
              <span className="text-xs text-[#94a8b0]">ms</span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882] whitespace-nowrap truncate">
              {engine.kpis.spatialShardUs.toFixed(1)} µs shard ·{' '}
              {engine.mode === 'hybrid-v2-v3' ? '6.3 ms cached' : '42.9 ms sweep'}
            </div>
          </div>

          <div className="handheld-panel px-4 py-3">
            <div className="text-[11px] font-medium text-[#94a8b0]">Windowed Kinetic Gate</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono-label">
              <span className="text-2xl font-semibold text-[#edf3f5]" data-testid="kpi-layers">
                {engine.kpis.activeLayersCount}
              </span>
              <span className="text-xs text-[#94a8b0]">/ 32 active</span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
              L3 miss {engine.kpis.l3MissRatePct.toFixed(1)}% · {engine.kpis.tokensPerSec.toFixed(1)} tok/s
            </div>
          </div>

          <div className="handheld-panel px-4 py-3">
            <div className="text-[11px] font-medium text-[#94a8b0]">Dual-Core Handoff</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono-label">
              <span
                className={`text-2xl font-semibold ${
                  engine.kpis.ringHandoffUs < 60 ? 'text-[#87d69b]' : 'text-[#e8b954]'
                }`}
                data-testid="kpi-watchdog"
              >
                {engine.kpis.ringHandoffUs}
              </span>
              <span className="text-xs text-[#94a8b0]">µs</span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
              60 µs watchdog · 64B ring (1421)
            </div>
          </div>

          <div className="handheld-panel px-4 py-3">
            <div className="text-[11px] font-medium text-[#94a8b0]">Cross-Seed Drift</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono-label">
              <span className="text-2xl font-semibold text-[#87d69b]" data-testid="kpi-drift">
                {engine.kpis.crossSeedDriftPct.toFixed(2)}
              </span>
              <span className="text-xs text-[#94a8b0]">%</span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
              RCPT-1411 32-bit fixed-point
            </div>
          </div>

          <div className="handheld-panel col-span-2 px-4 py-3 sm:col-span-1">
            <div className="text-[11px] font-medium text-[#94a8b0]">Proof Ledger &amp; Growth</div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono-label">
              <span className="text-2xl font-semibold text-[#f4fbff]" data-testid="kpi-clauses">
                {engine.kpis.verifiedClauses}
              </span>
              <span className="text-xs text-[#87d69b]">verified</span>
            </div>
            <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
              {engine.kpis.quarantinedCandidates} quarantined · mass {engine.kpis.stigmergicMass.toFixed(1)}
            </div>
          </div>
        </section>

        {/* Main Operator Console Grid: Specimen first on mobile, Left Controls + Right Specimen on desktop */}
        <main className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr] lg:items-start">
          <div className="order-2 lg:order-1">
            <ControlDeck
              mode={engine.mode}
              selectedCartridge={engine.selectedCartridge}
              biscuitSyncFixEnabled={engine.biscuitSyncFixEnabled}
              recoverability={engine.recoverability}
              verifiedClauses={engine.kpis.verifiedClauses}
              quarantinedCount={quarantinedNodeCount}
              onModeChange={handleModeChange}
              onSelectCartridge={handleSelectCartridge}
              onRunCycle={handleRunCycle}
              onToggleBiscuitFix={handleToggleBiscuitFix}
              onInjectFault={handleInjectFault}
              onEpochFenceReset={handleEpochFenceReset}
              onResetGrowth={handleResetGrowth}
            />
          </div>

          <section
            id="specimen"
            aria-label="Living 3D Bioluminescent Specimen Chamber"
            className="order-1 min-w-0 lg:order-2"
          >
            <div className="specimen-bezel p-3 sm:p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                <div>
                  <h1 className="font-headline text-lg font-semibold text-[#f4fbff]">
                    Hybrid V2 + V3 Living Neuralese Specimen
                  </h1>
                  <p className="text-xs text-[#94a8b0]">
                    Real-time verified proof-graph neurogenesis · Stigmergic synaptic reinforcement &amp; quarantine isolation
                  </p>
                </div>
                <div className="text-xs font-mono-label text-[#94a8b0]">
                  Gen <strong className="text-[#87d69b]" data-testid="growth-generation">{engine.generation}</strong>
                  <span aria-hidden="true" className="mx-1.5 text-[#415861]">
                    ·
                  </span>
                  Cycle <strong className="text-[#edf3f5]">#{engine.cycleCount}</strong>
                  <span aria-hidden="true" className="mx-1.5 text-[#415861]">
                    ·
                  </span>
                  <span className="text-[#63c7d6]">{engine.selectedCartridge}</span>
                </div>
              </div>

              <JellyfishBrainViewport
                mode={engine.mode}
                selectedCluster={engine.selectedCluster}
                activeStageLabel={engine.activeStageLabel}
                clusterEnergies={engine.clusterEnergies}
                faultFlashCluster={engine.faultFlashCluster}
                lastFaultStatus={engine.lastFaultStatus}
                pulseNonce={pulseNonce}
                ringHead={engine.ringHead}
                generation={engine.generation}
                grownNodes={engine.grownNodes}
                autoGrowEnabled={engine.autoGrowEnabled}
                recoverable={engine.recoverability.recoverable}
                onSelectCluster={handleSelectCluster}
                onToggleAutoGrow={handleToggleAutoGrow}
              />

              {/* Focused Neural Cluster Telemetry Strip */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#213138] bg-[#0e1619] px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-label text-[#94a8b0]">
                    <span className="text-[#63c7d6]">{selectedClusterMeta.subsystem}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedClusterMeta.nodeCount} base soma</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#87d69b]">Excitation {selectedEnergyPct}%</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#edf3f5]/90">
                    {selectedClusterMeta.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectCluster(engine.selectedCluster)}
                  className="rounded-md border border-[#38515c] bg-[#152024] px-3.5 py-2 text-xs font-medium text-[#edf3f5] transition-colors hover:border-[#63c7d6] hover:text-[#63c7d6] whitespace-nowrap shrink-0"
                >
                  Pulse {selectedClusterMeta.shortLabel}
                </button>
              </div>

              {/* 6-Stage Live Pipeline Execution Rail */}
              <div
                className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
                aria-label="Live pipeline execution stages"
              >
                {PIPELINE_STAGES.map((stage, idx) => {
                  const isActive = idx === engine.activeStageIndex;
                  const energy = Math.round((engine.clusterEnergies[stage.cluster] ?? 0.4) * 100);
                  const isFaultStage =
                    engine.faultFlashCluster === stage.cluster &&
                    (engine.lastFaultStatus === 'FAIL_CLOSED' ||
                      engine.lastFaultStatus === 'KILL_REJECTED' ||
                      engine.lastFaultStatus === 'QUARANTINED');

                  return (
                    <button
                      key={stage.cluster}
                      type="button"
                      onClick={() => handleSelectCluster(stage.cluster)}
                      className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                        isFaultStage
                          ? 'border-[#f27474]/60 bg-[#f27474]/12'
                          : isActive
                            ? 'border-[#63c7d6]/65 bg-[#163840]/75'
                            : 'border-[#213138] bg-[#0e1619] hover:border-[#38515c]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono-label text-[#94a8b0]">
                        <span>0{idx + 1}</span>
                        <span
                          className={
                            isFaultStage
                              ? 'text-[#f27474]'
                              : isActive
                                ? 'text-[#63c7d6]'
                                : 'text-[#5d7882]'
                          }
                        >
                          {energy}%
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[11px] font-medium text-[#edf3f5]">
                        {stage.label.replace('V2 ', '').replace('Core 0 → Core 1 ', '')}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Live Neurogenesis, First-Order Recoverability Law & MDU Causal Gate Strip */}
              <div
                className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3"
                aria-label="Specimen growth, recoverability law, and MDU causal utilization gate"
              >
                {/* 1. Real-Time Verified Neurogenesis */}
                <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                    <span className="text-[#94a8b0]">Specimen Neurogenesis</span>
                    <span className={engine.autoGrowEnabled ? 'text-[#87d69b]' : 'text-[#5d7882]'}>
                      {engine.autoGrowEnabled ? '● Growing' : 'Paused'}
                    </span>
                  </div>
                  <div
                    className="mt-1 text-sm font-semibold font-mono-label text-[#edf3f5]"
                    data-testid="growth-neuron-count"
                  >
                    {BASE_SPECIMEN_NEURONS} +{' '}
                    <span className="text-[#87d69b]">{verifiedGrownCount}</span> verified buds
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
                    {quarantinedNodeCount} quarantined · {engine.prunedNodeCount} decayed
                  </div>
                </div>

                {/* 2. First-Order Recoverability Law */}
                <div
                  className={`rounded-md border px-3.5 py-2.5 transition-colors ${
                    engine.recoverability.recoverable
                      ? 'border-[#213138] bg-[#0e1619]'
                      : 'border-[#f27474]/65 bg-[#f27474]/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                    <span className="text-[#94a8b0]">Recoverability (1-q)α</span>
                    <span
                      data-testid="recoverability-status"
                      className={
                        engine.recoverability.recoverable ? 'text-[#87d69b]' : 'text-[#f27474]'
                      }
                    >
                      {engine.recoverability.recoverable ? '● Recoverable' : '✖ Collapse Hazard'}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-semibold font-mono-label text-[#edf3f5]">
                    {engine.recoverability.lhsRisk.toFixed(3)}{' '}
                    <span className="text-[#5d7882]">
                      {engine.recoverability.recoverable ? '<' : '>='}
                    </span>{' '}
                    {engine.recoverability.rhsBoundary.toFixed(3)}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] font-mono-label text-[#5d7882]">
                    <span>
                      q={engine.recoverability.qCertCoverage.toFixed(2)} · θ=
                      {engine.recoverability.thetaDeadlineDepth}
                    </span>
                    {!engine.recoverability.recoverable && (
                      <button
                        type="button"
                        onClick={handleEpochFenceReset}
                        className="text-[#87d69b] underline underline-offset-2 hover:text-[#b4ebc2]"
                      >
                        Drain 1409
                      </button>
                    )}
                  </div>
                </div>

                {/* 3. MDU Causal Utilization Gate (Golden Piece 2) */}
                <div className="rounded-md border border-[#213138] bg-[#0e1619] px-3.5 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-label">
                    <span className="text-[#94a8b0]">MDU Causal Gate</span>
                    <span
                      className={
                        engine.causalGate.gatePassed ? 'text-[#63c7d6]' : 'text-[#e8b954]'
                      }
                    >
                      {engine.causalGate.gatePassed ? '● Verified' : '▲ Sub-Threshold'}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-semibold font-mono-label text-[#edf3f5]">
                    CAG{' '}
                    <span className="text-[#63c7d6]">
                      +{engine.causalGate.contentAttributableGainPp.toFixed(1)} pp
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-mono-label text-[#5d7882]">
                    PL {engine.causalGate.positiveListeningPct.toFixed(0)}% · CIC{' '}
                    {engine.causalGate.contentIdentitySensitivityPct.toFixed(0)}%
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* Formal Closure Blueprint (v2), Neuro-Computational Synthesis, Rust Core & Epistemic LUT Spine */}
        <ClosureBlueprintPanel
          closure={closure}
          epistemic={epistemic}
          onRunScenario={handleRunClosureScenario}
          onEpistemicAction={handleEpistemicAction}
          onToggleEStop={handleToggleEStop}
          onSelectLutCartridge={handleSelectLutCartridge}
          onRun1000CaseLut={handleRun1000CaseLut}
        />

        {/* Strict 4-Phase Verified Build Sequence & siliconEngine.ts Invariants */}
        <SiliconBuildGatePanel
          silicon={silicon}
          onExecutePhase={handleExecuteBuildPhase}
          onRunAllPhases={handleRunAllBuildPhases}
          onResetPhases={handleResetBuildPhases}
        />

        {/* Bottom Hardware Bus & Cryptographic Evidence Deck */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <RingBufferInspector
            mode={engine.mode}
            ringHead={engine.ringHead}
            ringTail={engine.ringTail}
            ringFrames={engine.ringFrames}
            layerSkipSnapshot={engine.layerSkipSnapshot}
          />
          <EvidenceFeed receipts={engine.receipts} />
        </div>

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#213138] pt-4 text-xs text-[#94a8b0]">
          <span>
            Veklom Five-Layer Hybrid Core · 0 paired A/B false positives ·{' '}
            {engine.kpis.verifiedClauses} verified SHA-256 clauses
          </span>
          <span className="font-mono-label text-[#5d7882]">
            RCPT-1409–1421 Closure Spec · ISO-05 Shards · Zero-Dependency SDK
          </span>
        </footer>
      </HandheldShell>
    </div>
  );
}

