/**
 * The action plans (dead-city-model skill §5): for every zombie type, each action's goal, its real duration (from the
 * balance JSON and the game's views), every part's job on one timeline, and `planAt(t)`: the plan as a function of time,
 * which the page's player draws and which is the build story's spec.
 *
 * Game numbers used (packages/shared/src/config/balance/zombies.json, 20 ticks/s):
 *  - Walker / Runner / Crawler: a bite every attackIntervalS 1.0 s on contact (10 / 8 / 12 damage; the Crawler's bite
 *    also slows 30 % for 1 s). No pose today.
 *  - Spitter: windupS 0.6 (rear-back frame + windupScale pulse 0.08 at 5 Hz, spitCue.ts), then `spitter.spat`; intervalS 3.
 *  - Brute: windupS 0.5 (the raised-arms frame), attackIntervalS 1.5, hitKnockbackM 1.5 over knockbackS 0.2.
 *  - Bloater: swellS 1.0 (20 ticks; 3 swell frames by fuseProgress, swellTint pulse), then the burst (blast 2.5 m).
 *  - Hit flash 80 ms (Brute 160 ms), HT-G lit flash (ZombieView.flashLit), unchanged.
 *  - Blood: 9.16 BL-G (gunFx.ts › BL): pool delayed 20 ms, grows 0.3 → 1 in 300 ms, 1.2 m × r/0.35, along 1.15 /
 *    across 0.88, 0.12 m past the body downrange; 6 drops (low 3) ±0.6 rad 0.3–0.6 m landing at 130 ms; 4 mist puffs.
 */
import type { Pose, ZT } from "./bodies";

export type ActionId = "attack" | "death" | "axe" | "saw" | "shotgun" | "blast" | "fire";
export const ACTIONS: readonly { id: ActionId; label: string; weapon: string }[] = [
  { id: "attack", label: "Attack", weapon: "" },
  { id: "death", label: "Death (gun)", weapon: "pistol / rifle / SMG / turret" },
  { id: "axe", label: "Fire Axe kill", weapon: "fire_axe (machete: plain death)" },
  { id: "saw", label: "Chainsaw kill", weapon: "chainsaw" },
  { id: "shotgun", label: "Shotgun kill", weapon: "shotgun" },
  { id: "blast", label: "Explosive kill", weapon: "grenade_launcher, hand grenade, mine, gas_leak, bloater_blast" },
  { id: "fire", label: "Burnt kill", weapon: "flamethrower, gas_torch, molotov, fire" },
];

/** A frame the build would bake: its pose, frame half-size (radii) and when the game shows it. */
export interface FrameDef {
  pose: Pose;
  ext: number;
  when: string;
  /** "game": the game's existing frame (not new). */
  game?: string;
  /** Mirror of another frame (no bake: the sprite is flipped). */
  mirror?: string;
}

/* ------------------------------------------------------------------ the frames, per type */

const SIDE = (k: number, a: number, len = 1) => ({ armL: { rot: a * k, len }, armR: { rot: -a * k, len } });

/** Frames that every type with a lying fall uses (Walker, Runner, Brute), parameterised by how far the body travels. */
function fallFrames(fwd: number, ext: number): Record<string, FrameDef> {
  const buckle: Pose = { s: 0.95, tip: 1.12, head: { dy: -0.02, s: 0.95 }, ...SIDE(1, 0.2) };
  const fall: Pose = { dy: fwd * 0.4, tip: 1.4, legs: 0.45, s: 0.97, head: { dy: 0.02 }, ...SIDE(1, 0.35) };
  const down: Pose = { dy: fwd, tip: 1.75, legs: 1, splay: 0.06, head: { dy: 0.03, rot: 0.25 }, armL: { rot: 0.55, len: 1.08 }, armR: { rot: -0.45, len: 1.05 } };
  return {
    buckle: { pose: buckle, ext, when: "pitch: 0–0.18 s, the knees go" },
    fall: { pose: fall, ext, when: "pitch: 0.18–0.45 s, tipping forward" },
    down: { pose: down, ext, when: "pitch: from 0.45 s, face down (held until the fade)" },
    fallNoArm: { pose: { ...fall, cut: { armR: true } }, ext, when: "heavy kill, arm off: tipping" },
    downNoArm: { pose: { ...down, cut: { armR: true } }, ext, when: "heavy kill, arm off: down" },
    fallNoHead: { pose: { ...fall, cut: { neck: true } }, ext, when: "head off: tipping" },
    downNoHead: { pose: { ...down, cut: { neck: true } }, ext, when: "head off: down" },
  };
}
function crumpleFrames(ext: number): Record<string, FrameDef> {
  const sag: Pose = { s: 0.95, tip: 1.14, head: { dy: -0.03, s: 0.92, rot: 0.12 }, ...SIDE(1, 0.25, 0.88) };
  // on its knees, slumped forward: the back seen longer, the head tucked down (smaller, lower), the arms hanging to the
  // ground in front (foreshortened: pointing down)
  const heap: Pose = { s: 0.9, tip: 1.32, headUnder: true, head: { dy: -0.055, s: 0.82, rot: 0.25 }, armL: { rot: 0.38, len: 0.72, dy: -0.03 }, armR: { rot: -0.3, len: 0.75, dy: -0.03 } };
  return {
    sag: { pose: sag, ext, when: "crumple: 0–0.2 s, the legs give" },
    heap: { pose: heap, ext, when: "crumple: from 0.25 s, folded on its knees (held until the fade)" },
    heapNoArm: { pose: { ...heap, cut: { armR: true } }, ext, when: "heavy kill, arm off: folded" },
    heapNoHead: { pose: { ...heap, cut: { neck: true } }, ext, when: "head off: folded" },
  };
}
/** The Spitter's pieces: dead acid (dark, no glow). */
function deadAcid(f: Record<string, FrameDef>): Record<string, FrameDef> {
  for (const d of Object.values(f)) d.pose = { ...d.pose, acid: 0 };
  return f;
}
function pieceFrames(type: ZT, ext: number, halves: boolean): Record<string, FrameDef> {
  const f: Record<string, FrameDef> = {
    pArmR: { pose: { only: "armR" }, ext, when: "piece: an arm (axe, shotgun, blast); left arm = mirrored" },
    pArmL: { pose: { only: "armR" }, ext, when: "piece: left arm", mirror: "pArmR" },
    pHead: { pose: { only: "head" }, ext, when: "piece: the head (axe to the neck, shotgun, blast)" },
    pChunk: { pose: { only: "chunk" }, ext, when: "piece: a lump of trunk (blast, shotgun)" },
  };
  if (halves) {
    f.pUpper = { pose: { only: "upper", tip: 1.75, ...SIDE(1, 0.4) }, ext, when: "Chainsaw: the upper half, face down" };
    f.pLower = { pose: { only: "lower", tip: 1.75, legs: type === "crawler" || type === "spitter" ? 0 : 1 }, ext, when: "Chainsaw / blast: hips and legs" };
  }
  void type;
  return f;
}

