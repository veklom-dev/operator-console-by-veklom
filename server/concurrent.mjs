import { performance } from "node:perf_hooks";
export async function streamSpecialist(
  model,
  messages,
  signal,
  limits,
  report,
) {
  const res = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST",
    redirect: "error",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      keep_alive: 0,
      options: {
        num_ctx: limits.contextTokens,
        num_predict: limits.outputTokens,
        num_thread: 2,
      },
    }),
  });
  if (!res.ok) throw Error("Model HTTP " + res.status);
  let first,
    last,
    done,
    output = "",
    buf = "";
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    buf += chunk;
    if (buf.length > 131072) throw Error("Oversize model frame");
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      const part = JSON.parse(line);
      if (
        done ||
        part.error ||
        part.model !== model ||
        typeof part.message?.content !== "string"
      )
        throw Error("Invalid model frame");
      if (part.message.content) {
        last = performance.now();
        if (first === undefined) {
          first = last;
          report("Generating", model);
        }
        output += part.message.content;
        if (Buffer.byteLength(output) > 8192) throw Error("Oversize output");
      }
      if (part.done === true) done = part;
    }
  }
  if (
    buf.trim() ||
    !output.trim() ||
    !done ||
    !Number.isSafeInteger(done.eval_count) ||
    done.eval_count <= 0 ||
    done.eval_count > limits.outputTokens
  )
    throw Error("Incomplete model stream");
  report("Checking output", model, done.eval_count);
  return {
    model,
    output,
    first,
    last,
    tokens: done.eval_count,
    promptTokens: Number.isSafeInteger(done.prompt_eval_count)
      ? done.prompt_eval_count
      : null,
    finish: done.done_reason,
    tokensPerSec:
      done.eval_duration > 0
        ? (1e9 * done.eval_count) / done.eval_duration
        : null,
  };
}
export function overlapMs(passes) {
  return Math.max(
    0,
    Math.min(...passes.map((p) => p.last)) -
      Math.max(...passes.map((p) => p.first)),
  );
}
