/**
 * Stories 14.3 / 14.4 (and 15.2 / 15.3, the Sleeper and the Looter: `docs/art/new-zombies/src/z/`): every picture the Screamer and the Riot zombie bake beside their walk loop (the approved plan's
 * `docs/art/14-3/src/plan.ts › PICS`), and the size of their walk frames. Living poses at the game's 34 px per radius, the
 * ones only a dying body shows at half (as Story 9.4). Pure (the bake worker imports it).
 */
import type { ChainedPose } from "./chainedArt";
import type { FirefighterPose } from "./firefighterArt";
import type { GrabberPose } from "./grabberArt";
import type { LinemanPose } from "./linemanArt";
import type { LooterPose } from "./looterArt";
import type { StalkerPose } from "./stalkerArt";
import { BLOW_S, HELD_S, LET_GO_S } from "./stalkerGait";
import type { RiotKey } from "./riotArt";
import type { ScreamKey } from "./screamerArt";
import type { SleeperPose } from "./sleeperArt";

export type NewZombieType = "screamer" | "riot" | "sleeper" | "looter" | "stalker" | "firefighter" | "lineman" | "grabber" | "chained" | "chained_dog";
export const isNewZombie = (t: string): t is NewZombieType => t === "screamer" || t === "riot" || t === "sleeper" || t === "looter" || t === "stalker" || t === "firefighter" || t === "lineman" || t === "grabber" || t === "chained" || t === "chained_dog";

/** Looks per type: SC-A, SC-C; RZ-A, RZ-C (designer 2026-12-24: "A, AB, AB"); SL-B, SL-C; LO-A, LO-B, LO-C; ST-A, ST-B; FF-A, FF-B, FF-C; LM-D, LM-H, LM-I; GR-B, GR-C; RP-A, RP-B, RP-C (two bodies each: look = pair × 2 + body), then the owners of DG-A, DG-B, DG-C; their dogs. */
export const NEW_ZOMBIE_LOOKS: Readonly<Record<NewZombieType, number>> = { screamer: 2, riot: 2, sleeper: 2, looter: 3, stalker: 2, firefighter: 3, lineman: 3, grabber: 2, chained: 9, chained_dog: 3 };
/** Half-size of their walk frame, in drawing radii. */
export const NEW_ZOMBIE_EXTENT_R: Readonly<Record<NewZombieType, number>> = { screamer: 1.7, riot: 1.5, sleeper: 1.8, looter: 1.9, stalker: 2.4, firefighter: 2.15, lineman: 2.47, grabber: 3.5, chained: 1.7, chained_dog: 2.2 };
/** Story 15.5: the density of the Firefighter's walk (px per radius; the others' is 34): FF-C's loose hose makes his pictures wide, and so his sheet holds no more pixels than a full 512 × 512. 91 px/m: more than a phone shows. */
export const FIREFIGHTER_WALK_PX_PER_R = 32;
/** Story 15.6: the Lineman's walk: the cable he drags makes his pictures wide, and his sheet too holds no more pixels than a full 512 × 512 (81 px/m). */
export const LINEMAN_WALK_PX_PER_R = 28.5;
/** Story 15.7: the Grabber: its arms reach 1.2 m ahead of it, so its snatch and its slip hold their sheets to 512 × 512 at this (66 px/m); closer, where you look at it longest, more (`GRABBER_PICS`). */
export const GRABBER_PX_PER_R = 23;
/** The part of a square picture that is kept, in radii from its middle, facing +x. */
export interface Crop {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}
/** Choice 27 B (designer 2026-12-25, "a sharper walk"): his walk fills a third of its square (long arms ahead, nothing behind): only that part goes into the sheet, at the density of every other zombie (97 px/m, it was 57) and in no more memory. */
export const walkCrop = (t: string): Crop | undefined => (t === "grabber" ? GRABBER_WALK_CROP : t === "stalker" ? STALKER_RUN_CROP : undefined);
const GRABBER_WALK_CROP: Crop = { x0: -1.38, y0: -1.617, x1: 3.5, y1: 1.617 };
/** Story 15.8: the dog is long: its trot too holds its sheet to 512 × 512 (80 px/m). */
export const DOG_WALK_PX_PER_R = 28;
/** The px per radius of a walk loop drawn at another density than the others (undefined: theirs). */
export const walkPxPerR = (t: string): number | undefined => (t === "firefighter" ? FIREFIGHTER_WALK_PX_PER_R : t === "lineman" ? LINEMAN_WALK_PX_PER_R : t === "chained_dog" ? DOG_WALK_PX_PER_R : undefined);
/**
 * The radius (m) each type is drawn at: the drawings are in real metres. The Riot zombie's 0.42 m is the plan's (his shoulders and
 * shield are wider than the 0.35 m body the simulation moves through doors).
 */
