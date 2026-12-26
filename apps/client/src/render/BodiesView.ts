import { nearEar } from "../audio/ears";
import type * as Phaser from "phaser";
import { BODY_LOOKS, MAX_BODIES, PLACE_NEAR_M, ZOMBIE_STATE, isLyingState, lyingHitT, placeNear, type World } from "@topdown/shared";
import { BODY_SHEET, NEW_ZOMBIE_DRAW_R_M, SLEEPER_PICS } from "./city/newZombieFrames";
import { charReady, needSheet } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame, animSheetFor } from "./city/zombieAnimFrames";
import { SLEEPER_HAND } from "./city/sleeperArt";
import { fxLow } from "./fx/fxQuality";
import { PLAN, RINGS, ringFade, ringM, twitchPic } from "./newZombiePlan";

/** On the road: over its blood (`GunfireFx`: up to 1.25), under the acid (1.55), the buildings and everybody who stands. */
export const BODY_DEPTH = 1.3;
const RING_DEPTH = 1.29;
const BED_DEPTH = 1.28;
/** The print comes out from under it in this time (s) once it gets up, and goes in this time when the wave is over. */
const BED_IN_S = 0.12;
const BED_OUT_S = 1.5;
/** Online the streets are the latest state and the zombies ~0.1 s behind: a body stays until the one getting up is on the screen, at most this long (s). */
const WAIT_S = 0.5;
/** A picture this far outside the camera's view isn't drawn (m; the longest body reaches 1.1 m from its place). */
const NEAR_VIEW_M = 2;
/** The second jerk (the page: 0.4 s into the twitch), when the throat rattles. */
export const RATTLE_AT_S = 0.4;
export const RATTLE_WITHIN_M = 6;
const RATTLE_GAP_S = 1.2;
const RING_COLOR = 0xc4d4de;
const RING_LINE_M = 0.032;
const RING_PARTS = 16;

const SIDE = 2 * NEW_ZOMBIE_DRAW_R_M.sleeper;
const LOOKS = Array.from({ length: BODY_LOOKS }, (_, v) => v);
const FRAME: readonly (readonly string[])[] = LOOKS.map((v) => SLEEPER_PICS.map((p) => animFrame("sleeper", v, p.key)));
const SHEET: readonly (readonly string[])[] = LOOKS.map((v) => SLEEPER_PICS.map((p) => animSheetFor("sleeper", v, p.key)));
const SIDES: readonly number[] = ANIM_FRAMES.sleeper.map((p) => SIDE * p.ext);
const BODY = SLEEPER_PICS.findIndex((p) => p.key === "body");
const BED = SLEEPER_PICS.findIndex((p) => p.key === "bed");

/** The page's light on a ring: from the upper left, bright, nearly gone between, and back on the far side. `u`: 0 to 1 along it. */
const ringLight = (u: number): number => (u <= 0.1 ? 1 : u < 0.5 ? 1 - (0.75 * (u - 0.1)) / 0.4 : u < 0.9 ? 0.25 + (0.45 * (u - 0.5)) / 0.4 : 0.7);

/**
 * Story 15.2: everybody who lies in the streets. One picture per place, for an ordinary body and for a lying Sleeper alike: same
 * object, place, turn and depth, so nothing on the screen changes when a body becomes a Sleeper. Only a Sleeper's hand jerks
 * (every 3 s), with two rings on the rainwater. `ZombieView` draws it from the moment it gets up; its print stays on the road until
 * the wave is over. The places come with the World (`world.bodies`), solo and online. Nothing is allocated per frame.
 */
export class BodiesView {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly beds: Phaser.GameObjects.Image[] = [];
  private readonly rings: Phaser.GameObjects.Graphics | null;
  /** Per place: 1 while a body is drawn, its picture, the seconds it has waited to leave, and its print's alpha and direction. */
  private readonly on = new Uint8Array(MAX_BODIES);
  private readonly pic = new Int8Array(MAX_BODIES).fill(-1);
  private readonly wait = new Float32Array(MAX_BODIES);
  private readonly bedA = new Float32Array(MAX_BODIES);
  private readonly bedOn = new Uint8Array(MAX_BODIES);
  /** Per place: the Sleeper lying there (slot, generation; −1 none), since when (s), and the twitch whose rattle was heard. */
  private readonly who = new Int32Array(MAX_BODIES).fill(-1);
  private readonly since = new Float64Array(MAX_BODIES);
  private readonly heard = new Int32Array(MAX_BODIES).fill(-1);
  private readonly seen = new Int32Array(MAX_BODIES);
  /** 1: its Sleeper was shot where this screen showed it lying: the body stays while anyone could see it go. */
  private readonly kept = new Uint8Array(MAX_BODIES);
  /** 1: it got up in my view; nobody lies there again until the place was out of it. */
  private readonly rose = new Uint8Array(MAX_BODIES);
  private readonly up = new Uint8Array(MAX_BODIES);
  private clockS = 0;
  private rattledS = -RATTLE_GAP_S;
  private made = false;

