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
import { BODY_SHEET, CHAINED_PICS, DOG_PICS, FIREFIGHTER_PICS, GRABBER_PICS, LINEMAN_PICS, LOOTER_PICS, RIOT_PICS, SCREAMER_PICS, SLEEPER_PICS, STALKER_PICS, type Crop } from "./newZombieFrames";
import type { PartT, Pose } from "./zombieAnimArt";

/** A picture shown on a living zombie: finer than the dying ones (Story 15.7: the Grabber's wide ones aren't all at `STRIKE_PX_PER_R`). */
export const isLivingPic = (f: Readonly<AnimFrameDef>): boolean => f.pxPerR > DEATH_PX_PER_R;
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
  /** Only this part of the square is kept. */
  readonly crop?: Crop;
  /** The Spitter's strike keeps its glowing mouth (a glow layer is baked with it). */
  readonly glows?: boolean;
}

const SIDE = (k: number, a: number, len = 1): { armL: PartT; armR: PartT } => ({ armL: { rot: a * k, len }, armR: { rot: -a * k, len } });
const D = DEATH_PX_PER_R;
const S = STRIKE_PX_PER_R;

type Cut = "" | "NoArm" | "NoHead";
const CUT_POSE: Readonly<Record<"NoArm" | "NoHead", NonNullable<Pose["cut"]>>> = { NoArm: { armR: true }, NoHead: { neck: true } };
const withCut = (p: Pose, cut: Cut, extra: Partial<Pose> = {}): Pose => ({ ...p, ...extra, ...(cut ? { cut: CUT_POSE[cut] } : {}) });

/**
 * The pitch fall (Runner, Brute): knees, tipping forward, face down; `fwd` = how far the body travels (ref units).
 * Story 9.5: the same with the right arm off (axe, saw, shotgun, blast) or the head off (Runner).
 */
function fallFrames(fwd: number, ext: number, brute: boolean, cuts: readonly Cut[]): AnimFrameDef[] {
  const buckle: Pose = { s: 0.95, tip: 1.12, head: { dy: -0.02, s: 0.95 }, ...SIDE(1, 0.2) };
  const fall: Pose = { dy: fwd * 0.4, tip: 1.4, legs: 0.45, s: 0.97, head: { dy: 0.02 }, ...SIDE(1, 0.35), ...(brute ? { shield: 0.3 } : {}) };
  const down: Pose = { dy: fwd, tip: 1.75, legs: 1, splay: 0.06, head: { dy: 0.03, rot: 0.25 }, armL: { rot: 0.55, len: 1.08 }, armR: { rot: -0.45, len: 1.05 }, ...(brute ? { shield: 0.75 } : {}) };
  const out: AnimFrameDef[] = [];
  if (!brute) out.push({ key: "buckle", pose: buckle, ext, pxPerR: D });
  for (const c of cuts) out.push({ key: `fall${c}`, pose: withCut(fall, c), ext, pxPerR: D }, { key: `down${c}`, pose: withCut(down, c), ext, pxPerR: D });
  return out;
}
/** The crumple (Walker; the Spitter's fold; Story 9.5: every type's burnt kill, FD-A): the legs give, folded on its knees. */
function crumpleFrames(ext: number, cuts: readonly Cut[], extra: (k: "sag" | "heap") => Partial<Pose> = () => ({})): AnimFrameDef[] {
  const sag: Pose = { s: 0.95, tip: 1.14, head: { dy: -0.03, s: 0.92, rot: 0.12 }, ...SIDE(1, 0.25, 0.88) };
  const heap: Pose = { s: 0.9, tip: 1.32, headUnder: true, head: { dy: -0.055, s: 0.82, rot: 0.25 }, armL: { rot: 0.38, len: 0.72, dy: -0.03 }, armR: { rot: -0.3, len: 0.75, dy: -0.03 } };
  const out: AnimFrameDef[] = [{ key: "sag", pose: { ...sag, ...extra("sag") }, ext, pxPerR: D }];
  // a head-off heap has no head to tuck under the shoulders
  for (const c of cuts) out.push({ key: `heap${c}`, pose: withCut(c === "NoHead" ? { ...heap, headUnder: false } : heap, c, extra("heap")), ext, pxPerR: D });
  return out;
}
/** Story 9.5 (GO-*): the pieces a heavy or explosive kill throws, cut from the look's own drawing (left arm = the right one mirrored). */
function pieceFrames(type: ZombieTypeId, ext: number, keys: readonly ("pArmR" | "pHead" | "pChunk" | "pUpper" | "pLower")[], extra: Partial<Pose> = {}): AnimFrameDef[] {
  const pose: Record<string, Pose> = {
    pArmR: { only: "armR" },
    pHead: { only: "head" },
    pChunk: { only: "chunk" },
    pUpper: { only: "upper", tip: 1.75, ...SIDE(1, 0.4) },
    pLower: { only: "lower", tip: 1.75, legs: type === "crawler" || type === "spitter" ? 0 : 1 },
  };
  // the hips and legs lying flat reach as far as a lying body (its fall frames' size)
  const lowerExt = type === "runner" ? 3.4 : type === "walker" ? 3.3 : type === "spitter" ? 4.4 : ext;
  return keys.map((k) => ({ key: k, pose: { ...(pose[k] as Pose), ...extra }, ext: k === "pLower" ? lowerExt : k === "pUpper" && type === "spitter" ? 3.4 : ext, pxPerR: D }));
}
const ALL_CUTS: readonly Cut[] = ["", "NoArm", "NoHead"];

