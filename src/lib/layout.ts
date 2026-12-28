import { z } from "zod";
export const layoutKey = "veklom.stage.layout.1";
export const maxBytes = 1_048_576;
export const maxPosition = 4096;
export const maxCards = 32;
export const looks = [
  "Drafting Green",
  "Midnight Slate",
  "Clean Obsidian",
  "Blueprint Steel",
] as const;
export const inks = [
  "#76b6ff",
  "#ffcc72",
  "#67edbe",
  "#ff92cb",
  "#ffffff",
] as const;
const coordinate = z.number().min(0).max(maxPosition);
const card = z.strictObject({
  id: z.int().nonnegative().max(1_000_000),
  kind: z.int().min(0).max(7),
  x: coordinate,
  y: coordinate,
  b: z.boolean(),
  min: z.boolean(),
});
const point = z.number().min(-10000).max(10000);
const line = z.strictObject({
  ink: z.enum(inks),
  points: z
    .array(z.tuple([point, point]))
    .min(1)
    .max(20000),
});
const schema = z
  .strictObject({
    version: z.literal(1),
    theme: z.enum(looks),
    ink: z.enum(inks).optional(),
    cards: z.array(card).min(8).max(maxCards),
    lines: z.array(line).max(1024),
  })
  .refine(
    (l) =>
      new Set(l.cards.map((c) => c.id)).size === l.cards.length &&
      Array.from({ length: 8 }, (_, i) => i).every((i) =>
        l.cards.some((c) => c.id === i && c.kind === i),
      ),
  );
export type Layout = z.output<typeof schema>;
export function readLayout(input: string): Layout {
  if (
    input.length > maxBytes ||
    new TextEncoder().encode(input).length > maxBytes
  )
    throw Error("Layout exceeds 1 MiB");
  return schema.parse(JSON.parse(input));
}
export function encodeLayout(layout: Layout) {
  const raw = JSON.stringify(layout);
  readLayout(raw);
  return raw;
}
export function shift(v: number) {
  return Math.min(maxPosition, Math.max(0, v));
}