  constructor(
    private readonly scene: Phaser.Scene,
    /** A twitching hand's rattle at (x, y). */
    private readonly rattle: (x: number, y: number) => void = () => {},
  ) {
    this.rings = fxLow() ? null : scene.add.graphics().setDepth(RING_DEPTH);
  }

  private make(world: Readonly<World>): void {
    const b = world.bodies;
    needSheet(BODY_SHEET);
    for (let i = 0; i < b.count; i++) {
      const v = b.look[i] as number;
      const img = this.scene.add.image(b.x[i] as number, b.y[i] as number, BODY_SHEET, FRAME[v]?.[BODY] as string);
      this.imgs.push(img.setRotation(b.rot[i] as number).setDisplaySize(SIDES[BODY] as number, SIDES[BODY] as number).setDepth(BODY_DEPTH).setVisible(false));
    }
    this.made = true;
  }

  /** (meX, meY): my survivor, for the rattle. The rest: what this frame shows (m; the camera's own `worldView` is last frame's). */
  update(world: Readonly<World>, dtS: number, meX: number, meY: number, viewX: number, viewY: number, viewW: number, viewH: number): void {
    const b = world.bodies;
    if (!b.placed || b.count === 0) return;
    if (!this.made) this.make(world);
    this.clockS += dtS;
    this.seen.fill(-1);
    this.up.fill(0);
    const z = world.zombies;
    for (let k = 0; k < z.aliveCount; k++) {
      const id = z.aliveIds[k] as number;
      const st = z.state[id] as number;
      const lies = isLyingState(st);
      if (!lies && st !== ZOMBIE_STATE.RISING) continue;
      const key = id | ((z.generation[id] as number) << 12);
      let i = placeNear(b, z.x[id] as number, z.y[id] as number, PLACE_NEAR_M);
      if (i < 0 && !lies) i = this.who.indexOf(key); // something stood on it: it gets up beside its place
      if (i < 0) continue;
      if (lies) this.seen[i] = key;
      else this.up[i] = 1;
    }
    this.rings?.clear();
    const inWave = world.run.phase === "wave";
    for (let i = 0; i < this.imgs.length; i++) {
      const lying = this.seen[i] as number;
      const there = lying >= 0 || ((b.mask >>> i) & 1) === 1;
      const x = b.x[i] as number;
      const y = b.y[i] as number;
      const inView = x > viewX - NEAR_VIEW_M && x < viewX + viewW + NEAR_VIEW_M && y > viewY - NEAR_VIEW_M && y < viewY + viewH + NEAR_VIEW_M;
      if (!inView || (!inWave && ((b.mask >>> i) & 1) === 1)) this.kept[i] = 0;
      let shown = there || this.kept[i] === 1;
      if (shown) this.wait[i] = 0;
      else if (this.on[i] === 1 && this.up[i] === 0 && inWave) {
        this.wait[i] = (this.wait[i] as number) + dtS;
        shown = (this.wait[i] as number) < WAIT_S;
      }
      if (this.up[i] === 1 && lying < 0 && this.kept[i] === 0) shown = false;
      // it got up before my eyes: no body is back in its place (killed by a shot that saw it lying) before I look away, wave or not
      if (!inView) this.rose[i] = 0;
      else if (!shown && this.on[i] === 1) this.rose[i] = 1;
      if (this.rose[i] === 1) shown = false;
      if (!shown && this.on[i] === 1 && inWave) this.bedOn[i] = 1;
      if (shown || !inWave) this.bedOn[i] = 0;
      this.on[i] = shown ? 1 : 0;
      if (this.who[i] !== lying) {
        this.who[i] = lying;
        this.since[i] = this.clockS;
        this.heard[i] = -1;
      }
      const img = this.imgs[i] as Phaser.GameObjects.Image;
      if (img.visible !== (shown && inView)) img.setVisible(shown && inView);
      this.print(world, i, shown ? 1e9 : dtS);
      if (shown) this.show(world, i, lying < 0 ? -1 : this.twitch(world, i, lying, meX, meY, inView));
    }
  }

  /** Seconds into the twitch of the Sleeper at place `i` (−1: it lies still), with its rings and its rattle. */
  private twitch(world: Readonly<World>, i: number, lying: number, meX: number, meY: number, inView: boolean): number {
    const P = PLAN.sleeper;
    // each its own beat; never in the middle of one when it is first seen (nothing jumps when a body becomes a Sleeper)
    const at = this.clockS - (this.since[i] as number) + ((lying * 0.618) % 1) * (P.everyS - P.twitchS);
    const n = Math.floor(at / P.everyS);
    const t = at - n * P.everyS - (P.everyS - P.twitchS);
    const b = world.bodies;
    const x = b.x[i] as number;
    const y = b.y[i] as number;
    const v = b.look[i] as number;
    if (t >= RATTLE_AT_S && this.heard[i] !== n) {
      this.heard[i] = n;
      if (this.clockS - this.rattledS >= RATTLE_GAP_S && nearEar(x, y, RATTLE_WITHIN_M, meX, meY)) {
        this.rattledS = this.clockS;
        this.rattle(x, y);
      }
    }
    // a ring outlasts the twitch: its clock runs on into the next beat
    const g = this.rings;
    if (g && inView) {
      const c = Math.cos(b.rot[i] as number);
      const s = Math.sin(b.rot[i] as number);
      const h = SLEEPER_HAND[v] as readonly [number, number];
      const rt = t >= 0 ? t : t + P.everyS;
      for (let k = 0; n + (t >= 0 ? 0 : -1) >= 0 && k < RINGS.atS.length; k++) this.ring(g, x + h[0] * c - h[1] * s, y + h[0] * s + h[1] * c, ringM(k, rt), ringFade(k, rt));
    }
    return t;
  }

