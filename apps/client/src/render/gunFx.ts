/**
 * Story 9.16: the photoreal gunfire looks' visual numbers (client config: sizes, times, alphas; the caps are in
 * `controls.json › fx`) and their small pure helpers. The numbers are the picked looks' own
 * (`docs/art/photoreal-5/src/gunfire.ts` MZ-A / ML-A / CS-A, `gunfire-g.ts` SG-G / TR-G / HT-G / BL-G / BT-G / BF-G);
 * the timings are the game's (FxView's `MUZZLE_MS`, `BLAST_MS`, `SWING_MS` …).
 */

/** The atlas family (9.6 › FX 8). */
export const GUNFIRE_FAMILY = "gunfire";
/** An atlas frame's full name. */
export const gf = (name: string): string => `fx_gunfire_${name}`;

/** MZ-A: the muzzle shapes baked (gunfire-art.ts › bakeMuzzle). */
export type MuzzleShape = "pistol" | "rifle" | "shotgun" | "turret";
const SHAPE: Readonly<Record<string, MuzzleShape>> = {
  pistol: "pistol",
  smg: "pistol",
  assault_rifle: "rifle",
  hunting_rifle: "rifle",
  shotgun: "shotgun",
  grenade_launcher: "shotgun", // a tube: the round bloom, at the launcher's 1.4× (no shape of its own on the page)
};
/** The flash shape of a weapon (AC 1: SMG / hunting rifle get their gun's shape; the turret has its own). */
export const muzzleShapeFor = (weapon: string): MuzzleShape => SHAPE[weapon] ?? "pistol";
/** MZ-A divides the weapon's scale by the shape's own size (the shapes already differ per gun). */
export const shapeK = (s: MuzzleShape): number => (s === "shotgun" ? 1.25 : s === "rifle" ? 1.1 : 1);

export const MZ = Object.freeze({
  /** The flash picture's full size (m), the muzzle at its centre, firing +x (MZ_W_M × MZ_H_M). */
  wM: 1.2,
  hM: 0.6,
  /** 3 frames over today's MUZZLE_MS 50 ms. */
  frameMs: 17,
  ms: 50,
  /** The warm light pool: 1.8 m (× weapon) wide (0.9 m radius), alpha 0.38, 80 ms, 0.1 m ahead of the muzzle. */
  poolM: 1.8,
  poolAlpha: 0.38,
  poolMs: 80,
  poolAheadM: 0.1,
  /** Gun smoke: 2 wisps per shot (low 1), 0.65 s, born 30 / 50 ms after the shot, alpha 0.38, 0.14 → 0.52 m. */
  smokeMs: 650,
  smokeDelayMs: 30,
  smokeStaggerMs: 20,
  smokeAlpha: 0.38,
  smokeInMs: 60,
  smokeW0: 0.14,
  smokeW1: 0.52,
  /** Forward drift (m, × weapon): starts 0.15 (+0.08 per wisp) ahead, drifts 0.35 further, rises 0.06. */
  smokeAheadM: 0.15,
  smokeStepM: 0.08,
  smokeDriftM: 0.35,
  smokeRiseM: 0.06,
});

/** SG-G (AC 2): the shotgun's bloom, shooter light, pellet dust and smoke. */
export const SG = Object.freeze({
  /** Bloom picture 1.3 × 0.9 m, the muzzle at 8 % of its width (BLOOM_W_M, BLOOM_H_M, BLOOM_MUZZLE). */
  bloomW: 1.3,
  bloomH: 0.9,
  bloomMuzzle: 0.08,
  /** 3 frames over BLAST_MS 110 ms. */
  bloomFrameMs: 37,
  bloomMs: 110,
  /** The warm light on the shooter: 2.6 m picture (0.2 m behind the muzzle), alpha 0.45, 90 ms. */
  lightM: 2.6,
  lightBehindM: 0.2,
  lightAlpha: 0.45,
  lightMs: 90,
  /** Dust where each pellet stops: 0.45 s, alpha 0.8 (in 30 ms), 0.22 → 0.57 m, drifting (0.08, −0.05) m. */
  dustMs: 450,
  dustAlpha: 0.8,
  dustInMs: 30,
  dustW0: 0.22,
  dustW1: 0.57,
  dustDx: 0.08,
  dustDy: -0.05,
  /** One smoke cloud at the gun (low 1; SG-G draws 2 wisps, the second 30 ms later): 0.82 s, alpha 0.45. */
  smokeMs: 820,
  smokeAlpha: 0.45,
  smokeInMs: 50,
  smokeW0: 0.3,
  smokeW1: 0.85,
  smokeAheadM: 0.25,
  smokeStepM: 0.3,
  /** Drifts sideways (m, across the shot) and back a little. */
  smokeSideM: 0.35,
  smokeBackM: 0.1,
});

