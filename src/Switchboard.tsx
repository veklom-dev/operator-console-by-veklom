import {
  computeBrainAllocation,
  SWITCHBOARD_LANES,
  type SwitchboardMode,
} from "./factory/dual-brain/dualBrainSwitchboard";
import { Plant } from "./Plant";
import { useEffect, useState } from "react";
import { JellyfishBrainViewport as Brain } from "./components/JellyfishBrainViewport";
type Step = {
  overlapMs?: number;
  stage: string;
  at: number;
  tokens: number | null;
  model: string | null;
};
const ids = ["veklom-sec:latest", "veklom-advs:latest"];
export function Switchboard({
  ram,
  stopped,
  openControls,
  families,
  base,
  catalog,
  mode,
  task,
  busy,
  choose,
}: {
  ram?: number;
  stopped: boolean;
  openControls: () => void;
  families?: Record<string, number>;
  base: string;
  catalog?: {
    fabricEpoch?: number | null;
    carbonConfigured?: boolean;
    loaded?: string[] | null;
    models: string[] | null;
    triadSessionConfigured: boolean;
    suite?:{hash:string;tasks:number;transfers:number};
    prefixes?: Record<string, { minimum: number; hash: string }>;
    triadEnrolled?: boolean | null;
  };
  mode: string;
  task: string;
  busy: boolean;
  choose: (task: string, mode: string) => void;
}) {
  const [steps, set] = useState<Step[]>([]),
    [online, connect] = useState(false);
  useEffect(() => {
    const isLocal =
      import.meta.env.DEV ||
      (typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));
    if (!isLocal) {
      connect(false);
      return;
    }
    const source = new EventSource(base + "/api/switchboard");
    source.onmessage = (e) => {
      set(JSON.parse(e.data));
      connect(true);
    };
    source.onerror = () => connect(false);
    return () => source.close();
  }, [base]);
  const lead =
    task === "reliability"
      ? 1
      : ["compliance", "redaction"].includes(task)
        ? 0
        : -1;
  const allocation =
    ram != null && lead >= 0
      ? computeBrainAllocation(
          mode as SwitchboardMode,
          lead ? "veklom-advs" : "veklom-sec",
          ram,
          stopped,
        )
      : null;
  const last = steps.at(-1);
  function model(i: number) {
    const id = ids[i],
      latest = steps.filter((s) => s.model === id).at(-1);
    const running =
      online &&
      !!last &&
      !["Refused", "Recorded"].includes(last.stage) &&
      !!latest &&
      ["Generating", "Reviewing"].includes(latest.stage);
    const measured = steps.find((s) => s.model === id && s.tokens !== null);
    return (
      <div className={"brain b" + i} data-active={running}>
        <small>{i ? "02   /   TERRARIUM" : "01   /   JELLYFISH"}</small>
        <h2>{id.split(":")[0]}</h2>
        <span>
          {running
            ? latest?.stage
            : catalog?.loaded?.includes(id)
              ? "Resident"
              : !catalog?.models
                ? "Inventory unavailable"
                : catalog.models.includes(id)
                  ? "Installed"
                  : "Missing"}
          {measured ? " · " + measured.tokens + " tokens" : ""}
        </span>
        {i ? (
          <Plant families={families} active={!!running} />
        ) : (
          <Brain
            liveActive={
              !!running &&
              !matchMedia("(prefers-reduced-motion: reduce)").matches
            }
            mode="hybrid-v2-v3"
            selectedCluster="latent-core"
            activeStageLabel={last?.stage || ""}
            clusterEnergies={{
              "latent-core": running ? 1 : 0,
              "layerskip-gate": 0,
              "kv-prm": 0,
              "ring-bridge": 0,
              "merkle-vault": 0,
              "stigmergic-stem": 0,
            }}
            faultFlashCluster={null}
            lastFaultStatus={null}
            pulseNonce={0}
            ringHead={0}
            generation={0}
            grownNodes={[]}
            autoGrowEnabled={false}
            recoverable
            onSelectCluster={() => {}}
            onToggleAutoGrow={() => {}}
          />
        )}
        {allocation && (
          <div className="weights">
            Target share · {i ? allocation.advsPct : allocation.secPct}%
          </div>
        )}
        <p>
          {i
            ? "Checks failure modes and edge cases"
            : "Checks policy and sensitive data"}
        </p>
        <button
          disabled={busy}
          aria-pressed={lead === i}
          onClick={() => choose(i ? "reliability" : "compliance", mode)}
        >
          {mode === "parallel"
            ? lead === i
              ? "Primary"
              : "Make primary"
            : lead === i
              ? "Lead selected"
              : lead >= 0 && mode !== "solo"
                ? "Reviewer · make lead"
                : "Select lead"}
        </button>
      </div>
    );
  }
  return (
    <section className="switchboard" aria-label="Model switchboard">
      <div className="duet">
        {model(0)}
        <div className="junction">
          <small>SWITCHBOARD</small>
          <strong>
            {lead < 0
              ? "Direct task"
              : mode === "parallel"
                ? "SEC + ADVS"
                : mode === "solo"
                  ? lead
                    ? "ADVS only"
                    : "SEC only"
                  : lead
                    ? "SEC ← ADVS"
                    : "SEC → ADVS"}
          </strong>
          {["Parallel", "Solo", "Review", "Discover"].map((m, i) => (
            <button
              key={m}
              aria-pressed={lead >= 0 && mode === m.toLowerCase()}
              disabled={busy}
              onClick={() =>
                choose(
                  lead < 0 ? (i === 3 ? "reliability" : "compliance") : task,
                  m.toLowerCase(),
                )
              }
            >
              {m}
            </button>
          ))}
          <span>
            {!catalog ? (
              "Checking Triad"
            ) : catalog.triadSessionConfigured ? (
              "Triad configured"
            ) : catalog.triadEnrolled === false ? (
              <a
                href="http://127.0.0.1:7000/?face=spatial"
                target="_blank"
                rel="noreferrer"
              >
                Set up Triad ↗
              </a>
            ) : catalog.triadEnrolled ? (
              <button onClick={openControls}>Sign in to Triad</button>
            ) : (
              "Triad offline"
            )}
          </span>
          <span>
            {catalog?.fabricEpoch != null
              ? "vGPU epoch " + catalog.fabricEpoch
              : "vGPU unavailable"}
          </span>
          <span>
            {catalog?.carbonConfigured
              ? "CO₂ configured"
              : "CO₂ setup required"}
          </span>
        </div>
        {model(1)}
      </div>
      <div className="rail">
        {SWITCHBOARD_LANES.map((lane, i) => (
          <button
            key={lane.id}
            disabled={i !== 2 || busy}
            onClick={openControls}
            title={lane.label}
          >
            {lane.shortLabel}{" "}
            <small>{["Offline", "Gated", "Open controls"][i]}</small>
          </button>
        ))}
        <span>
          {ram != null ? ram.toFixed(1) + "% RAM" : "RAM unavailable"} ·{" "}
          {allocation?.lockMonitorAction.replaceAll("_", " ") ||
            "No allocation"}
        </span>
      </div>
      <section className="lifecycle" aria-label="Capability lifecycle">
        <div>
          <strong>01 · Seedling</strong>
          {ids.map((id) => (
            <span key={id} title={catalog?.prefixes?.[id]?.hash}>
              {id.split(":")[0]}{" "}
              {catalog?.prefixes?.[id]
                ? "≥ " + catalog.prefixes[id].minimum + " prefix tokens"
                : "· prefix unverified"}
            </span>
          ))}
        </div>
        <div>
          <strong>02 · Youngling</strong>
          <span>
            {!online
              ? "Stream unavailable"
              : last?.stage === "Refused"
                ? "Request refused"
                : steps
                    .filter((s) => s.stage.startsWith("Youngling"))
                    .at(-1)
                    ?.stage.split(" · ")[1] || "No checked draft"}
          </span>
          <span title={catalog?.suite?.hash}>{catalog?.suite?catalog.suite.transfers+" frame checks · "+catalog.suite.tasks+" tasks × 2 seeds":"Suite unavailable"}</span>
        </div>
        <div>
          <strong>03 · Matureling</strong>
          <span>Promotion held</span>
          <span>Independent 24-task evidence required</span>
        </div>
      </section>
      <div className="trail">
        <b>
          {mode === "parallel"
            ? "Parallel mode submits one task to both specialists. The trace measures whether their output streams overlap."
            : mode === "discover"
              ? "Draft a reusable skill and test cases for peer review. Proposals stay unverified."
              : mode === "review"
                ? "The second model reviews the first model’s answer and proposes a counterexample."
                : "Select a lead or use the task menu. Run the request from the control plane."}
        </b>
        <p role="status">
          {online
            ? last
              ? "Latest dispatch"
              : "Listening for a dispatch"
            : "Connecting to event stream"}{" "}
          · Motion tracks output from the model API.
        </p>
        <div>
          {steps.map((s, i) => (
            <span key={i}>
              {new Date(s.at).toLocaleTimeString()} {s.model?.split(":")[0]}{" "}
              {s.stage}
              {s.stage === "Joined" && s.overlapMs !== undefined
                ? " · " + s.overlapMs.toFixed(1) + " ms stream overlap"
                : ""}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
