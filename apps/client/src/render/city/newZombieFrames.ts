/**
 * Stories 14.3 / 14.4: every picture the Screamer and the Riot zombie bake beside their walk loop (the approved plan's
 * `docs/art/14-3/src/plan.ts › PICS`), and the size of their walk frames. Living poses at the game's 34 px per radius, the
 * ones only a dying body shows at half (as Story 9.4). Pure (the bake worker imports it).
 */
import type { RiotKey } from "./riotArt";
import type { ScreamKey } from "./screamerArt";

export type NewZombieType = "screamer" | "riot";
export const isNewZombie = (t: string): t is NewZombieType => t === "screamer" || t === "riot";

/** Looks per type: SC-A, SC-C; RZ-A, RZ-C (designer 2026-12-24: "A, AB, AB"). */
export const NEW_ZOMBIE_LOOKS = 2;
/** Half-size of their walk frame, in drawing radii. */
export const NEW_ZOMBIE_EXTENT_R: Readonly<Record<NewZombieType, number>> = { screamer: 1.7, riot: 1.5 };
/**
 * The radius (m) each type is drawn at: the drawings are in real metres. The Riot zombie's 0.42 m is the plan's (his shoulders and
 * shield are wider than the 0.35 m body the simulation moves through doors).
 */
export const NEW_ZOMBIE_DRAW_R_M: Readonly<Record<NewZombieType, number>> = { screamer: 0.35, riot: 0.42 };

export interface NewZombiePic<K extends string = ScreamKey | RiotKey> {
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
