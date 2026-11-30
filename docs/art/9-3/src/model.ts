/**
 * Story 9.3 proposal: the survivor's poses, drawn with the game's own part code (`survivorParts.ts`,
 * `weaponArt.ts`), facing +x, centred on the body, `r` = collision radius in px (the game's units).
 *
 * DESIGN BRIEF (dead-city-model §1): ONE driving idea
 *
 *   "A scared civilian who taught themself to fight: they hold on to the weapon with both hands, close to the
 *    body, and they look at what their hands are doing."
 *
 * Every element follows from it:
 * - ARMS: two-segment arms (shoulder → elbow → hand) that always end ON the weapon. Elbows stay in (a beginner
 *   protects the weapon), so arms bend outward only a little. Length 0.62 + 0.62 r (a real arm is ~1.5 r; today's
 *   one-piece arm is 0.98 r and reaches nothing). Sleeves in the look's top colour, the same width as today
 *   (0.30 r upper, 0.27 r forearm; the bulky puffer +0.06 r, its quilted look). The arms get the parts' grey
 *   outline (today they are a plain stroke hidden under the jacket; a posed arm crossing the jacket needs an edge),
 *   and the upper arm is clipped by the torso's own shape, so the shoulder is always covered by the jacket.
 * - HANDS: skin-coloured, the look's skin, an oval along the forearm. Both hands on every weapon except the
 *   machete (one-handed by nature: the free hand is up, fending). A reload is a hand's job: the support hand goes
 *   to the belt and back, carrying the magazine / shell / round / canister (a small shared picture under the hand).
 * - SHOULDERS (torso): long guns blade the torso (left shoulder forward, +0.38 rad) so the stock meets the right
 *   side; pistol square and hunched forward (+0.06 r): the "TV stance" a civilian learned; melee winds the
 *   torso back at the guard and throws it through the strike. The torso picture never changes: the game turns it.
 * - HEAD: its own picture (skin, hair, headgear), turned by the game: down the sights when aiming, DOWN AT THE
 *   HANDS for the whole reload (the read: "I'm busy"), away from the heat when the flame is on, toward the reviver
 *   when downed. The propeller layer rides on the head.
 * - THE WEAPON'S OWN FRAME: the game's held art, unchanged, one shared picture per weapon, moved and turned per
 *   pose (recoil kick, reload cant, melee swing). Detail on the weapon stays in its frame (dead-city-model §6).
 *   The flamethrower's back tanks become their own picture (they belong to the torso, not to the recoil).
 * - BACK-SLUNG SECOND WEAPON: not drawn today; option SL-B shows it (a choice, see the page).
 * - FEET: option WK-B: two shoes peeking under the torso, stepping with the distance walked.
 * - DOWNED: sits slumped, knees up, one hand pressed on the wound, the other arm out and waving for help on the
 *   revive ring's beat (2 pulses per wave); the weapon lies on the ground at the right hand. Weak = dim: in the
 *   last 5 s the wave stops and the arm falls to the lap.
 *
 * Outline: the game's grey see-through outline (`CHAR.outline`, width `max(1, 0.08 r)`), untouched.
 */
import { CHAR, ell, circle, rrect, shade } from "../../../../apps/client/src/render/city/spriteArt";
import { PART_COLOURS, drawHair, drawHead, drawPack, drawSkin, drawTop, outlineWidth, partColour } from "../../../../apps/client/src/render/city/survivorParts";
import { stageDim, type ResolvedLook } from "../../../../apps/client/src/render/city/survivorLook";
import { WEAPON_ART, WEAPON_BACK_ART, drawChainsawRunning } from "../../../../apps/client/src/render/city/weaponArt";

export type G = CanvasRenderingContext2D;
export type V = readonly [number, number];

/* ================================================================================================
 * Weapons and families
 * ================================================================================================ */

export type Family = "pistol" | "smg" | "rifle" | "machete" | "axe" | "chainsaw" | "flame_ft" | "flame_gt" | "launcher";
/** The story's six families → the pose sets (a family may need two sets: the machete is one-handed, the axe two). */
export const FAMILY_OF: Readonly<Record<string, Family>> = {
  pistol: "pistol",
  smg: "smg",
  assault_rifle: "rifle",
  shotgun: "rifle",
  hunting_rifle: "rifle",
  machete: "machete",
  fire_axe: "axe",
  chainsaw: "chainsaw",
  flamethrower: "flame_ft",
  gas_torch: "flame_gt",
  grenade_launcher: "launcher",
};
export const STORY_FAMILY: Readonly<Record<Family, string>> = {
  pistol: "1 pistol",
  smg: "2 two-handed gun",
  rifle: "2 two-handed gun",
  machete: "3 melee",
  axe: "3 melee",
  chainsaw: "4 chainsaw",
  flame_ft: "5 flamethrower / gas torch",
  flame_gt: "5 flamethrower / gas torch",
  launcher: "6 launcher",
};
export const WEAPONS = ["pistol", "smg", "assault_rifle", "shotgun", "hunting_rifle", "machete", "fire_axe", "chainsaw", "flamethrower", "gas_torch", "grenade_launcher"] as const;
export type WeaponId = (typeof WEAPONS)[number];
export const WEAPON_NAME: Readonly<Record<WeaponId, string>> = {
  pistol: "Pistol",
  smg: "SMG",
  assault_rifle: "Assault Rifle",
  shotgun: "Shotgun",
  hunting_rifle: "Hunting Rifle",
  machete: "Machete",
  fire_axe: "Fire Axe",
  chainsaw: "Chainsaw",
  flamethrower: "Flamethrower",
  gas_torch: "Gas torch",
  grenade_launcher: "Grenade Launcher",
};

/* ---------------- held art the game lacks (WA-A): pistol, SMG, Hunting Rifle, Machete ----------------
 * Today these four draw the survivor's plain gun bar (`drawSurvivorGun` without `heldGun`): a 1.75 r (0.7 m) black
 * bar, the same for a pistol and a machete. Drawn here top-down from their approved side icons (S1, H2, M2), in the
 * held art's own style (`weaponArt.ts › heldPart`: flat fill, 0.05 r dark outline, a glint on the lit −y edge). */
