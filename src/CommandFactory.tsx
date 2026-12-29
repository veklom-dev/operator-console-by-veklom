import { DRAFTING_THEMES } from "./factory/spatial-capsules/capsuleLayoutEngine";
import { Switchboard } from "./Switchboard";
import {
  layoutKey,
  readLayout,
  encodeLayout,
  maxBytes,
  maxCards,
  looks,
  inks,
  shift,
  type Layout,
} from "./lib/layout";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Box,
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Move,
  PenLine,
  RotateCcw,
  Send,
  Shield,
  Square,
  Download,
} from "lucide-react";
import * as Menu from "@radix-ui/react-context-menu";
import {
  API_BASE,
  fetchRealHealth,
  isLocalOperatorOrigin,
  type RealHealthSnapshot,
} from "./lib/realTelemetry";
import {
  VeklomEcosystemHeader,
  VeklomEcosystemSections,
  useVeklomLocale,
} from "./kit/VeklomEcosystemKit";
import "./stage.css";

const titles = [
  "Factory flow",
  "Host memory",
  "Verification",
  "Worker handoff",
  "Model inference",
  "Fabric switchboard",
  "Sentinel capacity",
  "Optical gate",
];
const initial = () =>
  titles.map((_, i) => ({
    id: i,
    kind: i,
    x: (i % 2) * 340 + 18,
    y: Math.floor(i / 2) * 208 + 24,
    b: false,
    min: false,
  }));
type Card = ReturnType<typeof initial>[number];
type Catalog = {
  prefixes?:Record<string,{minimum:number;hash:string}>;
  triadEnrolled?: boolean | null;
  fabricEpoch?: number | null;
  carbonConfigured?: boolean;
  loaded?: string[] | null;
  models: string[] | null;
  specialists: Record<string, { model: string; evidence: string }>;
  triadSessionConfigured: boolean;
};
type Point = [number, number];
type Line = Layout["lines"][number];
const fmt = (n?: number | null, d = 1) =>
  Number.isFinite(n) ? Number(n).toFixed(d) : "—";
