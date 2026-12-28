import { prefixFor, boundary, digest, roles } from "./seedling.mjs";
import { reviewDraft } from "./youngling.mjs";
import { computeBrainAllocation } from "./allocation.mjs";
import { freemem, totalmem } from "node:os";
import { streamSpecialist, overlapMs } from "./concurrent.mjs";
import { authorizeCompute, inspectFabric } from "./dispatch.mjs";
import { specialists, Locked, withLease } from "./triad.mjs";
import { limits } from "./permits.mjs";

export async function infer({
  session,
  mode = "solo",
  policyAllowed,
  text,
  model,
  installed,
  verifyInput,
  verifyOutput,
  preflight,
  permit,
  publish,
  decisions,
  signal,
  stop,
}) {
  const parallel = mode === "parallel",
    paired = mode !== "solo",
    discover = mode === "discover";
  const sec = specialists.compliance.model,
    advs = specialists.reliability.model;
  if (paired && ![sec, advs].includes(model))
    throw new Locked("Select a Veklom specialist");
  const other = model === sec ? advs : sec;
  if (!installed.includes(model) || (paired && !installed.includes(other)))
    throw new Locked("Model unavailable");
  const ramUsedPct = 100 * (1 - freemem() / totalmem());
  const allocation = computeBrainAllocation(
    mode,
    model === advs ? "veklom-advs" : "veklom-sec",
    ramUsedPct,
    stop(),
  );
  if (allocation.lockMonitorAction === "ESTOP_423")
    throw new Locked("Dispatch stopped");
  const budget = (m) => {
    const pct = m === advs ? allocation.advsPct : allocation.secPct;
    return Math.floor(
      (limits.outputTokens * pct) /
        Math.max(allocation.secPct, allocation.advsPct),
    );
  };
  const deadline = AbortSignal.any([
    signal,
    AbortSignal.timeout(paired ? 240000 : 120000),
  ]);
  async function group(targets, tasks, data) {
    const inputs = tasks.map((role) => boundary(role, data));
    publish("Seedling · checking intake");
    for (const input of inputs) {
      if (Buffer.byteLength(input) > limits.inputBytes)
        throw new Locked("Handoff exceeds input limit");
      if (input !== text) await verifyInput(input);
    }
    publish("Requesting Triad lock");
    return withLease(
      async (locked) => {
        const factoryValid = await preflight();
        locked.throwIfAborted();
        const decision = await authorizeCompute({
          signal: locked,
          models: targets,
          policyAllowed,
          factoryValid,
          modelsInstalled: targets.every((m) => installed.includes(m)),
          withinBudget: inputs.every(
            (p) => Buffer.byteLength(p) <= limits.inputBytes,
          ),
          stopped: stop(),
          report: publish,
        });
        decisions.push({
          ...decision,
          lane: "lane-3-text-mcp",
          allocation,
          ramUsedPct,
          tokenLimits: targets.map(budget),
        });
        locked.throwIfAborted();
        const pins = [];
        for (const m of targets) {
          const pin = await prefixFor(m, locked);
          pins.push(pin);
          if (pin) publish("Seedling · prefix ≥ " + pin.minimum + " tokens", m);
        }
        const messages = targets.map((m, i) => [
          ...(pins[i] ? [{ role: "system", content: pins[i].system }] : []),
          { role: "user", content: roles[tasks[i]] + "\n" + inputs[i] },
        ]);
        decisions.at(-1).prefixes = pins.map(
          (p) => p && { id: p.id, minimum: p.minimum, hash: p.hash },
        );
        targets.forEach((m, i) =>
          permit(m, digest(JSON.stringify(messages[i])), budget(m)),
        );
        const abort = new AbortController(),
          shared = AbortSignal.any([locked, abort.signal]);
        const jobs = targets.map((m, i) => {
          publish("Submitted", m);
          return streamSpecialist(
            m,
            messages[i],
            shared,
            {
              ...limits,
              contextTokens: pins[i] ? 8192 : limits.contextTokens,
              outputTokens: budget(m),
            },
            publish,
          ).catch((e) => {
            abort.abort(e);
            throw e;
          });
        });
        const outputs = await Promise.allSettled(jobs);
        shared.throwIfAborted();
        const passes = outputs.map((o) => o.value);
        for (const pass of passes) {
          await verifyOutput(pass.output);
          publish("Youngling · output checked", pass.model, pass.tokens);
        }
        if ((await inspectFabric(locked)) !== decision.epoch)
          throw new Locked("Switchboard epoch changed");
        return passes;
      },
      deadline,
      undefined,
      session,
    );
  }
  let passes;
  if (parallel) {
    const targets = [model, other];
    passes = await group(
      targets,
      targets.map((m) => (m === sec ? "compliance" : "reliability")),
      { request: text },
    );
  } else {
    passes = await group([model], [discover ? "discover" : "answer"], {
      request: text,
    });
    if (paired) {
      const handoff = reviewDraft(text, passes[0]);
      publish("Youngling · two-seed handoff checked", model, passes[0].tokens);
      passes.push(...(await group([other], ["review"], handoff)));
    }
  }
  const overlap = parallel ? overlapMs(passes) : undefined;
  if (parallel) publish("Joined", null, null, overlap);
  const final = parallel ? passes[0] : passes.at(-1);
  return {
    telemetry: {
      model: final.model,
      tokens: final.tokens,
      tokensPerSec: final.tokensPerSec,
      at: new Date().toISOString(),
    },
    result: {
      model: final.model,
      output: parallel ? undefined : final.output,
      routing: decisions,
      lifecycle: { stage: "Youngling", promoted: false },
      ...(paired
        ? {
            lead: model,
            passes: passes.map(({ first, last, ...rest }) => rest),
            overlapMs: overlap,
            status: parallel
              ? "Concurrent submissions · observed stream overlap " +
                overlap.toFixed(1) +
                " ms"
              : discover
                ? "Unverified skill proposal"
                : "Peer review",
          }
        : {}),
    },
  };
}
