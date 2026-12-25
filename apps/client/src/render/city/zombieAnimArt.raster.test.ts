/**
 * Story 9.4 (AC 2, 3; T: the art): the attack / death pictures bake through the 9.13 relight like every character
 * frame — each is a real picture inside its frame, at its own density; a dead Spitter keeps no glowing acid (it can
 * never read as the AC-N zone), its strike keeps its glow layer; the Brute's cut-outs come from its own part drawing,
 * so the four parts together are exactly its whole picture (no box leaves a detail behind: the page's BR5 finding).
 * A real Canvas 2D in node (`@napi-rs/canvas`, tests only).
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import type { ZombieTypeId } from "@topdown/shared";
import { artBox, artSide, charArt, charArts, charFrameSteps, charSheetSpecs } from "./charactersFrames";
import { drawZombie } from "./spriteArt";
import { setBrutePart, type BrutePart } from "./bruteArt";
import { BODY_SHEET } from "./newZombieFrames";
import { ANIM_FRAMES, DEATH_PX_PER_R, STRIKE_PX_PER_R, animFrame, animSheetFor, isLivingPic } from "./zombieAnimFrames";

const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
function run<T>(g: Generator<number, T, void>): T {
  let s = g.next();
  while (!s.done) s = g.next();
  return s.value;
}
const px = (c: HTMLCanvasElement): Uint8ClampedArray => (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height).data;
const opaque = (d: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if ((d[i] as number) > 16) n++;
  return n;
};
/** Bright saturated acid green (hue 70–140, the glow band). */
const acidPx = (d: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] as number;
    const g = d[i + 1] as number;
    const b = d[i + 2] as number;
    if ((d[i + 3] as number) < 64 || g < 120 || g - Math.max(r, b) < 50) continue;
    n++;
  }
  return n;
};
const TYPES: readonly ZombieTypeId[] = ["walker", "runner", "crawler", "spitter", "brute", "bloater", "screamer", "riot", "sleeper", "looter", "stalker", "firefighter", "lineman", "grabber", "chained", "chained_dog"];
const LOOKS: Readonly<Record<ZombieTypeId, number>> = { walker: 4, runner: 2, crawler: 2, spitter: 2, brute: 5, bloater: 5, screamer: 2, riot: 2, sleeper: 2, looter: 3, stalker: 2, firefighter: 3, lineman: 3, grabber: 2, chained: 9, chained_dog: 3 };

/** Stories 14.3 / 14.4: poses shown on a living zombie: full density. */
const LIVING = ["screamer inhale", "screamer warn", "screamer scream", "riot pull", "riot shove", "riot brace", "riot flinch", "sleeper body", "sleeper bed", ...["lie1", "lie2", "lie3", "lie4", "rise1", "rise2", "rise3", "rise4", "rise5", "rise6", "rise7", "strike1", "strike2", "strike3"].map((k) => `sleeper ${k}`), ...["steal1", "steal2", "steal3", "steal4", "steal5", ...Array.from({ length: 10 }, (_, i) => `flee${i}`)].map((k) => `looter ${k}`), ...["still", "near", ...Array.from({ length: 14 }, (_, i) => `blow${i + 1}`), "after1", "after2", "after3", ...Array.from({ length: 20 }, (_, i) => `legs${i}`)].map((k) => `stalker ${k}`), ...[...Array.from({ length: 10 }, (_, i) => `smother${i}`), "strike1", "strike2", "strike3", "strike4"].map((k) => `firefighter ${k}`), ...[...Array.from({ length: 10 }, (_, i) => `drain${i}`), "strike1", "strike2", "strike3", "strike4"].map((k) => `lineman ${k}`), ...["rage1", "rage2", "rage3", "rage4"].flatMap((k) => [`chained ${k}`, `chained_dog ${k}`])];
/** Story 15.7: a Grabber's living pictures are wide, each sheet at the density that fits it. */
const isGrab = (t: ZombieTypeId, k: string): boolean => (t === "grabber" && !k.startsWith("death")) || ((t === "chained" || t === "chained_dog") && k.startsWith("run")); // (Story 15.8: a second loop too)

