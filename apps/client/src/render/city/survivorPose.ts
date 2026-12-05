/**
 * Story 9.3 (SP-A, PS-A, LG-A, DN-A, BK-A; designer 2026-12-05): the survivor's pose keys, ported from the approved
 * proposal page (`docs/art/9-3/src/model.ts`, take A). Pure data and geometry: no canvas, no Phaser, so the bake worker
 * and the view share it. Units: radii (`r`), facing +x, centred on the body.
 *
 * DESIGN BRIEF: "A scared civilian who taught themself to fight: they hold on to the weapon with both hands, close to
 * the body, and they look at what their hands are doing." Arms always end ON the weapon; the head looks down at the
 * hands for the whole reload; the torso blades for long guns, hunches for the pistol, winds and throws for melee.
 *
 * Each key is ONE baked arms picture per look (split by z group, see `ZT`), plus where the shared weapon picture sits.
 */

export type V = readonly [number, number];
export type Family = "pistol" | "smg" | "rifle" | "machete" | "axe" | "chainsaw" | "flame_ft" | "flame_gt" | "launcher";
export const FAMILIES: readonly Family[] = ["pistol", "smg", "rifle", "machete", "axe", "chainsaw", "flame_ft", "flame_gt", "launcher"];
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
/** The weapon's family; an unknown weapon (a future one) holds like a long gun. */
export const familyOf = (weapon: string): Family => FAMILY_OF[weapon] ?? "rifle";
/** Every weapon with a pose (the shared kit bakes one picture each). */
export const POSE_WEAPONS = ["pistol", "smg", "assault_rifle", "shotgun", "hunting_rifle", "machete", "fire_axe", "chainsaw", "flamethrower", "gas_torch", "grenade_launcher"] as const;

/** Where the game's shot and muzzle flash start: radius + MUZZLE_OFFSET_M = 0.5 m = 1.25 r ahead of the centre. */
export const GAME_MUZZLE_R = 1.25;
/** MF-A: the drawn muzzle of each weapon's held art (r, along +x at the hold key: every gun's hold key places it at identity). */
export const MUZZLE_R: Readonly<Record<string, number>> = { pistol: 1.48, smg: 1.6, assault_rifle: 2.3, shotgun: 2.13, hunting_rifle: 2.36, grenade_launcher: 1.9, flamethrower: 2.27, gas_torch: 2.3 };

export type Item = "pmag" | "rmag" | "shell" | "round" | "grenade" | "canister";
export const ITEMS: readonly Item[] = ["pmag", "rmag", "shell", "round", "grenade", "canister"];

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
  /** An arm foreshortened toward the camera (a raised arm seen from above): length scale and hand scale. */
  readonly rk?: number;
  readonly rh?: number;
  readonly lk?: number;
  readonly lh?: number;
  /** The weapon's picture variant in this key (the gas torch without its canister). */
  readonly noCan?: boolean;
}
const k = (id: string, o: Partial<Key> & Pick<Key, "L" | "R">): Key => ({ id, tw: 0, lean: 0, hd: 0, hx: 0, w: W0, ...o });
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
/** `handAt` into `out` (review M2: the view's per-frame call allocates nothing). */
export function handAtInto(key: Key, h: Hand, out: [number, number]): [number, number] {
  if ("w" in h) {
    const c = Math.cos(key.w.a);
    const s = Math.sin(key.w.a);
    out[0] = key.w.x + c * h.w[0] - s * h.w[1];
    out[1] = key.w.y + s * h.w[0] + c * h.w[1];
  } else {
    out[0] = h.b[0];
    out[1] = h.b[1];
  }
  return out;
}

const CANT_RIFLE: WT = { x: -0.18, y: 0.08, a: -0.32 };
const CANT_SMG: WT = { x: -0.12, y: 0.06, a: -0.3 };
const CHEST_PISTOL: WT = { x: -0.42, y: 0.05, a: -0.5 };
const BELT_L: V = [0.36, -0.44];