export interface TypeDef {
  type: ZT;
  name: string;
  /** The one driving idea of its ending (skill §1). */
  idea: string;
  /** Each element and why it is there, derived from the idea and the body's design. */
  elements: readonly { name: string; why: string }[];
  /** Per look: what the look's identity changes in its ending. */
  looks: readonly string[];
  frames: Record<string, FrameDef>;
  /** Death take A / B: which fall. */
  deathA: "crumple" | "pitch" | "flatten" | "fold" | "burst";
  deathB: "crumple" | "pitch" | null;
  /** Death length (s) of take A (≤ 0.8). */
  deathS: number;
  /** How far a pitch travels forward (m, along its own heading). */
  pitchM: number;
}

const walkerFrames = (): Record<string, FrameDef> => ({
  strike: { pose: { dy: 0.05, tip: 1.06, head: { dy: 0.07 }, armL: { rot: -0.3, len: 1.12 }, armR: { rot: 0.3, len: 1.12 } }, ext: 1.7, when: "attack: on its bite (player.damaged from it), 0–0.06 s in, held to 0.16 s, out by 0.42 s" },
  ...crumpleFrames(1.7),
  ...fallFrames(0.42, 2.9),
  ...pieceFrames("walker", 1.7, true),
});

export const TYPEDEFS: Readonly<Record<ZT, TypeDef>> = {
  walker: {
    type: "walker",
    name: "Walker",
    idea: "A dead body that kept walking: when it is stopped, it simply folds.",
    elements: [
      { name: "Attack: the reach closes", why: "Its arms are always out in front (the approved walk). The bite is those hands finally clamping together while the head darts in 0.07 m: the pose it has all along, completed." },
      { name: "Death: folds where it stands", why: "No momentum and no balance to lose: the knees go and it sags onto them, pushed one step back by the shot, onto its own 9.16 pool (body and blood in one place)." },
      { name: "Breaks at the sleeve tear", why: "Its sleeves are already torn at the forearm and the cuff frays (the drawing): an axe takes the arm at the shoulder, where the sleeve seam already gave; the cut face shows the shirt colour round the meat." },
      { name: "Inside: dark, old blood", why: "It has been dead a while: the meat is dark (9.16's deep red-brown), no bright red, a pale bone; the pool is BL-G as picked." },
    ],
    looks: ["W1 shirt: jeans when it lies down; the collar stays on the trunk, the head comes off above it.", "W2 hoodie: the hood bunched behind the neck stays with the trunk: a head cut leaves the hood empty.", "W3 flannel: work trousers and boots; the check carries onto the severed sleeve.", "W4 jacket: the belt line is where a chainsaw cut runs."],
    frames: walkerFrames(),
    deathA: "crumple",
    deathB: "pitch",
    deathS: 0.7,
    pitchM: 0.42,
  },
  runner: {
    type: "runner",
    name: "Runner",
    idea: "All speed and no balance: it dies still running.",
    elements: [
      { name: "Attack: a swipe at full stride", why: "It never stops to bite: one pumping arm swings across (0.9 rad) as it leans into you, the shoulders twisting the way the stride already twists them." },
      { name: "Death: thrown forward by its own speed", why: "4 m/s carried into the ground: the legs stop, the body pitches face down and skids 0.9 m along its run, long and thin: still the leaning, thin silhouette (readability rule)." },
      { name: "The race number goes with the trunk", why: "The marathon number pinned on its back is its identity: cuts never cross it (a waist cut runs below it)." },
      { name: "Bare legs, worn trainers", why: "A marathon runner: race shorts, bare legs, muted grey trainers (not white: white is for pick-ups)." },
    ],
    looks: ["R1 race 1042", "R2 race 217"],
    frames: {
      strike: { pose: { ph: 0.25, rot: -0.15, dy: 0.06, head: { dy: 0.04 }, armR: { rot: 0.9, len: 1.2, dy: 0.04 } }, ext: 1.7, when: "attack: on its hit, 0–0.05 s in, held to 0.12 s, out by 0.35 s" },
      ...fallFrames(0.9, 3.4),
      ...crumpleFrames(1.7),
      ...pieceFrames("runner", 1.7, true),
    },
    deathA: "pitch",
    deathB: "crumple",
    deathS: 0.6,
    pitchM: 0.9,
  },
  crawler: {
    type: "crawler",
    name: "Crawler",
    idea: "Already half dead, dragging its insides: dying only lets go.",
    elements: [
      { name: "Attack: grab the ankle", why: "It bites low and slows you 30 % for 1 s: one arm lunges 30 % longer and clamps, the head follows, and the body hauls 0.06 m forward on that grip." },
      { name: "Death: the arms let go", why: "It is already on the ground: the arms splay and go limp, the head drops, the lurch stops. It stays long and low the whole time (readability rule)." },
      { name: "Little left to cut", why: "No legs: heavy kills take the head or an arm; the saw cuts across the trunk and the entrail rope it drags stays behind with the smear." },
      { name: "Its smear is its mark", why: "The drag smear and the hand prints (9.16 BT-G) are kept; its pool joins the smear." },
    ],
    looks: ["C1", "C2"],
    frames: {
      strike: { pose: { ph: 0.25, dy: 0.06, head: { dy: 0.05 }, armR: { rot: 0.2, len: 1.1, dy: 0.03 } }, ext: 2.0, when: "attack: on its bite, 0–0.06 s, held to 0.2 s (the grip), out by 0.45 s" },
      limp: { pose: { s: 0.98, head: { dy: 0.03, s: 0.94 }, armL: { rot: 0.35, len: 1.05 }, armR: { rot: -0.4, len: 1.05 } }, ext: 1.9, when: "death: 0–0.2 s, the grip lets go" },
      flat: { pose: { s: 0.97, head: { dy: 0.06, s: 0.9, rot: 0.3 }, armL: { rot: 0.7, len: 1.1 }, armR: { rot: -0.75, len: 1.1 } }, ext: 1.9, when: "death: from 0.2 s, flat (held until the fade)" },
      flatNoArm: { pose: { s: 0.97, head: { dy: 0.06, s: 0.9, rot: 0.3 }, armL: { rot: 0.7, len: 1.1 }, cut: { armR: true } }, ext: 1.9, when: "axe: arm off" },
      flatNoHead: { pose: { s: 0.97, armL: { rot: 0.7, len: 1.1 }, armR: { rot: -0.75, len: 1.1 }, cut: { neck: true } }, ext: 1.9, when: "head off (axe, saw, shotgun)" },
      ...pieceFrames("crawler", 1.9, false),
    },
    deathA: "flatten",
    deathB: null,
    deathS: 0.45,
    pitchM: 0,
  },
  spitter: {
    type: "spitter",
    name: "Spitter",
    idea: "A body turned into an acid gland: when it dies, the acid dies first.",
    elements: [
      { name: "Attack: windup kept, then the spit", why: "The 0.6 s rear-back with the blazing mouth stays exactly (the telegraph). New: the release on `spitter.spat`: the neck snaps forward, the mouth leads, the arms fly back, then it recovers." },
      { name: "Death: the glow goes out first", why: "Weak = dim: the mouth's and pustules' glow layer drops to 0 in 0.15 s, before the body moves, so a dying Spitter never reads as one about to spit." },
      { name: "It folds over its gland", why: "Hunched already: it curls forward over its chest, arms drawn in, the head down: a small, dark knot." },
      { name: "Dead acid is dark", why: "Its last drool is a dark stain with no glow, so it can never be mistaken for the 1 m acid zone (AC-N), which glows and hurts." },
    ],
    looks: ["P4 skin a", "P4 skin b"],
    frames: {
      strike: { pose: { dy: 0.035, head: { dy: 0.06, s: 1.06 }, armL: { rot: 0.35 }, armR: { rot: -0.35 } }, ext: 2.6, when: "attack: on spitter.spat, 0–0.06 s, held to 0.15 s, out by 0.4 s" },
      sag: { pose: { acid: 0, s: 0.95, head: { dy: -0.02, s: 0.94 }, armL: { rot: 0.4, len: 0.9 }, armR: { rot: -0.4, len: 0.9 } }, ext: 2.6, when: "death: 0.15–0.35 s, folding" },
      heap: { pose: { acid: 0, headUnder: true, s: 0.88, head: { dy: -0.04, s: 0.85, rot: 0.3 }, armL: { rot: 0.95, len: 0.78 }, armR: { rot: -0.85, len: 0.78 } }, ext: 2.6, when: "death: from 0.35 s, curled (held until the fade)" },
      heapNoArm: { pose: { acid: 0, headUnder: true, s: 0.88, head: { dy: -0.04, s: 0.85, rot: 0.3 }, armL: { rot: 0.95, len: 0.78 }, cut: { armR: true } }, ext: 2.6, when: "axe: arm off" },
      heapNoHead: { pose: { acid: 0, s: 0.88, armL: { rot: 0.95, len: 0.78 }, armR: { rot: -0.85, len: 0.78 }, cut: { neck: true } }, ext: 2.6, when: "head off (shotgun)" },
      ...deadAcid(pieceFrames("spitter", 2.6, true)),
    },
    deathA: "fold",
    deathB: null,
    deathS: 0.7,
    pitchM: 0,
  },
  brute: {
    type: "brute",
    name: "Brute",
    idea: "A mountain that falls: slow to go, and the ground feels it.",
    elements: [
      { name: "Attack: wind-up kept, then the hammer", why: "The 0.5 s raised-arms pose under the clothes stays exactly. New: at the swing both fists drive forward and down together, shoulders rolling in (arms still under the clothes), then 0.35 s to recover: the 1.5 m knockback reads as the result of that blow." },
      { name: "Death: knees first, then like a tree", why: "Its weight decides: it drops to its knees (0–0.3 s), hangs, then falls forward flat (0.3–0.65 s). It stays the widest thing on screen (readability)." },
      { name: "Dust from the ground at impact", why: "Secondary follows: when the chest hits (0.62 s) dust is pushed out from under it along the ground (FX 5: dust comes from where the force meets the ground), not from the body." },
      { name: "Too big to cut through", why: "120 HP and 1.2 m wide: an axe, saw or shotgun takes an arm, not the body in half; an explosion takes both arms. No head-off: the helmets and heads are its identity (BR1 helmet, BR2 hard hat)." },
      { name: "Armour sheds plates", why: "BR1, the riot cop, wears plates and a riot shield slung across its back: as it falls, the shield slides off (a piece), the armour does not bleed." },
    ],
    looks: ["BR1 riot cop: the shield slides off its back as it tips; shoulder armour keeps the cut clean at the plate's edge.", "BR2 site worker: the hi-vis vest stays on; the arm comes off below the short sleeve.", "BR3 butcher: bare arms; the most blood (it is soaked already).", "BR4 bodybuilder: bare arms; the cut face shows the thick muscle.", "BR5 prisoner: the wrist chain goes with the severed arm."],
    frames: {
      strike: { pose: { dy: 0.07, tip: 1.08, head: { dy: 0.03 }, armL: { rot: -0.42, len: 1.12 }, armR: { rot: 0.42, len: 1.12 } }, ext: 1.7, when: "attack: when its state leaves WINDUP (the swing tick), 0–0.05 s, held to 0.17 s, out by 0.45 s" },
      kneel: { pose: { s: 0.93, tip: 1.15, head: { dy: -0.03, s: 0.95 }, ...SIDE(1, 0.25, 0.95) }, ext: 2.4, when: "death: 0–0.3 s, on its knees" },
      ...(() => {
        const f = fallFrames(0.55, 2.4);
        delete f.buckle;
        for (const [k, d] of Object.entries(f)) d.pose = { ...d.pose, shield: k.startsWith("down") ? 0.75 : 0.3 };
        delete f.fallNoHead;
        delete f.downNoHead;
        return f;
      })(),
      ...(() => {
        const f = crumpleFrames(1.7);
        delete f.heapNoHead;
        for (const [k, d] of Object.entries(f)) d.pose = { ...d.pose, shield: k.startsWith("heap") ? 0.55 : 0.2 };
        return f;
      })(),
      pArmR: { pose: { only: "armR" }, ext: 1.7, when: "piece: an arm; left = mirrored" },
      pArmL: { pose: { only: "armR" }, ext: 1.7, when: "piece: left arm", mirror: "pArmR" },
      pChunk: { pose: { only: "chunk" }, ext: 1.7, when: "piece: a lump (blast)" },
    },
    deathA: "pitch",
    deathB: "crumple",
    deathS: 0.8,
    pitchM: 0.55,
  },
  bloater: {
    type: "bloater",
    name: "Bloater",
    idea: "A bag of gas held in by skin: every death is the bag giving way.",
    elements: [
      { name: "Attack: the swell, kept", why: "Its attack is its death: the 1 s swell (three frames, the green tint pulse, the fuse ring) stays exactly." },
      { name: "Death: the skin splits along the veins", why: "The sim bursts every dying Bloater (onZombieKilled), from any weapon. The last swell frame holds for 0.06 s, then it is gone in BX-G's flash (picked, unchanged)." },
      { name: "What is left: the empty skin", why: "New: the torn, flattened skin and clothes of its look lie in the bile where it stood (a piece, same lifetime as the others), so the street keeps its mark." },
      { name: "Weapons only choose where it opens", why: "An axe, saw or shot opens it on the side it came from: the skin lies thrown downrange. Blood-only setting: the skin still shows (it is clothes and skin, no gore)? Question for the designer." },
    ],
    looks: ["BL1 office: the shirt and tie lie in the bile.", "BL2 hazmat: the yellow suit tears like a balloon.", "BL3 sewer: waders.", "BL4 tourist: the floral shirt.", "BL5 gas sacs: the sacs are gone, only skin."],
    frames: {
      swell3: { pose: { swell: 1 }, ext: 1.8, when: "game frame: the last swell stage (kept), held 0.06 s into the death", game: "zombie_bloater_swell3" },
      pSkin: { pose: { only: "skin" }, ext: 1.8, when: "piece: the empty skin (stays like the other pieces)" },
    },
    deathA: "burst",
    deathB: null,
    deathS: 0.15,
    pitchM: 0,
  },
};