const H_OUT = "rgba(6,6,6,0.85)";
type PathFn = (c: G) => void;
function hp(c: G, r: number, path: PathFn, fill: string): void {
  c.beginPath();
  path(c);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = Math.max(1, r * 0.05);
  c.strokeStyle = H_OUT;
  c.stroke();
}
function glint(c: G, r: number, x0: number, x1: number, y: number, a = 0.4): void {
  c.strokeStyle = `rgba(190,205,225,${a})`;
  c.lineWidth = Math.max(0.8, r * 0.03);
  c.lineCap = "butt";
  c.beginPath();
  c.moveTo(r * x0, r * y);
  c.lineTo(r * x1, r * y);
  c.stroke();
}
const box = (r: number, x: number, y: number, w: number, h: number, rad: number): PathFn => (q) => rrect(q, r * x, r * y, r * w, r * h, r * rad);
/** Pistol: a full-size service pistol seen from above, 0.5 r (0.2 m) slide, muzzle at 1.48 r. */
function heldPistol(c: G, r: number): void {
  hp(c, r, box(r, 0.86, -0.1, 0.24, 0.2, 0.06), "#202226"); // grip frame + beavertail (under the hands)
  hp(c, r, box(r, 0.96, -0.085, 0.52, 0.17, 0.04), "#2a2d31"); // slide
  c.fillStyle = "rgba(0,0,0,0.55)";
  for (let i = 0; i < 4; i++) c.fillRect(r * (0.99 + i * 0.035), -r * 0.07, Math.max(1, r * 0.015), r * 0.14); // rear serrations (soft, wide)
  glint(c, r, 1.02, 1.44, -0.06);
  hp(c, r, box(r, 1.43, -0.035, 0.06, 0.07, 0.02), "#17181a"); // muzzle crown
}
/** SMG (S1): folding wire stock, compact receiver, short perforated barrel jacket, muzzle 1.6 r. */
function heldSmg(c: G, r: number): void {
  c.strokeStyle = "#34373b";
  c.lineWidth = r * 0.06;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(r * 0.1, -r * 0.08);
  c.lineTo(r * 0.5, -r * 0.06);
  c.moveTo(r * 0.1, r * 0.08);
  c.lineTo(r * 0.5, r * 0.06);
  c.stroke();
  hp(c, r, box(r, 0.06, -0.11, 0.07, 0.22, 0.02), "#2b2d31"); // butt plate
  hp(c, r, box(r, 0.48, -0.11, 0.72, 0.22, 0.05), "#26282c"); // receiver
  hp(c, r, box(r, 1.18, -0.075, 0.36, 0.15, 0.04), "#303338"); // barrel jacket
  c.fillStyle = "rgba(0,0,0,0.6)";
  for (let x = 1.24; x < 1.5; x += 0.08) {
    c.beginPath();
    c.arc(r * x, 0, Math.max(0.6, r * 0.028), 0, Math.PI * 2);
    c.fill();
  }
  hp(c, r, box(r, 1.52, -0.04, 0.08, 0.08, 0.02), "#17181a");
  glint(c, r, 0.52, 1.16, -0.08);
}
/** Hunting Rifle (H2 lever action): walnut stock and forend, blued receiver, long barrel + magazine tube, 2.35 r. */
function heldHuntingRifle(c: G, r: number): void {
  const W = "#6a4122";
  hp(c, r, (q) => {
    q.moveTo(r * 0.04, -r * 0.13);
    q.lineTo(r * 0.7, -r * 0.08);
    q.lineTo(r * 0.7, r * 0.08);
    q.lineTo(r * 0.04, r * 0.13);
    q.quadraticCurveTo(r * 0.0, 0, r * 0.04, -r * 0.13);
    q.closePath();
  }, W);
  hp(c, r, box(r, 0.68, -0.1, 0.4, 0.2, 0.04), "#2a2d31"); // receiver
  hp(c, r, box(r, 1.06, -0.055, 1.3, 0.11, 0.03), "#24272b"); // barrel + tube
  hp(c, r, box(r, 1.1, -0.09, 0.46, 0.18, 0.07), W); // forend
  hp(c, r, box(r, 2.3, -0.06, 0.06, 0.12, 0.02), "#1a1b1e"); // muzzle band
  glint(c, r, 0.72, 1.04, -0.075);
  glint(c, r, 1.6, 2.28, -0.035, 0.3);
}
/** Machete (M2 panga): black grip, wide steel blade with the panga's angled tip, flat to the camera; 1.95 r. */
function heldMachete(c: G, r: number): void {
  hp(c, r, box(r, -0.02, -0.07, 0.38, 0.14, 0.06), "#1d1e21"); // grip
  hp(c, r, box(r, 0.33, -0.11, 0.06, 0.22, 0.02), "#2a2c30"); // guard
  hp(c, r, (q) => {
    q.moveTo(r * 0.38, -r * 0.075);
    q.lineTo(r * 1.45, -r * 0.09);
    q.quadraticCurveTo(r * 1.8, -r * 0.1, r * 1.98, -r * 0.2);
    q.quadraticCurveTo(r * 2.0, r * 0.08, r * 1.75, r * 0.2);
    q.quadraticCurveTo(r * 1.1, r * 0.22, r * 0.38, r * 0.085);
    q.closePath();
  }, "#7c8188");
  // the grind toward the edge (+y), soft (dead-city-model §4: no hard specks)
  c.fillStyle = "rgba(20,24,30,0.22)";
  c.beginPath();
  c.moveTo(r * 0.4, r * 0.02);
  c.quadraticCurveTo(r * 1.1, r * 0.08, r * 1.8, r * 0.1);
  c.quadraticCurveTo(r * 1.1, r * 0.2, r * 0.4, r * 0.08);
  c.closePath();
  c.fill();
  glint(c, r, 0.5, 1.4, -0.06, 0.45);
}
export const NEW_HELD: Readonly<Record<string, (c: G, r: number) => void>> = { pistol: heldPistol, smg: heldSmg, hunting_rifle: heldHuntingRifle, machete: heldMachete };
/** Today's plain gun bar (what the game draws for the four weapons above). */
export function plainBar(c: G, r: number): void {
  c.fillStyle = CHAR.gun;
  rrect(c, r * 0.3, -r * 0.13, r * 1.75, r * 0.26, 1);
  c.fill();
}