/** TR-G (AC 3): the round's head and its one-frame tail. */
export const TR = Object.freeze({
  /** Head 0.09 m (pellets 0.075), ADD. */
  headM: 0.09,
  pelletHeadM: 0.075,
  /** Tail widths (m) and alphas: guns 0.065 at 1, pellets 0.045 at 0.75 (TR-G draws them ≤ 0.05 m visible). */
  tailW: 0.065,
  pelletTailW: 0.045,
  tailAlpha: 1,
  pelletTailAlpha: 0.75,
  /** The display's frame rate the tail stands for (one frame's travel). */
  hz: 60,
});
/** TR-G: the tail's full length = one frame's travel (speed / 60: guns 1 m, turret 0.67 m). */
export const tailLengthM = (speedMps: number): number => speedMps / TR.hz;
/** The tail never starts behind the muzzle: its length is the distance travelled until it reaches full length. */
export const tailNowM = (speedMps: number, travelledM: number): number => Math.max(0, Math.min(tailLengthM(speedMps), travelledM));

/** HT-G (AC 4): the lit flash, exit jet and the drops on the line. */
export const HT = Object.freeze({
  /** The ADD tint toward white (it lifts the picture and keeps its detail): the entry side's corners at `front`, the
   * far side at `back` (0–255 grey added). */
  front: 0x90,
  back: 0x28,
  /** The flash dims to this share of its greys by its end (HT-G: the lit picture 1 → 0.45 over 80 ms). */
  fadeTo: 0.45,
  /** The jet starts at the body's far edge (0.3 m), ±15°, 0.18 s; 2 puffs (low 1) 15 ms apart. */
  edgeM: 0.3,
  jetMs: 180,
  jetStaggerMs: 15,
  jetSpread: 0.18,
  jetD0: 0.08,
  jetD1: 0.53,
  jetW0: 0.18,
  jetW1: 0.58,
  jetH0: 0.1,
  jetH1: 0.26,
  jetAlpha: 0.72,
  /** 4 drops (low 2) land 0.4–0.9 m behind on the line (±15°) at 120 ms, stay 3 s. */
  dropHalf: 0.25,
  dropD0: 0.4,
  dropD1: 0.9,
  dropFlyMs: 120,
  dropStayMs: 3000,
  dropArcM: 0.12,
  dropW: 0.07,
  dropAlpha: 0.85,
});

/** BL-G (AC 5): the kill's mist, thrown drops and the pool's gloss and fade. */
export const BL = Object.freeze({
  /** ≤ 4 mist (low 2), 0.3 s, 12 ms apart, fanned 0.45 rad round the kill direction, 0.1 → 0.45 m out. */
  mistMs: 300,
  mistStaggerMs: 12,
  mistFan: 0.45,
  mistD0: 0.1,
  mistD1: 0.45,
  mistW0: 0.22,
  mistW1: 0.62,
  mistAlpha: 0.6,
  mistInMs: 30,
  /** 6 drops (low 3) thrown downrange ±35° (0.6 rad), 0.3–0.6 m, landing at 130 ms, staying with the pool. */
  dropHalf: 0.6,
  dropD0: 0.3,
  dropD1: 0.6,
  dropFlyMs: 130,
  dropArcM: 0.15,
  dropW: 0.06,
  dropAlpha: 0.85,
  /** The pool: alpha 0.97 in over 20–60 ms, faded by 10 s (SPLAT_FADE_MS); gloss 0.32, drying 0.8–5 s. */
  poolAlpha: 0.97,
  poolDelayMs: 20,
  poolInMs: 40,
  fadeMs: 10_000,
  glossAlpha: 0.32,
  glossDryFrom: 800,
  glossDryTo: 5000,
  /** Kill drops kept with the pools (B4: a ring of 300, 6 per kill × 50 kills; halved under ?fx=low). */
  dropCap: 300,
  /** Mist and saw drops in flight (one pool; halved under ?fx=low). */
  mistCap: 48,
});

