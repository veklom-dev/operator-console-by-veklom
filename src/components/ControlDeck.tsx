import React from 'react';
import {
  BUYER_PACK_CARTRIDGES,
  CartridgeId,
  FaultType,
  PipelineMode,
  RecoverabilityState,
  getCartridgeById,
} from '../engine/veklomEngine';

interface ControlDeckProps {
  mode: PipelineMode;
  selectedCartridge: CartridgeId;
  biscuitSyncFixEnabled: boolean;
  recoverability: RecoverabilityState;
  verifiedClauses: number;
  quarantinedCount: number;
  onModeChange: (mode: PipelineMode) => void;
  onSelectCartridge: (id: CartridgeId) => void;
  onRunCycle: () => void;
  onToggleBiscuitFix: (enabled: boolean) => void;
  onInjectFault: (fault: FaultType) => void;
  onEpochFenceReset: () => void;
  onResetGrowth: () => void;
}

export const ControlDeck: React.FC<ControlDeckProps> = ({
  mode,
  selectedCartridge,
  biscuitSyncFixEnabled,
  recoverability,
  verifiedClauses,
  quarantinedCount,
  onModeChange,
  onSelectCartridge,
  onRunCycle,
  onToggleBiscuitFix,
  onInjectFault,
  onEpochFenceReset,
  onResetGrowth,
}) => {
  const activeCartridge = getCartridgeById(selectedCartridge);

  return (
    <aside aria-label="Engine Controls and Closure Lab" className="flex flex-col gap-4">
      {/* 1. Pipeline Mode Selector */}
      <div className="handheld-panel p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-headline text-sm font-semibold text-[#edf3f5]">
            Execution Pipeline
          </h2>
          <span className="text-[11px] font-mono-label text-[#94a8b0]">
            {mode === 'hybrid-v2-v3' ? '6.3 ms cached' : '42.9 ms uncached'}
          </span>
        </div>

        <div
          className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-md border border-[#213138] bg-[#0c1214] p-1"
          role="group"
          aria-label="Select reasoning pipeline mode"
        >
          <button
            type="button"
            onClick={() => onModeChange('hybrid-v2-v3')}
            aria-pressed={mode === 'hybrid-v2-v3'}
            className={`rounded px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'hybrid-v2-v3'
                ? 'bg-[#163840] text-[#c7f0f7] border border-[#63c7d6]/45'
                : 'text-[#94a8b0] border border-transparent hover:text-[#edf3f5]'
            }`}
          >
            Hybrid V2 + V3
          </button>
          <button
            type="button"
            onClick={() => onModeChange('linear-cot')}
            aria-pressed={mode === 'linear-cot'}
            className={`rounded px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'linear-cot'
                ? 'bg-[#e8b954]/20 text-[#e8b954] border border-[#e8b954]/50'
                : 'text-[#94a8b0] border border-transparent hover:text-[#edf3f5]'
            }`}
          >
            Linear CoT
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#94a8b0]">
          {mode === 'hybrid-v2-v3'
            ? 'Five-Layer Hybrid Core: continuous MDU latent search, 8-token windowed kinetic gating, lock-free verification, and live SHA-256 proof-graph growth.'
            : 'Sequential surface-token Chain-of-Thought running full 32-layer sweeps without kinetic layer pruning or cached proof-trace short-circuiting.'}
        </p>
      </div>

      {/* 2. Buyer Pack Cartridges (5 SHIP_PRODUCT Modules) */}
      <div className="handheld-panel p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-headline text-sm font-semibold text-[#edf3f5]">
            Ship-Product Cartridges
          </h2>
          <span className="text-[11px] font-mono-label text-[#94a8b0]">
            5 packs · {verifiedClauses} clauses
          </span>
        </div>

        <div className="mt-2.5 flex flex-col gap-1.5" role="group" aria-label="Buyer pack cartridges">
          {BUYER_PACK_CARTRIDGES.map((pack) => {
            const active = pack.id === selectedCartridge;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => onSelectCartridge(pack.id)}
                aria-pressed={active}
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#63c7d6]/60 bg-[#163840]/65 text-[#edf3f5]'
                    : 'border-[#213138] bg-[#0e1619] text-[#94a8b0] hover:border-[#38515c] hover:text-[#edf3f5]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-mono-label">
                    <span className={active ? 'text-[#63c7d6] font-semibold' : 'text-[#edf3f5]'}>
                      {pack.id}
                    </span>
                    <span aria-hidden="true" className="text-[#415861]">
                      ·
                    </span>
                    <span className="truncate text-[11px] text-[#94a8b0]">{pack.domain}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#edf3f5]/90">{pack.title}</div>
                </div>
                <span className="shrink-0 text-[11px] font-mono-label text-[#87d69b]">
                  {pack.clauseCount} cl
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 rounded-md border border-[#213138] bg-[#0c1214] p-2.5">
          <div className="text-[11px] text-[#94a8b0]">Active Payload Sample</div>
          <div className="mt-1 break-all text-[11px] font-mono-label text-[#c7f0f7]">
            {activeCartridge.samplePayload}
          </div>
        </div>

        <button
          type="button"
          onClick={onRunCycle}
          data-testid="trigger-cartridge-cycle"
          className="mt-3 w-full rounded-md bg-[#63c7d6] px-4 py-2.5 text-xs font-semibold text-[#081214] transition-colors hover:bg-[#82d5e1] whitespace-nowrap"
        >
          Discover &amp; Grow · {activeCartridge.id}
        </button>
      </div>

      {/* 3. Defeater, Quarantine & Closure Lab */}
      <div id="sync-lab" className="handheld-panel p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-headline text-sm font-semibold text-[#edf3f5]">
            Defeater &amp; Closure Lab
          </h2>
          <span
            className={`text-[11px] font-mono-label ${
              biscuitSyncFixEnabled ? 'text-[#87d69b]' : 'text-[#e8b954]'
            }`}
          >
            {biscuitSyncFixEnabled ? 'Sync Fix Active' : 'Legacy Unsynced'}
          </span>
        </div>

        {/* RCPT-1345 Biscuit / Merkle Sync Fix Switch */}
        <div className="mt-2.5 rounded-md border border-[#213138] bg-[#0c1214] p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#edf3f5]">
                RCPT-1345 Biscuit / Merkle Sync Fix
              </div>
              <div className="mt-0.5 text-[11px] text-[#94a8b0]">
                {biscuitSyncFixEnabled
                  ? 'Emits attenuated Datalog delegation & recalculates Merkle root before auth.'
                  : 'Stale block origin fact stalls authorizer (fail-closed) on AST defeater.'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={biscuitSyncFixEnabled}
              aria-label="Toggle RCPT-1345 Biscuit and Merkle Sync Fix"
              onClick={() => onToggleBiscuitFix(!biscuitSyncFixEnabled)}
              className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                biscuitSyncFixEnabled
                  ? 'border-[#87d69b]/60 bg-[#87d69b]/30'
                  : 'border-[#38515c] bg-[#152024]'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full transition-transform ${
                  biscuitSyncFixEnabled
                    ? 'translate-x-5 bg-[#87d69b]'
                    : 'translate-x-1 bg-[#94a8b0]'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onInjectFault('rcpt-1345')}
            className="rounded-md border border-[#f27474]/45 bg-[#f27474]/12 px-2.5 py-2 text-xs font-medium text-[#f27474] transition-colors hover:bg-[#f27474]/22 whitespace-nowrap"
          >
            Inject RCPT-1345
          </button>
          <button
            type="button"
            onClick={() => onInjectFault('invalid-module')}
            className="rounded-md border border-[#f08c70]/45 bg-[#f08c70]/12 px-2.5 py-2 text-xs font-medium text-[#f08c70] transition-colors hover:bg-[#f08c70]/22 whitespace-nowrap"
          >
            Invalid Module
          </button>
          <button
            type="button"
            onClick={() => onInjectFault('truth-flip')}
            className="rounded-md border border-[#e8b954]/45 bg-[#e8b954]/12 px-2.5 py-2 text-xs font-medium text-[#e8b954] transition-colors hover:bg-[#e8b954]/22 whitespace-nowrap"
          >
            Truth-Flip 1415-B
          </button>
          <button
            type="button"
            onClick={() => onInjectFault('gateway-replay')}
            className="rounded-md border border-[#63c7d6]/45 bg-[#163840]/60 px-2.5 py-2 text-xs font-medium text-[#c7f0f7] transition-colors hover:bg-[#163840] whitespace-nowrap"
          >
            2-Seed Replay
          </button>
          <button
            type="button"
            onClick={() => onInjectFault('quarantine-1416')}
            data-testid="btn-quarantine-1416"
            className="rounded-md border border-[#e8b954]/50 bg-[#e8b954]/10 px-2.5 py-2 text-xs font-medium text-[#e8b954] transition-colors hover:bg-[#e8b954]/20 whitespace-nowrap"
          >
            Quarantine 1416
          </button>
          <button
            type="button"
            onClick={() => onInjectFault('recoverability-surge')}
            data-testid="btn-collapse-surge"
            className="rounded-md border border-[#f27474]/50 bg-[#f27474]/10 px-2.5 py-2 text-xs font-medium text-[#f27474] transition-colors hover:bg-[#f27474]/20 whitespace-nowrap"
          >
            Collapse Surge
          </button>
        </div>

        {/* RCPT-1409 Epoch-Fence Drain & Specimen Growth Reset */}
        <div className="mt-2.5 flex items-center gap-2 border-t border-[#213138] pt-2.5">
          <button
            type="button"
            onClick={onEpochFenceReset}
            data-testid="btn-epoch-drain"
            className={`flex-1 rounded-md border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              !recoverability.recoverable
                ? 'border-[#87d69b] bg-[#87d69b] text-[#081214] hover:bg-[#9ee0af]'
                : quarantinedCount > 0
                  ? 'border-[#87d69b]/50 bg-[#87d69b]/15 text-[#87d69b] hover:bg-[#87d69b]/25'
                  : 'border-[#38515c] bg-[#152024] text-[#94a8b0] hover:border-[#63c7d6] hover:text-[#edf3f5]'
            }`}
          >
            {!recoverability.recoverable ? 'Run RCPT-1409 Drain' : 'Epoch Fence Drain'}
          </button>
          <button
            type="button"
            onClick={onResetGrowth}
            data-testid="btn-reset-growth"
            className="rounded-md border border-[#38515c] bg-[#0e1619] px-3 py-2 text-xs font-medium text-[#94a8b0] transition-colors hover:border-[#63c7d6] hover:text-[#edf3f5] whitespace-nowrap shrink-0"
          >
            Reset Growth
          </button>
        </div>
      </div>
    </aside>
  );
};
