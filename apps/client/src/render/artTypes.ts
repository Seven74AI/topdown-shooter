import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";

/**
 * PLACEHOLDER (Stories 14.3 / 14.4: the rules landed before the designer picked the looks). The two new zombies have no
 * art, animation or sounds of their own yet: a Screamer is drawn as a tinted Walker, a Riot zombie as the Brute's riot
 * look (BR1) at its own size. Every art table is keyed by `ArtType`. When the real art lands, add the type here, let the
 * compiler list the tables to fill, and remove it from `DRAWN_AS`.
 */
export type ArtType = Exclude<ZombieTypeId, "screamer" | "riot">;
/** The types with art of their own, in `ZOMBIE_TYPES` order (so an art index is the type's own index). */
export const ART_TYPES: readonly ArtType[] = ["walker", "crawler", "runner", "spitter", "brute", "bloater"];
const DRAWN_AS: Readonly<Record<"screamer" | "riot", ArtType>> = { screamer: "walker", riot: "brute" };
/** The art (`ART_TYPES` index) of each `ZOMBIE_TYPES` index. */
export const ART_INDEX: readonly number[] = ZOMBIE_TYPES.map((t) => ART_TYPES.indexOf(t === "screamer" || t === "riot" ? DRAWN_AS[t] : t));
/** The placeholder Screamer's tint (multiplied over the Walker), and the Brute look (BR1, riot gear) of the Riot zombie. */
export const SCREAMER_TINT = 0xd9b3ff;
export const RIOT_BRUTE_LOOK = 0;