/** Every attack / death picture of a type (the same list for each of its looks). */
export const ANIM_FRAMES: Readonly<Record<ZombieTypeId, readonly AnimFrameDef[]>> = {
  walker: [{ key: "strike", pose: { dy: 0.05, tip: 1.06, head: { dy: 0.07 }, armL: { rot: -0.3, len: 1.12 }, armR: { rot: 0.3, len: 1.12 } }, ext: 1.7, pxPerR: S }, ...crumpleFrames(1.7, ALL_CUTS), ...pieceFrames("walker", 1.7, ["pArmR", "pHead", "pChunk", "pUpper", "pLower"])],
  runner: [
    { key: "strike", pose: { ph: 0.25, rot: -0.15, dy: 0.06, head: { dy: 0.04 }, armR: { rot: 0.9, len: 1.2, dy: 0.04 } }, ext: 1.7, pxPerR: S },
    ...fallFrames(0.9, 3.4, false, ALL_CUTS),
    ...crumpleFrames(1.7, [""]),
    ...pieceFrames("runner", 1.7, ["pArmR", "pHead", "pChunk", "pUpper", "pLower"]),
  ],
  crawler: [
    { key: "strike", pose: { ph: 0.25, dy: 0.06, head: { dy: 0.05 }, armR: { rot: 0.2, len: 1.1, dy: 0.03 } }, ext: 2.3, pxPerR: S },
    { key: "limp", pose: { s: 0.98, head: { dy: 0.03, s: 0.94 }, armL: { rot: 0.35, len: 1.05 }, armR: { rot: -0.4, len: 1.05 } }, ext: 1.9, pxPerR: D },
    { key: "flat", pose: { s: 0.97, head: { dy: 0.06, s: 0.9, rot: 0.3 }, armL: { rot: 0.7, len: 1.1 }, armR: { rot: -0.75, len: 1.1 } }, ext: 1.9, pxPerR: D },
    { key: "flatNoArm", pose: { s: 0.97, head: { dy: 0.06, s: 0.9, rot: 0.3 }, armL: { rot: 0.7, len: 1.1 }, cut: { armR: true } }, ext: 1.9, pxPerR: D },
    { key: "flatNoHead", pose: { s: 0.97, armL: { rot: 0.7, len: 1.1 }, armR: { rot: -0.75, len: 1.1 }, cut: { neck: true } }, ext: 1.9, pxPerR: D },
    ...pieceFrames("crawler", 1.9, ["pArmR", "pHead", "pChunk"]),
  ],
  spitter: [
    { key: "strike", pose: { dy: 0.035, head: { dy: 0.06, s: 1.06 }, armL: { rot: 0.35 }, armR: { rot: -0.35 } }, ext: 2.6, pxPerR: S, glows: true },
    { key: "sag", pose: { acid: 0, s: 0.95, head: { dy: -0.02, s: 0.94 }, armL: { rot: 0.4, len: 0.9 }, armR: { rot: -0.4, len: 0.9 } }, ext: 2.6, pxPerR: D },
    { key: "heap", pose: { acid: 0, headUnder: true, s: 0.88, head: { dy: -0.04, s: 0.85, rot: 0.3 }, armL: { rot: 0.95, len: 0.78 }, armR: { rot: -0.85, len: 0.78 } }, ext: 2.6, pxPerR: D },
    { key: "heapNoArm", pose: { acid: 0, headUnder: true, s: 0.88, head: { dy: -0.04, s: 0.85, rot: 0.3 }, armL: { rot: 0.95, len: 0.78 }, cut: { armR: true } }, ext: 2.6, pxPerR: D },
    { key: "heapNoHead", pose: { acid: 0, s: 0.88, armL: { rot: 0.95, len: 0.78 }, armR: { rot: -0.85, len: 0.78 }, cut: { neck: true } }, ext: 2.6, pxPerR: D },
    // the Spitter's pieces are dead acid (dark, no glow)
    ...pieceFrames("spitter", 2.6, ["pArmR", "pHead", "pChunk", "pUpper", "pLower"], { acid: 0 }),
  ],
  brute: [
    { key: "strike", pose: { dy: 0.07, tip: 1.08, head: { dy: 0.03 }, armL: { rot: -0.42, len: 1.12 }, armR: { rot: 0.42, len: 1.12 } }, ext: 1.7, pxPerR: S },
    { key: "kneel", pose: { s: 0.93, tip: 1.15, head: { dy: -0.03, s: 0.95 }, ...SIDE(1, 0.25, 0.95) }, ext: 2.4, pxPerR: D },
    // too big to cut through, no head-off (its helmets and heads are its identity): an arm only
    ...fallFrames(0.55, 2.4, true, ["", "NoArm"]),
    ...crumpleFrames(1.7, [""], (k) => ({ shield: k === "heap" ? 0.55 : 0.2 })),
    ...pieceFrames("brute", 1.7, ["pArmR", "pChunk"]),
  ],
  bloater: [{ key: "skin", pose: { only: "skin" }, ext: 1.8, pxPerR: D }],
  // Stories 14.3 / 14.4: the approved plan's own drawings, in the order `newZombiePlan` counts them
  screamer: SCREAMER_PICS.map((p) => ({ key: p.key, pose: { model: p.key }, ext: p.ext, pxPerR: p.pxPerR })),
  riot: RIOT_PICS.map((p) => ({ key: p.key, pose: { model: p.key }, ext: p.ext, pxPerR: p.pxPerR })),
  // Stories 15.2 to 15.5
  sleeper: SLEEPER_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })),
  looter: LOOTER_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })),
  stalker: STALKER_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR, ...(p.crop ? { crop: p.crop } : {}) })),
  firefighter: FIREFIGHTER_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })),
  lineman: LINEMAN_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })), // Story 15.6
  grabber: GRABBER_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })), // Story 15.7
  chained: CHAINED_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })), // Story 15.8
  chained_dog: DOG_PICS.map((p) => ({ key: p.key, pose: { model: p.pose, ph: p.k }, ext: p.ext, pxPerR: p.pxPerR })),
};

