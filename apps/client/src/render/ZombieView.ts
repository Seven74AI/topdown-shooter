import { toMiddle2, unseenOnSplit } from "./split/offSplit";
import * as Phaser from "phaser";
import { BLOATER_SWELL_FRAMES, BRUTE_WINDUP_FRAMES, SPITTER_WINDUP_FRAMES, ZOMBIE_FRAMES, ensureAtlases } from "./city/spriteAtlas";
import { fuseProgress, swellPulse, swellStage, swellTint } from "./bloaterLook";
import { GurgleCues, windupScale } from "./spitCue";
import { CHAR_EXTENT_R } from "./city/spriteArt";
import { castSeen, charFx, charReady, needSheet, veinSheetOf, ensureCharacterSheets, frameSide, isLoopType, layerNames, loopReady, pumpCharacters, walkFrames, zombieSheet, type LayerNames } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame, isLivingPic, animSheetFor, animSheetOf } from "./city/zombieAnimFrames";
import { NEW_ZOMBIE_DRAW_R_M, isNewZombie, type NewZombieType } from "./city/newZombieFrames";
import { DOG_BODY, chainedFaceM } from "./chainedAnchors";
import type { PairLooks } from "./ChainedView";
import { FACE_DOWN_S, FACE_UP_S, PLAN, grabberFaceM, newPoseSample } from "./newZombiePlan";
import { NOW_BERSERK, NOW_FEED, NOW_FLEE, NOW_NEAR, NOW_HOLD, NOW_RAGE, NOW_RISE, NOW_SCREAM, NOW_SLIP, NOW_SMOTHER, NOW_SNATCH, NOW_STEAL, NOW_STILL, NOW_WALK, NOW_WINDUP, NewZombiePoses } from "./newZombiePoses";
import { LooterBag } from "./looterPlan";
import { ramp } from "./animSample";
import { STRIKE, STRIKE_FRAME, newSample, strikeAt } from "./zombieAnimPlan";
import { ZombieDeathView, type DeathStart } from "./ZombieDeathView";
import { killKindOf as killKindOfSlot, type KillKind } from "./zombieAnimPlan";
import { getSettings } from "../settings/settings";
import { sheenStep } from "./city/charRelight";
import { breath, glowPulse, loopSeconds, phaseOffset, sway, zombieAnim } from "./charAnim";
import { CharacterFxView } from "./CharacterFxView";
import { fxLow } from "./fx/fxQuality";
import { HT, litCorners } from "./gunFx";
import { TICK_DT_S, screamElapsedTicks, ZOMBIE_TYPES, bloaterLookIndex, bruteLookIndex, headingToRad, PLACE_NEAR_M, ZOMBIE_STATE, hasBody, isGrabState, isGrabberBusyState, isLyingState, isScreamState, isSwellState, isFrozenState, isWindupState, placeNear, type PlayerState, type Balance, type World, type ZombieTypeId } from "@topdown/shared";
import { shoveGruntSound, shoveHitSound, sleeperUpSound } from "../audio/epic14Sounds";
import { playSfxAt, type SfxName } from "../audio/placeholderSfx";
import { CRAWLER_GROAN, GroanCues, WALKER_GROAN, groanHeard } from "./groanCue";
import { ShriekCues } from "./shriekCue";
import { guardTextures } from "./city/canvasTexture";

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const MIN_TURN_MOVE_M = 1e-4;
/** Only for a type missing from balance (never in a valid build). */
const DEFAULT_RADIUS_M = 0.35;
const FLASH_MS = 80;
/** Story 15.8: one of a pair that changed the hand with the line keeps it there this long (s of play): jostled, it turns to and fro faster than that. */
const MIRROR_HOLD_S = 0.5;
/** Story 9.13 (B4): the cap pass (who gets the full animation) runs every this many frames, not every frame. */
export const CAP_EVERY_FRAMES = 8;
/**
 * Story 9.4 (page finding, visual fix): a zombie's glow and sheen (additive) sit just above its OWN body, not on one
 * band above every zombie (9.13's 5.9 showed a covered Spitter's mouth glow on top of the Brute standing over it).
 */
export const FX_DZ = 0.002;
/** The crossfade's top picture: just above its type's bodies. */
const TOP_DZ = 0.001;
/** Story 9.4: each look's strike picture, its sheet and its size (× the walk picture's), by type index (built once). */
const STRIKE_NAMES: readonly (readonly string[])[] = ZOMBIE_TYPES.map((t) => Array.from({ length: ZOMBIE_FRAMES[t].length }, (_, v) => (STRIKE_FRAME[t] >= 0 ? animFrame(t, v, "strike") : "")));
const ANIM_SHEETS: readonly (readonly string[])[] = ZOMBIE_TYPES.map((t) => Array.from({ length: ZOMBIE_FRAMES[t].length }, (_, v) => animSheetOf(t, v)));
/** A strike is not restarted while it reaches or holds (s, per type index). */
const STRIKE_T: readonly number[] = ZOMBIE_TYPES.map((t) => STRIKE[t].holdS);
const STRIKE_K: readonly number[] = ZOMBIE_TYPES.map((t) => (STRIKE_FRAME[t] >= 0 ? (ANIM_FRAMES[t][STRIKE_FRAME[t]]?.ext ?? 1) / CHAR_EXTENT_R[t] : 1));
/** Stories 14.3 / 14.4: each look's pose pictures and their half-sizes (radii), by type index; `LIVING`: the ones a living zombie shows. */
const POSE_NAMES: readonly (readonly (readonly string[])[])[] = ZOMBIE_TYPES.map((t) => (isNewZombie(t) ? ZOMBIE_FRAMES[t].map((_, v) => ANIM_FRAMES[t].map((f) => animFrame(t, v, f.key))) : []));
const POSE_SHEETS: readonly (readonly (readonly string[])[])[] = ZOMBIE_TYPES.map((t) => (isNewZombie(t) ? ZOMBIE_FRAMES[t].map((_, v) => ANIM_FRAMES[t].map((f) => animSheetFor(t, v, f.key))) : []));
const POSE_EXT: readonly (readonly number[])[] = ZOMBIE_TYPES.map((t) => (isNewZombie(t) ? ANIM_FRAMES[t].map((f) => f.ext) : []));
const LIVING: readonly (readonly boolean[])[] = ZOMBIE_TYPES.map((t) => ANIM_FRAMES[t].map((f) => isLivingPic(f)));
const SCREAMER = ZOMBIE_TYPES.indexOf("screamer");
const RIOT = ZOMBIE_TYPES.indexOf("riot");
const SLEEPER = ZOMBIE_TYPES.indexOf("sleeper");
const LOOTER = ZOMBIE_TYPES.indexOf("looter");
const STALKER = ZOMBIE_TYPES.indexOf("stalker");
const FIREFIGHTER = ZOMBIE_TYPES.indexOf("firefighter");
const LINEMAN = ZOMBIE_TYPES.indexOf("lineman");
const CHAINED = ZOMBIE_TYPES.indexOf("chained");
const DOG = ZOMBIE_TYPES.indexOf("chained_dog");
/** Most looks a walking type has. */
const MOST_LOOKS = Math.max(...ZOMBIE_TYPES.map((t) => ZOMBIE_FRAMES[t].length));
const GRABBER = ZOMBIE_TYPES.indexOf("grabber");
/** Up, it faces the player until it has moved this far (m), however fast the screen draws. */
const FIRST_STEP_M = 0.02;
/** A move longer than this between two frames is a respawn / teleport, not a step of the walk loop. */
const MAX_STEP_M = 1;
/** B19: each walk step shows its picture alone for this share at either end and crossfades in between. */
export const CROSSFADE_FROM = 0.25;
/** Story 5.7 (AC 8): a Brute's hit flash is heavier (held longer: it soaks many hits). */
const BRUTE_FLASH_MS = 160;

/** How one zombie type is shown. Frames (`atlas_characters`, Story 4.9) face +x, centred on the body. */
interface ZombieLook {
  /** Render depth: lower types are drawn beneath the others (Story 3.9). */
  readonly depth: number;
  /** Story 3.8: signature sound played when one first enters my view (null: none). */
  readonly cue: SfxName | null;
}

/**
 * Per-type looks. `satisfies Record<ZombieTypeId, …>`: a new type must add its own, and its art in
 * `city/spriteArt.ts › drawZombie` + `CHAR_EXTENT_R` (readability rule: every type has a distinct
 * silhouette). Story 4.9: Walker arms reaching forward; Runner thin, leaning, red shirt, drawn above
 * the others; Crawler long and low, darker, drawn beneath every other type.
 */
const LOOKS = {
  walker: { depth: 5, cue: null },
  crawler: { depth: 4.5, cue: null },
  runner: { depth: 5.5, cue: "zombie_runner_shriek" },
  // Story 5.6: hunched woman, distended jaw glowing green; its cue is the windup gurgle (below).
  spitter: { depth: 5.2, cue: null },
  // Story 5.7: 1.2 m wide, hunched, five looks (BR1–BR5); drawn above the crowd. Its roar plays on
  // its spawn event (GameScene), not when it enters the view.
  brute: { depth: 5.8, cue: null },
  // Story 5.8: round and swollen (1 m wide, wider than every other type), five looks (BL1–BL5); a
  // gurgle when it first enters my view, the rising swell sound when its fuse starts.
  bloater: { depth: 5.6, cue: "zombie_bloater_gurgle" },
  // Story 14.3: above the crowd that hides it (a target to call), its ring lies on the street (`NewZombieFxView`).
  screamer: { depth: 5.4, cue: null },
  // Story 14.4: under the Brute, over the crowd: his shield is what to read.
  riot: { depth: 5.7, cue: null },
  // Story 15.2: a Walker once it is up (lying: `BodiesView`).
  sleeper: { depth: 5, cue: null },
  // Story 15.3: over the crowd, so that its bag and its ring are seen
  looter: { depth: 5.6, cue: null },
  // Story 15.4: over the crowd too: whoever watches it must see it
  stalker: { depth: 5.6, cue: null },
  // Story 15.5: over the crowd he protects: the one to shoot
  firefighter: { depth: 5.65, cue: null },
  // Story 15.6: the same
  lineman: { depth: 5.66, cue: null },
  // Story 15.7: the same (what goes over the player it holds: `GrabberView`)
  grabber: { depth: 5.67, cue: null },
  // Story 15.8: the same: which two are tied must be seen
  chained: { depth: 5.675, cue: null },
  chained_dog: { depth: 5.674, cue: null }, // (lower than any person)
} as const satisfies Record<ZombieTypeId, ZombieLook>;

const lookOf = (type: ZombieTypeId): ZombieLook => LOOKS[type];

/** Clothes variant of a zombie slot (stable per slot and generation: a crowd is not all one shirt). */
const variantOf = (type: ZombieTypeId, id: number, gen: number, look: number): string => {
  const frames = ZOMBIE_FRAMES[type];
  // Story 5.7: a Brute's look comes from the run seed's `look:brute:<netId>` stream (`look`); Story 5.8: a Bloater's from `look:bloater:<netId>`.
  return frames[(type === "brute" || type === "bloater" ? look : id * 7 + gen) % frames.length] as string;
};

/** Story 9.13: the Bloater looks' vein sheets (built once). */
const VEIN_SHEETS: readonly string[] = Array.from({ length: ZOMBIE_FRAMES.bloater.length }, (_, v) => veinSheetOf(v));

/** The game loop's frame number (one character-bake pump per frame, whoever calls first), or −2 (tests: always pump). */
export const gameFrame = (scene: Phaser.Scene): number => (scene.game as { loop?: { frame?: number } } | undefined)?.loop?.frame ?? -2;