/* ------------------------------------------------------------------ the timeline (planAt) */

/** One sprite of the plan at time t (world metres, relative to the zombie's spot; the zombie faces −x, toward the shooter). */
export interface Spr {
  frame: string;
  x: number;
  y: number;
  rot: number;
  a: number;
  /** Height above the ground (m): a soft shadow down-right grows with it. */
  z?: number;
  flip?: boolean;
  /** Multiply darkening (0 = none, 1 = char black). */
  dark?: number;
  /** Extra scale (the Spitter's windup pulse). */
  sc?: number;
}
export interface Mark {
  kind: "pool" | "drop" | "mist" | "dust" | "glow" | "bile" | "flash" | "smoke" | "soot" | "spurt" | "drool";
  x: number;
  y: number;
  /** Size (m) and rotation. */
  w: number;
  rot: number;
  a: number;
  v?: number;
}
export interface PlanState {
  body: Spr[];
  pieces: Spr[];
  marks: Mark[];
  /** The Spitter's glow layer level (0–1). */
  glow: number;
  /** Bloater swell tint (0–1). */
  swell: number;
  /** Labels of what the game sends at this moment (for the key moments). */
  note: string;
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t: number, a: number, b: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const easeOut = (x: number): number => 1 - Math.pow(1 - clamp01(x), 3);

/** Corpse rules (ZC): A fades 0.8 → 1.2 s; B stays (shown to 3 s on the page). */
export const ZC = { fadeFrom: 0.8, fadeTo: 1.2 };
/** Piece rules: fly time, arc, rest. */
export const PIECE = { flyMin: 0.35, flyMax: 0.55, arcMin: 0.35, arcMax: 1.0, restS: 15, fadeS: 1.5 };
/** Caps (proposed new controls.json › fx keys; ?fx=low halves). */
export const CAPS = { maxDeathAnims: 16, maxGorePieces: 64, decalsTry: 300, decalsKeep: 200 };

interface Ctx {
  td: TypeDef;
  take: "now" | "A" | "B";
  action: ActionId;
  t: number;
  corpse: "A" | "B";
  gore: boolean;
  low: boolean;
  st: PlanState;
}

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The walking / standing frame of a look (the game's own picture). */
export const STAND = "stand";

/** Two-frame crossfade like the game's (B19): picture alone at either end, blended in the middle. */
function xfade(st: PlanState, a: string, b: string, k: number, x: number, y: number, rot: number, extra: Partial<Spr> = {}): void {
  const w = clamp01((k - 0.25) / 0.5);
  if (w < 1) st.body.push({ frame: a, x, y, rot, a: 1, ...extra });
  if (w > 0) st.body.push({ frame: b, x, y, rot, a: w, ...extra });
}

/** The 9.16 BL-G blood of a kill (unchanged): pool downrange (kill dir +x), drops, mist. `k` = size by the radius. */
function bloodBLG(st: PlanState, t: number, k: number, seed: number, low: boolean, more = 1): void {
  const tp = t - 0.02;
  if (tp > 0) {
    const g = 0.3 + 0.7 * clamp01(tp / 0.3);
    st.marks.push({ kind: "pool", x: 0.12 * k, y: 0, w: 1.38 * k * g, rot: 0, a: 0.97 * clamp01(tp / 0.04), v: seed % 3 });
  }
  const n = Math.round((low ? 3 : 6) * more);
  for (let j = 0; j < n; j++) {
    const a = (hash(seed + j) - 0.5) * 1.2;
    const d = 0.3 + hash(seed * 3 + j) * 0.3 * more;
    const f = clamp01(t / 0.13);
    st.marks.push({ kind: "drop", x: Math.cos(a) * d * f, y: Math.sin(a) * d * f, w: 0.06 + 0.04 * (more - 1), rot: a, a: 0.85, v: j & 1 });
  }
  const m = low ? 2 : 4;
  for (let j = 0; j < m; j++) {
    const tt = t - j * 0.012;
    if (tt < 0 || tt > 0.3) continue;
    const a = (j - (m - 1) / 2) * 0.45;
    const d = 0.1 + 0.35 * (tt / 0.3);
    st.marks.push({ kind: "mist", x: Math.cos(a) * d, y: Math.sin(a) * d, w: 0.22 + 0.4 * (tt / 0.3), rot: j, a: 0.6 * (1 - tt / 0.3), v: j % 3 });
  }
}

/** A flying piece: starts at (x0, y0), flies `d` m along angle `ang`, arc up to `h`, spins, lands at `fly`, slides 0.08 m. */
function flyPiece(st: PlanState, frame: string, t: number, t0: number, x0: number, y0: number, ang: number, d: number, h: number, fly: number, spin: number, rot0: number, flip = false): void {
  const tt = t - t0;
  if (tt < 0) return;
  const f = clamp01(tt / fly);
  const slide = tt > fly ? 0.08 * easeOut((tt - fly) / 0.25) : 0;
  const dd = d * (f * (2 - f) * 0.35 + f * 0.65) + slide;
  const z = 4 * h * f * (1 - f);
  const spinT = spin * Math.min(tt, fly) + (tt > fly ? spin * 0.1 * easeOut((tt - fly) / 0.25) : 0);
  st.pieces.push({ frame, x: x0 + Math.cos(ang) * dd, y: y0 + Math.sin(ang) * dd, rot: rot0 + spinT, a: 1, z, flip });
  // a smear where it lands
  if (tt > fly) st.marks.push({ kind: "drop", x: x0 + Math.cos(ang) * (d + 0.04), y: y0 + Math.sin(ang) * (d + 0.04), w: 0.14, rot: ang, a: 0.75 * clamp01((tt - fly) / 0.1), v: 1 });
}

/** The body's death path for a type (take A or B), frames chosen by `cut` (""/NoArm/NoHead). Heading −x (π). */
function deathBody(c: Ctx, path: TypeDef["deathA"] | "crumple" | "pitch", cut: "" | "NoArm" | "NoHead", t: number, dark = 0): void {
  const st = c.st;
  const H = Math.PI;
  const td = c.td;
  const fade = c.corpse === "A" ? 1 - ramp(t, ZC.fadeFrom, ZC.fadeTo) : 1;
  const ex: Partial<Spr> = { dark: Math.max(dark, 0.15 * ramp(t, 0.3, 0.8)) };
  const push = (sp: Spr): void => {
    sp.a *= fade;
    st.body.push(sp);
  };
  const before = st.body.length;
  if (path === "pitch") {
    // knees (0–0.18; the Brute 0–0.3), tip (→ 0.45; Brute → 0.65), down; the Runner skids along its heading
    const kE = td.type === "brute" ? 0.3 : 0.18;
    const tE = td.type === "brute" ? 0.65 : 0.45;
    const first = td.type === "brute" ? "kneel" : "buckle";
    const fallF = cut ? `fall${cut}` : "fall";
    const downF = cut ? `down${cut}` : "down";
    const skid = td.type === "runner" ? 0.35 * easeOut((t - 0.3) / 0.3) * (t > 0.3 ? 1 : 0) : 0;
    const x = skid;
    // a heavy blow at close range (axe, saw, shotgun) turns the body: it falls to its side, away from the blade (the blow
    // comes in on its right, −y on the page, so it falls toward +y), instead
    // of onto the survivor who dealt it
    const turn = c.action === "axe" || c.action === "saw" || c.action === "shotgun" ? -1.25 * easeOut((t - 0.05) / 0.4) * (t > 0.05 ? 1 : 0) : 0;
    const R = H + turn;
    // the Runner's skid follows the way it falls (its heading, turned away from a blade)
    const sx = skid * Math.cos(R);
    const sy = skid * Math.sin(R);
    if (t < kE) xfade(st, STAND, first, t / kE, sx, sy, R, ex);
    else if (t < tE) xfade(st, first, fallF, (t - kE) / (tE - kE), sx, sy, R, ex);
    else xfade(st, fallF, downF, (t - tE) / 0.12, sx, sy, R, ex);
    if (td.type === "brute" && t > 0.6 && t < 1.4) {
      // dust pushed out from under the chest along the ground
      const k = clamp01((t - 0.62) / 0.6);
      for (let j = 0; j < 6; j++) {
        const a = Math.PI + (j - 2.5) * 0.45;
        st.marks.push({ kind: "dust", x: -0.9 * Math.cos(turn) + Math.cos(a) * (0.3 + 0.8 * easeOut(k)), y: -0.9 * Math.sin(turn) + Math.sin(a) * (0.3 + 0.8 * easeOut(k)), w: 0.5 + 0.7 * k, rot: j, a: 0.42 * (1 - k) * clamp01((t - 0.6) / 0.05), v: j % 3 });
      }
    }
  } else if (path === "crumple" || path === "fold") {
    const back = 0.22 * easeOut(t / 0.25); // pushed back along the kill direction (+x) onto its pool
    const heapF = cut ? `heap${cut}` : "heap";
    if (t < 0.2) xfade(st, STAND, "sag", t / 0.2, back, 0, H, ex);
    else xfade(st, "sag", heapF, (t - 0.2) / 0.15, back, 0, H, ex);
  } else if (path === "flatten") {
    const f = cut ? `flat${cut}` : "flat";
    if (t < 0.2) xfade(st, STAND, "limp", t / 0.2, 0, 0, H, ex);
    else xfade(st, "limp", f, (t - 0.2) / 0.2, 0, 0, H, ex);
  }
  for (let i = before; i < st.body.length; i++) (st.body[i] as Spr).a *= fade;
  void push;
}

/** Fills `st` with the plan for (type, action, take) at time t. */
export function planAt(td: TypeDef, action: ActionId, take: "now" | "A" | "B", t: number, opts: { corpse: "A" | "B"; gore: boolean; low: boolean; seed: number }): PlanState {
  const st: PlanState = { body: [], pieces: [], marks: [], glow: td.type === "spitter" ? 1 : 0, swell: 0, note: "" };
  const c: Ctx = { td, take, action, t, corpse: opts.corpse, gore: opts.gore, low: opts.low, st };
  const H = Math.PI;
  const k = { walker: 1, runner: 1, crawler: 1, spitter: 1, brute: 0.6 / 0.35, bloater: 0.5 / 0.35 }[td.type];
  const seed = opts.seed;

  /* ---------------- attack ---------------- */
  if (action === "attack") {
    if (td.type === "bloater") {
      // the swell (kept): 3 frames over 1 s by fuse progress, then the burst at 1.0 s
      const p = clamp01(t / 1.0);
      const stage = p < 0.34 ? 1 : p < 0.67 ? 2 : 3;
      if (t < 1.0) st.body.push({ frame: `swell${stage}`, x: 0, y: 0, rot: H, a: 1 });
      st.swell = p;
      if (t >= 1.0) burst(c, t - 1.0, take);
      st.note = t < 1 ? `swell stage ${stage} (game, kept)` : "burst";
      return st;
    }
    const lead = td.type === "spitter" ? 0.6 : td.type === "brute" ? 0.5 : 0;
    if (lead > 0 && t < lead) {
      // the telegraph, exactly as the game: the windup frame (+ the Spitter's pulse)
      const tt = t;
      const sc = td.type === "spitter" ? 1 + 0.08 * (0.5 - 0.5 * Math.cos(tt * 5 * 2 * Math.PI)) : 1;
      st.body.push({ frame: "windup", x: 0, y: 0, rot: H, a: 1, sc });
      st.note = td.type === "spitter" ? "WINDUP: rear-back, glowing mouth, pulse (kept)" : "WINDUP: raised arms under the clothes (kept)";
      return st;
    }
    const ta = t - lead;
    if (take === "now") {
      st.body.push({ frame: STAND, x: 0, y: 0, rot: H, a: 1 });
      st.note = lead ? "game: back to the walk frame at once" : "game: no attack pose (the bite is invisible)";
      return st;
    }
    const inE = td.type === "runner" || td.type === "brute" ? 0.05 : 0.06;
    const hold = { walker: 0.16, runner: 0.12, crawler: 0.2, spitter: 0.15, brute: 0.17, bloater: 0 }[td.type];
    const out = { walker: 0.42, runner: 0.35, crawler: 0.45, spitter: 0.4, brute: 0.45, bloater: 0 }[td.type];
    const haul = td.type === "crawler" ? -0.06 * ramp(ta, hold, out) : 0;
    if (ta < inE) xfade(st, STAND, "strike", ta / inE, haul, 0, H);
    else if (ta < hold) st.body.push({ frame: "strike", x: haul, y: 0, rot: H, a: 1 });
    else xfade(st, "strike", STAND, (ta - hold) / (out - hold), haul, 0, H);
    st.note = ta < hold ? "strike (new)" : ta < out ? "recover" : "walk frame";
    return st;
  }

  /* ---------------- kills ---------------- */
  if (td.type === "bloater") {
    if (take === "now") {
      // today: gone at once, the burst plays (BX-G when the atlas is there)
      burst(c, t, "now");
      st.note = "game: the body vanishes, BX-G burst";
      return st;
    }
    if (t < 0.06) st.body.push({ frame: "swell3", x: 0, y: 0, rot: H, a: 1 });
    burst(c, t, take);
    if (opts.gore || true) {
      // the empty skin, thrown a little downrange (the kill side opens first)
      const off = action === "death" || action === "fire" ? 0.15 : 0.35;
      if (t > 0.1) st.pieces.push({ frame: "pSkin", x: off * easeOut((t - 0.1) / 0.3), y: 0, rot: H + 0.2, a: clamp01((t - 0.1) / 0.06), dark: action === "fire" ? 0.6 : 0 });
    }
    st.note = t < 0.06 ? "the skin splits (last swell frame held)" : "BX-G burst; the empty skin lies in the bile";
    return st;
  }

  if (take === "now") {
    // today: the body is hidden the frame its kill arrives; 9.16 BL-G blood (or the old 0.35 m splat as fallback)
    if (t < 0) st.body.push({ frame: STAND, x: 0, y: 0, rot: H, a: 1 });
    if (action !== "fire") bloodBLG(st, t, k, seed, opts.low);
    st.note = "game: gone at once; BL-G pool, drops, mist";
    if (td.type === "spitter") st.glow = 0;
    return st;
  }

  const pathA = take === "A" ? td.deathA : (td.deathB ?? td.deathA);
  const path = pathA as "crumple" | "pitch" | "flatten" | "fold";
  // The Spitter's glow dies first (0.15 s), before anything moves
  if (td.type === "spitter") st.glow = 1 - ramp(t, 0, 0.15);
  const gore = opts.gore;
  const sideOfSwing = 1; // the swing / shot comes from the zombie's right (+y on the page): the right arm goes
  const fwdOf = (p: typeof path): number => (p === "pitch" ? -td.pitchM : 0.22);

  if (action === "death") {
    deathBody(c, path, "", t);
    bloodBLG(st, t, k, seed, opts.low);
    st.note = t < 0.2 ? "the hit lands: BL-G blood thrown downrange" : t < td.deathS ? "falling" : t < 1.2 ? "down; corpse fades (ZC)" : "the pool stays";
    if (td.type === "spitter" && t > 0.4) st.marks.push({ kind: "drool", x: 0.05 + 0.12, y: 0.02, w: 0.32 * clamp01((t - 0.4) / 0.5), rot: 0.3, a: 0.8 });
    return st;
  }
  if (action === "fire") {
    // burnt: no blood (the flame cauterises), the body chars as it crumples; soot where it lay
    const dark = 0.25 + 0.6 * ramp(t, 0, 0.5);
    deathBody(c, td.type === "crawler" ? "flatten" : "crumple", "", t, dark);
    st.marks.push({ kind: "soot", x: 0.22, y: 0, w: 1.1 * k * clamp01(t / 0.6), rot: 0, a: 0.6 });
    for (let j = 0; j < 3; j++) {
      const tt = t - j * 0.2;
      if (tt > 0 && tt < 1.4) st.marks.push({ kind: "smoke", x: 0.22 + 0.1 * j + tt * 0.25, y: -0.1 + j * 0.1 - tt * 0.15, w: 0.4 + tt * 0.6, rot: j, a: 0.35 * (1 - tt / 1.4) });
    }
    st.note = "charred crumple: no blood, soot mark; the ignite flames are the fire family's";
    return st;
  }

  // heavy and explosive kills
  const brute = td.type === "brute";
  if (!gore) {
    // Blood only (Story 10.1 setting): no pieces; the body plays its plain death; blood as the action's own
    deathBody(c, path, "", t);
    bloodBLG(st, t, k, seed, opts.low, action === "saw" ? 1.5 : action === "blast" ? 1.3 : 1);
    st.note = "Gore: Blood only — no pieces, the plain death, blood still shows";
    return st;
  }

  if (action === "axe") {
    const head = td.type === "crawler" && false;
    const cut = head ? "NoHead" : "NoArm";
    deathBody(c, path, cut, t);
    bloodBLG(st, t, k, seed, opts.low);
    // the arm flies off along the swing (from the zombie's right, sweeping across): out to its left and back
    const sx = (brute ? 0.3 : 0.1) * 1;
    const sy = -sideOfSwing * (brute ? 0.5 : 0.22);
    flyPiece(st, "pArmR", t, 0, sx, sy, -Math.PI / 2 + 0.5, brute ? 1.0 : 0.9, 0.45, 0.4, 7, H);
    // the stump spurts 3 times (0–0.3 s)
    for (let j = 0; j < 3; j++) {
      const tt = t - j * 0.1;
      if (tt > 0 && tt < 0.25) st.marks.push({ kind: "spurt", x: fwdOf(path) * clamp01(t / 0.45) * 0.5 + sx * 0.5, y: sy * 0.6 - tt * 1.2, w: 0.12 + tt * 0.5, rot: -Math.PI / 2, a: 0.8 * (1 - tt / 0.25) });
    }
    st.note = "Fire Axe: the arm on the blade's side comes off at the shoulder; the body falls without it";
    return st;
  }
  if (action === "saw") {
    if (brute || td.type === "crawler") {
      deathBody(c, path, td.type === "crawler" ? "NoHead" : "NoArm", t);
      bloodBLG(st, t, k, seed, opts.low, 1.5);
      if (td.type === "crawler") flyPiece(st, "pHead", t, 0, -0.14, 0, -Math.PI / 2 + 0.35, 0.55, 0.25, 0.35, 5, H); // thrown off to the side of the sweep, never back at the survivor
      else flyPiece(st, "pArmR", t, 0, 0.3, -0.5, -Math.PI / 2 + 0.3, 0.7, 0.3, 0.4, 5, H);
      st.note = td.type === "crawler" ? "Chainsaw: across the shoulders, the head goes; the trunk stays with its smear" : "Chainsaw: too big to halve: the saw takes the arm";
      return st;
    }
    // halves: the upper half pitches forward (toward the saw's push), the hips and legs fold where they stood
    const fade = c.corpse === "A" ? 1 - ramp(t, ZC.fadeFrom, ZC.fadeTo) : 1;
    const u = easeOut(t / 0.45);
    st.body.push({ frame: "pLower", x: 0.05 * u, y: 0, rot: H, a: fade * ramp(t, 0, 0.12), dark: 0.15 * ramp(t, 0.3, 0.8) });
    if (t < 0.12) st.body.push({ frame: STAND, x: 0, y: 0, rot: H, a: 1 - t / 0.12 });
    // the saw sweeps across: the top topples off to the side of the sweep, on its side, head still toward the survivor
    st.body.push({ frame: "pUpper", x: 0.04 * u, y: 0.5 * u, rot: H + 0.3 * u, a: fade * ramp(t, 0, 0.12), dark: 0.15 * ramp(t, 0.3, 0.8) });
    bloodBLG(st, t, k, seed, opts.low, 1.5);
    // CS-A: 6 heavy drops thrown out of the cut, landing 0.5–1.2 m behind
    st.note = "Chainsaw: through the waist: the top topples off along the sweep, hips and legs fold where they stood (CS-A blood)";
    return st;
  }
  if (action === "shotgun") {
    const cut = brute ? "NoArm" : "NoHead";
    deathBody(c, path, cut, t);
    bloodBLG(st, t, k, seed, opts.low, 1.3);
    if (brute) flyPiece(st, "pArmR", t, 0, 0.3, -0.5, 0.35, 1.3, 0.4, 0.45, 6, H);
    else {
      const hy = td.type === "spitter" ? 0.2 : 0.12;
      flyPiece(st, "pHead", t, 0, -hy, 0, 0.18, 1.25, 0.55, 0.45, 9, H);
      flyPiece(st, "pChunk", t, 0, -0.05, 0.1, -0.25, 1.4, 0.4, 0.4, 6, 0.4);
    }
    st.note = brute ? "Shotgun: the Brute loses an arm" : "Shotgun: the blast takes the head and a lump of shoulder downrange";
    return st;
  }
  // blast: the body is gone at once, the pieces fly from the blast centre (here 1.6 m to the zombie's left-front)
  if (brute) {
    deathBody(c, "pitch", "NoArm", t);
    flyPiece(st, "pArmR", t, 0, 0.3, -0.5, -0.6, 1.4, 0.9, 0.5, 8, H);
    flyPiece(st, "pArmL", t, 0, 0.3, 0.5, 0.7, 1.2, 0.8, 0.5, -7, H, true);
    bloodBLG(st, t, k, seed, opts.low, 1.3);
    st.note = "Explosion: too big to burst: both arms torn off, it falls";
    return st;
  }
  if (t < 0.03) st.body.push({ frame: STAND, x: 0, y: 0, rot: H, a: 1 });
  const out = -0.9; // away from the blast (the blast centre is at the lower left on the page: pieces fly up and right)
  const list: [string, number, number, number, number, boolean][] = [
    ["pHead", -0.12, 0, out - 0.5, 1.8, false],
    ["pArmR", 0, -0.22, out - 1.0, 1.5, false],
    ["pArmL", 0, 0.22, out + 0.4, 1.4, true],
    ["pChunk", 0.02, 0, out, 1.1, false],
    ["pLower", 0.1, 0, out + 0.9, 0.7, false],
    ["pChunk", 0.05, 0.05, out - 0.2, 2.0, false],
  ];
  const n = opts.low ? 3 : list.length;
  for (let i = 0; i < n; i++) {
    const [f, x0, y0, ang, d, flip] = list[i] as (typeof list)[number];
    if (!td.frames[f]) continue;
    flyPiece(st, f, t, 0, x0, y0, ang, d, 0.5 + hash(seed + i) * 0.6, 0.35 + hash(seed * 7 + i) * 0.2, (hash(seed + i * 3) - 0.5) * 16, H + i, flip);
  }
  bloodBLG(st, t, k, seed, opts.low, 1.4);
  st.note = "Explosion: burst apart, pieces thrown from the blast";
  return st;
}

/** The Bloater's burst, sketched from BX-G's numbers (flash 0.14 s, bile drops inside R 0.3–0.9 in 0.3–0.6 s, the gas rim at 2.5 m). */
function burst(c: Ctx, t: number, _take: string): void {
  const st = c.st;
  if (t < 0) return;
  if (t < 0.14) st.marks.push({ kind: "flash", x: 0, y: 0, w: 2.4, rot: 0, a: 1 - t / 0.14 });
  for (let j = 0; j < 12; j++) {
    const a = j * 0.52 + hash(j) * 0.4;
    const d = 2.5 * (0.3 + 0.6 * hash(j + 40)) * easeOut(t / (0.3 + 0.3 * hash(j + 9)));
    st.marks.push({ kind: "bile", x: Math.cos(a) * d, y: Math.sin(a) * d, w: 0.35 + hash(j + 3) * 0.3, rot: a, a: 0.85, v: j % 4 });
  }
  st.marks.push({ kind: "glow", x: 0, y: 0, w: 5, rot: 0, a: 0.35 * clamp01(t / 0.25) });
}