/** Take A keys, per family (the arms pictures every look bakes): the page's `KEYS`, unchanged. */
export const KEYS: Readonly<Record<Family, readonly Key[]>> = {
  pistol: [
    k("hold", { lean: 0.06, hx: 0.04, R: { w: [1.0, 0.07] }, L: { w: [1.02, -0.08] } }),
    k("chest", { lean: 0.03, hd: -0.22, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { w: [0.88, -0.02] } }),
    k("belt", { lean: 0.03, hd: -0.3, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { b: BELT_L } }),
    k("rack", { lean: 0.03, hd: -0.18, hx: 0.05, w: CHEST_PISTOL, R: { w: [1.0, 0.07] }, L: { w: [1.08, -0.1] } }),
  ],
  smg: [
    k("hold", { tw: 0.3, lean: 0.06, R: { w: [0.72, 0.08] }, L: { w: [1.12, -0.02] } }),
    k("cant", { tw: 0.2, lean: 0.03, hd: -0.25, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { w: [0.82, 0.1] } }),
    k("belt", { tw: 0.15, lean: 0.03, hd: -0.32, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { b: BELT_L } }),
    k("charge", { tw: 0.22, lean: 0.03, hd: -0.18, hx: 0.04, w: CANT_SMG, R: { w: [0.72, 0.08] }, L: { w: [0.66, -0.12] } }),
  ],
  rifle: [
    k("hold", { tw: 0.38, lean: 0.08, R: { w: [0.72, 0.1] }, L: { w: [1.4, 0.0] } }),
    k("cant", { tw: 0.26, lean: 0.04, hd: -0.25, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { w: [0.92, 0.14] } }),
    k("belt", { tw: 0.18, lean: 0.03, hd: -0.32, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { b: BELT_L } }),
    k("charge", { tw: 0.26, lean: 0.04, hd: -0.18, hx: 0.04, w: CANT_RIFLE, R: { w: [0.72, 0.1] }, L: { w: [0.7, -0.12] } }),
    k("pump", { tw: 0.38, lean: 0.08, R: { w: [0.72, 0.1] }, L: { w: [1.16, 0.0] } }),
    k("lever", { tw: 0.38, lean: 0.08, R: { w: [0.98, 0.16] }, L: { w: [1.4, 0.0] } }),
  ],
  machete: [
    k("guard", { tw: -0.25, w: gripAt([0.55, 0.42], 0.95, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.62, -0.36] } }),
    k("mid", { tw: 0.1, lean: 0.06, w: gripAt([1.0, 0.05], 0, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.48, -0.42] } }),
    k("end", { tw: 0.4, lean: 0.04, w: gripAt([0.62, -0.52], -1.0, [0.16, 0]), R: { w: [0.16, 0] }, L: { b: [0.18, -0.52] } }),
  ],
  axe: [
    k("guard", { tw: -0.45, w: gripAt([0.32, 0.2], 1.15, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [1.0, 0] } }),
    k("mid", { tw: 0.05, lean: 0.1, w: gripAt([0.72, 0.0], 0, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [0.95, 0] } }),
    k("end", { tw: 0.45, lean: 0.04, w: gripAt([0.45, -0.4], -1.25, [0.3, 0]), L: { w: [0.3, 0] }, R: { w: [0.92, 0] } }),
  ],
  chainsaw: [
    k("hold", { tw: 0.15, lean: 0.04, R: { w: [0.48, 0.0] }, L: { w: [1.2, -0.25] } }),
    k("cut", { tw: 0.2, lean: 0.12, w: { x: 0.12, y: 0, a: 0 }, R: { w: [0.48, 0.0] }, L: { w: [1.2, -0.25] } }),
  ],
  flame_ft: [
    k("hold", { tw: 0.25, lean: 0.05, w: { x: -0.1, y: 0, a: 0 }, R: { w: [0.47, 0.05] }, L: { w: [1.32, 0.02] } }),
    k("valveA", { tw: -0.2, hd: -0.55, hx: -0.02, w: { x: -0.3, y: 0.18, a: 0.35 }, R: { w: [0.47, 0.05] }, L: { b: [-0.62, -0.42] } }),
    k("valveB", { tw: -0.24, hd: -0.6, hx: -0.02, w: { x: -0.3, y: 0.18, a: 0.35 }, R: { w: [0.47, 0.05] }, L: { b: [-0.7, -0.3] } }),
  ],
  flame_gt: [
    k("hold", { tw: 0.22, lean: 0.05, R: { w: [0.37, 0.0] }, L: { w: [1.3, -0.04] } }),
    k("twistA", { tw: 0.1, hd: -0.25, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { w: [1.05, 0.26] } }),
    k("twistB", { tw: 0.1, hd: -0.25, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { w: [1.25, 0.3] } }),
    k("belt", { tw: 0.05, hd: -0.32, hx: 0.04, w: { x: -0.3, y: -0.1, a: -0.25 }, R: { w: [0.37, 0.0] }, L: { b: BELT_L }, noCan: true }),
  ],
  launcher: [
    k("hold", { tw: 0.3, lean: 0.06, R: { w: [0.46, 0.12] }, L: { w: [1.3, 0.14] } }),
    k("open", { tw: 0.2, lean: 0.02, hd: -0.25, hx: 0.04, w: { x: -0.22, y: 0.06, a: -0.3 }, R: { w: [0.46, 0.12] }, L: { w: [0.78, -0.2] } }),
    k("belt", { tw: 0.15, lean: 0.02, hd: -0.32, hx: 0.04, w: { x: -0.22, y: 0.06, a: -0.3 }, R: { w: [0.46, 0.12] }, L: { b: BELT_L } }),
  ],
};
/**
 * DN-A downed keys (one body picture + these arms per look). `reachL` is Q6 (designer 2026-11-30, "add"): the page's
 * reach mirrored for a reviver on the left: the left arm reaches out, the right hand presses the wound.
 */