  private ring(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, a: number): void {
    if (r <= 0 || a <= 0) return;
    const step = (2 * Math.PI) / RING_PARTS;
    for (let k = 0; k < RING_PARTS; k++) {
      const m = (k + 0.5) * step;
      g.lineStyle(RING_LINE_M, RING_COLOR, a * ringLight(0.5 + (Math.cos(m) + Math.sin(m)) / 4)).beginPath();
      g.arc(x, y, r, k * step, (k + 1) * step).strokePath();
    }
  }

  private show(world: Readonly<World>, i: number, t: number): void {
    const v = world.bodies.look[i] as number;
    let p = t < 0 ? BODY : twitchPic(t);
    if (p !== BODY && !charReady(FRAME[v]?.[p] as string)) p = BODY; // still baking: it lies still
    if (this.pic[i] === p) return;
    this.pic[i] = p;
    const sheet = SHEET[v]?.[p] as string;
    needSheet(sheet);
    (this.imgs[i] as Phaser.GameObjects.Image).setTexture(sheet, FRAME[v]?.[p] as string).setDisplaySize(SIDES[p] as number, SIDES[p] as number);
  }

  /** The print of the one that got up from place `i`: in, and out when the wave is over (`dtS` large: at once). */
  private print(world: Readonly<World>, i: number, dtS: number): void {
    const a0 = this.bedA[i] as number;
    const a = this.bedOn[i] === 1 ? Math.min(1, a0 + dtS / BED_IN_S) : Math.max(0, a0 - dtS / BED_OUT_S);
    if (a === a0) return;
    this.bedA[i] = a;
    const b = world.bodies;
    const v = b.look[i] as number;
    let img = this.beds[i];
    if (!img) {
      needSheet(SHEET[v]?.[BED] as string);
      img = this.scene.add.image(b.x[i] as number, b.y[i] as number, SHEET[v]?.[BED] as string, FRAME[v]?.[BED] as string);
      img.setRotation(b.rot[i] as number).setDisplaySize(SIDES[BED] as number, SIDES[BED] as number).setDepth(BED_DEPTH);
      this.beds[i] = img;
    }
    img.setAlpha(a).setVisible(a > 0);
  }

  /**
   * A drawn round flew from (x0, y0) to (x1, y1); `first`: it was just fired. Every body it came upon gives a puff off its wet
   * cloth, where it met it: an ordinary body and a Sleeper alike (this never asks which).
   */
  shot(world: Readonly<World>, x0: number, y0: number, x1: number, y1: number, first: boolean, puff: (x: number, y: number) => void): void {
    const s = world.balance.zombies.types.sleeper?.sleep;
    if (!s) return;
    const b = world.bodies;
    const reach = s.lengthM + Math.abs(x1 - x0) + Math.abs(y1 - y0);
    for (let i = 0; i < this.imgs.length; i++) {
      if (this.on[i] !== 1) continue;
      const x = b.x[i] as number;
      const y = b.y[i] as number;
      if (Math.abs(x - x0) > reach || Math.abs(y - y0) > reach) continue;
      const t = lyingHitT(x0, y0, x1, y1, x, y, b.rot[i] as number, s.lengthM / 2 - s.lieRadiusM, s.lieRadiusM);
      if (t > 0 || (t === 0 && first)) puff(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
  }

  /** The body at (x, y) stays: its Sleeper was shot there, as this screen saw it (`ZombieView.diedLying`). */
  keep(x: number, y: number): void {
    for (let i = 0; i < this.imgs.length; i++) {
      const img = this.imgs[i] as Phaser.GameObjects.Image;
      if (this.on[i] === 1 && img.x === x && img.y === y) this.kept[i] = 1;
    }
  }

  /** The picture drawn at place `i`, or null (tests, the browser checks). */
  bodyAt(i: number): Phaser.GameObjects.Image | null {
    return this.on[i] === 1 ? (this.imgs[i] ?? null) : null;
  }

  destroy(): void {
    for (const o of this.imgs) o.destroy();
    for (const o of this.beds) o?.destroy();
    this.rings?.destroy();
    this.imgs.length = 0;
    this.beds.length = 0;
  }
}
