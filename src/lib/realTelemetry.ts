/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Real Web Crypto SHA-256 & Local Control-Plane Client
 * Connects the UI directly to server/index.mjs (data/veklom-ledger.jsonl).
 * Never fabricates metrics: returns explicit unavailable/disconnected state if offline.
 */

export function isLocalOperatorOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

export const API_BASE = import.meta.env.DEV
  ? 'http://127.0.0.1:4000'
  : typeof window !== 'undefined' && isLocalOperatorOrigin()
    ? window.location.origin
    : 'https://vgpu.veklom.com';

export interface RealHealthSnapshot {
  ok: boolean;
  timestamp: string;
  source: 'LIVE_NODE_HOST';
  nativeReplay?:{at:string;checked:number;matched:number;blocked:number;unverified:number}|null;
  operatorConfigured:boolean;
  probeLatencyUs: number;
  verifyUs:number;
  fabric:{state:string;mode?:string;leases?:number;epoch?:number;records?:number;stopped?:boolean;at?:string;artifacts?:number;tick?:number;root?:string;peers?:{name:string;port:number;status:string}[]};
  router:{optical?:{at:string;observedAt:string;verdict:string;counterfactualProbe:{fringeVisibility:number};cryoReadout:{modality:string;t2StarUs:number;isolationDb:number}};calls:number;denied:number;stopped:boolean;inference?:{model:string;tokens:number;tokensPerSec:number|null;at:string}};
  audit:{checked:number;failed:number;changed:number;frames:number;handoffUs:number;ms:number;families:Record<string,number>;error?:string};
  mirror:{seq:number;readUs:number;transferUs:number;channels:(number|null)[];memoryHistory:number[];error?:string};
  host: {
    platform: string;
    arch: string;
    cpuCount: number;
    cpuModel: string;
    totalMemMb: number;
    freeMemMb: number;
    usedMemPct: number;
    uptimeSec: number;
  };
  ledger: {
    path: string;
    entryCount: number;
    permitCount?: number; boundReceipts?: number; permitRoot?: string;
    chainValid: boolean;
    headHash: string;
  };
  terrarium: {
    url: string;
    reachable: boolean;
    status: null | { updated:string; pending:number; promoted:number; quarantine:number; queue:number; stopped:boolean; gcc:boolean; stale:boolean; interlock?:string };
    error?: string;
  };
  vswitch?: {
    url: string;
    reachable: boolean;
    status: unknown;
  };
  agentInABox?: {
    url: string;
    reachable: boolean;
    status: unknown;
  };
  onchain?: {
    chainId: number;
    network: string;
    safetyRegistry: string;
    slashingDispatcher: string;
    authorityGate: string;
    stakingFactory: string;
  };
  sentinel: {
    error?: string;
    remaining?: number;
    capacity?: number;
  };
  sensors: {
    l3MissRatePct: number | null;
    perplexityDeltaPct: number | null;
    tokensPerSec: number | null;
    note: string;
  };
}

export interface LedgerEntry {
  seq: number;
  timestamp: string;
  kind: string;
  source: string;
  data: unknown;
  prevHash: string;
  hash: string;
}

/**
 * Computes a real SHA-256 digest via the standard Web Crypto API.
 */
export async function sha256HexAsync(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchRealHealth(): Promise<RealHealthSnapshot | null> {
  if (!import.meta.env.DEV && !isLocalOperatorOrigin()) {
    return null;
  }
  try {
    const resp = await fetch(`${API_BASE}/api/health`, {signal:AbortSignal.timeout(4000)});
    if (!resp.ok) return null;
    return (await resp.json()) as RealHealthSnapshot;
  } catch {
    return null;
  }
}

export async function recordLedgerEvent(
  kind: string,
  source: string,
  data: Record<string, unknown>
): Promise<LedgerEntry | null> {
  if (!import.meta.env.DEV && !isLocalOperatorOrigin()) {
    return null;
  }
  try {
    const resp = await fetch(`${API_BASE}/api/ledger/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, source, data }),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { ok: boolean; entry?: LedgerEntry };
    return json.entry ?? null;
  } catch {
    return null;
  }
}