export const DOWN_KEYS: readonly Key[] = [
  k("waveA", { R: { b: [-0.12, 0.9] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.6, rh: 1.3 }),
  k("waveB", { R: { b: [0.2, 0.8] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.6, rh: 1.3 }),
  k("slump", { R: { b: [0.42, 0.26] }, L: { b: [0.16, -0.26] }, lk: 0.5 }),
  k("reach", { R: { b: [0.5, 0.82] }, L: { b: [0.16, -0.26] }, lk: 0.5, rk: 0.8, rh: 1.15 }),
  k("reachL", { L: { b: [0.5, -0.82] }, R: { b: [0.2, -0.16] }, rk: 0.62, lk: 0.8, lh: 1.15 }),
];
export const DOWN_KEY_IDS = DOWN_KEYS.map((x) => x.id);
/** Where the head sits on the downed body (DN-A: tipped back) and the leaning-back torso. */
export const DOWN_HEAD_X = -0.62;
export const DOWN_LEAN = -0.28;
/** The head picture's centre (the game turns it round this point). */
export const HEAD_C: V = [0.12, 0];
/** Where the weapon lies when downed (body frame, r) and its turn: at the right hand. */
export const DOWN_WEAPON = { x: -0.2, y: 1.15, a: 1.75, along: -0.9 } as const;

/* ------------------------------------------------------------------------------------------------
 * Layer order (z), seen from straight above (dead-city-model §6 step 6; page v2)
 * ------------------------------------------------------------------------------------------------ */
/**
 * Where an arm (and its hand) sits: "under" the weapon (the hand holds it from below), "over" it (the hand wraps it from
 * above), or "top": over the torso and everything else (a hand over the shoulder, a raised arm).
 */
export type Z = "under" | "over" | "top";
export const ZS: readonly Z[] = ["under", "over", "top"];
/** Per key: [weapon vs torso, left arm, right arm]. "over" torso = shoulder weapon; "under" = hip weapon. */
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
  down: { waveA: ["under", "top", "top"], waveB: ["under", "top", "top"], slump: ["under", "top", "top"], reach: ["under", "top", "top"], reachL: ["under", "top", "top"] },
};
export function zOf(fam: Family | "down", keyId: string, side: "L" | "R"): Z {
  const row = ZT[fam]?.[keyId];
  return row ? (side === "L" ? row[1] : row[2]) : "over";
}
export function weaponZ(fam: Family | "down", keyId: string): "over" | "under" {
  return ZT[fam]?.[keyId]?.[0] ?? "over";
}
/** The z groups a key's arms picture splits into (one baked picture per group present), in draw order. */
export function zGroups(fam: Family | "down", keyId: string): readonly Z[] {
  const l = zOf(fam, keyId, "L");
  const r = zOf(fam, keyId, "R");
  return ZS.filter((z) => z === l || z === r);
}
/** Review M2: the keys by id per family, built once (no closure per frame). */
const KEY_BY_ID = new Map<Family | "down", ReadonlyMap<string, Key>>([
  ...FAMILIES.map((f) => [f, new Map(KEYS[f].map((k) => [k.id, k]))] as const),
  ["down", new Map(DOWN_KEYS.map((k) => [k.id, k]))],
]);
export function keyOf(fam: Family | "down", id: string): Key {
  return (KEY_BY_ID.get(fam)?.get(id) ?? (fam === "down" ? DOWN_KEYS[0] : KEYS[fam][0])) as Key;
}

/* ------------------------------------------------------------------------------------------------
 * Picture names (BK-A): per player, per group; shared kit
 * ------------------------------------------------------------------------------------------------ */
/** A player's picture groups: the base (torso ×2, head, the downed set) and one per family. */
export type PoseGroup = "base" | Family;
export const POSE_TORSO_PACK = "pose_torso_pack";
export const POSE_TORSO_NOPACK = "pose_torso_nopack";
export const POSE_HEAD = "pose_head_a";
export const POSE_DOWN_BODY = "pose_down_body";
/**
 * A name built from parts, as one flat internalised string (review R1-L1: a concatenated string is flattened again by
 * each map lookup and frame compare, which allocates every frame; a property key is always flat and internalised).
 */
export function intern(s: string): string {
  const o: Record<string, 0> = {};
  o[s] = 0;
  return Object.keys(o)[0] as string;
}
/** Review M2: every picture name is built once at load; the view's per-frame calls are map reads. */
const DOWN_ARMS_NAMES = new Map(DOWN_KEY_IDS.map((id) => [id, intern(`pose_down_${id.toLowerCase()}`)]));
export const downArmsName = (id: string): string => DOWN_ARMS_NAMES.get(id) ?? `pose_down_${id.toLowerCase()}`;
const ARMS_NAMES = new Map<Family, Map<string, Readonly<Record<Z, string>>>>(
  FAMILIES.map((f) => [f, new Map(KEYS[f].map((k) => [k.id, { under: intern(`arms_${f}_${k.id.toLowerCase()}_under`), over: intern(`arms_${f}_${k.id.toLowerCase()}_over`), top: intern(`arms_${f}_${k.id.toLowerCase()}_top`) }]))]),
);
/** The arms picture of a key's z group. */
export function armsName(fam: Family, keyId: string, z: Z): string {
  return ARMS_NAMES.get(fam)?.get(keyId)?.[z] ?? `arms_${fam}_${keyId.toLowerCase()}_${z}`;
}
/** The pictures of one group, in bake order. */
export function groupPictures(g: PoseGroup): readonly string[] {
  if (g === "base") return [POSE_TORSO_PACK, POSE_TORSO_NOPACK, POSE_HEAD, POSE_DOWN_BODY, ...DOWN_KEY_IDS.map(downArmsName)];
  const out: string[] = [];
  for (const key of KEYS[g]) for (const z of zGroups(g, key.id)) out.push(armsName(g, key.id, z));
  return out;
}
/** Shared kit picture names. */
const KIT_WEAPON_NAMES = new Map<string, string>();
/** The kit picture of a weapon (memoised: no string per frame). */
export function kitWeapon(weapon: string): string {
  let n = KIT_WEAPON_NAMES.get(weapon);
  if (n === undefined) {
    n = intern(`kit_w_${weapon}`);
    KIT_WEAPON_NAMES.set(weapon, n);
  }
  return n;
}
export const KIT_SAW_RUNNING = "kit_w_chainsaw_running";
export const KIT_TORCH_NOCAN = "kit_w_gas_torch_nocan";
export const KIT_TANKS = "kit_tanks_a";
export const KIT_SHOE = "kit_shoe_a";
const KIT_ITEM_NAMES = new Map(ITEMS.map((it) => [it, intern(`kit_i_${it}`)]));
export const kitItem = (it: Item): string => KIT_ITEM_NAMES.get(it) ?? `kit_i_${it}`;
export const KIT_PICTURES: readonly string[] = [...POSE_WEAPONS.map(kitWeapon), KIT_SAW_RUNNING, KIT_TORCH_NOCAN, KIT_TANKS, KIT_SHOE, ...ITEMS.map(kitItem)];
/** Kit pictures whose drawing glows (the pilot flames): a glow picture is kept for them. */
export const KIT_GLOWS: ReadonlySet<string> = new Set([kitWeapon("flamethrower"), kitWeapon("gas_torch"), KIT_TORCH_NOCAN]);
