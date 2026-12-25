import { clamp01 } from "./animSample";
import { chainedPoints, type ChainedPose } from "./city/chainedArt";
import { LOOP_FRAMES } from "./city/charactersFrames";
import { CHAINED_PICS, NEW_ZOMBIE_LOOKS } from "./city/newZombieFrames";

/**
 * Story 15.8: where the line is tied to each body, and where its face is, in every picture (from the drawing itself, worked out once:
 * `chainedArt › chainedPoints`). Metres ahead of the body's middle, to its right, over the street.
 */
const FIELDS = 4;
const table = (pose: ChainedPose, ks: readonly number[]): Float32Array => {
  const out = new Float32Array(NEW_ZOMBIE_LOOKS.chained * ks.length * FIELDS);
  for (let v = 0; v < NEW_ZOMBIE_LOOKS.chained; v++) for (let i = 0; i < ks.length; i++) chainedPoints(v, pose, ks[i] as number, out, (v * ks.length + i) * FIELDS);
  return out;
};
const loop = Array.from({ length: LOOP_FRAMES }, (_, i) => i / LOOP_FRAMES);
const STEPS = 8;
const once = Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS);
let tables: Readonly<Record<ChainedPose, Float32Array>> | null = null;
const tablesOf = (): Readonly<Record<ChainedPose, Float32Array>> => (tables ??= { walk: table("walk", loop), berserk: table("berserk", loop), rage: table("rage", once), dead: table("dead", once) });

/** The last `anchorAt`: ahead, right, height (m). */
export const anchor = { fwd: 0, side: 0, h: 0 };
/** Where the line leaves look `v`, `k` (0 to 1) of the way through `pose` (a loop goes round). */
export function anchorAt(v: number, pose: ChainedPose, k: number): typeof anchor {
  const t = tablesOf()[pose];
  const round = pose === "walk" || pose === "berserk";
  const n = round ? LOOP_FRAMES : STEPS;
  const row = round ? LOOP_FRAMES : STEPS + 1;
  const f = (round ? k - Math.floor(k) : clamp01(k)) * n;
  const i = Math.min(Math.floor(f), row - 1);
  const j = round ? (i + 1) % row : Math.min(row - 1, i + 1);
  const w = f - i;
  const a = (v * row + i) * FIELDS;
  const b = (v * row + j) * FIELDS;
  anchor.fwd = (t[a] as number) * (1 - w) + (t[b] as number) * w;
  anchor.side = (t[a + 1] as number) * (1 - w) + (t[b + 1] as number) * w;
  anchor.h = (t[a + 2] as number) * (1 - w) + (t[b + 2] as number) * w;
  return anchor;
}

/** How far ahead of its middle look `v`'s face is (m) in picture `pic` (−1: the walk). */
export function chainedFaceM(v: number, pic: number): number {
  const p = CHAINED_PICS[pic];
  const t = tablesOf();
  if (p === undefined) return t.walk[(v * LOOP_FRAMES + 0) * FIELDS + 3] as number;
  if (p.pose === "berserk") return t.berserk[(v * LOOP_FRAMES + Math.round(p.k * LOOP_FRAMES)) * FIELDS + 3] as number;
  return t[p.pose][(v * (STEPS + 1) + Math.round(p.k * STEPS)) * FIELDS + 3] as number;
}
