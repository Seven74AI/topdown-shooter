/**
 * Stories 14.3 / 14.4: the four looks as the game draws them: each pose's layer order is the approved plan's, nothing is cut by
 * its frame, a walk step moves only what the plan lets move (the shield never), and neighbouring walk pictures differ.
 * A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { LOOKS, PICS, WALK_MOVERS, WALK_N, orderOf, type Pic, type TypeId } from "../../../../../docs/art/14-3/src/plan";
import { RIOT_PICS, SCREAMER_PICS } from "./newZombieFrames";
import { logElements, onlyElement, type G } from "./newZombieKit";
import { drawRiot, type RiotKey } from "./riotArt";
import { drawScreamer, type ScreamKey } from "./screamerArt";

/** The game's own frame sizes (half size in radii). */
const SIZES: Readonly<Record<string, number>> = Object.fromEntries([...SCREAMER_PICS, ...RIOT_PICS].map((p) => [p.key, p.ext]));
const TYPES: readonly TypeId[] = ["screamer", "riot"];
function raster(type: TypeId, look: number, p: Pic, px: number, only?: string): Uint8ClampedArray {
  const ext = SIZES[p.key] ?? p.ext;
  const n = Math.ceil(2 * ext * px);
  const c = createCanvas(n, n);
  const g = c.getContext("2d") as unknown as G;
  g.translate(n / 2, n / 2);
  const draw = (): void => (type === "screamer" ? drawScreamer(g, px, look, p.k as ScreamKey, p.ph) : drawRiot(g, px, look, p.k as RiotKey, p.ph));
  if (only) onlyElement(only, draw);
  else draw();
  return new Uint8ClampedArray(c.getContext("2d").getImageData(0, 0, n, n).data);
}
const changed = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs((a[i] as number) - (b[i] as number)) + Math.abs((a[i + 1] as number) - (b[i + 1] as number)) + Math.abs((a[i + 2] as number) - (b[i + 2] as number)) + Math.abs((a[i + 3] as number) - (b[i + 3] as number)) > 24) n++;
  return n;
};

describe("Stories 14.3 / 14.4: the drawings", () => {
  it("every pose stacks its parts as the plan's layer table, and lies clear of its frame's edge", () => {
    let poses = 0;
    for (const t of TYPES) for (const look of [0, 1]) for (const p of PICS[t]) {
      const what = `${LOOKS[t][look]?.code} ${p.key}`;
      expect(logElements(() => raster(t, look, p, 8)), what).toEqual(orderOf(t, look, p.k));
      const d = raster(t, look, p, 34);
      const n = Math.sqrt(d.length / 4);
      let ink = 0;
      for (let i = 3; i < d.length; i += 4) if ((d[i] as number) > 16) ink++;
      expect(ink / (n * n), what).toBeGreaterThan(0.05);
      let edge = 0;
      for (let i = 0; i < n; i++) for (const q of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
      expect(edge, `${what} touches its frame's edge`).toBe(0);
      poses++;
    }
    expect(poses).toBe(68);
  });

  it("a walk step moves only the parts the plan names: the shield and the hand on it are still to the pixel", () => {
    for (const t of TYPES) for (const look of [0, 1]) {
      const code = LOOKS[t][look]?.code as string;
      const names = [...new Set(orderOf(t, look, "walk"))];
      const still = names.filter((e) => !(WALK_MOVERS[code] as readonly string[]).includes(e));
      if (t === "riot") expect(still).toEqual(["handL", "shield"]);
      const w = PICS[t].slice(0, WALK_N);
      for (const e of still) {
        const first = raster(t, look, w[0] as Pic, 40, e);
        for (const p of w) expect(changed(first, raster(t, look, p, 40, e)), `${code} ${e} ${p.key}`).toBe(0);
      }
      const all = w.map((p) => raster(t, look, p, 40));
      all.forEach((a, i) => expect(changed(a, all[(i + 1) % WALK_N] as Uint8ClampedArray), `${code} w${i}`).toBeGreaterThan(20));
    }
  });
});
