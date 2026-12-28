import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { createVault, PermitDenied, policyHash } from "./permits.mjs";
function request() {
  return {
    id: randomUUID(),
    operation: "route",
    resource: "local-model",
    input: "review",
    policy: policyHash({}),
  };
}
test("origin committed before authorization, WAL and single use across restarts", () => {
  const filename = join(
    mkdtempSync(join(tmpdir(), "veklom-permit-")),
    "permits.sqlite3",
  );
  const a = createVault(filename),
    r = request(),
    p = a.issue(r);
  const reader = new DatabaseSync(filename, { readOnly: true });
  const status = () =>
    reader.prepare("SELECT * FROM origin WHERE nonce=?").get(p.nonce);
  assert.equal(reader.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
  assert.equal(status().status, "issued");
  const receipt = a.consume(p, r, 256);
  assert.equal(receipt.commitment, status().commitment);
  assert.equal(status().status, "used");
  assert.throws(() => a.consume(p, r, 256), PermitDenied);
  const pending = request(),
    q = a.issue(pending);
  assert.equal(
    reader.prepare("SELECT previous FROM origin WHERE nonce=?").get(q.nonce)
      .previous,
    receipt.commitment,
  );
  a.close();
  const b = createVault(filename);
  assert.throws(() => b.consume(p, r, 256), PermitDenied);
  assert.throws(() => b.issue(r), PermitDenied);
  assert.throws(() => b.consume(q, pending, 256), PermitDenied);
  reader.close();
  b.close();
});
test("Datalog enforces cap, input, operation, policy, resource and revocation", () => {
  const v = createVault(":memory:"),
    r = request(),
    p = v.issue(r);
  for (const patch of [
    { resource: "other" },
    { policy: "other" },
    { operation: "chat" },
    { input: "different" },
    { id: randomUUID() },
  ]) {
    assert.throws(() => v.consume(p, { ...r, ...patch }, 1), PermitDenied);
  }
  for (const cost of [-1, 1.1, 257, Number.NaN])
    assert.throws(() => v.consume(p, r, cost), PermitDenied);
  assert.equal(v.consume(p, r, 256).cost, 256);
  const second = request(),
    q = v.issue(second);
  assert.ok(v.revoke(q.nonce));
  assert.throws(() => v.consume(q, second, 1), PermitDenied);
  v.close();
});
test("expired signed capability denied against the real clock", async () => {
  const v = createVault(":memory:"),
    r = request(),
    p = v.issue(r);
  await new Promise((resolve) => setTimeout(resolve, 5050));
  assert.throws(() => v.consume(p, r, 1), PermitDenied);
  v.close();
});
test('capability ledger binds the receipt to the correct action and prevents double counting',()=>{
 const v=createVault(':memory:'), r=request()
 const capability=v.consume(v.issue(r),r,256)
 const receipt={seq:1,source:'LOCAL_ROUTER',data:{id:r.id,capability}}
 assert.equal(v.audit([receipt]).boundReceipts,1)
 assert.equal(v.audit([receipt,receipt]).valid,false)
 assert.equal(v.audit([{...receipt,data:{id:randomUUID(),capability}}]).valid,false)
 v.close()
})
