// Generated from dualBrainSwitchboard.ts by build-allocation.mjs
export function computeBrainAllocation(mode, leadBrain, ramUsedPct, estopLatched) {
    if (estopLatched) {
        return {
            lockMonitorAction: 'ESTOP_423',
            secPct: 0,
            advsPct: 0
        };
    }
    const lockMonitorAction = ramUsedPct >= 90 ? 'SHED_IDLE_WSL2_OR_AUX_WORKERS' : ramUsedPct >= 84 ? 'PRUNE_AGED_TRACES' : 'NOMINAL_HOLD';
    if (mode === 'solo') {
        return {
            lockMonitorAction,
            secPct: leadBrain === 'veklom-sec' ? 100 : 0,
            advsPct: leadBrain === 'veklom-advs' ? 100 : 0
        };
    }
    if (mode === 'review') {
        return {
            lockMonitorAction,
            secPct: leadBrain === 'veklom-sec' ? 60 : 40,
            advsPct: leadBrain === 'veklom-sec' ? 40 : 60
        };
    }
    if (mode === 'discover') {
        return {
            lockMonitorAction,
            secPct: ramUsedPct >= 90 ? 45 : 58,
            advsPct: ramUsedPct >= 90 ? 55 : 42
        };
    }
    return {
        lockMonitorAction,
        secPct: ramUsedPct >= 90 ? 42 : 52,
        advsPct: ramUsedPct >= 90 ? 58 : 48
    };
}
