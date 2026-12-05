/**
 * Stories 9.4 + 9.5: which attack / death pictures each zombie look bakes (the approved page's `plan.ts › TYPEDEFS`
 * frames, only the picked takes: AT-W/R/C/P/B, DE-W-A crumple, DE-R-A pitch, DE-C-A flatten, DE-P-A fold, DE-B-A pitch,
 * DE-X the Bloater's empty skin). Pure (the bake worker imports it).
 *
 * Density (page recommendation, kept: see the story's bake notes): the strike pictures are shown on a living zombie
 * for 0.3 s at full size, so they bake at the game's 34 px per radius; the death pictures are seen for under a second
 * (then they fade, ZC-A) and bake at half density, 17 px per radius (≈ 49 px/m, above the 36 px/m the game shows).
 */
import type { ZombieTypeId } from "@topdown/shared";
import type { PartT, Pose } from "./zombieAnimArt";

/** The density of the strike pictures (= `CHAR_PX_PER_R`) and of the death pictures (half). */
export const STRIKE_PX_PER_R = 34;
export const DEATH_PX_PER_R = 17;

export interface AnimFrameDef {
  /** The picture's key within its look (`strike`, `sag`, `heap` …). */
  readonly key: string;
  readonly pose: Pose;
  /** Frame half-size in radii. */
  readonly ext: number;
  readonly pxPerR: number;
  /** The Spitter's strike keeps its glowing mouth (a glow layer is baked with it). */
  readonly glows?: boolean;
}

const SIDE = (k: number, a: number, len = 1): { armL: PartT; armR: PartT } => ({ armL: { rot: a * k, len }, armR: { rot: -a * k, len } });
const D = DEATH_PX_PER_R;
const S = STRIKE_PX_PER_R;

/** The pitch fall (Runner, Brute): knees, tipping forward, face down; `fwd` = how far the body travels (ref units). */
function fallFrames(fwd: number, ext: number, brute: boolean): AnimFrameDef[] {
  const buckle: Pose = { s: 0.95, tip: 1.12, head: { dy: -0.02, s: 0.95 }, ...SIDE(1, 0.2) };
  const fall: Pose = { dy: fwd * 0.4, tip: 1.4, legs: 0.45, s: 0.97, head: { dy: 0.02 }, ...SIDE(1, 0.35), ...(brute ? { shield: 0.3 } : {}) };
  const down: Pose = { dy: fwd, tip: 1.75, legs: 1, splay: 0.06, head: { dy: 0.03, rot: 0.25 }, armL: { rot: 0.55, len: 1.08 }, armR: { rot: -0.45, len: 1.05 }, ...(brute ? { shield: 0.75 } : {}) };
  const out: AnimFrameDef[] = [];
  if (!brute) out.push({ key: "buckle", pose: buckle, ext, pxPerR: D });
  out.push({ key: "fall", pose: fall, ext, pxPerR: D }, { key: "down", pose: down, ext, pxPerR: D });
  return out;
}
/** The crumple (Walker): the legs give, folded on its knees. */
function crumpleFrames(ext: number): AnimFrameDef[] {
  const sag: Pose = { s: 0.95, tip: 1.14, head: { dy: -0.03, s: 0.92, rot: 0.12 }, ...SIDE(1, 0.25, 0.88) };
  const heap: Pose = { s: 0.9, tip: 1.32, headUnder: true, head: { dy: -0.055, s: 0.82, rot: 0.25 }, armL: { rot: 0.38, len: 0.72, dy: -0.03 }, armR: { rot: -0.3, len: 0.75, dy: -0.03 } };
  return [
    { key: "sag", pose: sag, ext, pxPerR: D },
    { key: "heap", pose: heap, ext, pxPerR: D },
  ];
}

/** Every attack / death picture of a type (the same list for each of its looks). */
export const ANIM_FRAMES: Readonly<Record<ZombieTypeId, readonly AnimFrameDef[]>> = {
  walker: [{ key: "strike", pose: { dy: 0.05, tip: 1.06, head: { dy: 0.07 }, armL: { rot: -0.3, len: 1.12 }, armR: { rot: 0.3, len: 1.12 } }, ext: 1.7, pxPerR: S }, ...crumpleFrames(1.7)],
  runner: [{ key: "strike", pose: { ph: 0.25, rot: -0.15, dy: 0.06, head: { dy: 0.04 }, armR: { rot: 0.9, len: 1.2, dy: 0.04 } }, ext: 1.7, pxPerR: S }, ...fallFrames(0.9, 3.4, false)],
  crawler: [
    { key: "strike", pose: { ph: 0.25, dy: 0.06, head: { dy: 0.05 }, armR: { rot: 0.2, len: 1.1, dy: 0.03 } }, ext: 2.3, pxPerR: S },
    { key: "limp", pose: { s: 0.98, head: { dy: 0.03, s: 0.94 }, armL: { rot: 0.35, len: 1.05 }, armR: { rot: -0.4, len: 1.05 } }, ext: 1.9, pxPerR: D },
    { key: "flat", pose: { s: 0.97, head: { dy: 0.06, s: 0.9, rot: 0.3 }, armL: { rot: 0.7, len: 1.1 }, armR: { rot: -0.75, len: 1.1 } }, ext: 1.9, pxPerR: D },
  ],
  spitter: [
    { key: "strike", pose: { dy: 0.035, head: { dy: 0.06, s: 1.06 }, armL: { rot: 0.35 }, armR: { rot: -0.35 } }, ext: 2.6, pxPerR: S, glows: true },
    { key: "sag", pose: { acid: 0, s: 0.95, head: { dy: -0.02, s: 0.94 }, armL: { rot: 0.4, len: 0.9 }, armR: { rot: -0.4, len: 0.9 } }, ext: 2.6, pxPerR: D },
    { key: "heap", pose: { acid: 0, headUnder: true, s: 0.88, head: { dy: -0.04, s: 0.85, rot: 0.3 }, armL: { rot: 0.95, len: 0.78 }, armR: { rot: -0.85, len: 0.78 } }, ext: 2.6, pxPerR: D },
  ],
  brute: [
    { key: "strike", pose: { dy: 0.07, tip: 1.08, head: { dy: 0.03 }, armL: { rot: -0.42, len: 1.12 }, armR: { rot: 0.42, len: 1.12 } }, ext: 1.7, pxPerR: S },
    { key: "kneel", pose: { s: 0.93, tip: 1.15, head: { dy: -0.03, s: 0.95 }, ...SIDE(1, 0.25, 0.95) }, ext: 2.4, pxPerR: D },
    ...fallFrames(0.55, 2.4, true),
  ],
  bloater: [{ key: "skin", pose: { only: "skin" }, ext: 1.8, pxPerR: D }],
};

/** The frame name of picture `key` of look `v` (`zx_<type>_<letter>_<key>`), built once per (type, look, key). */
const NAMES = new Map<string, string>();
export function animFrame(type: ZombieTypeId, v: number, key: string): string {
  const k = `${type}${v}${key}`;
  let n = NAMES.get(k);
  if (n === undefined) {
    n = `zx_${type}_${String.fromCharCode(97 + v)}_${key}`;
    NAMES.set(k, n);
  }
  return n;
}
/** The sheet of a look's attack / death pictures (one per look, apart from its walk sheet: the walk sheets stay as 9.13 made them). */
export const animSheetOf = (type: ZombieTypeId, v: number): string => `chars_${type}_${String.fromCharCode(97 + v)}_x`;
