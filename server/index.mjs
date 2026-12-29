import {nativeSummary} from './native-summary.mjs'
import {assertFactory} from './factoryGuard.mjs'
import {readOperatorToken} from './operator-token.mjs'
import { createVault, policyHash, PermitDenied } from "./permits.mjs";
import { fabricStatus } from "./fabric.mjs";
import { mirror } from "./mirror.mjs";
import { monitor } from "./replay.mjs";
import { install } from "./skills.mjs";
import { WebSocketServer } from "ws";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VEKLOM Operator Console â€” Real Local Control-Plane Server
 * - Zero mock data, zero fake timers, zero fabricated hardware metrics.
 * - Real Node crypto SHA-256 append-only Merkle-chained ledger on disk (data/veklom-ledger.jsonl).
 * - Real host OS probes via node:os and high-resolution timings via process.hrtime.bigint().
 * - Real optional bridge to local veklom-terrarium watch API (http://127.0.0.1:7070).
 */

import { observe } from "./observe.mjs";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = process.env.VEKLOM_DATA_DIR || path.join(ROOT_DIR, "data");
const LEDGER_PATH = path.join(DATA_DIR, "veklom-ledger.jsonl");
let PORT = Number(process.env.VEKLOM_API_PORT || 4000);
const HOST = process.env.VEKLOM_API_HOST || "127.0.0.1";
const TERRARIUM_URL =
  process.env.VEKLOM_TERRARIUM_URL || "http://127.0.0.1:7070";
const VSWITCH_URL = process.env.VEKLOM_VSWITCH_URL || "http://127.0.0.1:4400";
const AGENT_BOX_URL = process.env.VEKLOM_AGENT_BOX_URL || "http://127.0.0.1:4100";

// Deployed Base Sepolia (Chain ID 84532) contracts verified on-chain 2026-12-23
const BASE_SEPOLIA_CONTRACTS = {
  chainId: 84532,
  network: "base-sepolia",
  safetyRegistry: "0x7F4C0f86A3B0063eecD490D11d1780F1267099dC",
  slashingDispatcher: "0xE16D6a7ceb7E4776d1473A4b6e0B855ec88041bD",
  authorityGate: "0xF5F026019080C5fd0Ff9e43A8e17C97D7384bd12",
  stakingFactory: "0x7abDd1C8820000d36c03c7BE9AECe4AC36bDf7dA",
};

fs.mkdirSync(DATA_DIR, { recursive: true });

function sha256Hex(input) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function readLedgerEntries() {
  if (!fs.existsSync(LEDGER_PATH)) return [];
  const raw = fs.readFileSync(LEDGER_PATH, "utf8").trim();
  if (!raw) return [];
  return raw
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function verifyLedgerChain(entries) {
  let expectedPrev = "0".repeat(64);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.seq !== i + 1 || entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        brokenAtSeq: entry.seq,
        reason: "prevHash mismatch",
      };
    }
    const payload = JSON.stringify({
      seq: entry.seq,
      timestamp: entry.timestamp,
      kind: entry.kind,
      source: entry.source,
      data: entry.data,
      prevHash: entry.prevHash,
    });
    const computed = sha256Hex(payload);
    if (entry.hash !== computed) {
      return {
        valid: false,
        brokenAtSeq: entry.seq,
        reason: "sha256 digest mismatch",
      };
    }
    expectedPrev = entry.hash;
  }
  return { ...vault.audit(entries), count: entries.length, headHash: expectedPrev };
}

function appendLedgerEntry(kind, source, data) {
  const entries = readLedgerEntries();
  const prevHash =
    entries.length > 0 ? entries[entries.length - 1].hash : "0".repeat(64);
  const seq = entries.length + 1;
  const timestamp = new Date().toISOString();
  const recordBody = { seq, timestamp, kind, source, data, prevHash };
  const hash = sha256Hex(JSON.stringify(recordBody));
  const entry = { ...recordBody, hash };
  fs.appendFileSync(LEDGER_PATH, JSON.stringify(entry) + "\n", "utf8");
  return entry;
}

const app = express();
if (HOST !== "127.0.0.1") throw Error("Local operator API requires loopback");
app.use((req, res, next) => {
  if (!["127.0.0.1:" + PORT, "localhost:" + PORT].includes(req.headers.host))
    return res.sendStatus(403);
  const origin = req.get("origin");
  if (
    origin &&
    ![
      "http://127.0.0.1:" + PORT,
      "http://localhost:" + PORT,
      "http://127.0.0.1:4070",
      "http://localhost:4070",
    ].includes(origin)
  )
    return res.sendStatus(403);
  res.set("Cache-Control", "no-store");
  res.set("Cross-Origin-Opener-Policy", "same-origin");
  res.set("Cross-Origin-Embedder-Policy", "require-corp");
  next();
});
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(ROOT_DIR, "dist")));
const factoryRoot =
  process.env.VEKLOM_FACTORY_ROOT ||
  path.join(ROOT_DIR, "..", "veklom-factory");