/** The frame name of picture `key` of look `v` (`zx_<type>_<letter>_<key>`), built once per (type, look, key). */
const NAMES = new Map<string, string>();
export function animFrame(type: ZombieTypeId, v: number, key: string): string {
  const k = `${type}${v}${key}`;
  let n = NAMES.get(k);
  if (n === undefined) {
    n = `zx_${type}_${String.fromCharCode(97 + v)}_${key.toLowerCase()}`; // atlas frame names are lowercase (`atlasLayout.isFrameName`)
    NAMES.set(k, n);
  }
  return n;
}
/** The sheet of a look's attack / death pictures (one per look, apart from its walk sheet: the walk sheets stay as 9.13 made them). */
export const animSheetOf = (type: ZombieTypeId, v: number): string => `chars_${type}_${String.fromCharCode(97 + v)}_x`;
/** Story 9.5: a gore picture (a cut body or a piece) — on the look's second sheet (one 512 px sheet holds only so much). */
export const isGoreKey = (key: string): boolean => /No(Arm|Head)$/.test(key) || /^p[A-Z]/.test(key);
export const goreSheetOf = (type: ZombieTypeId, v: number): string => `chars_${type}_${String.fromCharCode(97 + v)}_g`;
/** The sheet of picture `key` of look `v`. */
export function animSheetFor(type: ZombieTypeId, v: number, key: string): string {
  // Story 15.2: the still bodies' pictures are in every run; the Sleeper's big lying and rising ones fill a sheet each
  if (type === "sleeper") return key === "body" ? BODY_SHEET : `${animSheetOf(type, v)}${/^(lie|rise(?=[1-4]))/.exec(key)?.[1] ?? ""}`;
  if (type === "looter" && key.startsWith("flee")) return `${animSheetOf(type, v)}${Number(key.slice(4)) < 5 ? "flee" : "run"}`; // Story 15.3: a second loop, on two sheets
  if (type === "looter" && key.startsWith("drop")) return `${animSheetOf(type, v)}drop`;
  if (type === "firefighter" && key.startsWith("smother")) return `${animSheetOf(type, v)}${Number(key.slice(7)) < 5 ? "cold" : "air"}`; // Story 15.5: the same
  if (type === "lineman" && key.startsWith("drain")) return `${animSheetOf(type, v)}${Number(key.slice(5)) < 5 ? "feed" : "live"}`; // Story 15.6: the same
  if (type === "stalker" && key.startsWith("blow")) return `${animSheetOf(type, v)}blow`; // 35 D: up to the hit (the rest lies with its other pictures, where there is room)
  if (type === "grabber" && /^(reach|snatch)/.test(key)) return `${animSheetOf(type, v)}open`; // Story 15.7: the warning and the snatch; a hold's two pictures
  if (type === "grabber" && /^(hold|over)/.test(key)) return `${animSheetOf(type, v)}hold`;
  if ((type === "chained" || type === "chained_dog") && key.startsWith("run")) return `${animSheetOf(type, v)}run`; // Story 15.8: a second loop
  return isGoreKey(key) ? goreSheetOf(type, v) : animSheetOf(type, v);
}
