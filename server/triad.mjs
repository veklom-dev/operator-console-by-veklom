import { randomUUID } from "node:crypto";

export const specialists = Object.freeze({
  compliance: {
    model: "veklom-sec:latest",
    evidence: "ActiveCore ISM_ZERO_TRUST 9/10",
  },
  redaction: {
    model: "veklom-sec:latest",
    evidence: "ActiveCore SECRET_REDACTION 10/10",
  },
  python: {
    model: "llama3.2:latest",
    evidence: "ActiveCore humanEvalPython 8/10 vs 7/10",
  },
  reliability: {
    model: "veklom-advs:latest",
    evidence: "Installed failure-mode profile only. No comparative score.",
  },
});

export class Locked extends Error {}
export async function withLease(
  run,
  signal,
  port = process.env.NODE_ENV === "test"
    ? Number(process.env.VEKLOM_TEST_TRIAD_PORT || 7000)
    : 7000,
  token = process.env.TRIAD_TOKEN,
) {
  if (!token) throw new Locked("Triad operator session required");
  signal.throwIfAborted();
  const clientId = randomUUID(),
    ttlMs = 12000;
  const controller = new AbortController();
  const stop = () => controller.abort(new Locked("Triad lease lost"));
  const call = async (op, body) => {
    try {
      const r = await fetch("http://127.0.0.1:" + port + "/api/locks/" + op, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        redirect: "error",
        signal: AbortSignal.timeout(2000),
        body: JSON.stringify({ ...body, clientId }),
      });
      if (!r.ok) throw new Locked("Triad " + op + " HTTP " + r.status);
      return await r.json();
    } catch (e) {
      if (e instanceof Locked) throw e;
      throw new Locked("Triad " + op + " unavailable (" + e.name + ")");
    }
  };
  let validUntil = performance.now() + ttlMs;
  const acquired = await call("acquire", {
    resourceId: "veklom-local-inference",
    strategy: "SHARDED_TRIAD",
    ttlMs,
  });
  const key = acquired.key;
  if (!acquired.acquired || !key || acquired.clientId !== clientId)
    throw new Locked("Inference resource locked");
  let renewing = null;
  function renew() {
    if (renewing) return renewing;
    const start = performance.now();
    renewing = call("renew", { key, ttlMs })
      .then((r) => {
        if (
          !r.renewed ||
          r.key !== key ||
          performance.now() >= validUntil ||
          r.ttlMs !== ttlMs
        )
          stop();
        else validUntil = start + ttlMs;
      })
      .catch(stop)
      .finally(() => {
        renewing = null;
      });
    return renewing;
  }
  const timer = setInterval(renew, 4000);
  const guard = AbortSignal.any([signal, controller.signal]);
  try {
    guard.throwIfAborted();
    const data = await run(guard);
    await renew();
    guard.throwIfAborted();
    return data;
  } finally {
    clearInterval(timer);
    if (renewing) await renewing;
    const release = await call("release", { key });
    if (!release.released || release.key !== key)
      throw new Locked("Triad release not confirmed");
  }
}