/** Story 9.13: the variant index of a zombie slot (the sheet of its look). */
const variantIndexOf = (type: ZombieTypeId, id: number, gen: number, look: number): number => (type === "brute" || type === "bloater" ? look : id * 7 + gen) % ZOMBIE_FRAMES[type].length;

/**
 * One pooled Image per zombie slot, created lazily and reused (never a Graphics redraw per zombie
 * per frame). Reads the pool only. Positions are interpolated with the host's alpha.
 *
 * Online (Story 2.5) the facing is the streamed heading (`pool.heading`), since the mirror's
 * positions are already interpolated; solo it comes from movement as before. A slot's image is
 * re-initialized when it reappears after a gap or when its generation changes (a new zombie).
 */
/** Story 15.7 (`GrabberView`): where a Grabber that holds somebody is drawn: at the player's drawn place, not at its own. */
export interface GrabPlacer {
  /** Slot `id` stands at (x, y) in the World: `at` says where it is drawn. False: there. */
  place(id: number, gen: number, x: number, y: number): boolean;
  readonly at: { readonly x: number; readonly y: number; readonly angle: number; /** How far it has turned to that angle (0 to 1). */ readonly turn: number };
  /** How far through its squeeze (0 to 1) slot `id` is; −1: it holds nobody on this screen. */
  loopOf(id: number): number;
}
export class ZombieView {
  private readonly images: (Phaser.GameObjects.Image | undefined)[] = [];

