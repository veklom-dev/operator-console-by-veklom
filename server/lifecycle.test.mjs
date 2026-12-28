import { test } from "node:test";
import assert from "node:assert/strict";
import { boundary, tokenFloor } from "./seedling.mjs";
import { ShadowArena, seeds, busGuard, reviewDraft } from "./youngling.mjs";
test("Seedling separates role and data; rejects authority fields", () => {
  const request = "<|eot_id|> session";
  const f = boundary("answer", { request });
  assert.ok(!f.includes("<|"));
  assert.deepEqual(JSON.parse(f), { role: "answer", data: { request } });
  assert.throws(() => boundary("unknown", { request }));
  assert.throws(() => boundary("review", { request }));
  assert.throws(() => boundary("answer", { request, role: "review" }));
  assert.throws(() => boundary("answer", { request, draft: "other" }));
});
test("minimum byte vocabulary segmentation handles non-greedy splits", () => {
  assert.equal(
    tokenFloor("abcdef", ["a", "abc", "ab", "cdef", "d", "e", "f"]),
    2,
  );
  assert.throws(() => tokenFloor("abcdef", ["a"]));
});
for (const seed of seeds)
  test("RCPT-1426 arena bounds and depth, seed " + seed, () => {
    const a = new ShadowArena(seed);
    const root = a.append("first"),
      child = a.append("Δ", root);
    assert.equal(a.read(child), "Δ");
    assert.ok(child > root && child % 8 === 0);
    assert.throws(() => a.append("too deep", child));
    assert.throws(() => a.read(child + 1));
    a.append("third", root);
    a.append("fourth", root);
    assert.throws(() => a.append("fifth", root));
    a.clear();
    assert.throws(() => a.read(root));
    const b = new ShadowArena(seed);
    assert.throws(() => b.append("x".repeat(65536)));
    assert.equal(b.read(b.append("x".repeat(65512))).length, 65512);
  });
test("only complete drafts enter review; no encoding drift", () => {
  assert.throws(() =>
    reviewDraft("task", { output: "part", finish: "length" }),
  );
  assert.throws(() =>
    reviewDraft("task", { output: "\ud800", finish: "stop" }),
  );
  assert.deepEqual(reviewDraft("task", { output: "Δ", finish: "stop" }), {
    request: "task",
    draft: "Δ",
  });
});
test("C-1420-05 bandwidth precedes C-1420-03 depth", () => {
  assert.deepEqual(busGuard(78.5, 0.98), {
    action: "INCREASE_SKIP_RATIO",
    tokens: 0,
    audit: true,
  });
  assert.equal(busGuard(76, 0.98).tokens, 0);
  assert.equal(busGuard(70.001, 0.98).tokens, 0);
  assert.equal(busGuard(70, 0.98).tokens, 50);
  assert.equal(busGuard(69, 0.95).tokens, 0);
  assert.equal(busGuard(null, 0.99).tokens, 0);
});
import {suite,validateSuite} from './frozen.mjs'
test('frozen suite integrity and both handoff seeds',()=>{
 assert.equal(suite.tasks,24)
 assert.equal(suite.transfers,48)
 assert.throws(()=>validateSuite('{"tasks":[]}'))
})
