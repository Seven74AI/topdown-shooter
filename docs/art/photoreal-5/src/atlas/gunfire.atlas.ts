/**
 * Story 9.16 (T1): the `gunfire` FX atlas page (`npm run art:fx` → `apps/client/src/render/fx/atlas/gunfire.{webp,json}`).
 *
 * The picked looks (docs/art/photoreal-decisions.md › FX group 5): MZ-A, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A, CS-A
 * (more blood), BF-G. Each block below is that look's own `bake()` (same bake calls, same seeds, same sizes), run from
 * the looks' drawing code (`../gunfire-art.ts`, `../gunfire-g-art.ts`, `../kit.ts`). The page imports the drawing code,
 * not the card modules (`gunfire.ts` / `gunfire-g.ts`): those also pull in the relit characters (the client's whole
 * character pipeline, context bodies only), which would tie this atlas's drift check to every character change.
 * A change to a picked look's drawing code fails `tools/checks/fxAtlases.test.ts` until `npm run art:fx` is rerun.
 *
 * Only the game's frames are exported (context pictures such as the whole barricade or the trap base are not FX).
 * Two fixes the story asks for, made here on the baked pictures (the looks' code is unchanged):
 *  - ML-A: the sweep frames are clipped at the weapon's range (ML-M's finding: ML-A's smear ran to 1.02 R; AC 7);
 *    the tool's crop then cuts them to the sector (ML-G's finding: half the memory).
 *  - BF-G: metal pieces for metal buildings (BF-A's `bakeChip(…, metal)`, AC 9), next to BF-G's wood splinters.
 */
import { idle, make } from "../kit";
import {
  bakeBlood,
  bakeChip,
  bakeDrop,
  bakeDust,
  bakeGlint,
  bakeMist,
  bakeMuzzle,
  bakePool,
  bakeSmear,
  bakeSmoke,
  bakeSpark,
  bakeSweep,
  slice,
  type MuzzleKind,
} from "../gunfire-art";
import { bakeBarricade, bakeBloom, bakeHand, bakeHead, bakeJaw, bakeOutline, bakePrint, bakeTail } from "../gunfire-g-art";

const DEG = Math.PI / 180;
const out: Record<string, HTMLCanvasElement> = {};
const put = (name: string, c: HTMLCanvasElement): void => {
  out[`fx_gunfire_${name}`] = c;
};

/* ---- MZ-A (gunfire.ts › mzTake): 3 flash frames per muzzle shape, the warm light pool, 2 gun-smoke wisps ---- */
const MZ_KINDS: readonly MuzzleKind[] = ["pistol", "rifle", "shotgun", "turret"];
for (const kind of MZ_KINDS) {
  for (let f = 0; f < 3; f++) put(`mz_${kind}_${f}`, bakeMuzzle(kind, f, 11 + f));
  await idle();
}
put("mz_pool_a", bakePool(64, [255, 200, 130]));
put("gunsmoke_a", bakeSmoke(48, 3));
put("gunsmoke_b", bakeSmoke(48, 9));

/* ---- SG-G (gunfire-g.ts › sgG): bloom frames, shooter light, big smoke, pellet dust ---- */
for (let f = 0; f < 3; f++) put(`sg_bloom_${f}`, bakeBloom(f, 7));
await idle();
put("sg_light_a", bakePool(64, [255, 196, 120]));
put("gunsmoke_big_a", bakeSmoke(64, 4));
put("gunsmoke_big_b", bakeSmoke(64, 8));
put("pellet_dust_a", bakeDust(40, 3));
put("pellet_dust_b", bakeDust(40, 9));
put("pellet_dust_c", bakeDust(40, 14));

/* ---- TR-G (gunfire-g.ts › trG): heads and one-frame tails, amber (players) and cyan (turret) ---- */
put("round_head_gun", bakeHead(16, null));
put("round_head_turret", bakeHead(16, [111, 227, 255]));
put("round_tail_gun", bakeTail(64, 8, null));
put("round_tail_turret", bakeTail(64, 8, [111, 227, 255]));

/* ---- HT-G (gunfire-g.ts › htG): exit-jet mist and the drops on the line (the lit flash is a tint in the game) ---- */
put("hit_mist_a", bakeMist(48, 2));
put("hit_mist_b", bakeMist(48, 7));
put("hit_drop_a", bakeDrop(16, 1));
put("hit_drop_b", bakeDrop(16, 4));
put("hit_drop_c", bakeDrop(16, 9));