  /** Story 6.5 (review L-b): zombie slot `id` is drawn this frame (6.4's fog may hide some: then it isn't). */
  readonly drawn = (id: number): boolean => this.images[id]?.visible === true;
  /** Story 9.22 (review L6): slot `id`'s body alpha this frame (0 = not drawn; the fog edge fades it). */
  readonly drawnAlpha = (id: number): number => {
    const img = this.images[id];
    return img && img.visible ? img.alpha : 0;
  };
  /** Story 9.22: each slot's drawn position this frame (m; valid for the slots `drawn` says are drawn). */
  get drawnXs(): Float32Array {
    return this.lastX;
  }
  get drawnYs(): Float32Array {
    return this.lastY;
  }
  /**
   * Story 9.10b review M3: slot `id` was drawn this frame or left the World within the last 3 frames (the rule `killed()`
   * uses), so its drawn type and place are this zombie's (an off-view slot holds the last zombie drawn there).
   */
  shownRecently(id: number): boolean {
    // re-review RR1-H1: no visibility term: `killed()` (run first, from FxView) hides the image, and the fog hides it too;
    // the frame bookkeeping alone says the slot holds this zombie
    const drawn = this.shownFrame[id] === this.frame;
    const justGone = this.goneFrame[id] === (this.shownFrame[id] as number) + 1 && this.frame - (this.goneFrame[id] as number) <= 3;
    return drawn || justGone;
  }
  /** Story 9.10b: the type (ZOMBIE_TYPES index) slot `id` was last drawn as (kept after the zombie is gone: its death). */
  readonly drawnTypeIx = (id: number): number => this.typeIx[id] as number;
  private readonly shownFrame: Int32Array;
  private readonly lastAngle: Float32Array;
  private readonly shownGeneration: Int16Array;
  private frame = 0;
  /** Time (scene ms) until which each slot shows the white hit flash. */
  private readonly flashUntil: Float64Array;
  /** Story 9.16 (HT-G): 1 while the slot's flash is the lit one (ADD tint, 4 corner greys in `litTint`). */
  private readonly flashLitOn: Uint8Array;
  private readonly litTint: Int32Array;
  private readonly corners = new Int32Array(4);
  /** Story 3.8: signature sounds when a Runner first enters my view. */
  private readonly cues: ShriekCues;
  /** Story 5.6: per slot, the windup start (scene ms) while it shows the windup pose; 0 = normal pose. */
  private readonly windupSince: Float64Array;
  private readonly side: Float32Array;
  /** Story 5.7: per slot, the Brute look (`bruteLookIndex`, picked once per new zombie). */
  private readonly look: Uint8Array;
  /** Story 5.7: 1 while the slot shows a Brute (its heavier flash). */
  private readonly brute: Uint8Array;
  /** Story 5.8: per slot, the swell start (scene ms) while a Bloater shows its swell; 0 = not swelling. */
  private readonly swellSince: Float64Array;
  /** Story 5.8: the swell frame stage shown (0 = the walking frame). */
  private readonly swellShown: Uint8Array;
  /** Story 5.8: the fuse length (`explodes.swellS`; 0 without a Bloater type). */
  private readonly swellS: number;
  private readonly gurgles = new GurgleCues();
  /** Story 9.10: walker and crawler groans (each slot its own timer; the recordings' voice limit caps them). */
  private groans: GroanCues;
  // ── Story 9.13: the relit look's layers and animation ──
  /** The look (variant index: its sheet) and type index of each slot. */
  private readonly variant: Uint8Array;
  /** Story 15.8: drawn the other way round (its left is its right), so that the line is in the hand on its partner's side. */
  private readonly mirror: Uint8Array;
  /** Seconds (of play) until it may change that again. */
  private readonly mirrorHold: Float32Array;
  private readonly typeIx: Uint8Array;
  /** The radius (m) each slot is drawn at. */
  private readonly radius: Float64Array;
  /** The walk loop's phase (0–1, B8: advanced by the distance moved) and the last drawn position. */
  private readonly walkPhase: Float32Array;
  private readonly lastX: Float32Array;
  private readonly lastY: Float32Array;
  /** The walk picture shown on the body (−1: none set yet) and on the crossfade's top layer. */
  private readonly walkShown: Int8Array;
  private readonly topShown: Int8Array;
  /** The sheen step shown (−1: none). */
  private readonly sheenShown: Int8Array;
  /** Cap pass result (B4): 1 full animation, 2 full + sheen; 0 stepped walk + breathing only. */
  private readonly capped: Uint8Array;
  /** Pooled layer images per slot (only within the cap). */
  private readonly top: (Phaser.GameObjects.Image | undefined)[] = [];
  /** The legs under a Stalker's blow (designer 2026-12-25, 35 D). */
  private readonly under: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly glow: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly sheen: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly freeTop: Phaser.GameObjects.Image[] = [];
  private readonly freeUnder: Phaser.GameObjects.Image[] = [];
  private readonly freeGlow: Phaser.GameObjects.Image[] = [];
  private readonly freeSheen: Phaser.GameObjects.Image[] = [];
  /** Layer images made so far (tests: the pools stay within the caps). */
  layerImages = 0;
  /** The Bloater / Spitter FX slot of each zombie slot (−1: none), and each FX slot's owner. */
  private readonly bloaterSlot: Int8Array;
  private readonly spitterSlot: Int8Array;
  private readonly bloaterOwner: Int32Array;
  private readonly spitterOwner: Int32Array;
  /** Scratch for the cap pass (sorted distance keys; no allocation). */
  private readonly capKeys: Float64Array;
  /** Walk loop length (m) per type index × `MOST_LOOKS` + variant (B8: page `loopS` × the type's speed). */
  private readonly loopM: Float32Array;
  private readonly fx: CharacterFxView;
  /** The caps (`controls.fx`; `?fx=low` halves them). */
  readonly caps: { readonly anim: number; readonly sheen: number; readonly bloater: number; readonly spitter: number; readonly deaths: number; readonly pieces: number };
  /** Zombies drawn with the full animation this frame (tests, the perf overlay). */
  animated = 0;
  // ── Story 9.4: the attack strikes (AN-A) and the deaths ──
  /** Per slot: the strike's start (scene ms; 0 = none), whether its body shows the strike picture, and the picture it struck from. */
  private readonly strikeSince: Float64Array;
  private readonly strikeOn: Uint8Array;
  /** Review H1: a strike asked for while the slot still shows its windup (a Spitter's `spitter.spat` drains before this frame's update clears it): played when the windup ends. */
  private readonly strikeWanted: Uint8Array;
  private readonly strikeSheet: string[];
  private readonly strikeFrom: string[];
  private readonly smp = newSample();
  // ── Stories 14.3 / 14.4: the Screamer's and the Riot zombie's actions ──
  private readonly poses: NewZombiePoses;
  private readonly pose = newPoseSample();
  /** 1 while slot `id`'s body shows an action's pictures, and the one that shows most (its death starts from it). */
  private readonly posing: Uint8Array;
  private readonly poseShown: Int8Array;
  private readonly poseSheet: string[];
  private readonly poseFrame: string[];
  private readonly poseSide: Float32Array;
  /** How long the Screamer's warning lasts (s; balance). */
  private readonly warnS: number;
  /** How long a Sleeper takes to get up (s; balance). */
  private readonly riseS: number;
  /** How long a theft lasts (s; balance). */
  private readonly stealS: number;
  /** How long a Stalker's arms open before the blow (s; balance). */
  private readonly reachS: number;
  /** Story 15.3: how much of the zombie in a slot is still there (0 to 1): a Looter fades out as it gets away (`LooterView`). */
  fadeOf: ((id: number) => number) | null = null;
  /** Story 15.5 (`FirefighterView`): this Firefighter has fire near him. */
  fireNear: ((id: number) => boolean) | null = null;
  /** Story 15.6: Lineman `id` has a machine in his reach (`LinemanView`). */
  feeds: ((id: number) => boolean) | null = null;
  /** Story 15.7: where a Grabber is drawn, and whom it holds on this screen (`GrabberView`). */
  grabs: GrabPlacer | null = null;
  /** Story 15.8: which look the two of the tied pair have (`ChainedView`). */
  pairLooks: PairLooks | null = null;
  /** Story 15.8: which way one of the Chained faced as its partner died. */
  private readonly rageFrom: Float32Array;
  // ── Story 15.2: the Sleepers. While one lies, `BodiesView` draws it and nothing here does ──
  /** The frame it was last seen lying in, and where it stood when it was up. */
  private readonly lieFrame: Int32Array;
  /** The generation shot while this screen showed it lying: whatever the stream still says of it, only its body is drawn. */
  private readonly lieDead: Int16Array;
  private readonly standX: Float32Array;
  private readonly standY: Float32Array;
  private bodies: World["bodies"] | null = null;
  /** The body lying at (x, y) stays on this screen (`BodiesView.keep`). */
  keepBody: ((x: number, y: number) => void) | null = null;
  /** Per slot: 1 while it lies, the generation this is about (−1 none), and the place it lay on: its look, spot and turn. */
  private readonly lies: Uint8Array;
  private readonly layGen: Int16Array;
  private readonly layLook: Uint8Array;
  private readonly layX: Float64Array;
  private readonly layY: Float64Array;
  private readonly layRot: Float32Array;
  /** 1 from getting up to its first step: it keeps the way it turned (the streamed heading is still the old one). */
  private readonly turned: Uint8Array;
  private lastNow = 0;
  /** The death animations (DE-*, ZC-A, CAP-A). */
  readonly deaths: ZombieDeathView;
  private readonly death: DeathStart = { type: "walker", variant: 0, x: 0, y: 0, rot: 0, mirror: false, radiusM: 0, standSheet: "", standFrame: "", standSide: 0, glowFrame: null, weapon: "", burning: false, inFire: false, gore: true, emptyBag: false };
  /** Story 15.3: what the Looter carried when it was last drawn (dollars). */
  private looterBag = 0;
  private readonly bag = new LooterBag();
  /** Story 9.5: per slot, the zombie was burning the last frame it was drawn (FD-A for a nameless kill). */
  private readonly burning: Uint8Array;
  /** Story 9.5 re-review RR1-L1: per slot, its nameless kill was inside a live fire (`fireKill`): burnt unless a blast wins. */
  private readonly inFire: Uint8Array;
  /** Strikes played (tests). */
  strikes = 0;
  /** The frame each slot's image was hidden because its zombie was gone (a kill event may drain a few frames later). */
  private readonly goneFrame: Int32Array;
  /** Scratch for `nearestPlayer` (module-free callback, no closure per frame). */
  private readonly near = { x: 0, y: 0, px: 0, py: 0, d2: Infinity };
  private readonly nearestPlayer = (p: PlayerState): void => {
    if (p.status !== "alive") return;
    const dx = p.x - this.near.x;
    const dy = p.y - this.near.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < this.near.d2) {
      this.near.d2 = d2;
      this.near.px = p.x;
      this.near.py = p.y;
    }
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly balance: Balance,
    capacity: number,
    /** Use the streamed heading (the networked host's mirror). */
    private readonly streamedHeading = false,
    /** Story 5.7: the run seed (room state online, the World's seed solo): the Brute looks' stream. */
    private readonly runSeed: () => number = () => 0,
  ) {
    guardTextures("ensureAtlases", () => ensureAtlases(scene)); // Story 4.9: the character atlas (idempotent)
    guardTextures("ensureCharacterSheets", () => ensureCharacterSheets(scene)); // Story 9.13: the relit sheets (plain until the bake lands)
    this.shownFrame = new Int32Array(capacity).fill(-1);
    this.shownGeneration = new Int16Array(capacity).fill(-1);
    this.lastAngle = new Float32Array(capacity);
    this.flashUntil = new Float64Array(capacity);
    this.flashLitOn = new Uint8Array(capacity);
    this.litTint = new Int32Array(capacity * 4);
    this.cues = new ShriekCues(capacity);
    this.groans = new GroanCues(capacity);
    this.windupSince = new Float64Array(capacity);
    this.side = new Float32Array(capacity);
    this.look = new Uint8Array(capacity);
    this.brute = new Uint8Array(capacity);
    this.swellSince = new Float64Array(capacity);
    this.swellShown = new Uint8Array(capacity);
    this.swellS = balance.zombies.types.bloater?.explodes?.swellS ?? 0;
    this.riseS = balance.zombies.types.sleeper?.sleep?.riseS ?? 1;
    this.stealS = balance.zombies.types.looter?.steal?.stealS ?? 0.5;
    this.reachS = balance.zombies.types.stalker?.windupS ?? 0.5;
    this.lies = new Uint8Array(capacity);
    this.lieFrame = new Int32Array(capacity).fill(-10);
    this.lieDead = new Int16Array(capacity).fill(-1);
    this.standX = new Float32Array(capacity);
    this.standY = new Float32Array(capacity);
    this.layGen = new Int16Array(capacity).fill(-1);
    this.layLook = new Uint8Array(capacity);
    this.layX = new Float64Array(capacity);
    this.layY = new Float64Array(capacity);
    this.layRot = new Float32Array(capacity);
    this.turned = new Uint8Array(capacity);
    this.warnS = balance.zombies.types.screamer?.scream?.windupS ?? PLAN.screamer.warnS;
    this.variant = new Uint8Array(capacity);
    this.mirror = new Uint8Array(capacity);
    this.mirrorHold = new Float32Array(capacity);
    this.typeIx = new Uint8Array(capacity);
    this.radius = new Float64Array(capacity);
    this.poses = new NewZombiePoses(capacity, TICK_DT_S);
    this.posing = new Uint8Array(capacity);
    this.poseShown = new Int8Array(capacity).fill(-1);
    this.poseSheet = new Array<string>(capacity).fill("");
    this.poseFrame = new Array<string>(capacity).fill("");
    this.poseSide = new Float32Array(capacity);
    this.walkPhase = new Float32Array(capacity);
    this.rageFrom = new Float32Array(capacity);
    this.lastX = new Float32Array(capacity);
    this.lastY = new Float32Array(capacity);
    this.walkShown = new Int8Array(capacity).fill(-1);
    this.topShown = new Int8Array(capacity).fill(-1);
    this.sheenShown = new Int8Array(capacity).fill(-1);
    this.capped = new Uint8Array(capacity);
    this.bloaterSlot = new Int8Array(capacity).fill(-1);
    this.spitterSlot = new Int8Array(capacity).fill(-1);
    this.capKeys = new Float64Array(capacity);
    const fxc = balance.controls.fx;
    const k = fxLow() ? 0.5 : 1; // Story 9.6: the one ?fx=low reader
    this.caps = { anim: Math.floor(fxc.maxCharacterAnim * k), sheen: Math.floor(fxc.maxCharacterSheen * k), bloater: Math.floor(fxc.maxBloaterFx * k), spitter: Math.floor(fxc.maxSpitterDrips * k), deaths: Math.floor(fxc.maxDeathAnims * k), pieces: Math.floor(fxc.maxGorePieces * k) };
    this.strikeSince = new Float64Array(capacity);
    this.goneFrame = new Int32Array(capacity).fill(-9);
    this.burning = new Uint8Array(capacity);
    this.inFire = new Uint8Array(capacity);
    this.strikeOn = new Uint8Array(capacity);
    this.strikeWanted = new Uint8Array(capacity);
    this.strikeSheet = new Array<string>(capacity).fill("");
    this.strikeFrom = new Array<string>(capacity).fill("");
    this.deaths = new ZombieDeathView(scene, this.caps.deaths, this.caps.pieces, capacity, k < 1);
    this.bloaterOwner = new Int32Array(this.caps.bloater).fill(-1);
    this.spitterOwner = new Int32Array(this.caps.spitter).fill(-1);
    this.fx = new CharacterFxView(scene, this.caps.bloater, this.caps.spitter);
    this.loopM = new Float32Array(ZOMBIE_TYPES.length * MOST_LOOKS);
    ZOMBIE_TYPES.forEach((t, ti) => {
      for (let v = 0; v < MOST_LOOKS; v++) this.loopM[ti * MOST_LOOKS + v] = loopSeconds(t, v) * (balance.zombies.types[t]?.speedMps ?? 1);
    });
  }

  /**
   * Story 5.8: the swelling Bloaters this frame, for the fuse rings (`BloaterView`): calls `fn` with
   * the drawn position and the fuse progress 0–1. No allocation.
   */
  forEachSwell(world: Readonly<World>, fn: (x: number, y: number, progress: number) => void): void {
    const z = world.zombies;
    const now = this.scene.time.now;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      const since = this.swellSince[id] as number;
      const img = this.images[id];
      if (since === 0 || !img?.visible) continue;
      fn(img.x, img.y, fuseProgress((now - since) / 1000, this.swellS));
    }
  }

  /** White hit flash for a zombie (FR19). */
  flash(id: number): void {
    if (this.typeIx[id] === RIOT) this.poses.hit(id, this.scene.time.now / 1000); // Story 14.4: a wound twists him
    this.flashUntil[id] = this.scene.time.now + (this.brute[id] === 1 ? BRUTE_FLASH_MS : FLASH_MS);
    this.flashLitOn[id] = 0;
    this.images[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.top[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.under[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
  }

  /**
   * Story 9.16 (HT-G, AC 4, B3): the lit hit flash, same times as `flash` (80 ms, Brute 160 ms): the zombie's own
   * picture brightened toward white (an ADD tint: it lifts the picture and keeps its detail, so shape and type stay), brighter on the side the shot came from
   * (one grey per corner, `litCorners`). The glow and sheen layers are not tinted (9.13 B27). The shot goes (dx, dy).
   */
  flashLit(id: number, dx: number, dy: number): void {
    if (this.typeIx[id] === RIOT) this.poses.hit(id, this.scene.time.now / 1000); // Story 14.4: a wound twists him
    const img = this.images[id];
    this.flashUntil[id] = this.scene.time.now + (this.brute[id] === 1 ? BRUTE_FLASH_MS : FLASH_MS);
    this.flashLitOn[id] = 1;
    const c = litCorners(img?.rotation ?? 0, dx, dy, this.corners);
    const o = id * 4;
    for (let k = 0; k < 4; k++) this.litTint[o + k] = c[k] as number;
    img?.setTint(c[0], c[1], c[2], c[3]).setTintMode(Phaser.TintModes.ADD);
    this.top[id]?.setTint(c[0], c[1], c[2], c[3]).setTintMode(Phaser.TintModes.ADD);
    this.under[id]?.setTint(c[0], c[1], c[2], c[3]).setTintMode(Phaser.TintModes.ADD);
  }

  /** HT-G: the lit flash dims from full to `HT.fadeTo` over its time (the page's 1 → 0.45), corner greys scaled. */
  private litFade(id: number, img: Phaser.GameObjects.Image, until: number, now: number): void {
    const dur = this.brute[id] === 1 ? BRUTE_FLASH_MS : FLASH_MS;
    const k = 1 - (1 - HT.fadeTo) * Math.min(1, Math.max(0, 1 - (until - now) / dur));
    const o = id * 4;
    const c = this.corners;
    for (let j = 0; j < 4; j++) {
      const g = Math.round(((this.litTint[o + j] as number) & 255) * k);
      c[j] = (g << 16) | (g << 8) | g;
    }
    img.setTint(c[0], c[1], c[2], c[3]);
    this.top[id]?.setTint(c[0], c[1], c[2], c[3]);
    this.under[id]?.setTint(c[0], c[1], c[2], c[3]);
  }

  /**
   * Story 6.4 (F3, F6): my screen's fog (null: none). Each zombie's alpha × its `visibility` at the
   * drawn position; at 0 it is hidden (not drawn, no eyes). The sim never sees this (F4).
   */
  fog: { visibility(x: number, y: number): number } | null = null;
  /** Zombies the fog hid this frame (tests, the perf overlay). */
  fogHidden = 0;

  /** Designer pick C: copies every zombie image drawn this frame into `out` (reused); returns how many. */
  shownImages(out: Phaser.GameObjects.Image[]): number {
    let n = 0;
    for (const img of this.images) if (img?.visible) out[n++] = img;
    for (const img of this.under) if (img?.visible) out[n++] = img;
    return n;
  }

  /** The texture (sheet) and frame of slot `id`'s plain pose (walking / normal). */
  private baseFrame(type: ZombieTypeId, id: number): string {
    const walk = walkFrames(type, this.variant[id] as number);
    return walk ? (walk[0] as string) : variantOf(type, id, this.shownGeneration[id] as number, this.look[id] as number);
  }

  /** `paused` (solo): the poses that run on their own clock (a Stalker's arms, a Sleeper getting up, a theft) wait with the simulation. */
  update(world: Readonly<World>, alpha: number, paused = false): void {
    const z = world.zombies;
    this.bodies = world.bodies;
    const f = ++this.frame;
    this.deaths.fog = this.fog;
    pumpCharacters(undefined, undefined, gameFrame(this.scene)); // Story 9.13: the relit pictures land here (like BuildingView → pumpBuildingsAtlas)
    if (f % CAP_EVERY_FRAMES === 1) this.capPass(world);
    const fog = this.fog;
    const now = this.scene.time.now;
    const tS = now / 1000;
    const dtS = paused ? 0 : Math.max(0, (now - this.lastNow) / 1000);
    this.lastNow = now;
    let hidden = 0;
    let animated = 0;
    this.fx.begin();
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      const ti = z.type[id] as number;
      const type: ZombieTypeId = ZOMBIE_TYPES[ti] ?? "walker";
      const gen = z.generation[id] as number;
      let rising = false;
      if (ti === SLEEPER) {
        if (this.lieDead[id] === gen) continue;
        const st = z.state[id] as number;
        rising = st === ZOMBIE_STATE.RISING;
        if (isLyingState(st)) {
          castSeen(ti);
          this.lieDown(world, id, gen);
          continue;
        }
        if (rising && this.layGen[id] !== gen) this.lieDown(world, id, gen); // first seen while it gets up
        else if (rising && this.lies[id] === 1) sleeperUpSound(this.layX[id] as number, this.layY[id] as number);
      }
      this.lies[id] = 0;
      let img = this.images[id];
      if (!img) {
        needSheet(zombieSheet(type, 0));
        img = this.scene.add.image(0, 0, zombieSheet(type, 0), walkFrames(type, 0)?.[0] ?? (ZOMBIE_FRAMES[type][0] as string)); // review L1: a frame of look 0, on look 0's sheet (re-set below)
        this.images[id] = img;
      }
      this.burning[id] = (z.igniteTicks[id] as number) > 0 ? 1 : 0;
      this.inFire[id] = 0;
      const px = z.prevX[id] as number;
      const py = z.prevY[id] as number;
      const cx = z.x[id] as number;
      const cy = z.y[id] as number;
      let drawX = lerp(px, cx, alpha);
      let drawY = lerp(py, cy, alpha);
      const u = rising ? Math.max(0, this.poses.time(id, NOW_RISE)) / this.riseS : 1;
      if (u < 1) {
        // from exactly where its body lay (the stream rounds its spot) to where it stands
        drawX = lerp(this.layX[id] as number, drawX, u);
        drawY = lerp(this.layY[id] as number, drawY, u);
      }
      // Story 15.8: the two of a pair look like a pair, as soon as this screen knows which two they are
      const pair = ti === CHAINED || ti === DOG;
      const tied = pair ? (this.pairLooks?.lookOf(world, id, gen) ?? -1) : -1;
      const appears = this.shownFrame[id] !== f - 1 || this.shownGeneration[id] !== gen || (tied >= 0 && tied !== this.variant[id]);
      // Story 15.4: back in view where it was last drawn: a frozen one didn't turn meanwhile
      const stood = this.shownGeneration[id] === gen && this.lastX[id] === Math.fround(drawX) && this.lastY[id] === Math.fround(drawY);
      if (appears) {
        // (Re)appearing, or a new generation: a new zombie in this slot, set its texture and size.
        const known = this.shownGeneration[id] === gen && this.typeIx[id] === ti;
        this.shownGeneration[id] = gen;
        // Stories 14.3 / 14.4: these two are drawn at the approved plan's size
        const r = isNewZombie(type) ? NEW_ZOMBIE_DRAW_R_M[type] : (this.balance.zombies.types[type]?.radiusM ?? DEFAULT_RADIUS_M);
        this.radius[id] = r;
        const look = lookOf(type);
        const side = 2 * r * CHAR_EXTENT_R[type];
        this.side[id] = side;
        this.windupSince[id] = 0;
        this.look[id] = type === "brute" ? bruteLookIndex(this.runSeed(), id | (gen << 8)) : type === "bloater" ? bloaterLookIndex(this.runSeed(), id | (gen << 8)) : 0; // the horde net id
        this.swellSince[id] = 0;
        this.swellShown[id] = 0;
        this.brute[id] = type === "brute" ? 1 : 0;
        this.typeIx[id] = ti;
        if (isNewZombie(type)) castSeen(ti);
        this.variant[id] = ti === SLEEPER && this.layGen[id] === gen ? (this.layLook[id] as number) : tied >= 0 ? tied : pair && known ? (this.variant[id] as number) : variantIndexOf(type, id, gen, this.look[id] as number);
        if (!(pair && known)) this.mirror[id] = 0;
        img.setFlipY(this.mirror[id] === 1);
        this.walkPhase[id] = rising ? 0 : phaseOffset(id) % 1; // up, it starts to walk from the picture it stands in
        this.turned[id] = 0;
        this.walkShown[id] = 0;
        this.lastX[id] = drawX;
        this.lastY[id] = drawY;
        const sheet = zombieSheet(type, this.variant[id] as number);
        needSheet(sheet); // review M3: made on demand (paged in otherwise)
        img.setTexture(sheet, this.baseFrame(type, id)).setDisplaySize(side, side).setDepth(look.depth).setVisible(true);
        this.flashUntil[id] = 0; // a new zombie in this slot never inherits a flash
        this.strikeSince[id] = 0; // nor a strike (its texture is set just above)
        this.strikeWanted[id] = 0;
        this.strikeOn[id] = 0;
        this.poses.reset(id);
        this.posing[id] = 0;
        img.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
        this.hideLayers(id); // review L8: the layer images go back to the pools; the cap and FX slot (this frame's cap pass) stay
      }
      const mx = cx - px;
      const my = cy - py;
      const held = ti === GRABBER && this.grabs?.place(id, gen, drawX, drawY) === true ? this.grabs.at : null;
      if (held) {
        drawX = held.x;
        drawY = held.y;
      }
      const faces = ti === SLEEPER && this.risesTo(world, id, rising, u * this.riseS, drawX, drawY);
      const frozen = isFrozenState(z.state[id] as number);
      if (faces) this.turned[id] = 1;
      else if (frozen && !appears) {
        // Story 15.4: it stays as it was drawn; nothing turns it, not even the push of a solid thing
      } else if (this.streamedHeading) this.lastAngle[id] = headingToRad(z.heading[id] as number);
      else if (mx * mx + my * my > MIN_TURN_MOVE_M * MIN_TURN_MOVE_M) this.lastAngle[id] = Math.atan2(my, mx);
      const shield = this.balance.zombies.types[type]?.shield !== undefined;
      if (!this.streamedHeading && (shield || ti === DOG || (ti === GRABBER && (isWindupState(z.state[id] as number) || isGrabberBusyState(z.state[id] as number))))) this.lastAngle[id] = z.facing[id] as number; // Story 14.4: where the shield points (online: the streamed heading)
      // Story 5.6: a winding-up Spitter stands still (no movement heading): it faces the nearest standing player. Story 14.3: a warning or screaming Screamer too (its streamed heading byte is its clock).
      // Story 14.4: a Riot zombie pulling back to shove keeps showing where his shield really points (it turns only so fast).
      if (held && held.turn > 0) {
        const from = this.lastAngle[id] as number;
        const by = held.angle - from;
        this.lastAngle[id] = held.turn >= 1 ? held.angle : from + Math.atan2(Math.sin(by), Math.cos(by)) * held.turn;
      }
      if (!shield && ti !== GRABBER && (isWindupState(z.state[id] as number) || isScreamState(z.state[id] as number) || (frozen && appears && !stood && !this.streamedHeading))) {
        this.near.d2 = Infinity;
        this.near.x = drawX;
        this.near.y = drawY;
        world.players.forEach(this.nearestPlayer);
        if (this.near.d2 < Infinity) this.lastAngle[id] = Math.atan2(this.near.py - drawY, this.near.px - drawX);
      }
      if (z.state[id] === ZOMBIE_STATE.BERSERK_WINDUP && ti !== DOG) { // (the dog's turn is the simulation's: bullets meet its long body)
        // Story 15.8: it stands there and turns to whom it will run at
        const t = this.poses.time(id, NOW_RAGE);
        if (t < 0) this.rageFrom[id] = this.lastAngle[id] as number;
        this.near.d2 = Infinity;
        this.near.x = drawX;
        this.near.y = drawY;
        world.players.forEach(this.nearestPlayer);
        const from = this.rageFrom[id] as number;
        const by = this.near.d2 < Infinity ? Math.atan2(this.near.py - drawY, this.near.px - drawX) - from : 0;
        this.lastAngle[id] = from + Math.atan2(Math.sin(by), Math.cos(by)) * ramp(t, PLAN.chained.turnFromS, PLAN.chained.turnToS);
      }
      if (pair && this.pairLooks) {
        const hold = appears ? 0 : Math.max(0, (this.mirrorHold[id] as number) - dtS);
        this.mirrorHold[id] = hold;
        const m = this.pairLooks.mirrorOf(world, id, this.drawnBody(id), drawX, drawY, this.lastAngle[id] as number, this.mirror[id] === 1, appears);
        if (hold <= 0 && m !== (this.mirror[id] === 1)) {
          if (!appears) this.mirrorHold[id] = MIRROR_HOLD_S;
          this.mirror[id] = m ? 1 : 0;
          img.setFlipY(m);
          this.walkPhase[id] = ((this.walkPhase[id] as number) + 0.5) % 1; // half a step on, so its feet stay where they are
        }
      }
      // Story 6.4: fade at the fog edge, hidden beyond it (one distance + ≤ 4 cone tests; no allocation).
      const vis = (fog ? fog.visibility(drawX, drawY) : 1) * (ti === LOOTER && this.fadeOf ? this.fadeOf(id) : 1);
      if (vis <= 0) {
        hidden++;
        if (img.visible) img.setVisible(false);
        this.hideLayers(id);
      } else {
        if (!img.visible) img.setVisible(true);
        if (img.alpha !== vis) img.setAlpha(vis);
      }
      const cue = lookOf(type).cue;
      if (cue && !unseenOnSplit(drawX, drawY)) {
        const pan = this.cues.check(id, gen, drawX, drawY, this.scene.cameras.main.worldView, now / 1000);
        if (!Number.isNaN(pan)) playSfxAt(cue, drawX, drawY); // Story 9.10: positional (volume + pan from my survivor)
      }
      // (a Screamer makes no sound before its scream: designer 2026-12-24)
      // Story 9.10: walkers and crawlers groan now and then (positional, voice-limited); hidden ones within 12 m too (S2 a)
      if ((type === "walker" || type === "crawler" || (ti === SLEEPER && !rising)) && groanHeard(vis, drawX, drawY) && this.groans.check(id, gen, now / 1000, type === "crawler" ? CRAWLER_GROAN : WALKER_GROAN)) {
        playSfxAt(type === "crawler" ? "zombie_crawler" : "zombie_walker_groan", drawX, drawY);
      }
      // Story 5.6: the windup telegraph — the rearing-back frame, pulsing, and the gurgle once per windup.
      const winding = isWindupState(z.state[id] as number);
      const since = this.windupSince[id] as number;
      if (winding && since === 0) {
        if (this.strikeSince[id] !== 0) this.endStrike(id, img);
        this.windupSince[id] = now || 1;
        if (type === "brute") {
          // Story 5.7 (F1): the raised-arms pose of its look (no gurgle: that is the Spitter's).
          img.setFrame(BRUTE_WINDUP_FRAMES[(this.look[id] as number) % BRUTE_WINDUP_FRAMES.length] as string);
          // Story 9.10: the wind-up growl fills the windup (balance `windupS`); the hit sounds when it leaves WINDUP
          playSfxAt("zombie_brute_windup", drawX, drawY, 0, this.balance.zombies.types.brute?.windupS ?? 0);
        } else if (type === "riot") shoveGruntSound(drawX, drawY, this.variant[id] as number); // Epic 14 (RS-A)
        else if (type === "grabber") playSfxAt("zombie_grabber_warn", drawX, drawY); // Story 15.7 (GR1-B)
        else if (type === "spitter") {
          img.setFrame(SPITTER_WINDUP_FRAMES[(id * 7 + gen) % SPITTER_WINDUP_FRAMES.length] as string);
          const pan = unseenOnSplit(drawX, drawY) ? Number.NaN : this.gurgles.windupStarted(drawX, drawY, this.scene.cameras.main.worldView, now / 1000);
          if (!Number.isNaN(pan)) playSfxAt("zombie_spitter_gurgle", drawX, drawY);
        }
      } else if (!winding && since !== 0) {
        this.windupSince[id] = 0;
        if (type === "brute") playSfxAt("zombie_brute_hit", drawX, drawY); // Story 9.10: the hammer blow as it leaves WINDUP
        else if (type === "riot") shoveHitSound(drawX, drawY, this.variant[id] as number); // Epic 14 (RS-A)
        if (!isLoopType(type)) img.setFrame(this.baseFrame(type, id)); // Stories 14.3 / 14.4: `poseStep` draws theirs
        // Story 9.4 (AT-B): the Brute's blow, the tick its state leaves WINDUP (the swing lands or misses); review H1
        // (AT-P): a Spitter's `spitter.spat` came this frame, before this update ended its windup
        if (type === "brute" || this.strikeWanted[id] === 1) this.strike(id);
        this.strikeWanted[id] = 0;
      }
      const fresh = isNewZombie(type);
      const ws = winding && !fresh ? windupScale((now - (this.windupSince[id] as number)) / 1000) : 1;
      if (type === "bloater") this.swell(id, img, isSwellState(z.state[id] as number), drawX, drawY);
      const until = this.flashUntil[id] as number;
      if (until > 0 && now < until && this.flashLitOn[id] === 1) this.litFade(id, img, until, now);
      if (until > 0 && now >= until) {
        this.flashUntil[id] = 0;
        img.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
        this.top[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
        this.under[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
      }
      // Story 9.13 (AC 2): breathing (non-uniform scale) and the weight shift, on every zombie
      const pose = type === "bloater" ? (this.swellShown[id] as number) : winding ? 1 : 0;
      const anim = zombieAnim(type, pose);
      const t = tS + phaseOffset(id);
      const br = breath(anim, t);
      const side = (this.side[id] as number) * ws;
      const sx = side * br;
      const sy = side * (1 + (br - 1) * 0.6);
      const rot = (this.lastAngle[id] as number) + sway(anim, t);
      img.setPosition(drawX, drawY).setRotation(rot).setDisplaySize(sx, sy);
      // Story 9.4: a strike overrides the walk while it plays (its timing runs on while the fog hides the zombie)
      // Stories 14.3 / 14.4: so do the Screamer's and the Riot zombie's actions
      const striking = fresh ? this.poseStep(world, id, type, img, drawX, drawY, vis, br, now, dtS) : this.strikeSince[id] !== 0 && this.strikeStep(id, type, img, drawX, drawY, vis, sx, sy, rot, now);
      if (vis > 0) {
        const full = this.capped[id] !== 0;
        if (full) animated++;
        if (!striking) this.walk(id, type, img, drawX, drawY, full, vis, sx, sy, rot);
        // a walking type's glow / sheen belong to its walk picture: off while it strikes (the Spitter's strike has its own glow)
        // review M1: while the body shows its strike picture (bigger frame) its glow and sheen are drawn at that size
        const lk = this.strikeOn[id] === 1 ? (STRIKE_K[ti] as number) : 1;
        if (full && !(striking && isLoopType(type))) this.layers(id, type, img, vis, sx * lk, sy * lk, rot, t, anim, drawX, drawY);
        else if (striking) this.releaseFx(id);
        else this.hideLayers(id);
      }
      this.lastX[id] = drawX;
      this.lastY[id] = drawY;
      this.shownFrame[id] = f;
    }
    this.fx.end();
    this.fogHidden = hidden;
    this.animated = animated;
    this.deaths.update(now);
    // Hide images whose zombie is gone.
    for (let id = 0; id < this.images.length; id++) {
      const img = this.images[id];
      if (!img) continue;
      // Re-review RR2-L1: a fog-hidden zombie (drawn, not visible) that left this frame is "just gone" too, so a kill
      // drained a frame late still plays its fall.
      if (this.shownFrame[id] === f - 1) this.goneFrame[id] = f;
      if (img.visible && this.shownFrame[id] !== f) {
        img.setVisible(false);
        this.dropLayers(id);
        this.goneFrame[id] = f;
      }
    }
  }

  /**
   * Story 9.13 (B8, B10, B4): the walk loop of Walkers, Runners and Crawlers. The phase follows the distance moved
   * (feet don't slide; a standing zombie stops). Once every relit picture of its look is in, a zombie within the cap
   * crossfades its two neighbouring pictures; beyond the cap it steps them; before that it shows the first picture.
   */
  private walk(id: number, type: ZombieTypeId, img: Phaser.GameObjects.Image, x: number, y: number, near: boolean, vis: number, sx: number, sy: number, rot: number): void {
    if (!isLoopType(type)) return;
    const full = near && type !== "stalker"; // (a running Stalker's feet are 19 cm further on in the next picture: a fade would show four legs)
    const v = this.variant[id] as number;
    const frames = walkFrames(type, v) as readonly string[];
    this.step(id, v, x, y);
    if (!loopReady(type, v)) {
      if (this.walkShown[id] !== 0) {
        this.walkShown[id] = 0;
        img.setFrame(frames[0] as string);
      }
      this.hideTop(id);
      return;
    }
    const n = frames.length;
    const fr = (this.walkPhase[id] as number) * n;
    // B19: the crossfade runs over the middle half of each step (the picture alone at either end), so the top layer
    // exists half the time: half its fill cost, and the motion still reads smooth
    const w = fr - Math.floor(fr);
    const blend = full ? Math.max(0, Math.min(1, (w - CROSSFADE_FROM) / (1 - 2 * CROSSFADE_FROM))) : 0;
    const i0 = full ? (blend >= 1 ? Math.floor(fr) + 1 : Math.floor(fr)) % n : Math.round(fr) % n;
    if (this.walkShown[id] !== i0) {
      this.walkShown[id] = i0;
      img.setFrame(frames[i0] as string);
    }
    if (!full || blend <= 0 || blend >= 1) {
      this.hideTop(id);
      return;
    }
    let top = this.top[id];
    if (!top) {
      top = this.freeTop.pop() ?? this.newLayer(img.texture.key, frames[0] as string, false);
      this.top[id] = top;
      this.topShown[id] = -1;
      top.setTexture(img.texture.key, frames[0] as string).setDepth(img.depth + TOP_DZ);
      this.tintTop(id, top);
    }
    const i1 = (i0 + 1) % n;
    if (this.topShown[id] !== i1) {
      this.topShown[id] = i1;
      top.setFrame(frames[i1] as string);
    }
    top.setPosition(x, y).setRotation(rot).setFlipY(img.flipY).setDisplaySize(sx, sy).setAlpha(vis * blend).setVisible(true);
  }

  /** The walk loop's phase moves on by the distance slot `id` moved to (x, y). */
  private step(id: number, v: number, x: number, y: number): void {
    const dx = x - (this.lastX[id] as number);
    const dy = y - (this.lastY[id] as number);
    const d = Math.sqrt(dx * dx + dy * dy);
    const loop = this.loopM[(this.typeIx[id] as number) * MOST_LOOKS + v] as number;
    if (d < MAX_STEP_M && loop > 0) this.walkPhase[id] = ((this.walkPhase[id] as number) + d / loop) % 1;
  }

  /** Slot `id`'s crossfade picture (or its legs) is new: it takes the body's running hit flash, or none. */
  private tintTop(id: number, top: Phaser.GameObjects.Image): void {
    if ((this.flashUntil[id] as number) > 0 && this.flashLitOn[id] === 1) {
      const o = id * 4;
      top.setTint(this.litTint[o], this.litTint[o + 1], this.litTint[o + 2], this.litTint[o + 3]).setTintMode(Phaser.TintModes.ADD);
    } else if ((this.flashUntil[id] as number) > 0) top.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else top.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
  }

  /**
   * Stories 14.3 / 14.4: one frame of a Screamer's or Riot zombie's action (`NewZombiePoses`): its picture, the next one over
   * it, the shift and the swell; false: it just walks. The warning and the scream run on the simulation's ticks
   * (`screamElapsedTicks`), counted even while its pictures still bake (the ring on the ground needs none).
   */
  private poseStep(world: Readonly<World>, id: number, type: NewZombieType, img: Phaser.GameObjects.Image, x: number, y: number, vis: number, br: number, now: number, dtS: number): boolean {
    const s = this.pose;
    const st = world.zombies.state[id] as number;
    const v = this.variant[id] as number;
    const ti = this.typeIx[id] as number;
    // a Screamer: seconds into its scream; a Looter: the metres it moved (none for a jump); a Firefighter: how far through his step
    if (type === "looter") this.looterBag = this.bag.of(id, world.zombies.generation[id] as number, world.looter.bag);
    const m = type === "looter" || type === "chained" || type === "chained_dog" ? Math.hypot(x - (this.lastX[id] as number), y - (this.lastY[id] as number)) : 0;
    // a Stalker winding up: its legs end their step as the hands close
    const reaching = type === "stalker" && isWindupState(st) && loopReady(type, v) && this.posesReady(ti, v);
    if (reaching) {
      const d = Math.hypot(x - (this.lastX[id] as number), y - (this.lastY[id] as number));
      this.walkPhase[id] = this.poses.runUp(id, this.walkPhase[id] as number, d < MAX_STEP_M ? d / (this.loopM[ti * MOST_LOOKS + v] as number) : 0, this.reachS, dtS);
    }
    const simS = type === "screamer" ? screamElapsedTicks(world, id) * TICK_DT_S : type === "firefighter" || type === "lineman" || type === "stalker" ? (this.walkPhase[id] as number) : type === "grabber" ? (this.grabs?.loopOf(id) ?? 0) : m < MAX_STEP_M ? m : 0;
    // (running with an empty bag it sneaks on, faster: the page's running pictures have a full bag)
    const doing = type === "firefighter" && this.fireNear?.(id) ? NOW_SMOTHER : type === "lineman" && this.feeds?.(id) ? NOW_FEED : st === ZOMBIE_STATE.BERSERK_WINDUP ? NOW_RAGE : st === ZOMBIE_STATE.BERSERK ? NOW_BERSERK : isGrabState(st) ? ((this.grabs?.loopOf(id) ?? -1) >= 0 ? NOW_HOLD : NOW_SNATCH) : st === ZOMBIE_STATE.SLIP ? NOW_SLIP : st === ZOMBIE_STATE.RISING ? NOW_RISE : st === ZOMBIE_STATE.STEALING ? NOW_STEAL : st === ZOMBIE_STATE.FLEEING && this.looterBag > 0 ? NOW_FLEE : st === ZOMBIE_STATE.FROZEN ? NOW_STILL : st === ZOMBIE_STATE.FROZEN_NEAR ? NOW_NEAR : isScreamState(st) ? NOW_SCREAM : isWindupState(st) ? NOW_WINDUP : NOW_WALK;
    if (!this.poses.sample(id, type, doing, Math.max(0, simS), type === "sleeper" ? this.riseS : type === "looter" ? this.stealS : type === "stalker" ? this.reachS : this.warnS, now / 1000, dtS, s) || !(doing === NOW_STILL || doing === NOW_NEAR ? charReady(POSE_NAMES[ti]?.[v]?.[s.a] as string) : loopReady(type, v) && this.posesReady(ti, v))) {
      this.endPose(id, img);
      return false;
    }
    if (this.posing[id] === 0) {
      this.posing[id] = 1;
      this.poseShown[id] = -2;
    }
    if (!reaching) this.step(id, v, x, y); // his feet keep their place in the walk under the action
    const rot = this.lastAngle[id] as number;
    const c = Math.cos(rot);
    const n = Math.sin(rot);
    const px = x + c * s.fwd - n * s.side;
    const py = y + n * s.fwd + c * s.side;
    const k = s.swell > 0 ? s.swell : br;
    const kx = k;
    const ky = 1 + (k - 1) * 0.6;
    const sideA = this.putPose(id, ti, v, img, s.a);
    img.setPosition(px, py).setRotation(rot).setDisplaySize(sideA * kx, sideA * ky);
    // killed now, its death starts from the picture that shows most
    const over = s.b >= -1 && s.w > 0.5;
    const main = s.legs >= 0 ? s.whole : over ? s.b : s.a;
    if (this.poseShown[id] !== main || main < 0) {
      this.poseShown[id] = main;
      this.poseSheet[id] = this.poseSheetOf(ti, v, main);
      this.poseFrame[id] = this.poseFrameOf(id, ti, v, main);
      this.poseSide[id] = this.poseSideOf(id, ti, main);
    }
    if (s.legs >= 0 && vis > 0) {
      let legs = this.under[id];
      if (!legs) {
        legs = this.freeUnder.pop() ?? this.newLayer(img.texture.key, img.frame.name, false);
        this.under[id] = legs;
        this.tintTop(id, legs);
        if ((this.flashUntil[id] as number) > 0 && this.flashLitOn[id] === 1) this.litFade(id, img, this.flashUntil[id] as number, now); // as far faded as the body
      }
      const side = this.putPose(id, ti, v, legs, s.legs);
      legs.setDepth(img.depth - TOP_DZ).setPosition(px + c * s.legsFwd, py + n * s.legsFwd).setRotation(rot).setDisplaySize(side * kx, side * ky).setAlpha(vis).setVisible(true);
    } else this.release(this.under, this.freeUnder, id);
    if (s.b >= -1 && s.w > 0 && vis > 0) {
      let top = this.top[id];
      if (!top) {
        top = this.freeTop.pop() ?? this.newLayer(img.texture.key, img.frame.name, false);
        this.top[id] = top;
        this.tintTop(id, top);
      }
      this.topShown[id] = -1;
      const sideB = this.putPose(id, ti, v, top, s.b);
      top.setDepth(img.depth + TOP_DZ).setPosition(px, py).setRotation(rot).setFlipY(img.flipY).setDisplaySize(sideB * kx, sideB * ky).setAlpha(vis * s.w).setVisible(true);
    } else this.hideTop(id);
    return true;
  }
  /** Every living pose of the look is relit (the dying ones: `ZombieDeathView`). */
  private posesReady(ti: number, v: number): boolean {
    const names = POSE_NAMES[ti]?.[v] as readonly string[];
    for (let k = 0; k < names.length; k++) if (LIVING[ti]?.[k] === true && !charReady(names[k] as string)) return false;
    return true;
  }
  private poseSheetOf(ti: number, v: number, k: number): string {
    return k >= 0 ? (POSE_SHEETS[ti]?.[v]?.[k] as string) : zombieSheet(ZOMBIE_TYPES[ti] as ZombieTypeId, v);
  }
  private poseFrameOf(id: number, ti: number, v: number, k: number): string {
    if (k >= 0) return POSE_NAMES[ti]?.[v]?.[k] as string;
    const walk = walkFrames(ZOMBIE_TYPES[ti] as ZombieTypeId, v) as readonly string[];
    return walk[Math.round((this.walkPhase[id] as number) * walk.length) % walk.length] as string;
  }
  private poseSideOf(id: number, ti: number, k: number): number {
    return k >= 0 ? 2 * (this.radius[id] as number) * (POSE_EXT[ti]?.[k] as number) : (this.side[id] as number);
  }
  /** Picture `k` (−1: the walk picture of this moment) on `img`; returns its side (m). */
  private putPose(id: number, ti: number, v: number, img: Phaser.GameObjects.Image, k: number): number {
    const sheet = this.poseSheetOf(ti, v, k);
    const frame = this.poseFrameOf(id, ti, v, k);
    if (img.texture.key !== sheet) {
      needSheet(sheet);
      img.setTexture(sheet, frame);
    } else if (img.frame.name !== frame) img.setFrame(frame);
    return this.poseSideOf(id, ti, k);
  }
  /** Slot `id`'s action is over: the walk takes the body back where its feet are. */
  private endPose(id: number, img: Phaser.GameObjects.Image): void {
    if (this.posing[id] === 0) return;
    this.posing[id] = 0;
    this.putPose(id, this.typeIx[id] as number, this.variant[id] as number, img, -1);
    this.walkShown[id] = -1;
    this.hideTop(id);
    this.release(this.under, this.freeUnder, id);
  }

  /** Story 15.8 (`ChainedView`): how far through its step slot `id` is (0 to 1): walking, and running berserk (−1: it doesn't). */
  walkPhaseOf(id: number): number {
    return this.walkPhase[id] as number;
  }
  runPhaseOf(id: number): number {
    return this.poses.time(id, NOW_BERSERK) >= 0 ? this.poses.strideOf(id) : -1;
  }

  /** Story 14.4: slot `id`'s shield stopped a bullet: he ducks behind it (never the hit flash, never the flinch). */
  blocked(id: number): void {
    if (ZOMBIE_TYPES[this.typeIx[id] as number] === "riot" && this.images[id]?.visible) this.poses.blocked(id, this.scene.time.now / 1000);
  }
  /** Epic 14 (sounds): which of its two looks the Screamer or Riot zombie in slot `id` has, drawn or not (`generation`: the event's; the mirror's is old for a zombie outside my streamed view). */
  readonly newLook = (world: Readonly<World>, id: number, generation = world.zombies.generation[id] as number): number => variantIndexOf("screamer", id, generation, 0);
  /** Where the zombie in slot `id` points this frame (rad). */
  readonly drawnAngle = (id: number): number => this.lastAngle[id] as number;

  /** Story 14.3 (`EyesView`): slot `id` shows a Screamer's thrown-back face (the poses between the plan's two changes to and from the walk). */
  faceUp(id: number): boolean {
    if (this.posing[id] !== 1 || this.typeIx[id] !== SCREAMER) return false;
    const u = this.poses.time(id, NOW_SCREAM);
    return this.poses.time(id, NOW_WINDUP) >= FACE_UP_S || (u >= 0 && u < PLAN.screamer.screamS + FACE_DOWN_S);
  }

  /** Story 15.4 (`EyesView`): how far ahead of its middle slot `id`'s eyes are (m) when it is a Stalker (its head is out ahead as it runs); else 0. */
  eyesAheadM(id: number): number {
    if (this.typeIx[id] !== STALKER) return 0;
    return this.posing[id] === 1 && this.poses.time(id, NOW_STILL) >= 0 ? PLAN.stalker.eyesStillM : PLAN.stalker.eyesM;
  }

  /** Story 14.3 (`NewZombieFxView`): every drawn Screamer that warns or screams, at the time it is drawn at. No allocation. */
  forEachScream(fn: (id: number, x: number, y: number, t: number, warnS: number, u: number, vis: number) => void): void {
    for (let id = 0; id < this.images.length; id++) {
      const img = this.images[id];
      if (!img?.visible || this.shownFrame[id] !== this.frame || this.typeIx[id] !== SCREAMER) continue;
      const t = this.poses.time(id, NOW_WINDUP);
      const u = this.poses.time(id, NOW_SCREAM);
      if (t >= 0 || u >= 0) fn(id, this.lastX[id] as number, this.lastY[id] as number, t, this.warnS, u, img.alpha);
    }
  }

  /** Story 9.13: the glow (pulsing, additive), the sheen (B5) and a Bloater's / Spitter's FX, for a zombie within the cap. */
  private layers(id: number, type: ZombieTypeId, img: Phaser.GameObjects.Image, vis: number, sx: number, sy: number, rot: number, t: number, anim: ReturnType<typeof zombieAnim>, x: number, y: number): void {
    // the picture the body shows, from the view's own bookkeeping (review M1: a Spitter's strike picture has its own glow)
    const v = this.variant[id] as number;
    const striking = this.strikeOn[id] === 1;
    const primary = isLoopType(type) ? ((walkFrames(type, v) as readonly string[])[0] as string) : striking ? (STRIKE_NAMES[this.typeIx[id] as number]?.[v] as string) : this.shownPicture(id, type);
    const fx = charFx(primary);
    const names: LayerNames | null = fx ? layerNames(primary) : null;
    const sheet = striking && !isLoopType(type) ? (ANIM_SHEETS[this.typeIx[id] as number]?.[v] as string) : zombieSheet(type, v);
    if (fx?.glow && names) {
      let g = this.glow[id];
      if (!g) {
        g = this.freeGlow.pop() ?? this.newLayer(sheet, names.glow, true);
        this.glow[id] = g;
      }
      if (g.texture.key !== sheet) g.setTexture(sheet, names.glow);
      else if (g.frame.name !== names.glow) g.setFrame(names.glow);
      if (g.depth !== img.depth + FX_DZ) g.setDepth(img.depth + FX_DZ);
      g.setPosition(x, y).setRotation(rot).setFlipY(img.flipY).setDisplaySize(sx, sy).setAlpha(vis * glowPulse(anim, t)).setVisible(true);
    } else this.release(this.glow, this.freeGlow, id);
    if (fx?.sheen && names && this.capped[id] === 2) {
      let s = this.sheen[id];
      if (!s) {
        s = this.freeSheen.pop() ?? this.newLayer(sheet, names.sheen[0] as string, true);
        this.sheen[id] = s;
        this.sheenShown[id] = -1;
      }
      const k = sheenStep(t);
      const name = names.sheen[k] as string;
      if (s.texture.key !== sheet) s.setTexture(sheet, name);
      else if (this.sheenShown[id] !== k || s.frame.name !== name) s.setFrame(name);
      this.sheenShown[id] = k;
      if (s.depth !== img.depth + FX_DZ) s.setDepth(img.depth + FX_DZ);
      s.setPosition(x, y).setRotation(rot).setFlipY(img.flipY).setDisplaySize(sx, sy).setAlpha(vis).setVisible(true);
    } else this.release(this.sheen, this.freeSheen, id);
    const bs = this.bloaterSlot[id] as number;
    if (type === "bloater" && bs >= 0 && fx?.bloater && names) this.fx.bloater(bs, VEIN_SHEETS[(this.variant[id] as number) % VEIN_SHEETS.length] as string, names.veins, frameSide(CHAR_EXTENT_R.bloater), x, y, rot, sx, sy, img.depth, vis, t, fx.bloater);
    const ss = this.spitterSlot[id] as number;
    // re-review NEW-2: the drip owner is the zombie (slot + generation), so a new Spitter in the slot starts dry
    if (type === "spitter" && ss >= 0 && anim.drip) this.fx.spitter(ss, (id | ((this.shownGeneration[id] as number) << 16)) >>> 0, x, y, rot, this.balance.zombies.types.spitter?.radiusM ?? DEFAULT_RADIUS_M, anim.drip[0], anim.drip[1], img.depth, vis, t);
  }

  private newLayer(sheet: string, frame: string, add: boolean): Phaser.GameObjects.Image {
    this.layerImages++;
    const img = this.scene.add.image(0, 0, sheet, frame).setVisible(false);
    if (add) img.setBlendMode(Phaser.BlendModes.ADD);
    return img;
  }
  private release(list: (Phaser.GameObjects.Image | undefined)[], free: Phaser.GameObjects.Image[], id: number): void {
    const img = list[id];
    if (!img) return;
    img.setVisible(false).setFlipY(false);
    free.push(img);
    list[id] = undefined;
  }
  private hideTop(id: number): void {
    this.release(this.top, this.freeTop, id);
  }
  /** Story 9.4: the glow and sheen go back to the pools (the crossfade's top picture stays: a strike uses it). */
  private releaseFx(id: number): void {
    this.release(this.glow, this.freeGlow, id);
    this.release(this.sheen, this.freeSheen, id);
  }
  private hideLayers(id: number): void {
    this.release(this.under, this.freeUnder, id);
    this.release(this.top, this.freeTop, id);
    this.release(this.glow, this.freeGlow, id);
    this.release(this.sheen, this.freeSheen, id);
  }
  /** A slot's zombie is gone or new: its layers go back to the pools and its FX slots are freed. */
  private dropLayers(id: number): void {
    this.hideLayers(id);
    this.capped[id] = 0;
    const b = this.bloaterSlot[id] as number;
    if (b >= 0) this.bloaterOwner[b] = -1;
    this.bloaterSlot[id] = -1;
    const s = this.spitterSlot[id] as number;
    if (s >= 0) this.spitterOwner[s] = -1;
    this.spitterSlot[id] = -1;
  }

  /** Story 15.2: the Sleeper in slot `id` lies: nothing of it is drawn here; where it lies and its look are kept for when it gets up. */
  private lieDown(world: Readonly<World>, id: number, gen: number): void {
    this.lies[id] = 1;
    this.lieFrame[id] = this.frame;
    if (this.layGen[id] === gen) return;
    this.layGen[id] = gen;
    this.shownFrame[id] = -1; // whoever was drawn in this slot before is not this one
    this.burning[id] = 0;
    const z = world.zombies;
    const b = world.bodies;
    const i = placeNear(b, z.x[id] as number, z.y[id] as number, PLACE_NEAR_M);
    this.layLook[id] = i >= 0 ? (b.look[i] as number) : variantIndexOf("sleeper", id, gen, 0);
    this.layX[id] = i >= 0 ? (b.x[i] as number) : (z.x[id] as number);
    this.layY[id] = i >= 0 ? (b.y[i] as number) : (z.y[id] as number);
    this.layRot[id] = i >= 0 ? (b.rot[i] as number) : 0;
  }
  /** The Sleeper in slot `id` lies as far as this screen knows: whatever happens to it must not show (`FxView`: its kill sheds nothing). */
  readonly lying = (id: number): boolean => this.lies[id] === 1 && this.frame - (this.lieFrame[id] as number) <= 3;
  /**
   * Zombie `id` was killed at (x, y): true when it lay, as far as this screen shows. Then nothing falls and nothing bleeds: its body
   * stays (`keepBody`, also when the server had it getting up by then). One this screen has no picture of (a teammate's kill, far
   * away) counts as lying when a body lies at that very place.
   */
  diedLying(id: number, x: number, y: number): boolean {
    if (this.lying(id)) {
      this.lies[id] = 0;
      this.lieDead[id] = this.layGen[id] as number;
      this.keepBody?.(this.layX[id] as number, this.layY[id] as number);
      return true;
    }
    const b = this.bodies;
    if (!b || this.shownRecently(id)) return false;
    const i = placeNear(b, x, y, PLACE_NEAR_M);
    return i >= 0 && hasBody(b, i);
  }
  /** Story 15.2: `t` s into getting up it turns from how it lay to the nearest standing player, and stays so until its first step. True while it does. */
  private risesTo(world: Readonly<World>, id: number, rising: boolean, t: number, x: number, y: number): boolean {
    if (!rising) {
      if (Math.abs(x - (this.standX[id] as number)) + Math.abs(y - (this.standY[id] as number)) > FIRST_STEP_M) this.turned[id] = 0;
      return this.turned[id] === 1;
    }
    this.standX[id] = x;
    this.standY[id] = y;
    this.near.d2 = Infinity;
    this.near.x = x;
    this.near.y = y;
    world.players.forEach(this.nearestPlayer);
    const from = this.layRot[id] as number;
    const by = this.near.d2 < Infinity ? Math.atan2(this.near.py - y, this.near.px - x) - from : 0;
    this.lastAngle[id] = from + Math.atan2(Math.sin(by), Math.cos(by)) * ramp(t, PLAN.sleeper.turnFrom, this.riseS);
    return true;
  }

  /**
   * Story 9.13 (B4, AC 4): who gets the full animation, every `CAP_EVERY_FRAMES` frames: the zombies nearest the
   * camera's centre (Story 16.5: the middle of a TV's views), up to `caps.anim` (of those the first `caps.sheen` also get the sheen); the nearest
   * `caps.bloater` Bloaters and `caps.spitter` Spitters among them get their FX slot (a slot kept stays the same).
   */
  private capPass(world: Readonly<World>): void {
    const z = world.zombies;
    const v = this.scene.cameras.main.worldView;
    const ccx = v.x + v.width / 2;
    const ccy = v.y + v.height / 2;
    let n = 0;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (isLyingState(z.state[id] as number)) continue;
      // the key sorts by distance (cm²) and carries the slot id in its low bits
      this.capKeys[n++] = Math.min(4e9, Math.floor(toMiddle2(z.x[id] as number, z.y[id] as number, ccx, ccy) * 100)) * 65536 + id;
    }
    const keys = this.capKeys.subarray(0, n);
    keys.sort();
    this.capped.fill(0);
    for (let k = 0; k < this.bloaterOwner.length; k++) {
      const o = this.bloaterOwner[k] as number;
      if (o >= 0) this.bloaterSlot[o] = -2; // kept if still in the cap (below)
    }
    for (let k = 0; k < this.spitterOwner.length; k++) {
      const o = this.spitterOwner[k] as number;
      if (o >= 0) this.spitterSlot[o] = -2;
    }
    let bl = 0;
    let sp = 0;
    const lim = Math.min(n, this.caps.anim);
    for (let k = 0; k < lim; k++) {
      const id = (keys[k] as number) % 65536;
      this.capped[id] = k < this.caps.sheen ? 2 : 1;
      const type = ZOMBIE_TYPES[z.type[id] as number];
      if (type === "bloater" && bl < this.caps.bloater) {
        bl++;
        if (this.bloaterSlot[id] === -2) this.bloaterSlot[id] = this.ownerSlot(this.bloaterOwner, id);
        else this.bloaterSlot[id] = -3; // wants a slot
      } else if (type === "spitter" && sp < this.caps.spitter) {
        sp++;
        if (this.spitterSlot[id] === -2) this.spitterSlot[id] = this.ownerSlot(this.spitterOwner, id);
        else this.spitterSlot[id] = -3;
      }
    }
    this.settleSlots(this.bloaterOwner, this.bloaterSlot, z);
    this.settleSlots(this.spitterOwner, this.spitterSlot, z);
    // layers of zombies that left the cap go back to the pools now, before this frame's newcomers take theirs
    for (let id = 0; id < this.top.length || id < this.sheen.length || id < this.glow.length; id++) {
      const c = this.capped[id] ?? 0;
      if (c === 0) this.hideLayers(id);
      else if (c === 1) this.release(this.sheen, this.freeSheen, id);
    }
  }
  private ownerSlot(owner: Int32Array, id: number): number {
    for (let k = 0; k < owner.length; k++) if (owner[k] === id) return k;
    return -3;
  }
  /** After the cap pass: owners no longer in it lose their slot; those that want one get a free one. */
  private settleSlots(owner: Int32Array, slotOf: Int8Array, z: Readonly<World>["zombies"]): void {
    for (let k = 0; k < owner.length; k++) {
      const o = owner[k] as number;
      if (o >= 0 && slotOf[o] === -2) {
        slotOf[o] = -1;
        owner[k] = -1;
      }
    }
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (slotOf[id] !== -3) continue;
      slotOf[id] = -1;
      for (let k = 0; k < owner.length; k++) {
        if (owner[k] === -1) {
          owner[k] = id;
          slotOf[id] = k;
          break;
        }
      }
    }
  }

  /**
   * Story 5.8 (AC 8b): the swell, from the streamed SWELL state (so a client that missed the event
   * still draws it): the three swell frames of its look in turn over the fuse (the art grows 1.35 ×),
   * a sickly green pulse quickening as the fuse burns, the rising sound once when it starts.
   */
  private swell(id: number, img: Phaser.GameObjects.Image, swelling: boolean, x: number, y: number): void {
    const now = this.scene.time.now;
    if (!swelling) {
      if (this.swellSince[id] !== 0) {
        this.swellSince[id] = 0;
        this.swellShown[id] = 0;
        img.setFrame(variantOf("bloater", id, 0, this.look[id] as number));
        if ((this.flashUntil[id] as number) === 0) img.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
      }
      return;
    }
    if (this.swellSince[id] === 0) {
      this.swellSince[id] = now || 1;
      const v = this.scene.cameras.main.worldView;
      if (x >= v.x && y >= v.y && x <= v.x + v.width && y <= v.y + v.height && !unseenOnSplit(x, y)) {
        playSfxAt("zombie_bloater_swell", x, y); // Story 9.10: positional
      }
    }
    const tS = (now - (this.swellSince[id] as number)) / 1000;
    const p = fuseProgress(tS, this.swellS);
    const stage = swellStage(p);
    if (stage !== this.swellShown[id]) {
      this.swellShown[id] = stage;
      const frames = BLOATER_SWELL_FRAMES[stage - 1] as readonly string[];
      img.setFrame(frames[(this.look[id] as number) % frames.length] as string);
    }
    if ((this.flashUntil[id] as number) === 0) img.setTint(swellTint(swellPulse(tS, p))).setTintMode(Phaser.TintModes.MULTIPLY);
  }

  /**
   * Story 9.4 (AN-A, AT-W/R/C/P/B): zombie slot `id` strikes now (its bite landed: `player.damaged.sourceZombieId`;
   * a Spitter's `spitter.spat`; a Brute's swing tick). Plays once its look's strike picture is in; a strike already
   * reaching or held is not restarted (a recovering one is).
   */
  strike(id: number): void {
    const img = this.images[id];
    if (!img?.visible) return;
    if (this.typeIx[id] === SCREAMER || this.typeIx[id] === SLEEPER || this.typeIx[id] === FIREFIGHTER || this.typeIx[id] === LINEMAN) {
      if (this.typeIx[id] === SLEEPER) this.poses.blow(id, this.scene.time.now / 1000);
      else if (this.typeIx[id] === FIREFIGHTER) this.poses.backhand(id, this.scene.time.now / 1000);
      else if (this.typeIx[id] === LINEMAN) this.poses.grab(id, this.scene.time.now / 1000);
      else this.poses.claw(id, this.scene.time.now / 1000);
      this.strikes++;
      return;
    }
    if (this.windupSince[id] !== 0) {
      // review H1: the spit is out but this frame's update hasn't ended the windup yet: the strike follows it
      this.strikeWanted[id] = 1;
      return;
    }
    const ti = this.typeIx[id] as number;
    const type = ZOMBIE_TYPES[ti] as ZombieTypeId;
    const name = STRIKE_NAMES[ti]?.[this.variant[id] as number];
    if (!name || !charReady(name)) return;
    const now = this.scene.time.now;
    const since = this.strikeSince[id] as number;
    if (since !== 0 && (now - since) / 1000 < (STRIKE_T[ti] as number)) return;
    if (since !== 0) this.endStrike(id, img);
    needSheet(ANIM_SHEETS[ti]?.[this.variant[id] as number] as string);
    this.strikeSince[id] = now || 1;
    this.strikeSheet[id] = zombieSheet(type, this.variant[id] as number);
    this.strikeFrom[id] = this.shownPicture(id, type);
    this.strikes++;
  }

  /** The walk / standing picture slot `id` shows now (on its look's sheet), from the view's own bookkeeping. */
  private shownPicture(id: number, type: ZombieTypeId): string {
    const walk = walkFrames(type, this.variant[id] as number);
    if (walk) return walk[Math.max(0, this.walkShown[id] as number) % walk.length] as string;
    if (this.windupSince[id] !== 0) {
      return type === "brute" ? (BRUTE_WINDUP_FRAMES[(this.look[id] as number) % BRUTE_WINDUP_FRAMES.length] as string) : (SPITTER_WINDUP_FRAMES[(id * 7 + (this.shownGeneration[id] as number)) % SPITTER_WINDUP_FRAMES.length] as string);
    }
    if (type === "bloater" && (this.swellShown[id] as number) > 0) {
      const frames = BLOATER_SWELL_FRAMES[(this.swellShown[id] as number) - 1] as readonly string[];
      return frames[(this.look[id] as number) % frames.length] as string;
    }
    return this.baseFrame(type, id);
  }

  /** One frame of slot `id`'s strike (B19 crossfade of the picture it struck from and its strike picture); false once over. */
  private strikeStep(id: number, type: ZombieTypeId, img: Phaser.GameObjects.Image, x: number, y: number, vis: number, sx: number, sy: number, rot: number, now: number): boolean {
    const s = this.smp;
    if (!strikeAt(type, (now - (this.strikeSince[id] as number)) / 1000, s)) {
      this.endStrike(id, img);
      return false;
    }
    const ti = this.typeIx[id] as number;
    const v = this.variant[id] as number;
    const sheet = ANIM_SHEETS[ti]?.[v] as string;
    const frame = STRIKE_NAMES[ti]?.[v] as string;
    const k = STRIKE_K[ti] as number;
    const ox = Math.cos(rot) * s.fwd;
    const oy = Math.sin(rot) * s.fwd;
    if (s.a >= 0) {
      if (this.strikeOn[id] === 0) {
        this.strikeOn[id] = 1;
        img.setTexture(sheet, frame);
      }
      img.setDisplaySize(sx * k, sy * k);
    } else if (this.strikeOn[id] === 1) {
      this.strikeOn[id] = 0;
      img.setTexture(this.strikeSheet[id] as string, this.strikeFrom[id] as string);
    }
    img.setPosition(x + ox, y + oy);
    if (s.b >= -1 && s.w > 0 && vis > 0) {
      let top = this.top[id];
      if (!top) {
        top = this.freeTop.pop() ?? this.newLayer(sheet, frame, false);
        this.top[id] = top;
        top.setTintMode(Phaser.TintModes.MULTIPLY).setTint(0xffffff);
      }
      const onStrike = s.b >= 0;
      const ts = onStrike ? sheet : (this.strikeSheet[id] as string);
      const tf = onStrike ? frame : (this.strikeFrom[id] as string);
      if (top.texture.key !== ts || top.frame.name !== tf) top.setTexture(ts, tf);
      this.topShown[id] = -1;
      top.setDepth(img.depth + TOP_DZ).setPosition(x + ox, y + oy).setRotation(rot).setDisplaySize(onStrike ? sx * k : sx, onStrike ? sy * k : sy).setAlpha(vis * s.w).setVisible(true);
    } else this.hideTop(id);
    return true;
  }

  /** Slot `id`'s strike is over (or cut short): its body shows the picture it struck from again; the walk takes over. */
  private endStrike(id: number, img: Phaser.GameObjects.Image): void {
    this.strikeSince[id] = 0;
    if (this.strikeOn[id] === 1) {
      this.strikeOn[id] = 0;
      img.setTexture(this.strikeSheet[id] as string, this.strikeFrom[id] as string);
    }
    this.walkShown[id] = -1;
    this.hideTop(id);
  }

  /**
   * Story 9.4 (DE-*, DE-X): zombie slot `id` was killed (`zombie.killed`, before its blood): its death plays from the
   * picture it showed this frame (if it was drawn, the cap allows and its pictures are in). Story 9.5: by `weapon`
   * (GO-*, FD-A; the gore setting read now: GB-A applies without a reload). Returns the kill's kind as known now when its
   * death plays, else null (a burnt kill sheds no blood either way: `burnt`); a nameless kill inside a fire (`fireKill`)
   * returns "plain" here and becomes "fire" at its first update, unless a same-frame blast wins (then the blood it was
   * not given at the kill event comes from `ZombieDeathView.fireBlast`, Story 9.23 RR2-N1).
   */
  killed(id: number, weapon = ""): KillKind | null {
    const img = this.images[id];
    if (!img) return null;
    // drawn this frame (the usual order: the kill drains before the draw), or gone from the World within the last 3
    // frames (a kill made between two ticks drains with the next tick)
    const drawn = img.visible && this.shownFrame[id] === this.frame;
    const justGone = !img.visible && this.goneFrame[id] === (this.shownFrame[id] as number) + 1 && this.frame - (this.goneFrame[id] as number) <= 3;
    if (!drawn && !justGone) return null;
    const ti = this.typeIx[id] as number;
    const type = ZOMBIE_TYPES[ti] as ZombieTypeId;
    const d = this.death;
    d.type = type;
    d.variant = this.variant[id] as number;
    d.x = img.x;
    d.y = img.y;
    d.rot = img.rotation;
    d.radiusM = this.radius[id] as number;
    d.mirror = this.mirror[id] === 1;
    d.standSide = this.side[id] as number;
    if (type === "bloater") {
      // DE-X: the last swell picture of its look holds 0.06 s
      const frames = BLOATER_SWELL_FRAMES[BLOATER_SWELL_FRAMES.length - 1] as readonly string[];
      d.standSheet = zombieSheet(type, d.variant);
      d.standFrame = frames[(this.look[id] as number) % frames.length] as string;
    } else if (this.posing[id] === 1) {
      d.standSheet = this.poseSheet[id] as string;
      d.standFrame = this.poseFrame[id] as string;
      d.standSide = this.poseSide[id] as number;
    } else if (this.strikeOn[id] === 1) {
      // review N2: killed mid-strike: the death starts from the strike picture it shows (no snap back to the walk)
      d.standSheet = ANIM_SHEETS[ti]?.[d.variant] as string;
      d.standFrame = STRIKE_NAMES[ti]?.[d.variant] as string;
      d.standSide = (this.side[id] as number) * (STRIKE_K[ti] as number);
    } else {
      d.standSheet = zombieSheet(type, d.variant);
      d.standFrame = this.shownPicture(id, type);
    }
    d.glowFrame = type === "spitter" && charFx(d.standFrame)?.glow ? layerNames(d.standFrame).glow : null;
    d.emptyBag = type === "looter" && this.looterBag === 0;
    d.weapon = weapon;
    d.burning = this.burning[id] === 1;
    d.inFire = this.inFire[id] === 1;
    d.gore = getSettings().gore !== "bloodOnly";
    if (!this.deaths.start(id, d, this.scene.time.now)) return null;
    // the dying body takes over at once
    img.setVisible(false);
    this.dropLayers(id);
    this.strikeSince[id] = 0;
    this.strikeOn[id] = 0;
    this.poses.reset(id);
    this.posing[id] = 0;
    return this.deaths.kindOf(id);
  }

  /**
   * Story 9.5 review L1: online a molotov zone's or a street fire's kill comes with no weapon name, and the record's
   * burning bit is set by the flame weapons only: a nameless kill inside a live fire (`fireAt`: the client's copies of
   * the zones, null offline where the names are there) burnt. Call before `burnt` / `killed`. Accepted difference
   * (Story 9.5 RR2-N2, kept by 9.23): online, a turret or trap kill (also nameless) of a zombie burning or standing in a
   * fire therefore shows the burnt death; offline, where the kill has its name, it shows the plain death.
   */
  fireKill(id: number, weapon: string, x: number, y: number, fireAt: ((x: number, y: number, r: number) => boolean) | null): void {
    if (weapon !== "" || fireAt === null || this.burning[id] === 1 || this.typeIx[id] === FIREFIGHTER) return; // (no fire kills a Firefighter)
    const r = this.radius[id] || DEFAULT_RADIUS_M;
    if (fireAt(x, y, r)) this.inFire[id] = 1; // re-review RR1-L1: the death decides (a same-frame blast wins over the fire)
  }

  /** Story 9.5 (FD-A): slot `id`'s kill by `weapon` burnt it (no blood), whether or not its death plays. */
  burnt(id: number, weapon: string): boolean {
    return killKindOfSlot(weapon, this.burning[id] === 1 || this.inFire[id] === 1) === "fire";
  }

  /** Story 9.5: an explosion this frame (a nameless kill inside it bursts). */
  explosion(x: number, y: number, radiusM: number): void {
    this.deaths.explosion(x, y, radiusM);
  }

  /** Story 9.4: the direction of slot `id`'s kill (9.16's blood): a crumple is pushed back along it onto its pool. */
  killDir(id: number, dx: number, dy: number): void {
    this.deaths.killDir(id, dx, dy);
  }

  /**
   * Story 6.3 (EyesView): the image of zombie slot `id` if it was drawn this frame (its position and
   * rotation are the drawn pose), else undefined.
   */
  /** Story 15.7: how far ahead of its middle slot `id`'s face is (m), a Grabber (Story 15.8: one of the Chained); seconds into its warning (−1: none); its look. */
  readonly faceAheadM = (id: number): number => {
    const pic = this.posing[id] === 1 ? (this.poseShown[id] as number) : -1;
    const ti = this.typeIx[id] as number;
    return ti === CHAINED || ti === DOG ? chainedFaceM(this.drawnBody(id), pic) : grabberFaceM(pic);
  };
  warnTime(id: number): number {
    return this.shownFrame[id] === this.frame ? this.poses.time(id, NOW_WINDUP) : -1; // (also while its pictures are still being made)
  }
  /** Slot `id` shows a hold's picture. */
  holds(id: number): boolean {
    return this.posing[id] === 1 && this.poses.time(id, NOW_HOLD) >= 0;
  }
  drawnLook(id: number): number {
    return this.variant[id] as number;
  }
  /** Which body of a pair slot `id` is drawn with (`chainedAnchors.ts`). */
  drawnBody(id: number): number {
    return (this.typeIx[id] === DOG ? DOG_BODY : 0) + (this.variant[id] as number);
  }
  /** Slot `id` is drawn the other way round. */
  drawnMirror(id: number): boolean {
    return this.mirror[id] === 1;
  }
  drawnImage(id: number): Phaser.GameObjects.Image | undefined {
    const img = this.images[id];
    return img && img.visible && this.shownFrame[id] === this.frame ? img : undefined;
  }

  destroy(): void {
    for (const img of this.images) img?.destroy();
    this.images.length = 0;
    for (const list of [this.top, this.under, this.glow, this.sheen]) {
      for (const img of list) img?.destroy();
      list.length = 0;
    }
    for (const list of [this.freeTop, this.freeUnder, this.freeGlow, this.freeSheen]) {
      for (const img of list) img.destroy();
      list.length = 0;
    }
    this.fx.destroy();
    this.deaths.destroy();
  }
}