/** The weapon's held picture at identity (the shared frame), with or without the gas torch's canister. */
export function drawWeapon(c: G, r: number, w: string, opts: { running?: boolean; noCan?: boolean; wa?: "A" | "B" } = {}): void {
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
  if (w === "chainsaw" && opts.running) drawChainsawRunning(c, "held", r);
  else if (WEAPON_ART[w]) {
    if (w === "gas_torch" && opts.noCan) drawGasTorchNoCan(c, r);
    else (WEAPON_ART[w] as (c: G, v: "held", s: number) => void)(c, "held", r);
  } else if (opts.wa !== "B" && NEW_HELD[w]) (NEW_HELD[w] as (c: G, r: number) => void)(c, r);
  else plainBar(c, r);
  c.restore();
}
/** The gas torch without its canister (the reload's middle): the game's art with the red canister area left out. */
function drawGasTorchNoCan(c: G, r: number): void {
  c.save();
  c.beginPath();
  c.rect(-r * 3, -r * 3, r * 6, r * 6);
  c.roundRect(r * 0.6, r * 0.0, r * 1.0, r * 0.44, r * 0.17);
  c.clip("evenodd");
  (WEAPON_ART.gas_torch as (c: G, v: "held", s: number) => void)(c, "held", r);
  c.restore();
  // the bare fitting where the canister screws on
  hp(c, r, box(r, 0.6, 0.04, 0.14, 0.18, 0.04), "#8f9399");
}
/** The flamethrower's back tanks as their own picture (today they are inside the gun frame). */
export function drawBackPiece(c: G, r: number, w: string): void {
  const back = WEAPON_BACK_ART[w];
  if (!back) return;
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
  back(c, r);
  c.restore();
}
/** Where the game's shot and muzzle flash start: radius + MUZZLE_OFFSET_M = 0.5 m = 1.25 r ahead of the centre. */
export const GAME_MUZZLE_R = 1.25;
/** The drawn muzzle of each weapon's held art (r, along +x at identity). */
export const MUZZLE_R: Readonly<Record<string, number>> = { pistol: 1.48, smg: 1.6, assault_rifle: 2.3, shotgun: 2.13, hunting_rifle: 2.36, grenade_launcher: 1.9, flamethrower: 2.27, gas_torch: 2.3, plain: 2.05 };

/* ---------------- loose items in a hand ---------------- */
export type Item = "pmag" | "rmag" | "shell" | "round" | "grenade" | "canister";
export function drawItem(c: G, r: number, it: Item): void {
  c.save();
  c.lineJoin = "round";
  if (it === "pmag") hp(c, r, box(r, -0.08, -0.05, 0.16, 0.1, 0.03), "#1e2023");
  else if (it === "rmag") {
    hp(c, r, (q) => {
      q.moveTo(-r * 0.18, -r * 0.06);
      q.quadraticCurveTo(0, -r * 0.1, r * 0.2, -r * 0.03);
      q.lineTo(r * 0.2, r * 0.06);
      q.quadraticCurveTo(0, -r * 0.01, -r * 0.18, r * 0.05);
      q.closePath();
    }, "#2a2c30");
  } else if (it === "shell") {
    hp(c, r, box(r, -0.1, -0.045, 0.16, 0.09, 0.03), "#8e2a22");
    hp(c, r, box(r, 0.05, -0.05, 0.06, 0.1, 0.02), "#b8963e");
  } else if (it === "round") {
    hp(c, r, box(r, -0.1, -0.03, 0.17, 0.06, 0.02), "#b8963e");
    hp(c, r, box(r, 0.06, -0.02, 0.06, 0.04, 0.02), "#7a5a2c");
  } else if (it === "grenade") {
    hp(c, r, box(r, -0.1, -0.1, 0.2, 0.2, 0.1), "#5f6a3a");
    hp(c, r, box(r, -0.13, -0.08, 0.06, 0.16, 0.02), "#b8963e");
  } else if (it === "canister") {
    hp(c, r, box(r, -0.24, -0.16, 0.48, 0.32, 0.15), "#9a2a1f");
    hp(c, r, box(r, 0.2, -0.06, 0.08, 0.12, 0.03), "#8f9399");
  }
  c.restore();
}

/* ================================================================================================
 * Pose keys: each key is ONE baked arms picture per look (+ where the shared weapon picture sits)
 * ================================================================================================ */

/** Weapon placement: the weapon's own frame point p goes to R(a)·p + (x, y) in the body's frame. */
export interface WT {
  readonly x: number;
  readonly y: number;
  readonly a: number;
}
export const W0: WT = { x: 0, y: 0, a: 0 };
/** A hand: on the weapon (a point of its own frame) or at a body point. */
export type Hand = { readonly w: V } | { readonly b: V };
export interface Key {
  readonly id: string;
  /** Torso twist (rad, + = left shoulder forward) and lean (r, along +x). */
  readonly tw: number;
  readonly lean: number;
  /** Head turn (rad, + = toward the right hand) and its shift along x (r). */
  readonly hd: number;
  readonly hx: number;
  readonly w: WT;
  readonly L: Hand;
  readonly R: Hand;
  readonly item?: { readonly it: Item; readonly hand: "L" | "R" };
  /** The right arm foreshortened toward the camera (a raised arm seen from above): length scale and hand scale. */
  readonly rk?: number;
  readonly rh?: number;
  /** The left arm's length scale (an arm folded on the body). */
  readonly lk?: number;
  /** The weapon's picture variant in this key. */
  readonly noCan?: boolean;
  /** What the key is for (shown in the decomposition drawer). */
  readonly note: string;
}
const k = (id: string, note: string, o: Partial<Key> & Pick<Key, "L" | "R">): Key => ({ id, note, tw: 0, lean: 0, hd: 0, hx: 0, w: W0, ...o });
/** Weapon placement so that its grip point `g` sits at body point `h`, turned by `a`. */
export function gripAt(h: V, a: number, g: V): WT {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: h[0] - (c * g[0] - s * g[1]), y: h[1] - (s * g[0] + c * g[1]), a };
}
export function wpt(w: WT, p: V): [number, number] {
  const c = Math.cos(w.a);
  const s = Math.sin(w.a);
  return [w.x + c * p[0] - s * p[1], w.y + s * p[0] + c * p[1]];
}
export const handAt = (key: Key, h: Hand): [number, number] => ("w" in h ? wpt(key.w, h.w) : [h.b[0], h.b[1]]);

