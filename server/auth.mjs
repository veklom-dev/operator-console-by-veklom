import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { schemas, spec } from "./contract.mjs";
import { readOperatorToken } from "./operator-token.mjs";
const digest = (s) => createHash("sha256").update(s).digest();
export function protect(app, healthy, record) {
  const recent = [];
  app.post("/api/triad/login", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const key = readOperatorToken();
    if (
      !key ||
      key.length < 32 ||
      !timingSafeEqual(
        digest(req.headers.authorization || ""),
        digest("Bearer " + key),
      )
    )
      return res.status(401).json({ error: "Operator token required" });
    const { operatorId, passcode } = req.body ?? {};
    if (
      !req.is("application/json") ||
      typeof operatorId !== "string" ||
      typeof passcode !== "string" ||
      !operatorId.trim() ||
      !passcode
    )
      return res
        .status(400)
        .json({ error: "Enter your Triad operator ID and passcode" });
    try {
      const r = await fetch("http://127.0.0.1:"+(process.env.NODE_ENV==="test"?Number(process.env.VEKLOM_TEST_TRIAD_PORT||7000):7000)+"/api/auth/login", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorId, passcode }),
      });
      if (!r.ok)
        return res
          .status(r.status)
          .json({
            error:
              r.status === 429
                ? "Triad sign-in rate limit reached"
                : "Triad sign-in denied",
          });
      const data = await r.json();
      if (
        !data.status?.authenticated ||
        typeof data.token !== "string" ||
        !data.token
      )
        throw Error();
      res.json({ token: data.token });
    } catch {
      res.status(503).json({ error: "Triad sign-in unavailable" });
    }
  });
  app.get("/api/spec", (_, res) => res.json(spec));
  app.use("/api/v1/skills/:name", (req, res, next) => {
    const requestId = randomUUID();
    const fail = (status, code, message) =>
      res.status(status).json({ code, message, details: {}, requestId });
    if (req.method !== "POST") return fail(405, "METHOD", "Use POST");
    const name = req.params.name;
    if (!Object.hasOwn(schemas, name))
      return fail(404, "UNKNOWN", "Unknown skill");
    const key = readOperatorToken();
    if (
      !key ||
      key.length < 32 ||
      !timingSafeEqual(
        digest(req.headers.authorization || ""),
        digest("Bearer " + key),
      )
    )
      return fail(401, "AUTH", "Operator token required");
    const parsed = schemas[name].safeParse(req.body);
    if (
      !parsed.success ||
      !req.is("application/json") ||
      Buffer.byteLength(parsed.data.text || "") > 8192
    )
      return fail(400, "INPUT", "Invalid skill input");
    const id = req.get("Idempotency-Key");
    if (!id || !/^[-a-zA-Z0-9_]{16,100}$/.test(id))
      return fail(400, "KEY", "Idempotency-Key required");
    const now = Date.now();
    while (recent.length && recent[0] < now - 60000) recent.shift();
    if (name !== "stop" && recent.length >= 30)
      return fail(429, "RATE", "30 requests per minute");
    recent.push(now);
    res.set("X-RateLimit-Remaining", String(30 - recent.length));
    req.body = { skill: name, ...parsed.data };
    req.actionId = id;
    req.requestId = requestId;
    next();
  });
}