/** BT-G (AC 6): the Crawler's torso smear and hand prints. */
export const BT = Object.freeze({
  smearW: 0.7,
  smearH: 0.56,
  smearAlpha: 0.82,
  glossAlpha: 0.5,
  /** The gloss dries 0.4 → 2 s (only the freshest ~1.5 m shines). */
  glossDryFrom: 400,
  glossDryTo: 2000,
  /** Prints: 0.32 × 0.2 m, 0.22 m off the line (BT-G 0.24 centre), a step ahead (0.28 m), turned 0.12 rad out. */
  printW: 0.32,
  printH: 0.2,
  printSideM: 0.24,
  printAheadM: 0.28,
  printTurn: 0.12,
  printAlpha: 0.95,
});
/** BT-G: the print's side of step `k` (left / right in turn on the step counter). */
export const printSide = (k: number): 1 | -1 => ((k & 1) === 1 ? -1 : 1);

/** ML-A (AC 7): the sweep (4 frames over 60 / 90 ms, fading on today's ends 120 / 200 ms) and its glint. */
export const ML = Object.freeze({
  sweepMs: 60,
  axeSweepMs: 90,
  endMs: 120,
  axeEndMs: 200,
  /** The baked sweep's scale (px per m) and so its full picture's size: 2 R + 4 px. */
  pxPerM: 40,
  /** The glint rides the blade at 0.9 R for the sweep + 30 ms; 0.34 m (axe 0.42). */
  glintR: 0.9,
  glintTailMs: 30,
  glintM: 0.34,
  axeGlintM: 0.42,
});
/** The full sweep picture's side (m) for a weapon's range (bakeSweep: ceil(2 R × 40) + 4 px). */
export const sweepSideM = (rangeM: number): number => (Math.ceil(rangeM * 2 * ML.pxPerM) + 4) / ML.pxPerM;

/** CS-A (AC 8): the saw's wedge, streak sparks, blade light and its blood. */
export const CS = Object.freeze({
  /** The baked wedge: slice(1.5 m, 30°) at 48 px / m, ceil(2 R × 48) + 4 px. */
  wedgeR: 1.5,
  wedgePxPerM: 48,
  wedgeMs: 140,
  /** Spark streak: 0.08 m + 0.06 × speed long, 0.055 m wide; frames hot → orange → red by age thirds. */
  sparkW0: 0.08,
  sparkWv: 0.06,
  sparkH: 0.055,
  bloodSparkM: 0.07,
  /** Blade light: 1.3 m, alpha 0.3–0.45 flickering per cut, 100 ms (one sim cut every 0.1 s). */
  lightM: 1.3,
  lightMs: 100,
  /** Per cut: a mist (0.25 → 0.6 m, 0.45, 100 ms) and 6 heavy drops (low 3) away from the blade (±55°). */
  mistMs: 100,
  mistAlpha: 0.45,
  mistW0: 0.25,
  mistW1: 0.6,
  dropsPerCut: 6,
  dropHalf: 0.95,
  dropBias: 0.25,
  /** Drops cross the body and land 0.5–1.2 m behind the blade (after 220–380 ms) as splats that stay (the last N). */
  dropD0: 0.5,
  dropD1: 1.2,
  dropFly0: 220,
  dropFly1: 380,
  dropW: 0.07,
  splatW0: 0.07,
  splatW1: 0.15,
  splatAlpha: 0.85,
  splatStayMs: 6000,
  /** The wet smear under the cut grows 0.2 → 0.55 m over 0.9 s of biting, then dries off over 3 s. */
  smearW0: 0.2,
  smearW1: 0.55,
  smearGrowMs: 900,
  smearAlpha: 0.8,
  smearStayMs: 3000,
  smearAheadM: 0.55,
});

