import * as Phaser from "phaser";
import { BLOATER_SWELL_FRAMES, BRUTE_WINDUP_FRAMES, SPITTER_WINDUP_FRAMES, ZOMBIE_FRAMES, ensureAtlases } from "./city/spriteAtlas";
import { fuseProgress, swellPulse, swellStage, swellTint } from "./bloaterLook";
import { GurgleCues, windupScale } from "./spitCue";
import { CHAR_EXTENT_R } from "./city/spriteArt";
import { charFx, charReady, needSheet, veinSheetOf, ensureCharacterSheets, frameSide, isLoopType, layerNames, loopReady, pumpCharacters, walkFrames, zombieSheet, type LayerNames } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame, animSheetOf } from "./city/zombieAnimFrames";
import { STRIKE, STRIKE_FRAME, newSample, strikeAt } from "./zombieAnimPlan";
import { ZombieDeathView, type DeathStart } from "./ZombieDeathView";
import { killKindOf as killKindOfSlot, type KillKind } from "./zombieAnimPlan";
import { getSettings } from "../settings/settings";
import { sheenStep } from "./city/charRelight";
import { breath, glowPulse, loopSeconds, phaseOffset, sway, zombieAnim } from "./charAnim";
import { CharacterFxView } from "./CharacterFxView";
import { fxLow } from "./fx/fxQuality";
import { HT, litCorners } from "./gunFx";
import { ZOMBIE_TYPES, bloaterLookIndex, bruteLookIndex, headingToRad, isScreamState, isSwellState, isWindupState, type PlayerState, type Balance, type World } from "@topdown/shared";
import { ART_INDEX, ART_TYPES, RIOT_BRUTE_LOOK, SCREAMER_TINT, type ArtType } from "./artTypes"; // 14.3 / 14.4: placeholder looks
import { playSfxAt, type SfxName } from "../audio/placeholderSfx";
import { CRAWLER_GROAN, GroanCues, WALKER_GROAN, groanHeard } from "./groanCue";
import { ShriekCues } from "./shriekCue";
import { guardTextures } from "./city/canvasTexture";

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const MIN_TURN_MOVE_M = 1e-4;
/** Only for a type missing from balance (never in a valid build). */
const DEFAULT_RADIUS_M = 0.35;
const FLASH_MS = 80;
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
const STRIKE_NAMES: readonly (readonly string[])[] = ART_TYPES.map((t) => Array.from({ length: ZOMBIE_FRAMES[t].length }, (_, v) => (STRIKE_FRAME[t] >= 0 ? animFrame(t, v, "strike") : "")));
const ANIM_SHEETS: readonly (readonly string[])[] = ART_TYPES.map((t) => Array.from({ length: ZOMBIE_FRAMES[t].length }, (_, v) => animSheetOf(t, v)));
/** A strike is not restarted while it reaches or holds (s, per type index). */
const STRIKE_T: readonly number[] = ART_TYPES.map((t) => STRIKE[t].holdS);
const STRIKE_K: readonly number[] = ART_TYPES.map((t) => (STRIKE_FRAME[t] >= 0 ? (ANIM_FRAMES[t][STRIKE_FRAME[t]]?.ext ?? 1) / CHAR_EXTENT_R[t] : 1));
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
 * Per-type looks. `satisfies Record<ArtType, …>`: a new type must add its own, and its art in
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
} as const satisfies Record<ArtType, ZombieLook>;

const lookOf = (type: ArtType): ZombieLook => LOOKS[type];

/** Clothes variant of a zombie slot (stable per slot and generation: a crowd is not all one shirt). */
const variantOf = (type: ArtType, id: number, gen: number, look: number): string => {
  const frames = ZOMBIE_FRAMES[type];
  // Story 5.7: a Brute's look comes from the run seed's `look:brute:<netId>` stream (`look`); Story 5.8: a Bloater's from `look:bloater:<netId>`.
  return frames[(type === "brute" || type === "bloater" ? look : id * 7 + gen) % frames.length] as string;
};

/** Story 9.13: the Bloater looks' vein sheets (built once). */
const VEIN_SHEETS: readonly string[] = Array.from({ length: ZOMBIE_FRAMES.bloater.length }, (_, v) => veinSheetOf(v));

