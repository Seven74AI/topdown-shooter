/**
 * Story 15.4 and 35 D: the Stalker as the game draws it is the picked page's drawing: its run and blow those of
 * `docs/art/epic-15-choices-2` (take D, looks ST-A, ST-B; the blow is two pictures on each other here), the rest `docs/art/new-zombies`
 * with a shorter back; and nothing is cut by its frame or its crop. A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { TAKES, blowPlants, legAt, type LegPose, type Take } from "../../../../../docs/art/epic-15-choices-2/src/gait";
import { drawStalker2, hipsOf } from "../../../../../docs/art/epic-15-choices-2/src/stalkerNew";
import { metres } from "../../../../../docs/art/new-zombies/src/lib";
import { zombie as page } from "../../../../../docs/art/new-zombies/src/z/stalker";
import { loadBalance } from "@topdown/shared";
import { artBox, artSide, charArts } from "./charactersFrames";
import { NEW_ZOMBIE_EXTENT_R, STALKER_PICS } from "./newZombieFrames";
import type { G } from "./newZombieKit";
import { drawStalker, stalkerHips, type StalkerPose } from "./stalkerArt";
import { BLOW_S, RUN_HZ, RUN_MPS, runLegs } from "./stalkerGait";

const R_M = 0.35;
const PX = 34;
function raster(ext: number, draw: (g: G) => void): Uint8ClampedArray {
  const n = Math.ceil(2 * ext * PX);
  const g = createCanvas(n, n).getContext("2d");
  g.translate(n / 2, n / 2);
  draw(g as unknown as G);
  return new Uint8ClampedArray(g.getImageData(0, 0, n, n).data);
}
/** How many colour values differ by more than `by`. */
const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray, by = 2): number => {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs((a[i] as number) - (b[i] as number)) > by) n++;
  return n;
};
const PICS: readonly { key: string; pose: StalkerPose; k: number; ext: number }[] = [...STALKER_PICS, ...Array.from({ length: 10 }, (_, i) => ({ key: `w${i}`, pose: "run" as const, k: i / 10, ext: NEW_ZOMBIE_EXTENT_R.stalker }))];

const D = TAKES.find((t) => t.code === "D") as Take;
/** The page's drawing `t` s before (under 0) the hands close. */
function picked(g: G, look: number, t: number, loops = 0): void {
  const ph = t * D.hz + 0.25 + loops; // (its hair waves a little differently from loop to loop)
  const hip = hipsOf(ph, t + BLOW_S, D.upright);
  drawStalker2(g, PX, look, ph, t + BLOW_S, [-1, 1].map((m) => legAt(D, m, blowPlants(D, m, t - 1), t, hip)) as [LegPose, LegPose], D.upright);
}