/** BF-G (AC 9): building events on their own footprint, today's times. */
export const BF = Object.freeze({
  /** The outline pictures are baked for a 2 × 0.5 m footprint with 0.35 m padding (sized to each footprint). */
  padM: 0.35,
  ms: 450,
  /** Repaired spreads 1 → 1.25×; upgraded clamps 1.3 → 1× in 150 ms, holds to 200 ms, fades by 450 ms. */
  repairGrow: 0.25,
  upgradeFrom: 1.3,
  upgradeClampMs: 150,
  upgradeHoldMs: 200,
  /** 4 motes (low 2) rising 0.5 m/s over 0.7 s, 50 ms apart, 0.16 m. */
  motes: 4,
  moteMs: 700,
  moteStaggerMs: 50,
  moteM: 0.16,
  moteRiseM: 0.35,
  moteAlpha: 0.8,
  /** Upgrade glint on the upper-left corner, 120–360 ms, 0.45 m. */
  glintFrom: 120,
  glintMs: 240,
  glintM: 0.45,
  /** Bear trap: jaws 0.84 × 0.44 m shut in 40 ms (to 8 %), glint 30–130 ms, 2 dust kicks (low 1) over 0.5 s. */
  jawW: 0.84,
  jawH: 0.44,
  jawShutMs: 40,
  jawShut: 0.08,
  snapMs: 180,
  snapGlintFrom: 30,
  snapGlintMs: 100,
  snapGlintM: 0.5,
  snapDustMs: 500,
  snapDust: 2,
  /** Sold: the footprint lifts 0.15 m and fades in 200 ms; a pale print (+0.3 m) stays 1.5 s. */
  soldMs: 200,
  soldLiftM: 0.15,
  soldFill: 0xe8dcc0,
  soldAlpha: 0.55,
  printPadM: 0.3,
  printMs: 1500,
  printAlpha: 0.75,
  /** Destroyed: halves slump 0.32 m to the ends in 180 ms and stay 4 s (visual only); 6 splinters (low 3) out of the
   * two long faces (±35°), 0.45–1.25 m, landing at 450 ms and staying 4 s; 3 sawdust (low 2) 0.6 s. */
  slumpM: 0.32,
  slumpMs: 180,
  wreckStayMs: 4000,
  splinters: 6,
  splinterHalf: 0.6,
  splinterD0: 0.45,
  splinterD1: 1.25,
  splinterFlyMs: 450,
  splinterArcM: 0.35,
  dustMs: 600,
  dust: 3,
  dustW0: 0.5,
  dustW1: 1.1,
  dustAlpha: 0.5,
  /** A barricade's halves: picture 2.1 × 0.62 m for a 2 × 0.5 m footprint. */
  halfW: 2.1,
  halfH: 0.62,
});
/** A splinter's flight angle out of face `face` (±1: the long faces' outward normal is (0, face) in the barricade's
 * frame) for a uniform r in [0, 1): within ±35° (0.61 rad) of the normal, never along the barricade's length. */
export const splinterAngle = (face: 1 | -1, r: number): number => (face * Math.PI) / 2 + (r - 0.5) * 2 * BF.splinterHalf;

/** The material of a broken building (AC 9: metal ones throw metal pieces, today's brown puffs for every type). */
export type Material = "wood" | "metal" | "mixed";
const MATERIAL: Readonly<Record<string, Material>> = {
  wood_barricade: "wood",
  reinforced_barricade: "mixed",
  metal_barricade: "metal",
};
export const materialOf = (type: string): Material => MATERIAL[type] ?? "metal";
/**
 * The wood-built barricades break in two halves (the wreck: BF-G's broken wood barricade, which only reads as wood);
 * a metal barricade and every other building throw their pieces and dust only.
 */
export const breaksInHalves = (type: string): boolean => type === "wood_barricade" || type === "reinforced_barricade";
/** Multiply tint of the wreck halves (the reinforced one a little paler: its steel straps). */
export const halfTint = (m: Material): number => (m === "mixed" ? 0xd8d2cc : 0xffffff);

/**
 * HT-G (AC 4, B3): the lit hit flash as an ADD tint toward white, one grey per corner of the zombie's picture
 * (top-left, top-right, bottom-left, bottom-right in the picture's own frame), brighter on the corners facing where
 * the shot came from. The picture is turned by `rot`; the shot goes (dx, dy). Shape and type stay readable (no FILL).
 */
export function litCorners(rot: number, dx: number, dy: number, out: Int32Array, front = HT.front, back = HT.back): Int32Array {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const l = Math.hypot(dx, dy) || 1;
  // the entry side (−shot) in the picture's frame
  const lx = -(dx * c + dy * s) / l;
  const ly = -(-dx * s + dy * c) / l;
  for (let k = 0; k < 4; k++) {
    const cx = k & 1 ? 1 : -1;
    const cy = k & 2 ? 1 : -1;
    const u = Math.max(0, Math.min(1, ((cx * lx + cy * ly) / Math.SQRT2) * 0.5 + 0.5));
    const g = Math.round(back + (front - back) * u);
    out[k] = (g << 16) | (g << 8) | g;
  }
  return out;
}