export const NEW_ZOMBIE_DRAW_R_M: Readonly<Record<NewZombieType, number>> = { screamer: 0.35, riot: 0.42, sleeper: 0.35, looter: 0.35, stalker: 0.35, firefighter: 0.35, lineman: 0.35, grabber: 0.35, chained: 0.35, chained_dog: 0.35 };

export interface NewZombiePic<K extends string = ScreamKey | RiotKey | SleeperKey | LooterKey | StalkerKey | FirefighterKey | LinemanKey | GrabberKey | ChainedKey> {
  readonly key: K;
  /** Frame half-size in radii, density (px per radius). */
  readonly ext: number;
  readonly pxPerR: number;
  /** Only this part of the square is kept (Choice 27 B). */
  readonly crop?: Crop;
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

/** A Looter picture: the pose and its number in it. Its walk is the page's `sneak`. */
export type LooterKey = `${"steal" | "flee" | "death" | "drop"}${number}`;
export interface LooterPic extends NewZombiePic<LooterKey> {
  readonly pose: LooterPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const lo = (key: LooterKey, pose: LooterPose, k: number, ext: number, pxPerR = LIVE): LooterPic => ({ key, pose, k, ext, pxPerR });
/** The page's frames, less the first of the theft (it stands there as it sneaks) and the first of the fall (as it runs). */
export const LOOTER_PICS: readonly LooterPic[] = [
  ...[2.65, 2.7, 2.25, 2.2, 2.3].map((ext, i) => lo(`steal${i + 1}`, "steal", (i + 1) / 5, ext)),
  ...Array.from({ length: 10 }, (_, i) => lo(`flee${i}`, "flee", i / 10, 2.35)),
  ...[2.3, 2.5, 2.6, 2.6].map((ext, i) => lo(`death${i + 1}`, "death", (i + 1) / 4, ext, DEAD)),
  ...[2.0, 2.2, 2.5, 2.5].map((ext, i) => lo(`drop${i + 1}`, "drop", (i + 1) / 4, ext, DEAD)), // the same fall with an empty bag
];

/** A Stalker picture: the pose and its number in it. Its walk is the page's `run`. */
export type StalkerKey = "still" | "near" | `${"blow" | "after" | "legs" | "death"}${number}`;
export interface StalkerPic extends NewZombiePic<StalkerKey> {
  readonly pose: StalkerPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const st = (key: StalkerKey, pose: StalkerPose, k: number, ext: number, pxPerR = LIVE, crop?: Crop): StalkerPic => ({ key, pose, k, ext, pxPerR, ...(crop ? { crop } : {}) });
/** Pictures of the blow (up to the hit), of the hands letting go after it, and of the legs' loop (they never fade into each other: as it runs a new one comes every 19 ms). */
export const STALKER_BLOWS = 14;
export const STALKER_AFTERS = 3;
export const STALKER_LEGS = 20;
/** The moment (s after the hit) picture `after<i>` shows. */
export const stalkerAfterS = (i: number): number => HELD_S + ((LET_GO_S - HELD_S) * i) / (STALKER_AFTERS + 1);
// (what is behind it in these is ST-B's drip bag)
const STALKER_RUN_CROP: Crop = { x0: -2.4, y0: -1.1, x1: 2, y1: 1.35 };
const BLOW_CROP: Crop = { x0: -2.35, y0: -1.38, x1: 2, y1: 1.38 };
const LEGS_CROP: Crop = { x0: -1.35, y0: -0.68, x1: 1.22, y1: 0.68 };
/**
 * Watched, watched from close by, the blow, the fall (less its first picture: it stands there as it is). The blow is two pictures on
 * each other (designer 2026-12-25, 35 D): `legs`, which follow its real steps, and the body over them (`blow`, `after`).
 */
export const STALKER_PICS: readonly StalkerPic[] = [
  st("still", "still", 0, 1.65),
  st("near", "near", 0, 1.9),
  ...Array.from({ length: STALKER_BLOWS }, (_, i) => st(`blow${i + 1}`, "blow", (i + 1) / STALKER_BLOWS, 2.4, LIVE, BLOW_CROP)),
  ...Array.from({ length: STALKER_AFTERS }, (_, i) => st(`after${i + 1}`, "blow", 1 + stalkerAfterS(i + 1) / BLOW_S, 2.4, LIVE, BLOW_CROP)),
  ...Array.from({ length: STALKER_LEGS }, (_, i) => st(`legs${i}`, "legs", i / STALKER_LEGS, 2.4, LIVE, LEGS_CROP)),
  ...[1.65, 1.8, 2, 2.15, 2.4].map((ext, i) => st(`death${i + 1}`, "death", (i + 1) / 5, ext, DEAD)),
];

/** A Firefighter picture: the pose and its number in it. */
export type FirefighterKey = `${"smother" | "strike" | "death"}${number}`;
export interface FirefighterPic extends NewZombiePic<FirefighterKey> {
  readonly pose: FirefighterPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const ff = (key: FirefighterKey, pose: FirefighterPose, k: number, ext: number, pxPerR = LIVE): FirefighterPic => ({ key, pose, k, ext, pxPerR });
/** The page's frames, less the first of the strike and the first of the fall: he stands there as he walks. The smother is a second walk loop. */
export const FIREFIGHTER_PICS: readonly FirefighterPic[] = [
  ...Array.from({ length: 10 }, (_, i) => ff(`smother${i}`, "smother", i / 10, 2.35)),
  ...[2.3, 2.05, 1.7, 1.75].map((ext, i) => ff(`strike${i + 1}`, "strike", (i + 1) / 4, ext)),
  ...[2.2, 2.05, 2.2, 2.15, 2.05, 2.0, 1.95, 1.95].map((ext, i) => ff(`death${i + 1}`, "death", (i + 1) / 8, ext, DEAD)),
];

/** A Lineman picture: the pose and its number in it. */
export type LinemanKey = `${"drain" | "strike" | "death"}${number}`;
export interface LinemanPic extends NewZombiePic<LinemanKey> {
  readonly pose: LinemanPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const lm = (key: LinemanKey, pose: LinemanPose, k: number, ext: number, pxPerR = LIVE): LinemanPic => ({ key, pose, k, ext, pxPerR });
/** The page's frames, less the first of the strike and the first of the fall: he stands there as he walks. Feeding is a second walk loop. */
export const LINEMAN_PICS: readonly LinemanPic[] = [
  ...Array.from({ length: 10 }, (_, i) => lm(`drain${i}`, "drain", i / 10, 2.45)),
  ...[2.45, 2.4, 2.3, 2.25].map((ext, i) => lm(`strike${i + 1}`, "strike", (i + 1) / 4, ext)),
  ...[2.45, 2.45, 2.4, 2.4, 2.4, 2.4, 2.45, 2.4, 2.4].map((ext, i) => lm(`death${i + 1}`, "death", (i + 1) / 9, ext, DEAD)),
];

/** A Grabber picture: the pose and its number in it. */
export type GrabberKey = `${"reach" | "snatch" | "hold" | "over" | "slip" | "death"}${number}`;
export interface GrabberPic extends NewZombiePic<GrabberKey> {
  readonly pose: GrabberPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const gr = (key: GrabberKey, pose: GrabberPose, k: number, ext: number, pxPerR: number): GrabberPic => ({ key, pose, k, ext, pxPerR });
/** The two pictures of a hold have one size: they lie on each other. */
export const HOLD_EXT = 2.98;
const HOLD_PX_PER_R = 28;
/**
 * The page's frames, less the first of the warning and of the fall (it stands there as it walks), of the snatch (the warning's last)
 * and of the slip (the hold). `hold`: its body and one arm, under the player; `over`: the other arm, the hand and the head, over them. The page's six are four: it squeezes and lets go through the same ones.
 */
export const GRABBER_PICS: readonly GrabberPic[] = [
  ...[1, 2, 3, 4, 5].map((i) => gr(`reach${i}`, "reach", i / 5, 3.15, 26)),
  ...[3.05, 3.65, 3.55, 3.05].map((ext, i) => gr(`snatch${i + 1}`, "snatch", (i + 1) / 4, ext, GRABBER_PX_PER_R)),
  ...[0, 1, 2, 3].map((i) => gr(`hold${i}`, "hold", i / 6, HOLD_EXT, HOLD_PX_PER_R)),
  ...[0, 1, 2, 3].map((i) => gr(`over${i}`, "holdover", i / 6, HOLD_EXT, HOLD_PX_PER_R)),
  ...[3.42, 3.72, 3.25, 2.9].map((ext, i) => gr(`slip${i + 1}`, "slip", (i + 1) / 4, ext, GRABBER_PX_PER_R)),
  ...[3.62, 3.42, 3.46, 3.56].map((ext, i) => gr(`death${i + 1}`, "death", (i + 1) / 4, ext, DEAD)),
];

/** A picture of one of the Chained (Story 15.8): the pose and its number in it. */
export type ChainedKey = `${"rage" | "run" | "death"}${number}`;
export interface ChainedPic extends NewZombiePic<ChainedKey> {
  readonly pose: ChainedPose;
  /** How far into the pose (0 to 1). */
  readonly k: number;
}
const cn = (key: ChainedKey, pose: ChainedPose, k: number, ext: number, pxPerR: number): ChainedPic => ({ key, pose, k, ext, pxPerR });
/** The berserk run (px per radius): ten pictures for each of nine bodies, seen for a few seconds at 4 m/s. 74 px/m: as sharp as a phone shows. */
const CHAINED_RUN_PX_PER_R = 26;
/** The dog's gallop is longer still: four pictures in a row of its sheet (71 px/m). */
const DOG_RUN_PX_PER_R = 25;
/** The page's frames, less the first of the warning and of the fall (it stands there as it walks): a person's, and in the same order the dog's. */
const chainedPics = (rage: number, run: number, runPxPerR: number, dead: number): readonly ChainedPic[] => [
  ...[1, 2, 3, 4].map((i) => cn(`rage${i}`, "rage", i / 4, rage, LIVE)),
  ...Array.from({ length: 10 }, (_, i) => cn(`run${i}`, "berserk", i / 10, run, runPxPerR)),
  ...[1, 2, 3, 4].map((i) => cn(`death${i}`, "dead", i / 4, dead, DEAD)),
];
export const CHAINED_PICS = chainedPics(2.15, 2.2, CHAINED_RUN_PX_PER_R, 2.8);
export const DOG_PICS = chainedPics(2.2, 2.45, DOG_RUN_PX_PER_R, 2.2);
