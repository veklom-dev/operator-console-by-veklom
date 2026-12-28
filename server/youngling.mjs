import { Locked } from "./triad.mjs";
export const seeds = [269320663, 226849923];
export function busGuard(gbps, confidence) {
  if (
    !Number.isFinite(gbps) ||
    gbps < 0 ||
    !Number.isFinite(confidence) ||
    confidence < 0 ||
    confidence > 1
  )
    return { action: "HOLD", tokens: 0, audit: true };
  const full = confidence > 0.95;
  if (gbps > 76)
    return { action: "INCREASE_SKIP_RATIO", tokens: 0, audit: full };
  if (full && gbps <= 70)
    return { action: "FORCE_FULL_DEPTH", tokens: 50, audit: false };
  return { action: "HOLD", tokens: 0, audit: full };
}
export class ShadowArena {
  #slab = Buffer.alloc(65536);
  #frames = [];
  #cursor = 8;
  constructor(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw new Locked("Invalid arena seed");
    this.#slab.writeUInt32LE(seed, 0);
  }
  append(text, parent = 0) {
    if (typeof text !== "string" || !text.length || this.#frames.length >= 4)
      throw new Locked("Invalid shadow frame");
    if (parent !== 0 && parent !== this.#frames[0])
      throw new Locked("Only one staging layer allowed");
    const at = this.#cursor,
      n = Buffer.byteLength(text);
    if (at <= parent || at + 16 + n > 65536) throw new Locked("Arena overflow");
    this.#slab.writeUInt32LE(parent, at);
    this.#slab.writeUInt32LE(n, at + 4);
    this.#slab.writeUInt32LE(this.#slab.readUInt32LE(0), at + 8);
    this.#slab.write(text, at + 16, n, "utf8");
    this.#cursor = (at + 16 + n + 7) & ~7;
    this.#frames.push(at);
    return at;
  }
  read(at) {
    if (!this.#frames.includes(at)) throw new Locked("Unknown arena offset");
    const n = this.#slab.readUInt32LE(at + 4);
    if (
      at % 8 ||
      this.#slab.readUInt32LE(at) >= at ||
      at + 16 + n > this.#cursor ||
      this.#slab.readUInt32LE(at + 8) !== this.#slab.readUInt32LE(0)
    )
      throw new Locked("Invalid arena bounds");
    return this.#slab.toString("utf8", at + 16, at + 16 + n);
  }
  clear() {
    this.#slab.fill(0);
    this.#frames = [];
    this.#cursor = 65536;
  }
}
export function reviewDraft(request, draft) {
  if (draft.finish !== "stop")
    throw new Locked("Incomplete draft cannot enter review");
  const copies = seeds.map((seed) => {
    const a = new ShadowArena(seed);
    try {
      const parent = a.append(request),
        child = a.append(draft.output, parent);
      return { request: a.read(parent), draft: a.read(child) };
    } finally {
      a.clear();
    }
  });
  if (copies.some((x) => x.request !== request || x.draft !== draft.output))
    throw new Locked("Handoff replay mismatch");
  return copies[0];
}
