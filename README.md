> **Canonical Repository Notice:** This repository (`veklom-dev/operator-console-by-veklom`) is the **canonical** Operator Console repository by Veklom Inc. The companion repository `veklom-dev/veklom-operator-console` is a governance-docs mirror.

<div align="center">

<img src="./public/veklom-logo.svg" alt="VEKLOM" width="220" />

# Operator Console by Veklom

### Real control-plane API. Append-only SHA-256 ledger. Verifiable AI operations.

A VEKLOM Technology Product

[Live Site](https://veklom.com/) |
[Landing Page](./public/landing.html) |
[Manifest](./veklom.yaml) |
[Status](https://stats.uptimerobot.com/D9Kco7AMLn)

</div>

---

## 01. Corporate & Product Identity

| Field | Value |
|---|---|
| Legal Entity | Veklom Inc. |
| Jurisdiction | Canada (Ontario) |
| Corporate Statute | Canada Business Corporations Act (CBCA) |
| Product | Operator Console by Veklom |
| Product ID | `VKLM-OPS-CONSOLE-001` |
| Division | Control Plane & Verification |
| Repository Type | Source & Distribution |
| Product Version | `0.1.0` |
| Documentation Version | `VGS-004` (`1.0.0-draft`) |
| Development Status | `IMPLEMENTED` |
| Verification Status | `IMPLEMENTED` (self-tested locally; independent audit `PENDING`) |
| Ownership Status | `PENDING_VERIFICATION` |
| License | See [`LICENSE`](./LICENSE) (All Rights Reserved — Evaluation & Discovery Only) |
| Maintainer | `anthony@veklom.com` |
| Last Reviewed | `2026-12-28` |

Corporate identity verification:
- Legal name: **Veklom Inc.**
- Incorporation number: **CBCA #18464669**
- Corporate record reference: [Corporations Canada Federal Search](http://ised-isde.canada.ca/cc/lgcy/fdrlCrpDtls.html?corpId=18464669&locale=en_CA)
- Verification date: `2026-12-23`

*Corporate identity does not establish ownership of every asset contained in this repository.*

---

## 02. Executive Overview

### What is Operator Console by Veklom?

Operator Console by Veklom is the sovereign operations and audit companion to `agent-in-a-box` and `veklom-terrarium`. It addresses the **calibration gap** between how confident an AI model sounds (rhetorical Bar) and what is empirically proven by deterministic checks (VCS).

It pairs a React/Vite operator UI (`:4070`) and standalone Brand Identity landing page (`public/landing.html`) with a real local Express control-plane API (`:4000`) backed by an append-only, SHA-256 hash-chained JSONL ledger (`data/veklom-ledger.jsonl`), constant-time bitwise LUT guards (`RCPT-1410` / `1411` / `1412`), live read-only probes (`agent-in-a-box` `:3000`, `veklom-terrarium` `:7070`, `VSwitch` `:4400`), and verified Base Sepolia (`84532`) contract metadata.

### Who is it for?
- AI systems engineers verifying autonomous agent receipts locally.
- Enterprise evaluators auditing deterministic control planes and E-Stop behavior.
- Teams bridging creative studios (`agent-in-a-box`) with operations consoles.

### Who is it not for?
- Production regulated workloads without external OAuth/RBAC, TLS, and legal review.
- Users looking for a hosted SaaS dashboard with zero local node setup.

---

## 03. Problem, Solution & Differentiation

| Capability | VEKLOM Approach | Evidence |
|---|---|---|
| Append-Only Audit Ledger | Node `crypto` SHA-256 hash-chained JSONL on disk (`data/veklom-ledger.jsonl`) with `/api/ledger/verify` | `VKLM-EVD-001` |
| Unified Session Bridge | `POST /api/unified-session/receipt` seals `VEKLOM-UNIFIED-SESSION-001` receipts from `agent-in-a-box` | `VKLM-EVD-001` |
| Constant-Time LUT Guards | 48-byte, 8-byte-aligned branchless bitwise LUTs (`RCPT-1410`, `1411`, `1412`) with fail-closed `NaN`/`Inf`/`null` & HTTP `423` E-Stop | `VKLM-EVD-002` |
| Zero Fake Telemetry | Unmeasured Ring-0 PMU sensors (`l3MissRatePct`, `perplexityDeltaPct`) explicitly return `null` | `GET /api/health` |

*No competitive superiority is implied without documented comparative testing.*

---

## 04. Capabilities & Maturity

| ID | Capability | Status | Evidence |
|---|---|---|---|
| `VKLM-CAP-001` | Express Control-Plane API + SHA-256 Disk Ledger (`:4000`) | `IMPLEMENTED` | `VKLM-EVD-001` |
| `VKLM-CAP-002` | Unified Session Receipt Bridge (`agent-in-a-box` → `:4000`) | `IMPLEMENTED` | `VKLM-EVD-001` |
| `VKLM-CAP-003` | Constant-Time Bitwise LUT Guards (`RCPT-1410` / `1411` / `1412`) | `IMPLEMENTED` | `VKLM-EVD-002` |
| `VKLM-CAP-004` | Base Sepolia (`84532`) Contract Metadata Integration | `IMPLEMENTED` | Testnet broadcast receipt |
| `VKLM-CAP-005` | Standalone Brand Identity Landing Page (`public/landing.html`) | `IMPLEMENTED` | Local build (`vite build`) |

*A `VERIFIED` designation does not automatically mean independent certification or production readiness.*

---

## 05. System Architecture & Trust Boundaries

- **Public / Read-Only Surfaces:** `/landing.html`, `/api/health`, `/api/ledger`, `/api/ledger/verify`.
- **Restricted Mutation Surface:** `POST /api/unified-session/receipt` (loopback-only; `POST /api/ledger/record` fails closed with HTTP `403`).
- **Port Allocation (Zero Overlap):** Operator Console UI `:4070` · API & Ledger `:4000` · Terrarium `:7070` · VSwitch `:4400` · `agent-in-a-box` `:3000`.
- **On-Chain Contracts (Base Sepolia, Chain ID `84532`):**
  - `VeklomSafetyRegistry` *(TESTNET-ONLY & UNAUDITED)*: `0x7F4C0f86A3B0063eecD490D11d1780F1267099dC`
  - `VeklomEthicalSlashingDispatcher`: `0xE16D6a7ceb7E4776d1473A4b6e0B855ec88041bD`
  - `VeklomAuthorityGate`: `0xF5F026019080C5fd0Ff9e43A8e17C97D7384bd12`
  - `OperatorStakingFactory`: `0x7abDd1C8820000d36c03c7BE9AECe4AC36bDf7dA`

---

## 06. Product Boundaries & Limitations

| ID | Limitation | Impact | Mitigation |
|---|---|---|---|
| `VKLM-LIM-001` | Ring-0 PMU counters (`l3MissRatePct`, `perplexityDeltaPct`) unavailable in Ring-3 Node.js | Cannot read CPU cache miss rates directly from Node | Explicitly returns `null` instead of fabricated values |
| `VKLM-LIM-002` | Contracts are on Base Sepolia testnet (`84532`), not Mainnet | Not for real-money financial settlement | Mainnet gated on multisig and external audit |

---

## 07. System Requirements

| Requirement | Specification |
|---|---|
| Operating System | Windows 11, Linux (Ubuntu 24.04), or macOS |
| Runtime | Node.js `>= 22.x` (`node:crypto`, `npm`) |
| Storage | Local filesystem (`data/veklom-ledger.jsonl`) |

---

## 08. Installation & Quick Start

```powershell
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Start the real control-plane API & SHA-256 ledger (:4000)
npm run server

# 3. Start the Operator Console UI (:4070) — landing page at /landing.html
npm run dev
```

---

## 09. Reproducibility & Evidence

```powershell
# Type-check & production build
npx tsc --noEmit
npm run build

# Run all 5 engine unit test suites (25/25 passing locally)
npx tsx --test src/engine/*.test.ts

# Verify server syntax & hash-chain integrity
node --check server/index.mjs
Invoke-RestMethod http://127.0.0.1:4000/api/ledger/verify
```

*Independent third-party verification status: **PENDING**.*

---

## 10. Security & Privacy

- **Vulnerability disclosure:** `security@veklom.com` / `anthony@veklom.com` (private coordinated disclosure).
- **Privacy:** References to PIPEDA and Québec Law 25 are design considerations only and do not constitute proof of compliance or certification.

---

## 11. Intellectual Property & Licensing

Veklom Inc. identifies this repository as part of its technology portfolio. No patent protection, patent application, or patent grant is implied unless explicitly documented. Repository licensing is governed by `LICENSE` (pending review). Commercial inquiries: `anthony@veklom.com`.

---

## 14. Machine & AI Discovery

- **Manifest:** [`veklom.yaml`](./veklom.yaml)
- **Website:** <https://veklom.com/>
- **x402 Discovery:** <https://veklom.com/.well-known/x402>
- **Agent Card:** <https://veklom.com/.well-known/agent-card.json>
- **Discovery boundary:** Public metadata never grants execution authority, private source access, or permission to bypass authentication.

---

## 17. Roadmap

- **Released:** Express API + SHA-256 disk ledger (`:4000`), Unified Session receipt bridge, constant-time LUT guards (`RCPT-1410`–`1412`), Brand Identity landing page (`public/landing.html`).
- **In Progress:** Formal JSON Schema validator for `veklom.yaml` and GitHub Actions compliance gate.
- **Planned:** Independent third-party security audit and Base Mainnet multisig anchor deployment.

---

## 19. Federal Incorporation Disclaimer & Legal Notices

Veklom Inc. is incorporated under the Canada Business Corporations Act (`18464669`, Ontario). Federal incorporation does not constitute Government of Canada endorsement, regulatory certification, patent protection, trademark registration, automatic intellectual property assignment, or a guarantee of technical or commercial performance.

Copyright © 2026 Veklom Inc. All rights reserved except as expressly permitted by applicable licenses.

---

<div align="center">

**VEKLOM**  
*Where Cloud Meets Its Private Side.*  
Canadian Technology · Governed Execution · Sovereign Infrastructure  
<https://veklom.com> · Standard: `VGS-004` (`1.0.0-draft`) · Last Reviewed: `2026-12-28`

</div>