const CANT_RIFLE: WT = { x: -0.18, y: 0.08, a: -0.32 };
const CANT_SMG: WT = { x: -0.12, y: 0.06, a: -0.3 };
const CHEST_PISTOL: WT = { x: -0.42, y: 0.05, a: -0.5 };
const BELT_L: V = [0.36, -0.44];

/** Take A keys, per family (the arms pictures every look bakes). */
export const KEYS: Readonly<Record<Family, readonly Key[]>> = {
  pistol: [
    k("hold", "two hands, arms out, hunched: the TV stance", { lean: 0.06, hx: 0.04, R: { w: [1.0, 0.07] }, L: { w: [1.02, -0.08] } }),
    k("chest", "reload: gun pulled to the chest, canted, mag out; the support hand on the butt", { lean: 0.03, hd: -0.22, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { w: [0.88, -0.02] } }),
    k("belt", "reload: support hand at the left hip pouch", { lean: 0.03, hd: -0.3, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { b: BELT_L } }),
    k("rack", "reload: support hand over the slide, racking it", { lean: 0.03, hd: -0.18, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { w: [1.08, -0.1] } }),
  ],
  smg: [
    k("hold", "stock to the shoulder, support hand on the jacket", { tw: 0.3, lean: 0.06, R: { w: [0.72, 0.08] }, L: { w: [1.12, -0.02] } }),
    k("cant", "reload: gun canted in, support hand on the mag well", { tw: 0.2, lean: 0.03, hd: -0.25, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { w: [0.82, 0.1] } }),
    k("belt", "reload: support hand at the left hip pouch", { tw: 0.15, lean: 0.03, hd: -0.32, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { b: BELT_L } }),
    k("charge", "reload: support hand on the cocking handle", { tw: 0.22, lean: 0.03, hd: -0.18, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { w: [0.66, -0.12] } }),
  ],
  rifle: [
    k("hold", "shouldered: bladed torso, cheek on the stock, support hand on the forend", { tw: 0.38, lean: 0.08, R: { w: [0.72, 0.1] }, L: { w: [1.4, 0.0] } }),
    k("cant", "reload: gun canted in; support hand on the mag well / loading port", { tw: 0.26, lean: 0.04, hd: -0.25, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { w: [0.92, 0.14] } }),
    k("belt", "reload: support hand at the left hip pouch", { tw: 0.18, lean: 0.03, hd: -0.32, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { b: BELT_L } }),
    k("charge", "AR reload end: support hand on the charging handle", { tw: 0.26, lean: 0.04, hd: -0.18, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { w: [0.7, -0.12] } }),
    k("pump", "Shotgun: the support hand rides the forend back (pump)", { tw: 0.38, lean: 0.08, R: { w: [0.72, 0.1] }, L: { w: [1.16, 0.0] } }),
    k("lever", "Hunting Rifle: the firing hand throws the lever forward", { tw: 0.38, lean: 0.08, R: { w: [0.98, 0.16] }, L: { w: [1.4, 0.0] } }),
  ],
  machete: [
    k("guard", "blade cocked by the right shoulder, the free hand up, fending", { tw: -0.25, w: gripAt([0.55, 0.42], 0.95, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.62, -0.36] } }),
    k("mid", "strike: blade straight ahead (the frame of the hit)", { tw: 0.1, lean: 0.06, w: gripAt([1.0, 0.05], 0, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.48, -0.42] } }),
    k("end", "follow-through: blade across to the left, torso thrown round", { tw: 0.4, lean: 0.04, w: gripAt([0.62, -0.52], -1.0, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.18, -0.52] } }),
  ],
  axe: [
    k("guard", "axe cocked over the right shoulder, wound up", { tw: -0.45, w: gripAt([0.32, 0.2], 1.15, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [1.0, 0] } }),
    k("mid", "strike: axe head straight ahead (the frame of the hit)", { tw: 0.05, lean: 0.1, w: gripAt([0.72, 0.0], 0, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [0.95, 0] } }),
    k("end", "follow-through: head swept to the left, torso round", { tw: 0.45, lean: 0.04, w: gripAt([0.45, -0.4], -1.25, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [0.92, 0] } }),
  ],
  chainsaw: [
    k("hold", "rear handle and top loop, bar ahead", { tw: 0.15, lean: 0.04, R: { w: [0.48, 0.0] }, L: { w: [1.2, -0.25] } }),
    k("cut", "cutting: pushed forward, leaning into the work", { tw: 0.2, lean: 0.12, w: { x: 0.12, y: 0, a: 0 }, R: { w: [0.48, 0.0] }, L: { w: [1.2, -0.25] } }),
  ],
  flame_ft: [
    k("hold", "wand at the hip, both hands", { tw: 0.25, lean: 0.05, w: { x: -0.1, y: 0, a: 0 }, R: { w: [0.47, 0.05] }, L: { w: [1.32, 0.02] } }),
    k("valveA", "reload: wand dipped in the firing hand; support hand over the left shoulder on the tank valve", { tw: -0.2, hd: -0.55, hx: -0.02, w: { x: -0.3, y: 0.18, a: 0.35 }, R: { w: [0.47, 0.05] }, L: { b: [-0.62, -0.42] } }),
    k("valveB", "reload: the valve turned (second hand position)", { tw: -0.24, hd: -0.6, hx: -0.02, w: { x: -0.3, y: 0.18, a: 0.35 }, R: { w: [0.47, 0.05] }, L: { b: [-0.7, -0.3] } }),
  ],
  flame_gt: [
    k("hold", "handle and tube, both hands", { tw: 0.22, lean: 0.05, R: { w: [0.37, 0.0] }, L: { w: [1.3, -0.04] } }),
    k("twistA", "reload: torch pulled in, support hand round the canister", { tw: 0.1, hd: -0.25, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { w: [1.05, 0.26] } }),
    k("twistB", "reload: canister turned (second hand position)", { tw: 0.1, hd: -0.25, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { w: [1.25, 0.3] } }),
    k("belt", "reload: support hand at the belt for a new canister", { tw: 0.05, hd: -0.32, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { b: BELT_L }, noCan: true }),
  ],
  launcher: [
    k("hold", "heavy: stock under the right shoulder, support hand under the barrel", { tw: 0.3, lean: 0.06, R: { w: [0.46, 0.12] }, L: { w: [1.3, 0.14] } }),
    k("open", "reload: launcher canted, support hand at the drum", { tw: 0.2, lean: 0.02, hd: -0.25, hx: 0.04, w: { x: -0.22, y: 0.06, a: -0.3 }, R: { w: [0.46, 0.12] }, L: { w: [0.78, -0.2] } }),
    k("belt", "reload: support hand at the bandolier for a round", { tw: 0.15, lean: 0.02, hd: -0.32, hx: 0.04, w: { x: -0.22, y: 0.06, a: -0.3 }, R: { w: [0.46, 0.12] }, L: { b: BELT_L } }),
  ],
};
/** Take B keys (only where a real choice exists): PS-B one-handed pistol, LG-B long guns pulled in. */
export const KEYS_B: Readonly<Partial<Record<Family, readonly Key[]>>> = {
  pistol: [k("hold", "PS-B: one hand, arm out; the free hand up at the chest", { tw: -0.2, lean: 0.03, w: gripAt([1.05, 0.08], 0, [1.0, 0.07]), R: { w: [1.0, 0.07] }, L: { b: [0.38, -0.38] } })],
  rifle: [k("hold", "LG-B: pulled in, square to the threat, elbows out (low ready)", { tw: 0.1, lean: 0.04, w: { x: -0.35, y: 0, a: 0 }, R: { w: [0.72, 0.1] }, L: { w: [1.4, 0.0] } })],
  smg: [k("hold", "LG-B: pulled in, square to the threat", { tw: 0.08, lean: 0.04, w: { x: -0.22, y: 0, a: 0 }, R: { w: [0.72, 0.08] }, L: { w: [1.12, -0.02] } })],
};
/** Downed keys (one body picture + these arms per look). */
export const DOWN_KEYS: readonly Key[] = [
  k("waveA", "downed: hand pressed on the wound, the other arm raised to the camera, waving (left end)", { R: { b: [-0.12, 0.9] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.6, rh: 1.3 }),
  k("waveB", "downed: wave, right end", { R: { b: [0.2, 0.8] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.6, rh: 1.3 }),
  k("slump", "downed, last 5 s: the arm falls to the lap (weak = dim)", { R: { b: [0.42, 0.26] }, L: { b: [0.16, -0.26] }, lk: 0.5 }),
  k("reach", "being revived: the arm reaches out toward the reviver", { R: { b: [0.5, 0.82] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.8, rh: 1.15 }),
];
export const DOWN_KEYS_B: readonly Key[] = [
  k("waveA", "DN-B lying: arm up toward the sky (left end)", { R: { b: [-0.42, 0.78] }, L: { b: [-0.05, -0.25] }, lk: 0.5, rk: 0.55, rh: 1.3 }),
  k("waveB", "DN-B lying: arm up (right end)", { R: { b: [-0.12, 0.72] }, L: { b: [-0.05, -0.25] }, lk: 0.5, rk: 0.55, rh: 1.3 }),
  k("slump", "DN-B lying, last 5 s: arm down", { R: { b: [0.05, 0.62] }, L: { b: [-0.05, -0.25] }, lk: 0.5 }),
  k("reach", "DN-B being revived: reaching up", { R: { b: [0.05, 0.85] }, L: { b: [-0.05, -0.25] }, lk: 0.5, rk: 0.7, rh: 1.15 }),
];

/* ================================================================================================
 * Drawing the layers (each is one picture; the game places and turns them)
 * ================================================================================================ */

export type Elem = "torso" | "pack" | "head" | "armL" | "armR" | "handL" | "handR" | "weapon" | "back" | "item" | "feet" | "legs";
export const ELEMS: readonly Elem[] = ["torso", "pack", "head", "armL", "armR", "handL", "handR", "weapon", "back", "item", "feet", "legs"];

function lineState(c: G, r: number): void {
  c.lineJoin = "round";
  c.lineCap = "butt";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
}
/** The torso picture (pack + top), today's drawing exactly, at identity. `only` draws one element (inspector). */
export function drawTorso(c: G, r: number, look: ResolvedLook, withPack: boolean, only?: Elem): void {
  lineState(c, r);
  if (withPack && only !== "torso") drawPack(c, r, look.pack, partColour(look, "pack", look.pack), look);
  if (only !== "pack") drawTop(c, r, look.top, look.colours.top, look);
}
/** The head picture (skin, hair, headgear) at identity; the game turns it round its centre (0.12 r, 0). */
export const HEAD_C: V = [0.12, 0];
export function drawHeadLayer(c: G, r: number, look: ResolvedLook): void {
  lineState(c, r);
  drawSkin(c, r, look.skin, look.colours.skin);
  if (!look.hidesHair) drawHair(c, r, look.hair, look.colours.hair);
  drawHead(c, r, look.head, partColour(look, "head", look.head), look, false);
}

const UPPER = 0.62;
const FORE = 0.62;
/** Shoulder joints (r), body facing +x, before the twist. */
const SHOULDER: Readonly<Record<"L" | "R", V>> = { L: [-0.02, -0.58], R: [-0.02, 0.58] };
function rot(p: V, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * p[0] - s * p[1], s * p[0] + c * p[1]];
}
/** Two-bone arm: the elbow bends outward (−y for the left arm, +y for the right). Over-reach stretches straight. */
export function elbow(S: V, H: V, side: -1 | 1, k = 1): [number, number] {
  const dx = H[0] - S[0];
  const dy = H[1] - S[1];
  const d = Math.hypot(dx, dy) || 1e-6;
  const a = UPPER * k;
  const b = FORE * k;
  if (d >= a + b) return [S[0] + (dx * a) / (a + b), S[1] + (dy * a) / (a + b)];
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const ux = dx / d;
  const uy = dy / d;
  // perpendicular; pick the one pointing outward (its y has the arm's side sign; ties: away from the body's centre)
  let px = -uy;
  let py = ux;
  if (py * side < 0) {
    px = -px;
    py = -py;
  }
  return [S[0] + ux * along + px * h, S[1] + uy * along + py * h];
}
function sleeveOf(look: ResolvedLook): { col: string; w: number } {
  const col = look.top === "camo" ? stageDim(PART_COLOURS.camo.base, look.stage) : look.colours.top;
  return { col, w: look.top === "puffer" ? 0.06 : 0 };
}
function seg(c: G, r: number, a: V, b: V, w: number, col: string): void {
  c.lineCap = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = r * w + outlineWidth(r);
  c.beginPath();
  c.moveTo(r * a[0], r * a[1]);
  c.lineTo(r * b[0], r * b[1]);
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = r * w;
  c.stroke();
}
/** Bone coordinates → body: `t` along the bone (0..1), `s` across (r, + = left of the bone's direction). */
function onBone(a: V, b: V, t: number, s: number): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * t - (dy / d) * s, a[1] + dy * t + (dx / d) * s];
}
/** One arm + its hand (the hand last: on the weapon). Sleeve detail lives in the bone's own frame. */
function drawArm(c: G, r: number, look: ResolvedLook, S: V, H: V, side: -1 | 1, torsoClip: () => void, only?: Elem, k = 1, hs = 1): void {
  const E = elbow(S, H, side, k);
  const sl = sleeveOf(look);
  const armEl: Elem = side < 0 ? "armL" : "armR";
  const handEl: Elem = side < 0 ? "handL" : "handR";
  if (!only || only === armEl) {
    // upper arm, clipped by the torso: the shoulder always sits under the jacket
    c.save();
    c.beginPath();
    c.rect(-r * 4, -r * 4, r * 8, r * 8);
    torsoClip();
    c.clip("evenodd");
    seg(c, r, S, E, 0.3 + sl.w, sl.col);
    if (look.top === "camo") {
      // two blots fixed to the bone (dead-city-model §6: detail on a moving part lives in that part's frame)
      for (const [t, s, k2] of [[0.62, 0.04, 0], [0.86, -0.05, 2]] as const) {
        const p = onBone(S, E, t, s);
        c.fillStyle = stageDim(PART_COLOURS.camo.blots[k2] as string, look.stage);
        ell(c, r * p[0], r * p[1], r * 0.09, r * 0.06, Math.atan2(E[1] - S[1], E[0] - S[0]));
        c.fill();
      }
    }
    c.restore();
    seg(c, r, E, H, 0.27 + sl.w, sl.col);
    if (look.top === "track") {
      // the tracksuit's pale stripe, down the outer side of the sleeve (as on the jacket)
      c.strokeStyle = shade(look.colours.top, 0.55);
      c.lineWidth = r * 0.07;
      c.lineCap = "round";
      const a1 = onBone(E, H, 0.0, side * 0.09);
      const b1 = onBone(E, H, 0.78, side * 0.08);
      c.beginPath();
      c.moveTo(r * a1[0], r * a1[1]);
      c.lineTo(r * b1[0], r * b1[1]);
      c.stroke();
    }
    if (look.top === "puffer") {
      // one quilt seam across the forearm
      const p0 = onBone(E, H, 0.45, -0.15);
      const p1 = onBone(E, H, 0.45, 0.15);
      c.strokeStyle = shade(look.colours.top, -0.4);
      c.lineWidth = r * 0.05;
      c.beginPath();
      c.moveTo(r * p0[0], r * p0[1]);
      c.lineTo(r * p1[0], r * p1[1]);
      c.stroke();
    }
  }
  if (!only || only === handEl) {
    lineState(c, r);
    c.fillStyle = look.colours.skin;
    ell(c, r * H[0], r * H[1], r * 0.16 * hs, r * 0.13 * hs, Math.atan2(H[1] - E[1], H[0] - E[0]));
    c.fill();
    c.stroke();
  }
}
/**
 * The arms picture of one key (both arms and hands; the item under its hand), in the body's frame with the key's
 * torso twist / lean (the game turns the torso picture by the same amounts).
 */