/** The game loop's frame number (one character-bake pump per frame, whoever calls first), or −2 (tests: always pump). */
export const gameFrame = (scene: Phaser.Scene): number => (scene.game as { loop?: { frame?: number } } | undefined)?.loop?.frame ?? -2;

/** Story 9.13: the variant index of a zombie slot (the sheet of its look). */
const variantIndexOf = (type: ArtType, id: number, gen: number, look: number): number => (type === "brute" || type === "bloater" ? look : id * 7 + gen) % ZOMBIE_FRAMES[type].length;

/**
 * One pooled Image per zombie slot, created lazily and reused (never a Graphics redraw per zombie
 * per frame). Reads the pool only. Positions are interpolated with the host's alpha.
 *
 * Online (Story 2.5) the facing is the streamed heading (`pool.heading`), since the mirror's
 * positions are already interpolated; solo it comes from movement as before. A slot's image is
 * re-initialized when it reappears after a gap or when its generation changes (a new zombie).
 */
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
  /** Story 9.10b: the type (ART_TYPES index) slot `id` was last drawn as (kept after the zombie is gone: its death). */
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
  private readonly typeIx: Uint8Array;
  /** Its own type's body radius (m) and tint (14.3 / 14.4: its art may be borrowed: `artTypes.ts`). */
  private readonly radius: Float64Array;
  private readonly baseTint: Uint32Array;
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
  private readonly glow: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly sheen: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly freeTop: Phaser.GameObjects.Image[] = [];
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
  /** Walk loop length (m) per type index × 4 + variant (B8: page `loopS` × the type's speed). */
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
  /** The death animations (DE-*, ZC-A, CAP-A). */
  readonly deaths: ZombieDeathView;
  private readonly death: DeathStart = { type: "walker", variant: 0, x: 0, y: 0, rot: 0, radiusM: 0, standSheet: "", standFrame: "", standSide: 0, glowFrame: null, weapon: "", burning: false, inFire: false, gore: true };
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
    this.variant = new Uint8Array(capacity);
    this.typeIx = new Uint8Array(capacity);
    this.radius = new Float64Array(capacity);
    this.baseTint = new Uint32Array(capacity).fill(0xffffff);
    this.walkPhase = new Float32Array(capacity);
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
    this.loopM = new Float32Array(ART_TYPES.length * 4);
    ART_TYPES.forEach((t, ti) => {
      for (let v = 0; v < 4; v++) this.loopM[ti * 4 + v] = loopSeconds(t, v) * (balance.zombies.types[t]?.speedMps ?? 1);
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
    this.flashUntil[id] = this.scene.time.now + (this.brute[id] === 1 ? BRUTE_FLASH_MS : FLASH_MS);
    this.flashLitOn[id] = 0;
    this.images[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.top[id]?.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
  }

  /**
   * Story 9.16 (HT-G, AC 4, B3): the lit hit flash, same times as `flash` (80 ms, Brute 160 ms): the zombie's own
   * picture brightened toward white (an ADD tint: it lifts the picture and keeps its detail, so shape and type stay), brighter on the side the shot came from
   * (one grey per corner, `litCorners`). The glow and sheen layers are not tinted (9.13 B27). The shot goes (dx, dy).
   */
  flashLit(id: number, dx: number, dy: number): void {
    const img = this.images[id];
    this.flashUntil[id] = this.scene.time.now + (this.brute[id] === 1 ? BRUTE_FLASH_MS : FLASH_MS);
    this.flashLitOn[id] = 1;
    const c = litCorners(img?.rotation ?? 0, dx, dy, this.corners);
    const o = id * 4;
    for (let k = 0; k < 4; k++) this.litTint[o + k] = c[k] as number;
    img?.setTint(c[0], c[1], c[2], c[3]).setTintMode(Phaser.TintModes.ADD);
    this.top[id]?.setTint(c[0], c[1], c[2], c[3]).setTintMode(Phaser.TintModes.ADD);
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
    return n;
  }

  /** The texture (sheet) and frame of slot `id`'s plain pose (walking / normal). */
  private baseFrame(type: ArtType, id: number): string {
    const walk = walkFrames(type, this.variant[id] as number);
    return walk ? (walk[0] as string) : variantOf(type, id, this.shownGeneration[id] as number, this.look[id] as number);
  }

  update(world: Readonly<World>, alpha: number): void {
    const z = world.zombies;
    const f = ++this.frame;
    this.deaths.fog = this.fog;
    pumpCharacters(undefined, undefined, gameFrame(this.scene)); // Story 9.13: the relit pictures land here (like BuildingView → pumpBuildingsAtlas)
    if (f % CAP_EVERY_FRAMES === 1) this.capPass(world);
    const fog = this.fog;
    const now = this.scene.time.now;
    const tS = now / 1000;
    let hidden = 0;
    let animated = 0;
    this.fx.begin();
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      const ti = ART_INDEX[z.type[id] as number] ?? 0; // PLACEHOLDER 14.3 / 14.4: the art a Screamer or a Riot zombie borrows
      const real = ZOMBIE_TYPES[z.type[id] as number] ?? "walker";
      const type: ArtType = ART_TYPES[ti] ?? "walker";
      let img = this.images[id];
      if (!img) {
        needSheet(zombieSheet(type, 0));
        img = this.scene.add.image(0, 0, zombieSheet(type, 0), walkFrames(type, 0)?.[0] ?? (ZOMBIE_FRAMES[type][0] as string)); // review L1: a frame of look 0, on look 0's sheet (re-set below)
        this.images[id] = img;
      }
      const gen = z.generation[id] as number;
      this.burning[id] = (z.igniteTicks[id] as number) > 0 ? 1 : 0;
      this.inFire[id] = 0;
      const px = z.prevX[id] as number;
      const py = z.prevY[id] as number;
      const cx = z.x[id] as number;
      const cy = z.y[id] as number;
      const drawX = lerp(px, cx, alpha);
      const drawY = lerp(py, cy, alpha);
      if (this.shownFrame[id] !== f - 1 || this.shownGeneration[id] !== gen) {
        // (Re)appearing, or a new generation: a new zombie in this slot, set its texture and size.
        this.shownGeneration[id] = gen;
        const r = this.balance.zombies.types[real]?.radiusM ?? DEFAULT_RADIUS_M;
        this.radius[id] = r;
        this.baseTint[id] = real === "screamer" ? SCREAMER_TINT : 0xffffff;
        const look = lookOf(type);
        const side = 2 * r * CHAR_EXTENT_R[type];
        this.side[id] = side;
        this.windupSince[id] = 0;
        this.look[id] = real === "riot" ? RIOT_BRUTE_LOOK : type === "brute" ? bruteLookIndex(this.runSeed(), id | (gen << 8)) : type === "bloater" ? bloaterLookIndex(this.runSeed(), id | (gen << 8)) : 0; // the horde net id
        this.swellSince[id] = 0;
        this.swellShown[id] = 0;
        this.brute[id] = type === "brute" ? 1 : 0;
        this.typeIx[id] = ti;
        this.variant[id] = variantIndexOf(type, id, gen, this.look[id] as number);
        this.walkPhase[id] = phaseOffset(id) % 1;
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
        img.setTint(this.baseTint[id]).setTintMode(Phaser.TintModes.MULTIPLY);
        this.hideLayers(id); // review L8: the layer images go back to the pools; the cap and FX slot (this frame's cap pass) stay
      }
      const mx = cx - px;
      const my = cy - py;
      if (this.streamedHeading) this.lastAngle[id] = headingToRad(z.heading[id] as number);
      else if (mx * mx + my * my > MIN_TURN_MOVE_M * MIN_TURN_MOVE_M) this.lastAngle[id] = Math.atan2(my, mx);
      if (!this.streamedHeading && this.balance.zombies.types[real]?.shield) this.lastAngle[id] = z.facing[id] as number; // Story 14.4: where the shield points (online: the streamed heading)
      // Story 5.6: a winding-up Spitter stands still (no movement heading): it faces the nearest standing player. Story 14.3: a warning or screaming Screamer too (its streamed heading byte is its clock).
      if (isWindupState(z.state[id] as number) || isScreamState(z.state[id] as number)) {
        this.near.d2 = Infinity;
        this.near.x = drawX;
        this.near.y = drawY;
        world.players.forEach(this.nearestPlayer);
        if (this.near.d2 < Infinity) this.lastAngle[id] = Math.atan2(this.near.py - drawY, this.near.px - drawX);
      }
      // Story 6.4: fade at the fog edge, hidden beyond it (one distance + ≤ 4 cone tests; no allocation).
      const vis = fog ? fog.visibility(drawX, drawY) : 1;
      if (vis <= 0) {
        hidden++;
        if (img.visible) img.setVisible(false);
        this.hideLayers(id);
      } else {
        if (!img.visible) img.setVisible(true);
        if (img.alpha !== vis) img.setAlpha(vis);
      }
      const cue = lookOf(type).cue;
      if (cue) {
        const pan = this.cues.check(id, gen, drawX, drawY, this.scene.cameras.main.worldView, now / 1000);
        if (!Number.isNaN(pan)) playSfxAt(cue, drawX, drawY); // Story 9.10: positional (volume + pan from my survivor)
      }
      // Story 9.10: walkers and crawlers groan now and then (positional, voice-limited); hidden ones within 12 m too (S2 a)
      if ((type === "walker" || type === "crawler") && groanHeard(vis, drawX, drawY) && this.groans.check(id, gen, now / 1000, type === "walker" ? WALKER_GROAN : CRAWLER_GROAN)) {
        playSfxAt(type === "walker" ? "zombie_walker_groan" : "zombie_crawler", drawX, drawY);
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
        } else if (type === "spitter") { // Story 14.3: a warning Screamer only pulses for now (placeholder)
          img.setFrame(SPITTER_WINDUP_FRAMES[(id * 7 + gen) % SPITTER_WINDUP_FRAMES.length] as string);
          const pan = this.gurgles.windupStarted(drawX, drawY, this.scene.cameras.main.worldView, now / 1000);
          if (!Number.isNaN(pan)) playSfxAt("zombie_spitter_gurgle", drawX, drawY);
        }
      } else if (!winding && since !== 0) {
        this.windupSince[id] = 0;
        if (type === "brute") playSfxAt("zombie_brute_hit", drawX, drawY); // Story 9.10: the hammer blow as it leaves WINDUP
        if (!isLoopType(type)) img.setFrame(this.baseFrame(type, id)); // a warning Screamer kept its walk picture
        // Story 9.4 (AT-B): the Brute's blow, the tick its state leaves WINDUP (the swing lands or misses); review H1
        // (AT-P): a Spitter's `spitter.spat` came this frame, before this update ended its windup
        if (type === "brute" || this.strikeWanted[id] === 1) this.strike(id);
        this.strikeWanted[id] = 0;
      }
      const ws = winding ? windupScale((now - (this.windupSince[id] as number)) / 1000) : 1;
      if (type === "bloater") this.swell(id, img, isSwellState(z.state[id] as number), drawX, drawY);
      const until = this.flashUntil[id] as number;
      if (until > 0 && now < until && this.flashLitOn[id] === 1) this.litFade(id, img, until, now);
      if (until > 0 && now >= until) {
        this.flashUntil[id] = 0;
        img.setTint(this.baseTint[id]).setTintMode(Phaser.TintModes.MULTIPLY);
        this.top[id]?.setTint(this.baseTint[id]).setTintMode(Phaser.TintModes.MULTIPLY);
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
      const striking = this.strikeSince[id] !== 0 && this.strikeStep(id, type, img, drawX, drawY, vis, sx, sy, rot, now);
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
  private walk(id: number, type: ArtType, img: Phaser.GameObjects.Image, x: number, y: number, full: boolean, vis: number, sx: number, sy: number, rot: number): void {
    if (!isLoopType(type)) return;
    const v = this.variant[id] as number;
    const frames = walkFrames(type, v) as readonly string[];
    const dx = x - (this.lastX[id] as number);
    const dy = y - (this.lastY[id] as number);
    const d = Math.sqrt(dx * dx + dy * dy);
    const loop = this.loopM[(this.typeIx[id] as number) * 4 + v] as number;
    if (d < MAX_STEP_M && loop > 0) this.walkPhase[id] = ((this.walkPhase[id] as number) + d / loop) % 1;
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
      top.setTexture(img.texture.key, frames[0] as string).setDepth(img.depth + TOP_DZ).setTintMode(Phaser.TintModes.MULTIPLY);
      if ((this.flashUntil[id] as number) > 0 && this.flashLitOn[id] === 1) {
        const o = id * 4;
        top.setTint(this.litTint[o], this.litTint[o + 1], this.litTint[o + 2], this.litTint[o + 3]).setTintMode(Phaser.TintModes.ADD);
      } else if ((this.flashUntil[id] as number) > 0) top.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      else top.setTint(this.baseTint[id]);
    }
    const i1 = (i0 + 1) % n;
    if (this.topShown[id] !== i1) {
      this.topShown[id] = i1;
      top.setFrame(frames[i1] as string);
    }
    top.setPosition(x, y).setRotation(rot).setDisplaySize(sx, sy).setAlpha(vis * blend).setVisible(true);
  }

  /** Story 9.13: the glow (pulsing, additive), the sheen (B5) and a Bloater's / Spitter's FX, for a zombie within the cap. */
  private layers(id: number, type: ArtType, img: Phaser.GameObjects.Image, vis: number, sx: number, sy: number, rot: number, t: number, anim: ReturnType<typeof zombieAnim>, x: number, y: number): void {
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
      g.setPosition(x, y).setRotation(rot).setDisplaySize(sx, sy).setAlpha(vis * glowPulse(anim, t)).setVisible(true);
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
      s.setPosition(x, y).setRotation(rot).setDisplaySize(sx, sy).setAlpha(vis).setVisible(true);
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
    img.setVisible(false);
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

  /**
   * Story 9.13 (B4, AC 4): who gets the full animation, every `CAP_EVERY_FRAMES` frames: the zombies nearest the
   * camera's centre, up to `caps.anim` (of those the first `caps.sheen` also get the sheen); the nearest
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
      const dx = (z.x[id] as number) - ccx;
      const dy = (z.y[id] as number) - ccy;
      // the key sorts by distance (cm²) and carries the slot id in its low bits
      this.capKeys[n++] = Math.min(4e9, Math.floor((dx * dx + dy * dy) * 100)) * 65536 + id;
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
      const type = ART_TYPES[z.type[id] as number];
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
        if ((this.flashUntil[id] as number) === 0) img.setTint(this.baseTint[id]).setTintMode(Phaser.TintModes.MULTIPLY);
      }
      return;
    }
    if (this.swellSince[id] === 0) {
      this.swellSince[id] = now || 1;
      const v = this.scene.cameras.main.worldView;
      if (x >= v.x && y >= v.y && x <= v.x + v.width && y <= v.y + v.height) {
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
    if (this.windupSince[id] !== 0) {
      // review H1: the spit is out but this frame's update hasn't ended the windup yet: the strike follows it
      this.strikeWanted[id] = 1;
      return;
    }
    const ti = this.typeIx[id] as number;
    const type = ART_TYPES[ti] as ArtType;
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
  private shownPicture(id: number, type: ArtType): string {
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
  private strikeStep(id: number, type: ArtType, img: Phaser.GameObjects.Image, x: number, y: number, vis: number, sx: number, sy: number, rot: number, now: number): boolean {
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
        top.setTintMode(Phaser.TintModes.MULTIPLY).setTint(this.baseTint[id]);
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
    const type = ART_TYPES[ti] as ArtType;
    const d = this.death;
    d.type = type;
    d.variant = this.variant[id] as number;
    d.x = img.x;
    d.y = img.y;
    d.rot = img.rotation;
    d.radiusM = this.radius[id] as number;
    d.standSide = this.side[id] as number;
    if (type === "bloater") {
      // DE-X: the last swell picture of its look holds 0.06 s
      const frames = BLOATER_SWELL_FRAMES[BLOATER_SWELL_FRAMES.length - 1] as readonly string[];
      d.standSheet = zombieSheet(type, d.variant);
      d.standFrame = frames[(this.look[id] as number) % frames.length] as string;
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
    if (weapon !== "" || fireAt === null || this.burning[id] === 1) return;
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
  drawnImage(id: number): Phaser.GameObjects.Image | undefined {
    const img = this.images[id];
    return img && img.visible && this.shownFrame[id] === this.frame ? img : undefined;
  }

  destroy(): void {
    for (const img of this.images) img?.destroy();
    this.images.length = 0;
    for (const list of [this.top, this.glow, this.sheen]) {
      for (const img of list) img?.destroy();
      list.length = 0;
    }
    for (const list of [this.freeTop, this.freeGlow, this.freeSheen]) {
      for (const img of list) img.destroy();
      list.length = 0;
    }
    this.fx.destroy();
    this.deaths.destroy();
  }
}