function Plot({ samples }: { samples: number[] }) {
  const el = useRef<HTMLDivElement>(null),
    data = useRef(samples),
    draw = useRef(() => {});
  useEffect(() => {
    data.current = samples;
    draw.current();
  }, [samples]);
  useEffect(() => {
    let alive = true,
      remove = () => {};
    import("p5").then(({ default: P5 }) => {
      if (!alive || !el.current) return;
      const sketch = new P5((p) => {
        p.setup = () => {
          p.createCanvas(272, 44);
          p.noLoop();
        };
        p.draw = () => {
          p.clear();
          p.stroke("#324a4d");
          p.line(0, 42, 272, 42);
          p.noFill();
          const a = data.current;
          p.stroke("#7ee5ca");
          p.strokeWeight(2);
          p.beginShape();
          a.forEach((v, i) =>
            p.vertex((i * 268) / Math.max(1, a.length - 1) + 2, 42 - v * 0.4),
          );
          p.endShape();
          if (a.length)
            p.circle(a.length === 1 ? 2 : 270, 42 - a[a.length - 1] * 0.4, 4);
        };
      }, el.current);
      draw.current = () => sketch.redraw();
      remove = () => sketch.remove();
    });
    return () => {
      alive = false;
      remove();
    };
  }, []);
  return <div ref={el} aria-label="Memory history, 0 to 100 percent" />;
}
function Reading({ h, c }: { h: RealHealthSnapshot | null; c: Card }) {
  if (!h) return <p>Waiting for the operator API</p>;
  const f = h.terrarium.status,
    m = h.mirror,
    a = h.audit,
    b = h.fabric,
    t = h.router.inference;
  const row = (big: string, sub: string, extra?: string) => (
    <>
      <b>{big}</b>
      <p>{sub}</p>
      <small>{extra}</small>
    </>
  );
  switch (c.kind) {
    case 0:
      return !f ? (
        <p>Factory unavailable</p>
      ) : c.b ? (
        row(
          f.pending + " pending",
          f.queue + " queued",
          new Date(f.updated).toLocaleString(),
        )
      ) : (
        row(
          f.promoted + " promoted",
          f.pending + " pending review · " + f.quarantine + " quarantined",
          (f.stale
            ? "Stale heartbeat "
            : f.gcc
              ? "Compiler available · "
              : "Build issue · ") + new Date(f.updated).toLocaleTimeString(),
        )
      );
    case 1:
      return (
        <>
          <b>{fmt(h.host.usedMemPct)}%</b>
          {c.b ? (
            <p>
              {h.host.freeMemMb} MiB free · {h.host.cpuCount} logical cores
            </p>
          ) : (
            <Plot samples={m.memoryHistory || []} />
          )}
          <small>{h.host.cpuModel}</small>
        </>
      );
    case 2:
      return a.error ? (
        <p>{a.error}</p>
      ) : c.b ? (
        row(
          a.changed + " changed",
          a.failed + " invalid · " + a.frames + " arena frames",
          "Two traversal orders",
        )
      ) : (
        row(
          a.checked + " records",
          fmt(a.ms) + " ms · two passes",
          a.failed || a.changed || !h.nativeReplay
            ? a.failed + " failed · " + a.changed + " changed"
            : "Last native test · " +
                h.nativeReplay.matched +
                "/" +
                h.nativeReplay.checked +
                " matched · " +
                h.nativeReplay.blocked +
                " blocked",
        )
      );
    case 3:
      return m.error ? (
        <p>{m.error}</p>
      ) : c.b ? (
        row(
          fmt(a.handoffUs) + " µs",
          "Replay worker delivery",
          fmt(h.verifyUs) + " µs ledger read + verification",
        )
      ) : (
        row(
          fmt(m.transferUs) + " µs",
          "Ingest to consumer · frame " + m.seq,
          fmt(m.readUs) + " µs seqlock read",
        )
      );
    case 4:
      return c.b
        ? row(
            h.router.calls + " completed",
            h.router.denied + " denied",
            "Since operator API startup",
          )
        : t
          ? row(
              fmt(t.tokensPerSec) + " tok/s",
              t.model,
              t.tokens + " tokens · " + new Date(t.at).toLocaleTimeString(),
            )
          : row(
              "No sample",
              "Run a local inference skill",
              "Rate from Ollama generation counters",
            );
    case 5:
      return c.b
        ? row(
            b.leases == null ? "Unavailable" : b.leases + " active leases",
            b.records == null
              ? "No audit report"
              : b.records + " audit records",
            b.stopped == null
              ? "Stop state unknown"
              : b.stopped
                ? "E-stop engaged"
                : "E-stop clear",
          )
        : row(
            b.state,
            b.epoch == null ? "Port 8300 · no live report" : "Epoch " + b.epoch,
            b.mode || "Execution mode unavailable",
          );
    case 6:
      return c.b
        ? row(fmt(h.sentinel.capacity), "Bucket capacity", "Port 8200")
        : row(
            fmt(h.sentinel.remaining),
            "Compute tokens remaining",
            h.sentinel.error || "Sentinel · port 8200",
          );
    default: {
      const o = h.router.optical;
      return o
        ? c.b
          ? row(
              fmt(o.cryoReadout.t2StarUs, 3) + " µs",
              "T₂* · " + o.cryoReadout.modality,
              fmt(o.cryoReadout.isolationDb) + " dB isolation",
            )
          : row(
              fmt(o.counterfactualProbe.fringeVisibility, 4),
              "Fringe visibility · " + o.verdict,
              new Date(o.observedAt).toLocaleString(),
            )
        : row(
            "No receipt",
            c.b
              ? "Cryogenic readout unavailable"
              : "No authorized optical reading",
            "Counterfactual MCP",
          );
    }
  }
}
export default function App() {
  const [h, setH] = useState<RealHealthSnapshot | null>(null),
    [catalog, setCatalog] = useState<Catalog>(),
    [studio, setStudio] = useState(false);
  const [boot] = useState(() => {
    try {
      const raw = localStorage.getItem(layoutKey);
      return { data: raw ? readLayout(raw) : null, error: false };
    } catch {
      return { data: null, error: true };
    }
  });
  const [cards, setCards] = useState<Card[]>(boot.data?.cards ?? initial()),
    [lines, setLines] = useState<Line[]>(boot.data?.lines ?? []),
    [pen, setPen] = useState(false),
    [ink, setInk] = useState(inks.indexOf(boot.data?.ink ?? inks[2])),
    [theme, setTheme] = useState(looks.indexOf(boot.data?.theme ?? looks[0]));
  const [layoutMessage, setLayoutMessage] = useState(
    boot.error
      ? "Saved layout unreadable. Import a valid layout or reset."
      : "",
  );
  const importControl = useRef<HTMLInputElement>(null);
  const allowSave = useRef(!boot.error);
  function snapshot(): Layout {
    return { version: 1, theme: looks[theme], ink: inks[ink], cards, lines };
  }
  useEffect(() => {
    if (!allowSave.current) return;
    function persist() {
      try {
        localStorage.setItem(layoutKey, encodeLayout(snapshot()));
      } catch {
        setLayoutMessage(
          "Layout could not be saved. Check browser storage or reduce annotations.",
        );
      }
    }
    const handle = setTimeout(persist, 250);
    window.addEventListener("pagehide", persist);
    return () => {
      clearTimeout(handle);
      window.removeEventListener("pagehide", persist);
    };
  }, [theme, ink, cards, lines]);
  async function restore(file: File) {
    try {
      if (file.size > maxBytes) throw Error();
      const layout = readLayout(await file.text());
      allowSave.current = true;
      setCards(layout.cards);
      setLines(layout.lines);
      setTheme(looks.indexOf(layout.theme));
      setInk(inks.indexOf(layout.ink ?? inks[2]));
      setLayoutMessage("Layout restored");
    } catch {
      setLayoutMessage(
        "Invalid layout or over 1 MiB. Current layout retained.",
      );
    }
  }
  const [locale] = useVeklomLocale();
  const [edgeConsoleMsg, setEdgeConsoleMsg] = useState("Ready");
  const [session, setSession] = useState("");
  const [signing, setSigning] = useState(false);
  const [token, setToken] = useState(""),
    [prompt, setPrompt] = useState(""),
    [panel, showPanel] = useState(false),
    [mode, setMode] = useState("parallel"),
    [task, setTask] = useState("compliance"),
    [output, setOutput] = useState(""),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    start: Point;
    orig: Point;
    move: boolean;
    timer: number;
  } | null>(null);
  const drawing = useRef(false);
  const grab = useRef<{
    timer: number;
    active: boolean;
    x: number;
    y: number;
  } | null>(null);
  const resetDock = () => {
    const el = document.querySelector("footer");
    if (el) el.style.translate = "";
  };
  useEffect(() => {
    window.addEventListener("resize", resetDock);
    return () => window.removeEventListener("resize", resetDock);
  }, []);
  function releaseDock() {
    if (grab.current) clearTimeout(grab.current.timer);
    grab.current = null;
  }
  useEffect(() => {
    let active = true,
      timer: number;
    async function tick() {
      if (!import.meta.env.DEV && !isLocalOperatorOrigin()) {
        return;
      }
      const [next, cat] = await Promise.all([
        fetchRealHealth(),
        fetch(API_BASE + "/api/skills", { signal: AbortSignal.timeout(4500) })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      if (active) {
        setH(next);
        setCatalog(cat);
        timer = window.setTimeout(tick, 3000);
      }
    }
    tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  const route = catalog?.specialists?.[task],
    local = task.startsWith("model:"),
    locked = h?.router.stopped;
  async function run(action: string) {
    const safety = action === "stop" || action === "resume";
    if (!token) {
      setNote("Enter an operator token first.");
      return;
    }
    if (
      safety &&
      !window.confirm(
        action === "stop"
          ? "Stop local skill dispatch and cancel active generation?"
          : "Resume local dispatch? Factory and Triad checks still apply.",
      )
    )
      return;
    if (!safety) {
      setBusy(true);
      setOutput("Checking the factory and skill gates…");
    }
    setNote("");
    try {
      const skill = safety ? action : route ? "route" : local ? "chat" : task;
      const body = safety
        ? { confirm: action }
        : route
          ? { task, text: prompt, mode }
          : local
            ? { text: prompt, model: task.slice(6) }
            : task === "optical"
              ? {}
              : { text: prompt };
      const res = await fetch(API_BASE + "/api/v1/skills/" + skill, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(route && mode !== "solo" ? 255000 : 135000),
        headers: {
          Authorization: "Bearer " + token,
          ...(session && (skill === "route" || skill === "chat")
            ? { "X-Triad-Session": session }
            : {}),
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok && /Triad.*HTTP (401|403)/.test(data.message || ""))
        setSession("");
      if (!res.ok) throw Error(data.message || data.error || "Dispatch failed");
      if (safety)
        setNote(
          data.result.stopped
            ? "Local dispatch stopped"
            : "Local dispatch resumed",
        );
      else
        setOutput(
          (data.result.passes
            ? [
                data.result.status,
                ...data.result.passes.map(
                  (
                    pass: { model: string; output: string; finish: string },
                    i: number,
                  ) =>
                    (data.result.overlapMs !== undefined
                      ? "Branch " + (i + 1)
                      : i
                        ? "Review"
                        : "Draft") +
                    " · " +
                    pass.model +
                    (pass.finish === "length" ? " · truncated" : "") +
                    "\n" +
                    pass.output,
                ),
              ].join("\n\n")
            : data.result.output || JSON.stringify(data.result, null, 2)) +
            "\n\n" +
            fmt(data.receipt.ms) +
            " ms · " +
            data.receipt.hash,
        );
      setH(await fetchRealHealth());
    } catch (e) {
      (safety ? setNote : setOutput)(
        e instanceof Error ? e.message : "Request failed",
      );
    } finally {
      if (!safety) setBusy(false);
    }
  }
  function update(id: number, change: Partial<Card>) {
    setCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...change } : c)),
    );
  }
  function clone(c: Card) {
    if (cards.length >= maxCards) {
      setLayoutMessage("32 capsule limit reached");
      return;
    }
    setCards((prev) => [
      ...prev,
      {
        ...c,
        id: Array.from({ length: maxCards }, (_, i) => i).find(
          (i) => !prev.some((n) => n.id === i),
        )!,
        x: shift(c.x + 28),
        y: shift(c.y + 40),
        b: !c.b,
        min: false,
      },
    ]);
  }
  function pos(e: React.PointerEvent): Point {
    const r = board.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function end() {
    if (drag.current) clearTimeout(drag.current.timer);
    drag.current = null;
    drawing.current = false;
  }
  function save() {
    let raw: string;
    try {
      raw = encodeLayout(snapshot());
    } catch {
      setLayoutMessage("Reduce annotation size before exporting.");
      return;
    }
    const url = URL.createObjectURL(
      new Blob([raw], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "veklom-layout.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  const skin =
    Object.values(DRAFTING_THEMES).find((s) => s.label === looks[theme]) ||
    DRAFTING_THEMES["drafting-green"];
  const online = h && h.ledger.chainValid;
  const canRun =
    online &&
    h.operatorConfigured &&
    !locked &&
    h.terrarium.status?.stopped === false &&
    (!(route || local) ||
      ((session || catalog?.triadSessionConfigured) &&
        catalog?.carbonConfigured &&
        catalog.fabricEpoch != null));
  const verifyConsoleOnEdge = async () => {
    setEdgeConsoleMsg(locale === "fr-CA" ? "Vérification Edge..." : "Verifying on Edge...");
    try {
      const res = await fetch("https://vgpu.veklom.com/api/v1/fabric/offload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              id: "operator-console-dispatch",
              payloadText: `OPERATOR_CONSOLE::MODE=${mode}::TASK=${task}::CARDS=${cards.length}`,
              windowSize: 64,
            },
          ],
        }),
      });
      const data = await res.json();
      setEdgeConsoleMsg(`HTTP ${res.status} · ${String(data?.items?.[0]?.digest ?? data?.digest ?? "verified").slice(0, 22)}...`);
    } catch (err) {
      setEdgeConsoleMsg(`Edge error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0B1219", color: "#FFFFFF" }}>
      <VeklomEcosystemHeader
        activeProduct="console"
        productLabel="Operator Console"
        primaryCtaHref="#console-stage"
        primaryCtaLabel={locale === "fr-CA" ? "Console 3D ↓" : "3D Console ↓"}
      />

      <section
        style={{
          borderBottom: "1px solid #1E3345",
          background: "#0B1219",
          padding: "16px 24px",
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, color: "#22D3EE", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              {locale === "fr-CA"
                ? "VEKLOM INC. · LCSA #1846466-9 · CONSOLE OPÉRATEUR HYBRIDE V2/V3"
                : "VEKLOM INC. · CBCA #1846466-9 · HYBRID V2/V3 OPERATOR CONSOLE"}
            </div>
            <h1 style={{ marginTop: 4, fontSize: 20, fontWeight: 700, color: "#FFFFFF" }}>
              {locale === "fr-CA"
                ? "Console opérateur — Routage local des compétences, télémétrie et approbations humaines"
                : "Operator Console — Local Skill Routing, 3D Brain Telemetry & Human Authority"}
            </h1>
            <div style={{ marginTop: 6, fontSize: 12, color: "#94A3B8" }}>
              <a href="https://console-legacy.veklom.com" style={{ color: "#22D3EE", textDecoration: "underline" }}>
                {locale === "fr-CA" ? "Miroir de gouvernance VGS-004 (console-legacy.veklom.com) ↗" : "VGS-004 Governance Mirror (console-legacy.veklom.com) ↗"}
              </a>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              onClick={() => void verifyConsoleOnEdge()}
              style={{
                borderRadius: 8,
                border: "1px solid rgba(34, 211, 238, 0.45)",
                background: "rgba(34, 211, 238, 0.14)",
                padding: "8px 14px",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 12,
                fontWeight: 600,
                color: "#A5F3FC",
                cursor: "pointer",
              }}
            >
              {locale === "fr-CA" ? "Vérifier l’envoi sur Edge" : "Verify Dispatch on Edge"}
            </button>
            <span
              style={{
                borderRadius: 8,
                border: "1px solid #1E3345",
                background: "#0E1721",
                padding: "8px 12px",
                fontFamily: "IBM Plex Mono, monospace",
                fontSize: 12,
                color: "#CBD5E1",
              }}
            >
              {edgeConsoleMsg}
            </span>
          </div>
        </div>
      </section>

    <div
      id="console-stage"
      className={"factory skin" + theme}
      style={
        {
          "--base": skin.bgHex,
          "--line": skin.gridColor,
          "--dots": skin.dotColor,
          "--accent": skin.accentHex,
          "--panel": skin.panelHex,
          "--edge": skin.borderHex,
          "--glow": skin.glowColor,
        } as React.CSSProperties
      }
    >
      <header>
        <strong>
          <Box /> VEKLOM <em>Hybrid V2/V3</em>
        </strong>
        <div className="guard">
          <Shield />
          {!h
            ? "API offline"
            : online
              ? h.ledger.entryCount +
                (h.ledger.entryCount === 1 ? " receipt" : " receipts") +
                " · chain intact"
              : "Chain invalid"}
        </div>
        <span>
          {!h?.terrarium.status
            ? "Factory unavailable"
            : h.terrarium.status.stopped
              ? h.terrarium.status.stale
                ? "Heartbeat stale"
                : "Factory interlock held"
              : "Factory connected"}
        </span>
        <button
          className="stop"
          disabled={!h?.operatorConfigured}
          onClick={() => run(locked ? "resume" : "stop")}
        >
          <Square size={14} />
          {locked ? "Resume dispatch" : "Stop dispatch"}
        </button>
      </header>
      <div className="split">
        <aside hidden={!panel} id="control-panel">
          <button style={{ float: "right" }} onClick={() => showPanel(false)}>
            Close
          </button>
          <div className="eyebrow">01 / CONTROL PLANE</div>
          <h1>Skill router</h1>
          <p>Choose a task or address an installed model directly.</p>
          <label>
            Operator token
            <input
              type="password"
              autoComplete="off"
              placeholder="Local session only"
              value={token}
              onChange={(e) => {
                setSession("");
                setToken(e.target.value);
              }}
            />
          </label>
          {h && !h.operatorConfigured && (
            <p role="status">
              Observation only. The API has no operator token configured.
            </p>
          )}
          {catalog?.triadEnrolled === false ? (
            <p>
              <a
                href="http://127.0.0.1:7000/?face=spatial"
                target="_blank"
                rel="noreferrer"
              >
                Set up your local Triad operator ↗
              </a>
            </p>
          ) : catalog?.triadEnrolled === true &&
            !catalog.triadSessionConfigured ? (
            session ? (
              <button
                onClick={() => {
                  setSession("");
                  setNote("");
                }}
              >
                Disconnect Triad
              </button>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    fields = new FormData(form);
                  setSigning(true);
                  setNote("");
                  try {
                    const r = await fetch(API_BASE + "/api/triad/login", {
                      method: "POST",
                      redirect: "error",
                      headers: {
                        Authorization: "Bearer " + token,
                        "Content-Type": "application/json",
                      },
                      body: JSON.stringify(Object.fromEntries(fields)),
                    });
                    const data = await r.json();
                    if (!r.ok || !data.token)
                      throw Error(data.error || "Sign-in failed");
                    setSession(data.token);
                    setNote("Triad signed in for this page.");
                  } catch (err) {
                    setNote(
                      err instanceof Error
                        ? err.message
                        : "Sign-in unavailable",
                    );
                  } finally {
                    form.reset();
                    setSigning(false);
                  }
                }}
              >
                <label>
                  Triad operator ID
                  <input name="operatorId" required autoComplete="username" />
                </label>
                <label>
                  Triad passcode
                  <input
                    name="passcode"
                    required
                    type="password"
                    autoComplete="current-password"
                  />
                </label>
                <button disabled={signing || !token}>Sign in to Triad</button>
              </form>
            )
          ) : null}
          <div role="status">{note}</div>
          <label>
            Task
            <select
              value={task}
              onChange={(e) => {
                setMode("solo");
                setTask(e.target.value);
              }}
            >
              <option value="policy">Policy check</option>
              <option value="optical">
                Probe QPU coherence · CO₂ decision
              </option>
              <option value="code">Code pattern check</option>
              <optgroup label="Specialist routing">
                {Object.keys(catalog?.specialists || {}).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Direct local model">
                {catalog?.models?.map((k) => (
                  <option key={k} value={"model:" + k}>
                    {k}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {route && (
            <p>
              <strong>
                {mode === "parallel" ? "Jellyfish + Terrarium" : route.model}
              </strong>
              <br />
              {mode === "parallel"
                ? "Compliance and reliability run as separate requests with independent permits."
                : route.evidence}
            </p>
          )}
          {task === "optical" ? (
            <p>
              Read the configured optical instrument and request a binding CO₂
              Router decision. This probe does not execute a QPU workload.
            </p>
          ) : (
            <label>
              Input
              <textarea
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Enter text for the selected skill"
              />
            </label>
          )}
          <small>
            {route || local
              ? session || catalog?.triadSessionConfigured
                ? "Triad lease required at dispatch"
                : "Triad session unavailable"
              : task === "optical"
                ? "MCP instrument and CO₂ Router required"
                : "Uses promoted factory checks"}
          </small>
          <button
            className="primary"
            disabled={
              !canRun ||
              !token ||
              (task !== "optical" && !prompt.trim()) ||
              busy
            }
            onClick={() => run("skill")}
          >
            <Send size={16} />
            {busy ? "Running…" : "Run skill"}
          </button>
          <details open>
            <summary>Result & receipt</summary>
            <pre aria-live="polite">
              {output || "No request in this session."}
            </pre>
          </details>
          <details>
            <summary>Audit & sensors</summary>
            <pre>
              {h
                ? [
                    ...(h.nativeReplay
                      ? [
                          "INT16 sample · " +
                            new Date(h.nativeReplay.at).toLocaleString(),
                          h.nativeReplay.matched +
                            " matched both seeds / " +
                            h.nativeReplay.checked +
                            " selected",
                          h.nativeReplay.blocked +
                            " blocked by Windows Code Integrity",
                          h.nativeReplay.unverified + " unresolved",
                          "",
                        ]
                      : ["No native replay report"]),
                    "Ledger head",
                    h.ledger.headHash,
                    "Capability receipts · " +
                      (h.ledger.boundReceipts ?? "—") +
                      " bound / " +
                      (h.ledger.permitCount ?? "—") +
                      " issued",
                    "Origin commitment",
                    h.ledger.permitRoot || "Unavailable",
                    "L3 misses · " + fmt(h.sensors.l3MissRatePct) + " %",
                    "Perplexity delta · " +
                      fmt(h.sensors.perplexityDeltaPct) +
                      " %",
                    h.sensors.note,
                    ...(h.fabric.peers || []).map(
                      (x) => x.name + " · " + x.status,
                    ),
                  ].join("\n")
                : "No live sample"}
            </pre>
          </details>
          <a href="http://127.0.0.1:5173/" target="_blank" rel="noreferrer">
            Open Terrarium ↗
          </a>
        </aside>
        <main>
          <section className="stagehead">
            <div>
              <div className="eyebrow">02 / TELEMETRY</div>
              <h2>Command factory</h2>
            </div>
            <select
              aria-label="Stage preset"
              value={theme}
              onChange={(e) => setTheme(+e.target.value)}
            >
              {looks.map((l, i) => (
                <option value={i} key={l}>
                  {l}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                setStudio(!studio);
                setPen(false);
              }}
            >
              {studio ? "Finish layout" : "Edit layout"}
            </button>
          </section>
          <div className="stageScroll">
            <Switchboard
              ram={h?.host.usedMemPct}
              stopped={!!locked || !!h?.terrarium.status?.stopped}
              openControls={() => showPanel(true)}
              families={h?.audit?.error ? undefined : h?.audit?.families}
              base={API_BASE}
              catalog={
                catalog && {
                  ...catalog,
                  triadSessionConfigured:
                    !!session || catalog.triadSessionConfigured,
                }
              }
              mode={mode}
              task={task}
              busy={busy}
              choose={(t, m) => {
                setMode(m);
                setTask(t);
              }}
            />
            <Menu.Root>
              <Menu.Trigger asChild>
                <div
                  className={
                    "board " + (studio ? "studio " : "") + (pen ? "ink" : "")
                  }
                  ref={board}
                  style={
                    {
                      width: Math.max(696, ...cards.map((c) => c.x + 340)),
                      height: Math.max(870, ...cards.map((c) => c.y + 218)),
                      "--pencil":
                        'url("data:image/svg+xml,' +
                        encodeURIComponent(
                          '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><path fill="' +
                            inks[ink] +
                            '" stroke="black" d="M3 32L6 23L27 2L33 8L12 29Z"/></svg>',
                        ) +
                        '") 3 32, crosshair',
                    } as React.CSSProperties
                  }
                  onPointerDown={(e) => {
                    if (
                      !studio ||
                      e.button !== 0 ||
                      (e.target as HTMLElement).closest("button,input,select")
                    )
                      return;
                    const node = (e.target as HTMLElement).closest("article");
                    const card =
                      node &&
                      cards.find((c) => c.id === Number(node.dataset.id));
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const start = pos(e);
                    if (card) {
                      const timer = window.setTimeout(() => {
                        if (drag.current) {
                          drag.current.move = true;
                          drawing.current = false;
                        }
                      }, 300);
                      drag.current = {
                        id: card.id,
                        orig: [card.x, card.y],
                        start,
                        move: !pen,
                        timer,
                      };
                    }
                    if (pen) {
                      drawing.current = true;
                      setLines((old) => [
                        ...old,
                        { ink: inks[ink], points: [start] },
                      ]);
                    }
                  }}
                  onPointerMove={(e) => {
                    if (
                      !studio ||
                      !e.currentTarget.hasPointerCapture(e.pointerId)
                    )
                      return;
                    const p = pos(e),
                      d = drag.current;
                    if (d?.move)
                      update(d.id, {
                        x: shift(d.orig[0] + p[0] - d.start[0]),
                        y: shift(d.orig[1] + p[1] - d.start[1]),
                      });
                    else if (drawing.current) {
                      if (
                        d &&
                        Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) > 4
                      )
                        clearTimeout(d.timer);
                      setLines((old) =>
                        old.map((l, i) =>
                          i === old.length - 1
                            ? { ...l, points: [...l.points, p] }
                            : l,
                        ),
                      );
                    }
                  }}
                  onPointerUp={end}
                  onPointerCancel={end}
                >
                  <svg
                    className="wires"
                    width="100%"
                    height="100%"
                    aria-hidden="true"
                  >
                    {cards.flatMap((a, i) =>
                      cards.slice(i + 1).map((b) => {
                        const dx = Math.max(0, Math.abs(a.x - b.x) - 316),
                          dy = Math.max(0, Math.abs(a.y - b.y) - 182);
                        if (Math.hypot(dx, dy) > 195 || a.min || b.min)
                          return null;
                        const x = a.x + 158,
                          y = a.y + 91,
                          u = b.x + 158,
                          v = b.y + 91;
                        return (
                          <path
                            key={a.id + "-" + b.id}
                            d={
                              "M" +
                              x +
                              " " +
                              y +
                              " H" +
                              (x + u) / 2 +
                              " V" +
                              v +
                              " H" +
                              u
                            }
                          />
                        );
                      }),
                    )}
                  </svg>
                  {cards.map((c) => (
                    <article
                      key={c.id}
                      data-id={c.id}
                      aria-label={titles[c.kind] + " capsule " + (c.id + 1)}
                      tabIndex={studio ? 0 : undefined}
                      onKeyDown={(e) => {
                        if (!studio || e.target !== e.currentTarget) return;
                        const step = e.shiftKey ? 1 : 10;
                        const dx =
                          e.key === "ArrowLeft"
                            ? -step
                            : e.key === "ArrowRight"
                              ? step
                              : 0;
                        const dy =
                          e.key === "ArrowUp"
                            ? -step
                            : e.key === "ArrowDown"
                              ? step
                              : 0;
                        if (!dx && !dy) return;
                        e.preventDefault();
                        const x = shift(c.x + dx),
                          y = shift(c.y + dy);
                        update(c.id, { x, y });
                        setLayoutMessage(titles[c.kind] + " · " + x + ", " + y);
                        const target = e.currentTarget;
                        requestAnimationFrame(() =>
                          target.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          }),
                        );
                      }}
                      className={c.min ? "mini" : ""}
                      style={{ left: c.x, top: c.y }}
                    >
                      <div className="bar">
                        {studio ? (
                          <GripVertical size={16} />
                        ) : (
                          <Activity size={16} />
                        )}
                        <strong>{titles[c.kind]}</strong>
                        {studio && c.id >= 8 && (
                          <button
                            aria-label={"Remove clone " + c.id}
                            onClick={() =>
                              setCards((old) =>
                                old.filter((item) => item.id !== c.id),
                              )
                            }
                          >
                            ×
                          </button>
                        )}
                        <button
                          aria-label={"Flip " + titles[c.kind]}
                          onClick={() => update(c.id, { b: !c.b })}
                        >
                          {c.b ? "B" : "A"}
                        </button>
                        {studio && (
                          <button
                            aria-label={"Clone " + titles[c.kind]}
                            onClick={() => clone(c)}
                          >
                            <Copy size={14} />
                          </button>
                        )}
                        <button
                          aria-label={
                            (c.min ? "Expand " : "Minimize ") + titles[c.kind]
                          }
                          onClick={() => update(c.id, { min: !c.min })}
                        >
                          {c.min ? (
                            <ChevronDown size={15} />
                          ) : (
                            <ChevronUp size={15} />
                          )}
                        </button>
                      </div>
                      {!c.min && <Reading c={c} h={h} />}
                    </article>
                  ))}
                  <svg className="notes" width="100%" height="100%">
                    {lines.map((l, i) => (
                      <polyline
                        key={i}
                        points={l.points.join(" ")}
                        stroke={l.ink}
                        strokeWidth="2"
                        fill="none"
                        strokeDasharray="6 5"
                      />
                    ))}
                  </svg>
                </div>
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content className="context">
                  <Menu.Item onSelect={() => setStudio(true)}>
                    Edit layout
                  </Menu.Item>
                  <Menu.Item onSelect={save}>Export layout</Menu.Item>
                  {studio &&
                    cards.slice(0, 8).map((c) => (
                      <Menu.Item key={c.id} onSelect={() => clone(c)}>
                        Clone {titles[c.kind]}
                      </Menu.Item>
                    ))}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </div>
          <footer>
            <button
              aria-label="Move dock"
              title="Hold 300 ms to move · Double-click to reset"
              style={{ touchAction: "none", cursor: "grab" }}
              onDoubleClick={resetDock}
              onKeyDown={(e) => {
                if (e.key === "Escape") resetDock();
              }}
              onPointerDown={(e) => {
                releaseDock();
                e.currentTarget.setPointerCapture(e.pointerId);
                grab.current = {
                  x: e.clientX,
                  y: e.clientY,
                  active: false,
                  timer: window.setTimeout(() => {
                    if (grab.current) grab.current.active = true;
                  }, 300),
                };
              }}
              onPointerMove={(e) => {
                const g = grab.current;
                if (!g?.active) return;
                const el = e.currentTarget.parentElement!,
                  r = el.getBoundingClientRect();
                const [x, y] = el.style.translate.split(" ").map(parseFloat);
                const top = document
                  .querySelector("header")!
                  .getBoundingClientRect().bottom;
                const dx = Math.max(
                  -r.left,
                  Math.min(innerWidth - r.right, e.clientX - g.x),
                );
                const dy = Math.max(
                  top - r.top,
                  Math.min(innerHeight - r.bottom, e.clientY - g.y),
                );
                el.style.translate =
                  (x || 0) + dx + "px " + ((y || 0) + dy) + "px";
                g.x = e.clientX;
                g.y = e.clientY;
              }}
              onLostPointerCapture={releaseDock}
              onPointerCancel={releaseDock}
              onPointerUp={releaseDock}
            >
              ⠿
            </button>
            <button
              aria-expanded={panel}
              aria-controls="control-panel"
              onClick={() => showPanel(!panel)}
            >
              Control plane
            </button>
            <button
              onClick={() =>
                document
                  .querySelector(".board")
                  ?.scrollIntoView({ block: "start" })
              }
            >
              Capsules
            </button>
            <button
              onClick={() =>
                document.querySelector(".stageScroll")?.scrollTo(0, 0)
              }
            >
              Models
            </button>
            {studio ? (
              <>
                <button onClick={() => setPen(!pen)}>
                  {pen ? <PenLine size={15} /> : <Move size={15} />}
                  {pen ? "Draw" : "Move"}
                </button>
                <button
                  onClick={() => setInk((ink + 1) % inks.length)}
                  style={{ color: inks[ink] }}
                >
                  Ink ●
                </button>
                <button onClick={() => setLines(lines.slice(0, -1))}>
                  Undo ink
                </button>
                <button
                  onClick={() => {
                    allowSave.current = true;
                    setLayoutMessage("Layout reset");
                    setCards(initial());
                    setLines([]);
                  }}
                >
                  <RotateCcw size={14} />
                  Reset
                </button>
                <input
                  type="file"
                  hidden
                  ref={importControl}
                  accept="application/json,.json"
                  aria-label="Layout file"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void restore(file);
                  }}
                />
                <button onClick={() => importControl.current?.click()}>
                  Import
                </button>
                <button onClick={save}>
                  <Download size={14} />
                  Export
                </button>
              </>
            ) : (
              <>
                <Activity size={14} />
                {h
                  ? "Sampled " + new Date(h.timestamp).toLocaleTimeString()
                  : "Waiting for local API"}{" "}
                · {cards.length} capsules
              </>
            )}
            <span role="status">
              {layoutMessage ||
                (studio
                  ? "Focus a capsule and use arrows to move. Shift moves 1 px."
                  : "")}
            </span>
          </footer>
        </main>
      </div>
    </div>

    <VeklomEcosystemSections
      activeProduct="console"
      productLabel="Operator Console"
      repo="operator-console-by-veklom"
      packageName="operator-console-by-veklom · console.veklom.com"
      cliCommand="git clone https://github.com/veklom-dev/operator-console-by-veklom.git"
      quickstartCmd="npm install && npm run build"
    />
    </div>
  );
}
