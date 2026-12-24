/**
 * Stories 14.3 / 14.4 (and 15.2, the Sleeper: `docs/art/new-zombies/src/z/sleeper.ts`): every picture the Screamer and the Riot zombie bake beside their walk loop (the approved plan's
 * `docs/art/14-3/src/plan.ts › PICS`), and the size of their walk frames. Living poses at the game's 34 px per radius, the
 * ones only a dying body shows at half (as Story 9.4). Pure (the bake worker imports it).
 */
import type { RiotKey } from "./riotArt";
import type { ScreamKey } from "./screamerArt";
import type { SleeperPose } from "./sleeperArt";

export type NewZombieType = "screamer" | "riot" | "sleeper";
export const isNewZombie = (t: string): t is NewZombieType => t === "screamer" || t === "riot" || t === "sleeper";

/** Looks per type: SC-A, SC-C; RZ-A, RZ-C (designer 2026-12-24: "A, AB, AB"); SL-B, SL-C. */
export const NEW_ZOMBIE_LOOKS = 2;
/** Half-size of their walk frame, in drawing radii. */
export const NEW_ZOMBIE_EXTENT_R: Readonly<Record<NewZombieType, number>> = { screamer: 1.7, riot: 1.5, sleeper: 1.8 };
/**
 * The radius (m) each type is drawn at: the drawings are in real metres. The Riot zombie's 0.42 m is the plan's (his shoulders and
 * shield are wider than the 0.35 m body the simulation moves through doors).
 */
export const NEW_ZOMBIE_DRAW_R_M: Readonly<Record<NewZombieType, number>> = { screamer: 0.35, riot: 0.42, sleeper: 0.35 };

export interface NewZombiePic<K extends string = ScreamKey | RiotKey | SleeperKey> {
  readonly key: K;
  /** Frame half-size in radii, density (px per radius). */
  readonly ext: number;
  readonly pxPerR: number;
}
const LIVE = 34;
const DEAD = 17;
const pic = <K extends string>(key: K, ext: number, pxPerR: number): NewZombiePic<K> => ({ key, ext, pxPerR });

export const SCREAMER_PICS: readonly NewZombiePic<ScreamKey>[] = [
  ...(["strike", "inhale", "warn", "scream"] as const).map((k) => pic(k, 1.7, LIVE)),
  pic("sag", 1.7, DEAD),
  pic("heap", 1.8, DEAD), // the plan's 1.7 clipped a pixel at the steward's hand
];
export const RIOT_PICS: readonly NewZombiePic<RiotKey>[] = [
  pic("pull", 1.6, LIVE), // the plan's 1.5 clipped two pixels off the police baton's tip
  ...(["shove", "brace", "flinch"] as const).map((k) => pic(k, 1.5, LIVE)),
  pic("kneel", 1.6, DEAD), // the same tip
  // the shield tips over ahead of him: the lying body is long
  ...(["tip", "fall", "down"] as const).map((k) => pic(k, 3.4, DEAD)),
];

/** A Sleeper picture: the pose and its number in it. */
export type SleeperKey = "body" | "bed" | `${"lie" | "rise" | "strike" | "death"}${number}`;
export interface SleeperPic extends NewZombiePic<SleeperKey> {
  readonly pose: SleeperPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const sl = (key: SleeperKey, pose: SleeperPose, k: number, ext: number, pxPerR = LIVE): SleeperPic => ({ key, pose, k, ext, pxPerR });
/** Half-size of every lying picture (radii): one frame, so a hand that jerks moves nothing else by a pixel. */
export const LYING_EXT = 3.05;
/**
 * The page's frames, less the ones that are another picture: at rest it is the still `body` itself, it starts to get up from it,
 * and the last frame of getting up, the first of the strike and the first of the fall are the walk's first picture.
 */
export const SLEEPER_PICS: readonly SleeperPic[] = [
  sl("body", "body", 0, LYING_EXT),
  // the hand: thrown, sinking, the weaker jerk, nearly down (the page's 0.15 and 0.1 of the throw share one)
  ...[2, 3, 5, 6].map((f, i) => sl(`lie${i + 1}`, "lie", f / 10, LYING_EXT)),
  ...[3, 2.95, 2.85, 2.5, 2.2, 1.7, 1.65].map((ext, i) => sl(`rise${i + 1}`, "rise", (i + 1) / 8, ext)),
  ...[1.65, 1.7, 2.15].map((ext, i) => sl(`strike${i + 1}`, "strike", (i + 1) / 3, ext)),
  ...[1.7, 1.75, 2.3, LYING_EXT].map((ext, i) => sl(`death${i + 1}`, "death", (i + 1) / 4, ext, DEAD)),
  sl("bed", "bed", 0, 2.8),
];
/** The still bodies' sheet: in every run, whatever its cast. */
export const BODY_SHEET = "chars_bodies";
