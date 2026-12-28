import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import {
  Biscuit,
  PrivateKey,
  SignatureAlgorithm,
  AuthorizerBuilder,
} from "@biscuit-auth/biscuit-wasm";

const hash = (...parts) => {
  const h = createHash("sha256");
  for (const part of parts) h.update(part);
  return h.digest("hex");
};
const leaf = (value) => hash(Buffer.from([0]), JSON.stringify(value));
const root = (left, right) =>
  hash(Buffer.from([1]), Buffer.from(left, "hex"), Buffer.from(right, "hex"));
export class PermitDenied extends Error {}
function deny() {
  throw new PermitDenied("Capability denied or already consumed");
}
export const limits = Object.freeze({
  inputBytes: 8192,
  outputTokens: 256,
  contextTokens: 4096,
});
export function policyHash(gates) {
  return leaf([
    "operator-v1",
    limits,
    gates.POLICY_ROUTING_GATE?.digest,
    gates.AST_SCHEMA_VERIFIER?.digest,
  ]);
}
function binding(request) {
  const { id, operation, resource, input, policy } = request;
  if (
    ![id, operation, resource, policy].every(
      (v) => typeof v === "string" && v.length > 0,
    ) ||
    typeof input !== "string" ||
    Buffer.byteLength(input) > limits.inputBytes
  )
    deny();
  return leaf([id, operation, resource, hash(input), policy]);
}
function fact(nonce, scope, tree, deadline, max) {
  return (
    'grant("' +
    nonce +
    '", "' +
    scope +
    '", "' +
    tree +
    '", ' +
    deadline +
    ", " +
    max +
    ")"
  );
}
export function createVault(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=1000;
 CREATE TABLE IF NOT EXISTS origin(
 nonce TEXT PRIMARY KEY, action_id TEXT NOT NULL UNIQUE, scope TEXT NOT NULL,
 policy TEXT NOT NULL, deadline INTEGER NOT NULL, allowance INTEGER NOT NULL,
 previous TEXT NOT NULL, commitment TEXT NOT NULL, status TEXT NOT NULL CHECK(status in ('issued','used','revoked'))
 ) STRICT;`);
  const signing = new PrivateKey(SignatureAlgorithm.Ed25519);
  const verify = signing.getPublicKey();
  function issue(request) {
    const scope = binding(request),
      nonce = randomUUID();
    const allowance = ["chat", "route"].includes(request.operation)
      ? limits.outputTokens
      : 0;
    const deadline = Date.now() + 5000;
    let commitment;
    db.exec("BEGIN IMMEDIATE");
    try {
      const previous =
        db
          .prepare("SELECT commitment FROM origin ORDER BY rowid DESC LIMIT 1")
          .get()?.commitment ?? "0".repeat(64);
      commitment = root(previous, leaf([nonce, scope, deadline, allowance]));
      db.prepare("INSERT INTO origin VALUES (?,?,?,?,?,?,?,?,'issued')").run(
        nonce,
        request.id,
        scope,
        request.policy,
        deadline,
        allowance,
        previous,
        commitment,
      );
      db.exec("COMMIT");
    } catch {
      db.exec("ROLLBACK");
      deny();
    }
    const builder = Biscuit.builder();
    builder.addCode(fact(nonce, scope, commitment, deadline, allowance) + ";");
    const signed = builder.build(signing);
    try {
      return { nonce, token: signed.toBase64() };
    } finally {
      signed.free();
    }
  }
  function consume(permit, request, cost) {
    if (!Number.isSafeInteger(cost) || cost < 0) deny();
    const scope = binding(request);
    const row = db
      .prepare("SELECT * FROM origin WHERE nonce=?")
      .get(permit.nonce);
    if (
      !row ||
      row.status !== "issued" ||
      row.scope !== scope ||
      row.policy !== request.policy ||
      row.commitment !==
        root(
          row.previous,
          leaf([row.nonce, scope, row.deadline, row.allowance]),
        )
    )
      deny();
    let token, auth;
    try {
      token = Biscuit.fromBase64(permit.token, verify);
      const builder = new AuthorizerBuilder();
      builder.addCode(
        "allow if " +
          fact(row.nonce, scope, row.commitment, "$until", "$cap") +
          ", $until > " +
          Date.now() +
          ", $cap >= " +
          cost +
          ";",
      );
      auth = builder.buildAuthenticated(token);
      if (
        auth.authorizeWithLimits({
          max_facts: 32,
          max_iterations: 8,
          max_time_micro: 50000,
        }) !== 0
      )
        deny();
    } catch {
      deny();
    } finally {
      auth?.free();
      token?.free();
    }
    const result = db
      .prepare(
        "UPDATE origin SET status='used' WHERE nonce=? AND status='issued' AND deadline>? AND allowance>=? AND commitment=?",
      )
      .run(row.nonce, Date.now(), cost, row.commitment);
    if (result.changes !== 1) deny();
    return {
      nonce: row.nonce,
      commitment: row.commitment,
      policy: row.policy,
      cost,
    };
  }
  function revoke(nonce) {
    return (
      db
        .prepare(
          "UPDATE origin SET status='revoked' WHERE nonce=? AND status='issued'",
        )
        .run(nonce).changes === 1
    );
  }
  function audit(entries) {
    let previous='0'.repeat(64)
    const byNonce=new Map()
    for(const row of db.prepare('SELECT * FROM origin ORDER BY rowid').iterate()){
      if(row.previous!==previous || row.commitment!==root(previous,leaf([row.nonce,row.scope,row.deadline,row.allowance])))return {valid:false,reason:'Capability origin chain mismatch'}
      byNonce.set(row.nonce,row)
      previous=row.commitment
    }
    const seen=new Set()
    for(const entry of entries){
      const c=entry.data?.capability
      if(entry.source!=='LOCAL_ROUTER'||!c)continue
      const row=byNonce.get(c.nonce)
      if(!row||seen.has(c.nonce)||row.action_id!==entry.data.id||row.status!=='used'||row.policy!==c.policy||row.commitment!==c.commitment||!Number.isSafeInteger(c.cost)||c.cost<0||c.cost>row.allowance)
        return {valid:false,reason:'Capability receipt mismatch',brokenAtSeq:entry.seq}
      seen.add(c.nonce)
    }
    return {valid:true,permitRoot:previous,permitCount:byNonce.size,boundReceipts:seen.size}
  }
  return {
    audit,
    issue,
    consume,
    revoke,
    close() {
      db.close();
      signing.free();
      verify.free();
    },
  };
}