const replay = monitor(factoryRoot);
const vault = createVault(path.join(DATA_DIR, "permits.sqlite3"));
function authorize(request, gates, cost) {
  const bound = { ...request, policy: policyHash(gates) };
  const permit = vault.issue(bound);
  try {
    for (const family of ["POLICY_ROUTING_GATE", "AST_SCHEMA_VERIFIER"]) {
      const g = gates[family];
      if (!g?.digest || !/^[a-zA-Z0-9_-]+$/.test(g.id))
        throw new PermitDenied("Missing policy identity");
      const obj = JSON.parse(
        fs.readFileSync(
          path.join(factoryRoot, "promoted", g.id + ".vbrick.json"),
          "utf8",
        ),
      );
      if (obj.family !== family || sha256Hex(JSON.stringify(obj)) !== g.digest)
        throw new PermitDenied("Gate changed");
    }
    assertFactory(factoryRoot)
    const proof=vault.consume(permit,bound,cost)
    assertFactory(factoryRoot)
    return proof
  } catch {
    vault.revoke(permit.nonce);
    throw new PermitDenied("Scope or policy verification failed");
  }
}
const healthy = () => verifyLedgerChain(readLedgerEntries()).valid;

// CORS for local Vite dev server (port 4070 â€” clear of CapabilityOS :3000-3099)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin === "http://localhost:4070" ||
    origin === "http://127.0.0.1:4070"
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Idempotency-Key, X-Triad-Session",
  );
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const router = install(
  app,
  TERRARIUM_URL,
  replay,
  appendLedgerEntry,
  healthy,
  (id) =>
    readLedgerEntries().some(
      (e) =>
        ["SKILL_ATTEMPT", "DISPATCH_STOP", "DISPATCH_RESUME"].includes(
          e.kind,
        ) && e.data?.id === id,
    ),
  readLedgerEntries().findLast(
    (e) =>
      e.source === "LOCAL_ROUTER" &&
      ["DISPATCH_STOP", "DISPATCH_RESUME"].includes(e.kind),
  )?.kind === "DISPATCH_STOP",
  authorize,
  vault,
  factoryRoot,
);
app.get("/healthz", (_, res) => res.json({ ok: true }));
// Real host hardware & process health probe
const publish = mirror();
let sampling;
async function sample() {
  const health = await collect();
  return { ...health, mirror: await publish(health) };
}
app.get("/api/health", async (_req, res) => {
  try {
    sampling ??= sample().finally(() => {
      sampling = null;
    });
    res.json(await sampling);
  } catch {
    res.status(503).json({ error: "Telemetry unavailable" });
  }
});
async function collect() {
  const t0 = process.hrtime.bigint();
  const entries = readLedgerEntries();
  const chain = verifyLedgerChain(entries);
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  const fabric = fabricStatus();
  const proof = replay();
  const verifyUs = Number(process.hrtime.bigint() - t0) / 1000;
  const observations = observe(TERRARIUM_URL, process.env.SENTINEL_VIEWER_KEY);
  let vswitchReachable = false;
  let vswitchStatus = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 400);
    const resp = await fetch(`${VSWITCH_URL}/api/public/safety-board`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      vswitchReachable = true;
      vswitchStatus = await resp.json();
    }
  } catch {
    vswitchReachable = false;
  }

  let agentBoxReachable = false;
  let agentBoxStatus = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 400);
    const resp = await fetch(`${AGENT_BOX_URL}/api/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      agentBoxReachable = true;
      agentBoxStatus = await resp.json();
    }
  } catch {
    agentBoxReachable = false;
  }

  const { terrarium, sentinel } = await observations;
  const audit = await proof;
  if(terrarium.status){
    try{ assertFactory(factoryRoot) }catch{terrarium.status.stopped=true;terrarium.status.interlock='Factory interlock held'}
  }
  const probeUs = Number(process.hrtime.bigint() - t0) / 1000;
  return {
    ok: true,
    timestamp: new Date().toISOString(),
    source: "LIVE_NODE_HOST",
    operatorConfigured:Boolean(readOperatorToken()),
    nativeReplay:nativeSummary(),
    fabric: await fabric,
    audit,
    verifyUs,
    router: structuredClone(router),
    probeLatencyUs: Number(probeUs.toFixed(2)),
    host: {
      platform: os.platform(),
      arch: os.arch(),
      cpuCount: os.cpus().length,
      cpuModel: os.cpus()[0]?.model ?? "unknown",
      totalMemMb: Math.round(totalMem / (1024 * 1024)),
      freeMemMb: Math.round(freeMem / (1024 * 1024)),
      usedMemPct: Number((((totalMem - freeMem) / totalMem) * 100).toFixed(1)),
      uptimeSec: Math.round(os.uptime()),
    },
    ledger: {
      path: "data/veklom-ledger.jsonl",
      entryCount: entries.length,
      permitCount:chain.permitCount, boundReceipts:chain.boundReceipts, permitRoot:chain.permitRoot,
      chainValid: chain.valid,
      headHash: chain.headHash ?? "0".repeat(64),
    },
    terrarium: { url: TERRARIUM_URL, ...terrarium },
    sentinel,
    vswitch: {
      url: VSWITCH_URL,
      reachable: vswitchReachable,
      status: vswitchStatus,
    },
    agentInABox: {
      url: AGENT_BOX_URL,
      reachable: agentBoxReachable,
      status: agentBoxStatus,
    },
    onchain: BASE_SEPOLIA_CONTRACTS,
    // Explicitly report unavailable Ring-0 hardware PMU counters
    sensors: {
      l3MissRatePct: null,
      perplexityDeltaPct: null,
      tokensPerSec: router.inference?.tokensPerSec ?? null,
      note: "Generation rate comes from the last Ollama response. L3 and perplexity sensors are offline.",
    },
  };
}

// Read ledger entries
app.get("/api/ledger", (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 500);
  const entries = readLedgerEntries();
  const chain = verifyLedgerChain(entries);
  res.json({
    chainValid: chain.valid,
    totalCount: entries.length,
    headHash: chain.headHash ?? "0".repeat(64),
    entries: entries.slice(-limit).reverse(),
  });
});

// Verify full hash chain integrity
app.get("/api/ledger/verify", (_req, res) => {
  const t0 = process.hrtime.bigint();
  const entries = readLedgerEntries();
  const result = verifyLedgerChain(entries);
  const verifyUs = Number(process.hrtime.bigint() - t0) / 1000;
  res.json({ ...result, verifyLatencyUs: Number(verifyUs.toFixed(2)) });
});

app.post("/api/ledger/record", (_, res) =>
  res
    .status(403)
    .json({ error: "Only verified operations can write receipts" }),
);

// Unified Session Bridge: accepts VEKLOM-UNIFIED-SESSION-001 receipts from agent-in-a-box
app.post("/api/unified-session/receipt", (req, res) => {
  const { executionId, executionVersion, stage, actor, receiptDigest, authorityDecision, authorityRuleId, provenanceTier, summary } = req.body ?? {};
  if (typeof executionId !== "string" || !executionId.trim() || typeof receiptDigest !== "string" || !receiptDigest.trim()) {
    return res.status(400).json({ error: "executionId and receiptDigest are required non-empty strings" });
  }
  const entry = appendLedgerEntry("UNIFIED_SESSION_RECEIPT", String(actor || "agent-in-a-box"), {
    executionId: executionId.trim(),
    executionVersion: Number.isFinite(Number(executionVersion)) ? Number(executionVersion) : 1,
    stage: String(stage || "verify"),
    authorityDecision: String(authorityDecision || "ALLOW"),
    authorityRuleId: String(authorityRuleId || "UNKNOWN"),
    provenanceTier: String(provenanceTier || "verified-deterministic"),
    receiptDigest: receiptDigest.trim(),
    summary: String(summary || ""),
    onchainRegistry: BASE_SEPOLIA_CONTRACTS.safetyRegistry,
  });
  res.status(201).json({ ok: true, entry });
});
export const server = app.listen(PORT, HOST);
server.once("listening", () => {
  PORT = server.address().port;
});
const ws = new WebSocketServer({ noServer: true, maxPayload: 1024 });
server.on("upgrade", (req, socket, head) => {
  if (
    req.url !== "/ws/receipts" ||
    req.headers.host !== "127.0.0.1:" + PORT ||
    (req.headers.origin && req.headers.origin !== "http://127.0.0.1:" + PORT)
  )
    return socket.destroy();
  ws.handleUpgrade(req, socket, head, (client) => {
    const send = () => {
      try {
        const rows = readLedgerEntries();
        const entry = rows.at(-1);
        client.send(
          JSON.stringify({
            seq: entry?.seq ?? 0,
            hash: entry?.hash,
            valid: verifyLedgerChain(rows).valid,
          }),
        );
      } catch {
        client.close(1011);
      }
    };
    send();
    const timer = setInterval(send, 2000);
    client.once("close", () => clearInterval(timer));
    client.on("error", () => client.terminate());
  });
});