describe("35 D: the Stalker's drawings", () => {
  for (const look of [0, 1]) {
    it(`the run of look ${"AB"[look]} is the picked strip's, picture by picture`, () => {
      for (let i = 0; i < 10; i++) {
        const d = raster(2.7, (g) => drawStalker(g, PX, look, "run", i / 10));
        const p = raster(2.7, (g) => picked(g, look, (i / 10 - 3) / D.hz + 1e-6, 3));
        expect(differ(d, p, 15), `run ${i}`).toBeLessThan(12);
      }
    });
    it(`the blow of look ${"AB"[look]}, its legs under the rest of it, is the picked strip's`, () => {
      for (let i = 1; i <= 14; i++) {
        const k = i / 14, t = (k - 1) * BLOW_S;
        const d = raster(2.7, (g) => {
          g.save();
          g.translate(((stalkerHips(k) - stalkerHips(0)) / R_M) * PX, 0);
          drawStalker(g, PX, look, "legs", (((t * RUN_HZ) % 1) + 1) % 1);
          g.restore();
          drawStalker(g, PX, look, "blow", k);
        });
        // (in the strip ST-B's hose lies under its legs)
        expect(differ(d, raster(2.7, (g) => picked(g, look, t)), 15), `blow ${i}`).toBeLessThan(look ? 700 : 12);
      }
    });
    it(`every picture of look ${"AB"[look]} is another one, and lies clear of its frame's edge and of what is cut off`, () => {
      const seen: Uint8ClampedArray[] = [];
      for (const p of PICS) {
        const d = raster(p.ext, (g) => drawStalker(g, PX, look, p.pose, p.k));
        const side = Math.sqrt(d.length / 4);
        let edge = 0;
        for (let i = 0; i < side; i++) for (const q of [i, (side - 1) * side + i, i * side, i * side + side - 1]) if ((d[q * 4 + 3] as number) > 8) edge++;
        expect(edge, `${p.key} touches its frame's edge`).toBe(0);
        const art = charArts().find((a) => a.frame.endsWith(`stalker_${"ab"[look]}_${p.key}`));
        expect(art, p.key).toBeDefined();
        if (art?.crop) {
          const b = artBox(art);
          expect(artSide(art)).toBe(side);
          let out = 0;
          for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if ((x <= b.x || y <= b.y || x >= b.x + b.w - 1 || y >= b.y + b.h - 1) && (d[(y * side + x) * 4 + 3] as number) > 8) out++;
          expect(out, `${p.key} is cut`).toBe(0);
        } else expect(p.key).toMatch(/still|near|death/);
        expect(d.some((v) => v > 0), p.key).toBe(true);
        for (const s of seen) if (s.length === d.length) expect(differ(s, d), `${p.key} is another picture`).toBeGreaterThan(20);
        seen.push(d);
      }
      expect(seen.length).toBe(54);
    });
    it(`look ${"AB"[look]} watched from close by and lying dead has the running one's short gown, not the old long one`, () => {
      const at = (d: Uint8ClampedArray, ahead: number, side: number): number => {
        const n = Math.sqrt(d.length / 4), px = (m: number): number => Math.round(n / 2 + (m / R_M) * PX);
        return d[(px(side) * n + px(ahead)) * 4 + 3] as number;
      };
      const now = raster(2.7, (g) => drawStalker(g, PX, look, "near", 0));
      const old = raster(2.7, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, look, "near", 0)));
      const run = raster(2.7, (g) => drawStalker(g, PX, look, "run", 0));
      // (on the other side its leg is out behind)
      expect(at(old, -0.26, -0.13)).toBe(255); // the control
      expect(at(now, -0.26, -0.13)).toBe(0);
      expect(at(run, -0.26, -0.13)).toBe(0);
      const lies = (d: Uint8ClampedArray): number => Array.from({ length: 81 }, (_, i) => at(d, -0.3, (i - 40) / 100)).filter((a) => a > 200).length; // how wide it is there (cm)
      expect(lies(raster(2.7, (g) => metres(g as never, PX / R_M, () => page.draw(g as never, look, "death", 1))))).toBeGreaterThan(40);
      expect(lies(raster(2.7, (g) => drawStalker(g, PX, look, "death", 1)))).toBeLessThan(32); // (two bare legs)
    });
  }
  it("the speed and the windup its steps are drawn for are the rules'; a foot that is down stays where it is on the ground; the right one lands at 0, the left at a half", () => {
    const st = loadBalance().zombies.types.stalker;
    expect(st?.speedMps).toBe(RUN_MPS);
    expect(st?.windupS).toBe(BLOW_S);
    for (const [i, lands] of [[1, 0], [0, 0.5]] as const) {
      let n = 0, y0 = 0;
      for (let k = 0; k < 0.28; k += 0.01) {
        const l = runLegs(lands + k, 0)[i];
        expect(l.down).toBe(true);
        const ball = l.ankle[1] + Math.cos(l.pitch) * 0.13 + (k / RUN_HZ) * RUN_MPS;
        if (n++ === 0) y0 = ball;
        expect(ball).toBeCloseTo(y0, 6);
      }
      expect(runLegs(lands - 0.01, 0)[i].down).toBe(false);
      expect(runLegs(lands + 0.29, 0)[i].down).toBe(false);
    }
  });
});
