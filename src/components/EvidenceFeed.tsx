import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { AuditReceipt, ReceiptStatus } from '../engine/veklomEngine';

interface EvidenceFeedProps {
  receipts: AuditReceipt[];
}

type FeedFilter = 'all' | 'verified' | 'alerts' | 'delegated';

function statusMeta(status: ReceiptStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'CACHE_HIT':
      return { label: '● Cache Hit', colorClass: 'text-[#63c7d6]' };
    case 'VERIFIED':
      return { label: '● Verified', colorClass: 'text-[#87d69b]' };
    case 'DELEGATED_OK':
      return { label: '● Delegated Sync', colorClass: 'text-[#87d69b]' };
    case 'QUARANTINED':
      return { label: '▲ Quarantined', colorClass: 'text-[#e8b954]' };
    case 'FALLBACK_SAFE':
      return { label: '▲ Epistemic Gate', colorClass: 'text-[#e8b954]' };
    case 'FAIL_CLOSED':
      return { label: '✖ Fail Closed', colorClass: 'text-[#f27474]' };
    case 'KILL_REJECTED':
      return { label: '✖ Kill Rejected', colorClass: 'text-[#f27474]' };
  }
}

export const EvidenceFeed: React.FC<EvidenceFeedProps> = ({ receipts }) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(receipts[0]?.id ?? null);

  const newestId = receipts[0]?.id ?? null;
  useEffect(() => {
    if (newestId) {
      setExpandedId(newestId);
    }
  }, [newestId]);

  const filtered = receipts.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'verified') return r.status === 'CACHE_HIT' || r.status === 'VERIFIED';
    if (filter === 'alerts')
      return (
        r.status === 'FAIL_CLOSED' ||
        r.status === 'KILL_REJECTED' ||
        r.status === 'FALLBACK_SAFE' ||
        r.status === 'QUARANTINED'
      );
    if (filter === 'delegated') return r.status === 'DELEGATED_OK';
    return true;
  });

  return (
    <section
      id="proof-audit"
      aria-label="Real-Time Evidence and Audit Feed"
      className="handheld-panel flex flex-col p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-base font-semibold text-[#edf3f5]">
            SHA-256 Content-Addressed Proof Ledger
          </h2>
          <p className="mt-0.5 text-xs text-[#94a8b0]">
            RCPT-1413-B zero-collision digests · Merkle DAG roots · 0.00% cross-seed drift
          </p>
        </div>

        {/* Clean segmented filter bar */}
        <div
          className="flex items-center gap-1 rounded-md border border-[#213138] bg-[#0c1214] p-1"
          role="group"
          aria-label="Filter audit receipts"
        >
          {(
            [
              ['all', 'All'],
              ['verified', 'Verified'],
              ['alerts', 'Alerts'],
              ['delegated', 'Synced'],
            ] as [FeedFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-[#163840] text-[#c7f0f7]'
                  : 'text-[#94a8b0] hover:text-[#edf3f5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="veklom-scroll mt-4 flex max-h-[420px] flex-col divide-y divide-[#213138] overflow-y-auto pr-1"
        data-testid="evidence-feed-list"
      >
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#94a8b0]">
            No receipts match this filter yet. Trigger a growth step or inject a fault above.
          </div>
        ) : (
          filtered.map((rcpt) => {
            const meta = statusMeta(rcpt.status);
            const isOpen = expandedId === rcpt.id;
            return (
              <article key={rcpt.id} className="py-3 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : rcpt.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-start justify-between gap-3 text-left transition-colors hover:text-[#63c7d6]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-label text-[#94a8b0]">
                      <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#edf3f5]">{rcpt.receiptCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#5d7882]">{rcpt.sha256Digest}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rcpt.cartridgeId}</span>
                      {rcpt.nodesGrownDelta > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#87d69b]">+{rcpt.nodesGrownDelta} nodes</span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1 text-sm font-medium text-[#edf3f5]">{rcpt.title}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#94a8b0]">
                      {rcpt.summary}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pt-0.5 text-right font-mono-label">
                    <div>
                      <div className="text-xs font-semibold text-[#edf3f5]">
                        {rcpt.latencyMs.toFixed(1)} ms
                      </div>
                      <div className="text-[10px] text-[#94a8b0]">{rcpt.watchdogUs} µs</div>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-[#94a8b0]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-[#94a8b0]" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-md border border-[#213138] bg-[#0c1214] p-3 text-[11px] font-mono-label sm:grid-cols-2">
                    <div>
                      <div className="text-[#5d7882]">Merkle DAG Root (Pre → Post)</div>
                      <div className="mt-0.5 break-all text-[#edf3f5]">
                        {rcpt.merkleRootBefore} → {rcpt.merkleRootAfter}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5d7882]">Biscuit Datalog Origin Fact</div>
                      <div className="mt-0.5 break-all text-[#63c7d6]">
                        {rcpt.biscuitBlockOrigin}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-[#5d7882]">Attenuated Delegation Block</div>
                      <div
                        className={`mt-0.5 break-all ${
                          rcpt.biscuitDelegationBlock
                            ? 'text-[#87d69b]'
                            : rcpt.status === 'FAIL_CLOSED'
                              ? 'text-[#f27474]'
                              : 'text-[#94a8b0]'
                        }`}
                      >
                        {rcpt.biscuitDelegationBlock ??
                          (rcpt.status === 'FAIL_CLOSED'
                            ? 'MISSING — Stale origin fact blocked authorization (Enable Sync Fix to emit delegation)'
                            : 'Not required for non-mutating cache lookup')}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