export function drawArms(c: G, r: number, look: ResolvedLook, key: Key, only?: Elem, zs?: readonly Z[], fam?: Family | "down"): void {
  lineState(c, r);
  const SL = rot(SHOULDER.L, key.tw);
  const SR = rot(SHOULDER.R, key.tw);
  SL[0] += key.lean;
  SR[0] += key.lean;
  const HL = handAt(key, key.L);
  const HR = handAt(key, key.R);
  // item under its hand
  if (key.item && (!only || only === "item")) {
    const H = key.item.hand === "L" ? HL : HR;
    c.save();
    c.translate(r * H[0], r * H[1]);
    c.rotate(key.w.a);
    drawItem(c, r, key.item.it);
    c.restore();
  }
  for (const [S, H, side] of [[SR, HR, 1], [SL, HL, -1]] as const) {
    if (zs && fam && !zs.includes(zOf(fam, key, side < 0 ? "L" : "R"))) continue;
    drawArmClipped(c, r, look, S, H, side, key, only);
  }
}
function drawArmClipped(c: G, r: number, look: ResolvedLook, S: V, H: V, side: -1 | 1, key: Key, only?: Elem): void {
  drawArm(c, r, look, S, H, side, () => {
    // add the twisted torso outline to the current path (points computed: the path is in untransformed space)
    const cs = Math.cos(key.tw);
    const sn = Math.sin(key.tw);
    const T = (x: number, y: number): [number, number] => [r * (key.lean + cs * x - sn * y), r * (sn * x + cs * y)];
    const ellipseTo = (cx: number, cy: number, rx: number, ry: number): void => {
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const [x, y] = T(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
    };
    if (look.top === "camo") {
      ellipseTo(-0.08, 0, 0.58, 0.94);
    } else ellipseTo(-0.05, 0, 0.52, 0.9);
  }, only, side > 0 ? (key.rk ?? 1) : (key.lk ?? 1), side > 0 ? (key.rh ?? 1) : 1);
}

/** Shoes (WK-B): one shared picture, the game places two. */
export function drawShoe(c: G, r: number): void {
  lineState(c, r);
  c.fillStyle = "#1c1d20";
  ell(c, 0, 0, r * 0.19, r * 0.1);
  c.fill();
  c.stroke();
  c.fillStyle = "#2a2b2f";
  ell(c, r * 0.06, 0, r * 0.08, r * 0.06);
  c.fill();
}

/* ---------------- downed body (legs + torso leaning back + pack), one picture per look ---------------- */
const TROUSERS = "#2c3036";
/** DN-A: sitting slumped, knees up; the pack squashed behind; the torso leaning back (more of the chest shows). */
export function drawDownedBody(c: G, r: number, look: ResolvedLook, variant: "A" | "B", only?: Elem): void {
  lineState(c, r);
  const tro = stageDim(TROUSERS, look.stage);
  const legs = (): void => {
    if (only && only !== "legs") return;
    for (const s of [-1, 1]) {
      if (variant === "A") {
        // thigh from the hip to the knee (knees up: the knee is the highest point), shin hidden below the knee
        seg(c, r, [0.0, s * 0.2], [0.58, s * 0.28], 0.3, tro);
        lineState(c, r);
        c.fillStyle = shade(tro, 0.12);
        circle(c, r * 0.6, r * s * 0.28, r * 0.17);
        c.fill();
        c.stroke();
        c.fillStyle = "#1c1d20";
        ell(c, r * 0.86, r * s * 0.33, r * 0.17, r * 0.11);
        c.fill();
        c.stroke();
      } else {
        // DN-B lying: legs straight out
        seg(c, r, [0.1, s * 0.2], [1.2, s * 0.26], 0.29, tro);
        lineState(c, r);
        c.fillStyle = "#1c1d20";
        ell(c, r * 1.32, r * s * 0.27, r * 0.1, r * 0.13);
        c.fill();
        c.stroke();
      }
    }
  };
  const back = variant === "A" ? -0.28 : -0.45;
  // pack under the leaning back: pushed back and squashed, so its edge shows behind the shoulders
  if (!only || only === "pack") {
    c.save();
    c.translate(r * back * 0.7, 0);
    c.scale(0.8, 1);
    drawPack(c, r, look.pack, partColour(look, "pack", look.pack), look);
    c.restore();
  }
  legs();
  if (!only || only === "torso") {
    c.save();
    c.translate(r * back, 0);
    c.scale(variant === "A" ? 1.12 : 1.18, 1);
    lineState(c, r);
    drawTop(c, r, look.top, look.colours.top, look);
    c.restore();
    // the wound: a dark, matte patch on the cloth where the hand presses (blood only where something went in)
    c.save();
    c.beginPath();
    ell(c, r * (back - 0.05), 0, r * 0.52 * 1.12, r * 0.9);
    c.clip();
    const g = c.createRadialGradient(r * 0.1, -r * 0.3, 0, r * 0.1, -r * 0.3, r * 0.26);
    g.addColorStop(0, "rgba(70,12,10,0.75)");
    g.addColorStop(1, "rgba(70,12,10,0)");
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    c.restore();
  }
}
/** Where the head sits on the downed body (the game places the head picture there, tipped back). */
export const DOWN_HEAD: Readonly<Record<"A" | "B", { x: number; a: number }>> = { A: { x: -0.62, a: 0 }, B: { x: -1.0, a: 0 } };
export const DOWN_TWIST: Readonly<Record<"A" | "B", { lean: number }>> = { A: { lean: -0.28 }, B: { lean: -0.45 } };
/** The downed arms: shoulders sit on the leaning-back torso. */
export function drawDownArms(c: G, r: number, look: ResolvedLook, key: Key, variant: "A" | "B", only?: Elem): void {
  drawArms(c, r, look, { ...key, lean: DOWN_TWIST[variant].lean }, only);
}


/* ================================================================================================
 * Layer order (z), seen from straight above (dead-city-model §6 step 6)
 * ================================================================================================ */

/**
 * Where an arm (and its hand) sits: "under" the weapon (the hand holds it from below: a pistol grip under the slide,
 * a palm cupping a handguard), "over" the weapon (the hand wraps it from above: a haft, a chainsaw handle, a slide
 * racked from the top), or "top": over the torso and everything else (a hand reaching over the shoulder, a raised arm).
 */
export type Z = "under" | "over" | "top";
/** Per key: [weapon vs torso, left arm, right arm]. "over" torso = the weapon is held at shoulder / chest height in front
 * of the body (its stock lies on the jacket, under the cheek); "under" = held at the hip, below the chest's outline. */
type ZRow = readonly ["over" | "under", Z, Z];
const ZT: Readonly<Record<Family | "down", Readonly<Record<string, ZRow>>>> = {
  pistol: { hold: ["over", "under", "under"], chest: ["over", "under", "under"], belt: ["over", "under", "under"], rack: ["over", "over", "under"] },
  smg: { hold: ["over", "under", "under"], cant: ["over", "under", "under"], belt: ["over", "under", "under"], charge: ["over", "over", "under"] },
  rifle: { hold: ["over", "under", "under"], cant: ["over", "under", "under"], belt: ["over", "under", "under"], charge: ["over", "over", "under"], pump: ["over", "under", "under"], lever: ["over", "under", "under"] },
  machete: { guard: ["over", "under", "over"], mid: ["over", "under", "over"], end: ["over", "under", "over"] },
  axe: { guard: ["over", "over", "over"], mid: ["over", "over", "over"], end: ["over", "over", "over"] },
  chainsaw: { hold: ["under", "over", "over"], cut: ["under", "over", "over"] },
  flame_ft: { hold: ["under", "under", "under"], valveA: ["under", "top", "under"], valveB: ["under", "top", "under"] },
  flame_gt: { hold: ["under", "under", "over"], twistA: ["over", "over", "over"], twistB: ["over", "over", "over"], belt: ["over", "under", "over"] },
  launcher: { hold: ["over", "under", "under"], open: ["over", "over", "under"], belt: ["over", "under", "under"] },
  down: { waveA: ["under", "top", "top"], waveB: ["under", "top", "top"], slump: ["under", "top", "top"], reach: ["under", "top", "top"] },
};
export function zOf(fam: Family | "down", key: Key, side: "L" | "R"): Z {
  const row = ZT[fam]?.[key.id];
  return row ? (side === "L" ? row[1] : row[2]) : "over";
}
export function weaponZ(fam: Family | "down", key: Key): "over" | "under" {
  return ZT[fam]?.[key.id]?.[0] ?? "over";
}
/** The reason for each hand's place, per family (the page's per-pose table). */
export const Z_WHY: Readonly<Record<Family | "down", string>> = {
  pistol: "Both hands hold the grip from below and the sides: the slide lies OVER them (only the knuckles and thumbs show beside it). The rack: the support hand grips the slide from above (over).",
  smg: "Trigger hand on the pistol grip under the receiver (under); the support hand cups the barrel jacket from below (under, a beginner's grip). Reload: the hand at the mag well is under the gun; the cocking handle is on top (over).",
  rifle: "Trigger hand on the pistol grip / stock wrist below the receiver (under); support hand cupping the handguard from below (under). The pump hand cups the forend (under); the lever hand is in the loop under the receiver (under); the charging handle is on top (over). The stock lies on the jacket in the shoulder pocket, under the cheek: the weapon is OVER the torso, UNDER the head.",
  machete: "The firing hand wraps the grip (back of the hand up: over). The free hand is pulled in at chest height while the blade sweeps across in front at arm height: the blade passes over it (under).",
  axe: "Both hands wrap the haft, backs of the hands up (over). The axe is raised to the shoulder: over the jacket.",
  chainsaw: "Held at the hip, below the chest: the saw is UNDER the torso's outline. The hands wrap the rear handle and the top loop from above (over the saw).",
  flame_ft: "The wand is held at the hip (under the torso's outline); both hands hold it from below (pistol grip, tube cradled: under). Reload: the support hand reaches over the left shoulder to the valve on top of the tanks (top: over the torso and tanks).",
  flame_gt: "At the hip (under the torso). The firing hand wraps the wooden handle like a hammer (over); the support hand cradles the tube (under). Reload: the torch is raised to the chest to work on (over the torso); the hand wraps the canister (over).",
  launcher: "Shouldered like a rifle (over the torso, under the head). Grip and barrel held from below (under). Reload: the support hand works the drum from above (over).",
  down: "The weapon lies on the ground (the lowest layer), the body sits on it, the head is tipped back; the arms come last: the hand pressed on the wound lies on the body, the raised arm is the highest thing in the picture (over the head when they cross).",
};
/** The survivor's layer table, bottom → top, with the physical reason (seen from straight above). */
export const LAYER_TABLE: readonly (readonly [string, string, string])[] = [
  ["Ground ring, revive zone, revive arc", "game depths 4.4 / 8.5 / 9 (body 10)", "Painted on the ground: under everything that stands. Correct today."],
  ["Shadow", "none (characters cast none today)", "The relight shades the body itself; no cast shadow sprite. Unchanged."],
  ["Weapon on the ground (downed)", "under the downed body", "It fell; the body sits beside / on it."],
  ["Shoes (WK-B)", "under the torso", "The feet are the lowest part of a standing body; only the toes peek out in front / behind."],
  ["Flamethrower tanks", "with the torso, under its top", "Strapped to the back; their tops reach about shoulder height, behind the shoulders (as today)."],
  ["Pack (backpack, golf bag …)", "under the top (today's part order)", "On the back, below the shoulder line."],
  ["Slung second weapon (SL-B)", "over the pack, under the top", "Its sling crosses the chest; the gun lies on the outside of the pack, below the shoulders."],
  ["Hip weapon (chainsaw, flame wand / torch)", "under the torso", "Held at the hip, below the chest's outline: the chest overhangs its rear end and the rear hand."],
  ["Torso (top: jacket, camo, puffer …)", "the body's middle", "Shoulders and chest: the widest, highest part of the body after the head."],
  ["Upper arms", "under the torso at the shoulder", "The arm hangs from the shoulder joint under the sleeve's top; clipped by the torso's own outline."],
  ["Arms and hands holding from below", "under the weapon", "A grip is under the slide / receiver; a cupping palm is under the handguard."],
  ["Item in a hand (mag, shell, round, canister)", "under its hand", "Held in the fingers, the back of the hand above it."],
  ["Shoulder weapon (pistol, long guns, launcher, melee)", "over the torso, under the head", "Held in front of the chest at shoulder height: the stock lies on the jacket in the shoulder pocket; the cheek rests on it."],
  ["Arms and hands wrapping from above", "over the weapon", "A haft, a handle, a slide racked from the top: the back of the hand is up."],
  ["Arms over the torso (top)", "over the torso and the tanks", "A hand reaching over the shoulder; the downed survivor's raised arm."],
  ["Head (skin, hair, headgear)", "over the arms and weapon", "The highest part of a standing body; hat over hair (the game's part order)."],
  ["Head layer (propeller)", "over the head", "On top of the cap."],
  ["Muzzle flash, flame stream, sparks", "game depths: flash / smoke / sparks 8.5–9 (under the body!), flame 10.25 (over)", "Light at the muzzle, in front of the barrel: it should be over the weapon. Today the gunfire light is UNDER the gun frame (finding Z1)."],
];