describe("Story 9.4: the attack and death pictures", () => {
  it("every look has each of its type's pictures on its own sheet, baked last, strike full / death half density", () => {
    const arts = charArts();
    // Story 15.2: the still bodies' pictures are in every street from the start: they come before
    const firstAnim = arts.findIndex((a) => a.frame.startsWith("zx_") && a.sheet !== BODY_SHEET);
    expect(arts.slice(firstAnim).every((a) => a.frame.startsWith("zx_"))).toBe(true); // after every 9.13 frame
    for (const t of TYPES) {
      for (let v = 0; v < LOOKS[t]; v++) {
        for (const f of ANIM_FRAMES[t]) {
          const specs = charSheetSpecs(animSheetFor(t, v, f.key)).map((s) => s.name);
          const a = charArt(animFrame(t, v, f.key));
          expect(a, `${t} ${v} ${f.key}`).toBeDefined();
          expect(a?.sheet).toBe(animSheetFor(t, v, f.key));
          expect(specs).toContain(a?.frame);
          expect(a?.pxPerR).toBe(f.key === "strike" || LIVING.includes(`${t} ${f.key}`) ? STRIKE_PX_PER_R : isGrab(t, f.key) ? f.pxPerR : DEATH_PX_PER_R);
          expect(isLivingPic(f), `${t} ${f.key}`).toBe(f.key === "strike" || LIVING.includes(`${t} ${f.key}`) || isGrab(t, f.key));
        }
      }
    }
    expect(arts.filter((a) => a.frame.startsWith("zx_")).length).toBe(787); // 9.4's 57 + 9.5's cut pictures and pieces (161) + 14.3's 2 × 6 and 14.4's 2 × 8 + 15.2's 2 × 20 + 15.3's 3 × 19 + 15.4's 2 × 44 (35 D) + 15.5's 3 × 22 + 15.6's 3 × 23 + 15.7's 2 × 25 + 15.8's 12 × 18
  });

  // one test per type: all in one took 27 to 34 s on CI (limit 30 s, E8-A8)
  it.each(TYPES)("each picture of every look bakes to a real picture inside its frame (edges clear): %s", (t) => {
    for (let v = 0; v < LOOKS[t]; v++) for (const f of ANIM_FRAMES[t]) {
      const a = charArt(animFrame(t, v, f.key));
      if (!a) throw new Error(f.key);
      const r = run(charFrameSteps(a, make));
      const { w, h } = artBox(a); // (35 D: only a part of some is kept)
      expect([r.base.width, r.base.height]).toEqual([w, h]);
      if (!a.crop) expect(w).toBe(artSide(a));
      const d = px(r.base);
      expect(opaque(d), `${a.frame} has a picture`).toBeGreaterThan(w * h * 0.01);
      // the frame's border rows / columns are clear: nothing is cut off by the frame
      let edge = 0;
      for (let i = 0; i < w; i++) for (const y of [0, h - 1]) if ((d[(y * w + i) * 4 + 3] as number) > 16) edge++;
      for (let i = 0; i < h; i++) for (const x of [0, w - 1]) if ((d[(i * w + x) * 4 + 3] as number) > 16) edge++;
      expect(edge, `${a.frame} touches its frame's edge`).toBe(0);
      expect(r.glow === null).toBe(!f.glows);
    }
  });

  it("a dead Spitter keeps no glowing acid; its strike keeps the glowing mouth", () => {
    for (let v = 0; v < 2; v++) {
      const strike = run(charFrameSteps(charArt(animFrame("spitter", v, "strike")) as NonNullable<ReturnType<typeof charArt>>, make));
      expect(acidPx(px(strike.base)), `strike ${v}`).toBeGreaterThan(20);
      for (const k of ["sag", "heap"]) {
        const r = run(charFrameSteps(charArt(animFrame("spitter", v, k)) as NonNullable<ReturnType<typeof charArt>>, make));
        expect(acidPx(px(r.base)), `${k} ${v}`).toBe(0);
      }
    }
  });

  it("the Brute's four parts (its own limb paths) together are exactly its whole picture, every look", () => {
    const N = 160;
    const draw = (v: number, part: BrutePart | null): Uint8ClampedArray => {
      const c = make(N, N);
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.translate(N / 2, N / 2);
      setBrutePart(part);
      try {
        drawZombie(g, "brute", 50, v, false);
      } finally {
        setBrutePart(null);
      }
      return px(c);
    };
    for (let v = 0; v < 5; v++) {
      const whole = draw(v, null);
      const parts = (["armL", "armR", "trunk", "head"] as const).map((p) => draw(v, p));
      let only = 0;
      let missing = 0;
      for (let i = 3; i < whole.length; i += 4) {
        const w = (whole[i] as number) > 16;
        const any = parts.some((p) => (p[i] as number) > 16);
        if (w && !any) missing++;
        if (!w && any) only++;
      }
      const n = opaque(whole);
      expect(missing / n, `BR${v + 1}: parts leave out`).toBeLessThan(0.005);
      expect(only / n, `BR${v + 1}: parts add`).toBeLessThan(0.005);
      for (const p of parts) expect(opaque(p)).toBeGreaterThan(30);
    }
  });
});
