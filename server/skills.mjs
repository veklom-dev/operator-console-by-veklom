import {suite} from "./frozen.mjs"
import { prefixStatus } from "./seedling.mjs";
import { infer } from "./infer.mjs";
import { configured, inspectFabric } from "./dispatch.mjs";
import { randomUUID } from "node:crypto";
import { assertFactory, watchDispatch } from "./factoryGuard.mjs";
import { specialists, withLease, Locked } from "./triad.mjs";
import { limits, PermitDenied, policyHash } from "./permits.mjs";
import { protect } from "./auth.mjs";
import { opticalDecision } from "./optical.mjs";
const ollama = "http://127.0.0.1:11434/api/";
async function json(url, body, ms = 3000, signal) {
  const r = await fetch(url, {
    redirect: "error",
    signal: signal ?? AbortSignal.timeout(ms),
    ...(body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!r.ok) throw Error("Upstream HTTP " + r.status);
  return r.json();
}
export async function models() {
  const data = await json(ollama + "tags");
  return data.models
    .filter((m) => !m.name.includes("minilm") && !m.name.includes("embed"))
    .map((m) => m.name);
}
export async function ready(base) {
  const s = await json(base + "/api/state");
  const age = Date.now() - Date.parse(s.heartbeat?.updatedAtIso);
  if (
    s.killSwitchActive !== false ||
    s.heartbeat?.killSwitchActive !== false ||
    !(age >= 0 && age <= 600000)
  )
    throw Error("Factory stopped or stale");
}
export async function gate(base, record, input) {
  if (!record) throw Error("Missing promoted gate");
  const r = await json(base + "/api/try-model", { modelId: record.id, input });
  if (
    r.ok !== true ||
    r.result?.modelId !== record.id ||
    r.result?.cartridgeHash !== record.hash
  )
    throw Error("Gate identity mismatch");
  return r.result;
}
export function install(
  app,
  base,
  replay,
  record,
  healthy,
  used,
  stopped,
  authorize,
  vault,
  factoryRoot,
) {
  let busy = false;
  let active;
  const state = { calls: 0, denied: 0, stopped };
  const observers = new Set(),
    events = [];
  function publish(stage, model = null, tokens = null, overlapMs) {
    events.push({ stage, model, tokens, overlapMs, at: Date.now() });
    if (events.length > 24) events.shift();
    for (const client of observers)
      client.write("data: " + JSON.stringify(events) + "\n\n");
  }
  app.get("/api/switchboard", (_, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    });
    res.write("data: " + JSON.stringify(events) + "\n\n");
    observers.add(res);
    res.on("close", () => observers.delete(res));
  });
  app.get("/api/skills", async (_, res) => {
    const [available, fabricEpoch, loaded, triad] = await Promise.all([
      models().catch(() => null),
      inspectFabric(AbortSignal.timeout(1800)).catch(() => null),
      json(ollama + "ps")
        .then((o) => o.models.map((m) => m.name))
        .catch(() => null),
      json(
        "http://127.0.0.1:" +
          (process.env.NODE_ENV === "test"
            ? Number(process.env.VEKLOM_TEST_TRIAD_PORT || 7000)
            : 7000) +
          "/api/auth/status",
        undefined,
        1500,
      ).catch(() => null),
    ]);
    res.json({
      skills: ["policy", "code", "chat", "route", "optical"],
      specialists,
      triadSessionConfigured: Boolean(process.env.TRIAD_TOKEN),
      suite,prefixes: prefixStatus(),
      triadEnrolled: triad?.configured ?? null,
      models: available,
      loaded,
      fabricEpoch,
      carbonConfigured: configured(),
      ...state,
      busy,
    });
  });
  protect(app, healthy, record);
  app.post("/api/v1/skills/:name", async (req, res) => {
    const actionStart = performance.now();
    const { skill, text, task } = req.body;
    if (skill === "stop" || skill === "resume") {
      if (!healthy())
        return res.status(503).json({ message: "Ledger verification failed" });
      if (used(req.actionId))
        return res.status(409).json({ message: "Action already recorded" });
      if (skill === "resume" && busy)
        return res.status(423).json({ message: "Dispatch still draining" });
      if (skill === "stop") {
        state.stopped = true;
        active?.abort(new Locked("Local dispatch stopped"));
      }
      let capability;
      if (skill === "resume") {
        const request = {
          id: req.actionId,
          operation: "resume",
          resource: "local-dispatch",
          input: req.body.confirm,
          policy: policyHash({}),
        };
        try {
          capability = vault.consume(vault.issue(request), request, 0);
        } catch {
          return res.status(423).json({
            code: "LOCKED",
            message: "Resume capability denied",
            details: {},
            requestId: req.requestId,
          });
        }
      }
      const entry = record(
        skill === "stop" ? "DISPATCH_STOP" : "DISPATCH_RESUME",
        "LOCAL_ROUTER",
        { id: req.actionId, capability },
      );
      state.stopped = skill === "stop";
      return res.json({
        result: { stopped: state.stopped },
        receipt: {
          skill,
          ms: performance.now() - actionStart,
          at: entry.timestamp,
          hash: entry.hash,
        },
      });
    }
    if (state.stopped)
      return res.status(423).json({
        code: "LOCKED",
        message: "Local dispatch stopped",
        details: {},
        requestId: req.requestId,
      });
    const specialist = skill === "route" ? specialists[task] : undefined;
    const model = specialist?.model ?? req.body.model;
    if (
      !req.is("application/json") ||
      !["policy", "code", "chat", "route", "optical"].includes(skill) ||
      (skill !== "optical" &&
        (typeof text !== "string" ||
          !text.trim() ||
          Buffer.byteLength(text) > 8192))
    )
      return res
        .status(400)
        .json({ error: "Invalid skill or input (1–8192 bytes)" });
    if (busy)
      return res
        .set("Retry-After", "1")
        .status(429)
        .json({ error: "Worker busy" });
    let capability;
    const decisions = [];
    let branch;
    function bindBranch(kind) {
      if (branch) {
        record(kind, "LOCAL_ROUTER", branch);
        branch = undefined;
      }
    }
    busy = true;
    active = new AbortController();
    const unwatch = watchDispatch(factoryRoot, active);
    const disconnect = () => {
      if (!res.writableFinished)
        active?.abort(new Locked("Client disconnected"));
    };
    res.once("close", disconnect);
    const start = performance.now();
    try {
      if (!healthy()) throw Error("Ledger verification failed");
      if (used(req.actionId))
        return res.status(409).json({
          code: "REPLAY",
          message: "Request already recorded",
          requestId: req.requestId,
          details: {},
        });
      active.signal.throwIfAborted();
      record("SKILL_ATTEMPT", "LOCAL_ROUTER", { skill, id: req.actionId });
      events.length = 0;
      publish("Factory checks", model);
      const [a] = await Promise.all([replay(), ready(base)]);
      if (a.error || a.failed || a.changed)
        throw Error("Factory verification failed");
      active.signal.throwIfAborted();
      const policy = a.gates.POLICY_ROUTING_GATE,
        code = a.gates.AST_SCHEMA_VERIFIER;
      function permit(resource, input, cost = 0) {
        assertFactory(factoryRoot);
        active.signal.throwIfAborted();
        if (!healthy() || state.stopped) throw new Locked("Dispatch stopped");
        if (capability) {
          const id = randomUUID();
          branch = {
            id,
            parentId: req.actionId,
            model: resource,
            capability: authorize(
              { id, operation: skill, resource, input },
              a.gates,
              cost,
            ),
          };
          return;
        }
        capability = authorize(
          { id: req.actionId, operation: skill, resource, input },
          a.gates,
          cost,
        );
      }
      let result, telemetry;
      if (skill === "optical")
        result = await opticalDecision(
          (url, payload) => permit(url, payload),
          active.signal,
        );
      else if (skill === "code") {
        permit(code?.id, text);
        result = await gate(base, code, { codeText: text });
      } else {
        if (skill === "policy") permit(policy?.id, text);
        result = await gate(base, policy, {
          payloadText: text,
          hardwareTarget: "LOCAL_CPU",
          tier: "TIER_0_PUBLIC",
        });
        if (skill === "chat" || skill === "route") {
          if (result.verdict !== "ALLOW") throw Error("Policy denied");
          const run = await infer({
            session: req.get("X-Triad-Session") || undefined,
            mode: req.body.mode,
            model,
            text,
            signal: active.signal,
            policyAllowed: result.verdict === "ALLOW",
            installed: await models(),
            decisions,
            publish,
            permit,
            stop: () => state.stopped,
            preflight: async () => {
              await ready(base);
              assertFactory(factoryRoot);
              if (!healthy()) throw new Locked("Ledger unavailable");
              return !a.error && !a.failed && !a.changed;
            },
            verifyInput: async (input) => {
              publish("Policy check");
              if (
                (
                  await gate(base, policy, {
                    payloadText: input,
                    hardwareTarget: "LOCAL_CPU",
                    tier: "TIER_0_PUBLIC",
                  })
                ).verdict !== "ALLOW"
              )
                throw new Locked("Branch policy denied");
            },
            verifyOutput: async (output) => {
              if (
                (await gate(base, code, { codeText: output })).verdict !==
                "ACCEPT"
              )
                throw new Locked("Output check denied");
            },
          });
          result = {
            ...run.result,
            task,
            evidence: specialist?.evidence,
            policy: policy.id,
            code: code.id,
          };
          telemetry = run.telemetry;
        }
      }
      await ready(base);
      if (!healthy()) throw Error("Ledger verification failed");
      active.signal.throwIfAborted();
      assertFactory(factoryRoot);
      const ms = performance.now() - start;
      bindBranch("SKILL_BRANCH");
      const entry = record("SKILL_RESULT", "LOCAL_ROUTER", {
        skill,
        id: req.actionId,
        ms,
        task,
        verdict: result.verdict || "COMPLETED",
        model: telemetry?.model,
        policy: policy?.hash,
        code: code?.hash,
        trace: result.trace,
        routing: decisions,
        lifecycle: result.lifecycle,
        decisionFrameId: result.decisionFrameId,
        overlapMs: result.overlapMs,
        capability,
      });
      publish("Recorded", model);
      state.calls++;
      state.last = { skill, ms, at: entry.timestamp, hash: entry.hash };
      if (telemetry) state.inference = telemetry;
      if (skill === "optical") state.optical = result;
      res.json({ result, receipt: state.last });
    } catch (e) {
      if (e instanceof Locked && e.frame) {
        decisions.push(e.frame);
        publish("CO2 " + e.frame.action);
      }
      publish("Refused", model);
      state.denied++;
      const locked =
        e instanceof PermitDenied ||
        e instanceof Locked ||
        e.message === "Factory stopped or stale";
      const message =
        skill === "optical" && !locked
          ? "Optical authorization unavailable or denied"
          : e.message;
      try {
        if (healthy()) bindBranch("SKILL_REFUSED");
        if (healthy())
          record("SKILL_REFUSED", "LOCAL_ROUTER", {
            skill,
            id: req.actionId,
            message,
            routing: decisions,
            capability,
          });
      } catch {}
      res.status(locked ? 423 : 503).json({
        code: locked ? "LOCKED" : "DENIED",
        message,
        details: {},
        requestId: req.requestId,
      });
    } finally {
      unwatch();
      res.off("close", disconnect);
      busy = false;
      active = null;
    }
  });
  return state;
}