/* ---- BL-G (gunfire-g.ts › blG): 3 pools + their gloss, the kill mist, the thrown drops ---- */
for (let k = 0; k < 3; k++) {
  const p = bakeBlood(11 + k * 7, 1.2, false);
  put(`blood_pool_${k}`, p.base);
  put(`blood_gloss_${k}`, p.gloss);
  await idle();
}
put("kill_mist_a", bakeMist(56, 5));
put("kill_mist_b", bakeMist(56, 12));
put("kill_mist_c", bakeMist(56, 19));
put("kill_drop_a", bakeDrop(16, 2));
put("kill_drop_b", bakeDrop(16, 6));

/* ---- BT-G (gunfire-g.ts › btG): BT-A's torso smears + gloss, the two hand prints ---- */
for (let k = 0; k < 3; k++) {
  const s = bakeSmear(5 + k * 13);
  put(`trail_smear_${k}`, s.base);
  put(`trail_gloss_${k}`, s.gloss);
}
put("hand_print_0", bakeHand(3));
put("hand_print_1", bakeHand(8));
await idle();

/* ---- ML-A (gunfire.ts › mlTake): 4 sweep frames per weapon (machete 110° × 1.8 m, axe 140° × 2.2 m), the glint ---- */
const SWEEP_PX_PER_M = 40; // bakeSweep's own scale
/** The sweep clipped at the range (nothing past R: AC 7). */
function clipped(c: HTMLCanvasElement, rangeM: number): HTMLCanvasElement {
  const o = make(c.width, c.height);
  const g = o.getContext("2d") as CanvasRenderingContext2D;
  g.beginPath();
  g.arc(c.width / 2, c.height / 2, rangeM * SWEEP_PX_PER_M, 0, Math.PI * 2);
  g.clip();
  g.drawImage(c, 0, 0);
  return o;
}
const ML_W: readonly { name: string; range: number; arc: number; heavy: boolean }[] = [
  { name: "machete", range: 1.8, arc: 110 * DEG, heavy: false },
  { name: "axe", range: 2.2, arc: 140 * DEG, heavy: true },
];
for (const m of ML_W) {
  [0.25, 0.5, 0.75, 1].forEach((f, i) => put(`sweep_${m.name}_${i}`, clipped(bakeSweep(m.range, m.arc, f, m.heavy), m.range)));
  await idle();
}
put("glint_a", bakeGlint(48));

/* ---- CS-A (gunfire.ts › csTake): the fainter wedge, spark streaks hot → red, blade light, saw blood ---- */
put("saw_wedge_a", slice(1.5, 30 * DEG, "#ffc98a", 0.11, 48));
put("spark_0", bakeSpark(0));
put("spark_1", bakeSpark(1));
put("spark_2", bakeSpark(2));
put("saw_drop_a", bakeDrop(16, 3));
put("saw_drop_b", bakeDrop(16, 8));
put("saw_light_a", bakePool(48, [255, 190, 110]));
put("saw_mist_a", bakeMist(40, 21));

/* ---- BF-G (gunfire-g.ts › bfG): outlines, mote, jaws, print, broken halves, splinters (wood + metal), dust ---- */
put("outline_repair_a", bakeOutline(2, 0.5, 0.35, [124, 255, 138], 0.07));
put("outline_upgrade_a", bakeOutline(2, 0.5, 0.35, [144, 202, 249], 0.08));
put("mote_a", bakePool(16, [190, 255, 196], 1.4));
put("trap_jaw_a", bakeJaw());
put("sold_print_a", bakePrint(2, 0.5));
put("wreck_half_0", bakeBarricade(1, 4));
put("wreck_half_1", bakeBarricade(2, 4));
await idle();
for (let k = 0; k < 6; k++) put(`splinter_wood_${k}`, bakeChip(31 + k * 5));
for (let k = 0; k < 6; k++) put(`splinter_metal_${k}`, bakeChip(31 + k * 5, true));
put("sawdust_a", bakeDust(48, 2));
put("sawdust_b", bakeDust(48, 11));
put("sawdust_c", bakeDust(48, 17));

export const frames: Record<string, HTMLCanvasElement> = out;
