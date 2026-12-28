import { useEffect, useRef, useState } from "react";
import { TerrariumSceneController } from "./botanical/terrarium/TerrariumScene";
import type { MicroLoraGuild } from "./botanical/pipeline/types";
function guild(f: string): MicroLoraGuild {
  if (/FINTECH|ACTUARIAL/.test(f)) return "fintech";
  if (/POLICY|LEGAL/.test(f)) return "governance";
  if (/HEALTHCARE|CONTROL/.test(f)) return "sentinel_stpa";
  return "mycelial_rd";
}
export function Plant({
  families,
  active,
}: {
  families?: Record<string, number>;
  active: boolean;
}) {
  const mount = useRef<HTMLDivElement>(null),
    live = useRef(active);
  live.current = active;
  const [selected, select] = useState(""),
    [error, fail] = useState(false);
  const names = Object.keys(families || {})
    .filter((k) => families![k] > 0)
    .sort()
    .join("|");
  useEffect(() => {
    if (!names || !mount.current) return;
    let scene: TerrariumSceneController;
    try {
      scene = new TerrariumSceneController(
        mount.current,
        {
          onSelectSpecimen: (s) => select(s?.title || ""),
          onPlantOnMoss: () => {},
          onTelemetryTick: () => {},
        },
        true,
      );
      scene.populateInitialEcosystem(
        names
          .split("|")
          .map((title) => ({ title, claimId: title, guild: guild(title) })),
        [],
      );
    } catch {
      fail(true);
      return;
    }
    const draw = () => {
      scene.handleResize();
      scene.renderDeterministicFrame();
    };
    const observer = new ResizeObserver(draw);
    observer.observe(mount.current);
    let t = 0;
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        live.current &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        scene.renderDeterministicFrame((t += 0.25));
    }, 250);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      scene.dispose();
    };
  }, [names]);
  return (
    <div ref={mount} className="specimen plant">
      {error ? (
        "Terrarium renderer unavailable"
      ) : !names ? (
        "Waiting for factory families"
      ) : (
        <small>
          {selected && families?.[selected]
            ? selected.replaceAll("_", " ") + " · " + families[selected]
            : names.split("|").length + " promoted families"}
        </small>
      )}
    </div>
  );
}
