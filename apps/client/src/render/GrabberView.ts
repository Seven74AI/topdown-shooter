import * as Phaser from "phaser";
import { GRAB, TICK_RATE_HZ, ZOMBIE_STATE, ZOMBIE_TYPES, grabStatsOf, grabTarget, isGrabState, isGrabbed, isZombieAlive, type PlayerState, type World } from "@topdown/shared";
import type { MateLoopHandle } from "../audio/mateLoops";
import { playSfxAt, startGrabberLoop } from "../audio/placeholderSfx";
import { clamp01 } from "./animSample";
import { charReady, needSheet } from "./city/charactersAtlas";
import { GRABBER_PICS, NEW_ZOMBIE_LOOKS } from "./city/newZombieFrames";
import { animFrame, animSheetFor } from "./city/zombieAnimFrames";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { groanHeard } from "./groanCue";
import { PLAN, newPoseSample, overAt } from "./newZombiePlan";
import type { GrabPlacer } from "./ZombieView";

/** The picked page's numbers (`docs/art/new-zombies/src/z/grabber.ts › warn, clock`; metres, seconds). */
export const GRAB_LOOK = Object.freeze({
  /** The red ring round whom the open arms would catch. */
  warn: Object.freeze({ r: 0.62, color: 0xe0392f, alpha: 0.35, addAlpha: 0.5, w: 0.03, addW: 0.03 }),
  /** The white ring round who is held: how long it still lasts; red as each second of it hurts (the health goes in smaller bits: `hurtEveryS`). */
  clock: Object.freeze({ r: 1.02, w: 0.035, addW: 0.04, alpha: 0.8, darkAlpha: 0.4, everyS: 1, pulseS: 0.35, white: Object.freeze([240, 240, 235]), red: Object.freeze([224, 50, 40]) }),
  /** It steps up to the player while its arms close (the rule's `closeS`), and is back at its own place this long after it let go. */
  backS: 0.1,
});
/** Farther than this from where the page puts it (m): something holds it back (a bear trap, a wall), and it is drawn where it stands. */
const STUCK_M = 0.35;
/** Its step behind the player is drawn a tick or two after its state says HOLD (a phone glides it there): until then it isn't stuck. */
const SETTLE_S = 0.15;
/** The arm over the shoulder, the hands and the head: over the survivor and what they carry. */
export const HOLD_OVER_DEPTH = 10.6;
/** In a blackout a survivor stands above the darkness: so does what lies over them. */
export const DARK_HOLD_OVER_DEPTH = ABOVE_DARK.teammate + 0.005;
const RING_DEPTH = 10.7;
/** The warning's ring lies on the street, under every body (the Screamer's: `SCREAM_RING_DEPTH`). */
const WARN_DEPTH = 4.3;
/** Two live at once (balance `maxAlive`). */
const SLOTS = 4;
const GRABBER = ZOMBIE_TYPES.indexOf("grabber");
const TOP = -Math.PI / 2;
const TAU = Math.PI * 2;
const MAX_FRAME_S = 0.1;
/** A hold this old when it is first seen started unheard (s). */
const LATE_S = 0.5;

const LOOKS = Array.from({ length: NEW_ZOMBIE_LOOKS.grabber }, (_, v) => v);
const FRAMES = LOOKS.map((v) => GRABBER_PICS.map((p) => animFrame("grabber", v, p.key)));
const OVER_SHEET = LOOKS.map((v) => animSheetFor("grabber", v, "over0"));

/** The screen that draws the horde at tick `view` (NaN: not yet) is inside `p`'s hold: neither before its snatch (the first state after a join is a little ahead) nor after its end. */
export const holdShown = (p: Readonly<PlayerState>, view: number): boolean => view >= p.grabTick && view < p.grabEndTick;

/** One colour part of the clock: white, red as it hurts (`b`, 0 to 1). */
const mix = (i: number, b: number): number => {
  const { white, red } = GRAB_LOOK.clock;
  return Math.round((white[i] as number) + ((red[i] as number) - (white[i] as number)) * b);
};

interface Slot {
  id: number;
  gen: number;
  /** It closes on somebody or holds them on this screen now, and how far through its squeeze (0 to 1; −1: the arms still close). */
  held: boolean;
  loop: number;
  /** Where the player is drawn, the way it holds them, and how far it has stepped there (0 to 1). */
  x: number;
  y: number;
  angle: number;
  glide: number;
  /** How long its state has been HOLD here (s). */
  since: number;
  dx: number;
  dy: number;
  sound: MateLoopHandle | null;
}

/** What this view reads of the drawn zombies (`ZombieView`). */
export interface DrawnGrabbers {
  readonly drawnXs: ArrayLike<number>;
  readonly drawnYs: ArrayLike<number>;
  drawnAngle(id: number): number;
  drawnImage(id: number): Phaser.GameObjects.Image | undefined;
  drawnLook(id: number): number;
  /** Seconds into the warning as drawn; −1: none. */
  warnTime(id: number): number;
  /** Its picture is the hold's. */
  holds(id: number): boolean;
}

/**
 * Story 15.7 (designer picks GR-B, GR-C, `docs/art/new-zombies`): a Grabber and the player in its arms, as one picture. Whether
 * somebody is held is what this screen shows of the player (`player/grab.ts`), and not the zombie's state, which comes later on a
 * slow line: my own hold as I play it, a friend's at the tick the horde is drawn at. The body and one arm lie under the player
 * (`ZombieView`, placed by `place`), the other arm, the hand and the head over them (here), both at the player's drawn place.
 * The red ring marks whom the open arms would catch now, by the rule's own test. Each frame: `tick` before the zombies are drawn,
 * `draw` after the players. Pooled: nothing is made per frame.
 */
export class GrabberView implements GrabPlacer {
  readonly at = { x: 0, y: 0, angle: 0, turn: 0 };
  private readonly slots: Slot[] = Array.from({ length: SLOTS }, () => ({ id: -1, gen: -1, held: false, loop: 0, x: 0, y: 0, angle: 0, glide: 0, since: 0, dx: 0, dy: 0, sound: null }));
  private readonly over: Phaser.GameObjects.Image[] = [];
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly clocks: Phaser.GameObjects.Graphics;
  private readonly s = newPoseSample();
  private live = false;
  private dark = false;
  private overDepth = HOLD_OVER_DEPTH;
  private world: Readonly<World> | null = null;
  private alpha = 0;
  private view = 0;
  private vis: (x: number, y: number) => number = () => 1;
  /** The hold each player was last seen in (its `grabTick`; 0: none), so that its sound is heard once. */
  private readonly heard = new Map<string, number>();
  /** Drawn now (tests). */
  drawn = { warns: 0, clocks: 0, over: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    this.ground = scene.add.graphics().setDepth(WARN_DEPTH).setVisible(false);
    this.clocks = scene.add.graphics().setDepth(RING_DEPTH).setVisible(false);
  }

  /** Before the zombies are drawn. `alpha`: how far this frame is between two ticks; `view`: the tick the horde is drawn at. */
  tick(world: Readonly<World>, alpha: number, view: number, rawS: number): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.world = world;
    this.alpha = alpha;
    this.view = view;
    for (const s of this.slots) s.held = false;
    world.players.forEach(this.hold);
    for (const s of this.slots) {
      if (s.id < 0) continue;
      s.glide = clamp01(s.glide + (s.held ? dt / (grabStatsOf(world.balance)?.closeS ?? 1) : -dt / GRAB_LOOK.backS));
      s.since = world.zombies.state[s.id] === ZOMBIE_STATE.HOLD ? s.since + dt : 0;
      if (!s.held || s.loop < 0) this.quiet(s);
      if (!s.held && s.glide <= 0) s.id = -1;
    }
  }

  private readonly hold = (p: PlayerState): void => {
    const world = this.world as World;
    const g = grabStatsOf(world.balance);
    if (!g || p.grabPhase < GRAB.CAUGHT || !holdShown(p, this.view)) return;
    const z = world.zombies;
    const id = p.grabBy;
    if (!isZombieAlive(z, id) || z.type[id] !== GRABBER || !isGrabState(z.state[id] as number)) return;
    const s = this.slotOf(id, z.generation[id] as number);
    if (!s) return;
    s.held = true;
    const t = Math.max(0, (this.view - p.grabTick) / TICK_RATE_HZ - g.closeS);
    s.loop = isGrabbed(p) ? (t * PLAN.grabber.squeezeHz) % 1 : -1;
    s.x = p.prevX + (p.x - p.prevX) * this.alpha;
    s.y = p.prevY + (p.y - p.prevY) * this.alpha;
    s.angle = isGrabbed(p) ? Math.atan2(p.grabDy, p.grabDx) : Math.atan2(s.y - (z.y[id] as number), s.x - (z.x[id] as number));
    s.dx = s.x - Math.cos(s.angle) * g.holdM;
    s.dy = s.y - Math.sin(s.angle) * g.holdM;
  };

  private slotOf(id: number, gen: number): Slot | null {
    let free: Slot | null = null;
    for (const s of this.slots) {
      if (s.id === id && s.gen === gen) return s;
      if (!s.held && (free === null || (free.id >= 0 && s.id < 0))) free = s;
    }
    if (!free) return null;
    this.quiet(free);
    free.id = id;
    free.gen = gen;
    free.glide = 0;
    free.since = 0;
    return free;
  }
  private quiet(s: Slot): void {
    s.sound?.stop();
    s.sound = null;
  }

  place(id: number, gen: number, x: number, y: number): boolean {
    for (const s of this.slots) {
      if (s.id !== id || s.gen !== gen) continue;
      const z = (this.world as World).zombies;
      // the World has it holding, and not behind the player: it couldn't step there
      const stuck = Math.hypot((z.x[id] as number) - s.dx, (z.y[id] as number) - s.dy) > STUCK_M && ((z.holdTicks[id] as number) > 0 || s.since > SETTLE_S);
      const k = stuck ? 0 : s.glide;
      this.at.x = x + (s.dx - x) * k;
      this.at.y = y + (s.dy - y) * k;
      this.at.angle = s.angle;
      this.at.turn = s.held ? s.glide : 0;
      return true;
    }
    return false;
  }

  loopOf(id: number): number {
    for (const s of this.slots) if (s.id === id && s.held) return s.loop;
    return -1;
  }

  /** After the zombies and the players are drawn. `live`: the run goes on here (no pause, no hidden tab, my link up): it is heard. `dark`: a blackout: the rings read above it. */
  draw(world: Readonly<World>, zv: DrawnGrabbers, visibility: (x: number, y: number) => number, live: boolean, dark: boolean): void {
    const d = this.drawn;
    d.warns = d.clocks = d.over = 0;
    this.world = world;
    this.vis = visibility;
    this.overDepth = dark ? DARK_HOLD_OVER_DEPTH : HOLD_OVER_DEPTH;
    this.ground.clear();
    this.clocks.clear();
    // only on a change: every depth that is set sorts the whole display list again (0.4 ms a frame at 150 zombies)
    if (dark !== this.dark) {
      this.dark = dark;
      this.ground.setDepth(dark ? ABOVE_DARK.hazard : WARN_DEPTH);
      this.clocks.setDepth(dark ? ABOVE_DARK.telegraph : RING_DEPTH);
    }
    this.drawWarnings(world, zv);
    for (const s of this.slots) {
      if (s.id < 0 || !s.held || s.loop < 0) continue;
      this.drawOver(s, zv);
      const vis = visibility(s.x, s.y);
      if (live && groanHeard(vis, s.x, s.y)) {
        if (s.sound) s.sound.move(s.x, s.y);
        else s.sound = startGrabberLoop(s.x, s.y);
      } else this.quiet(s);
    }
    for (let i = d.over; i < this.over.length; i++) (this.over[i] as Phaser.GameObjects.Image).setVisible(false);
    world.players.forEach(this.clock);
    this.live = live;
    world.players.forEach(this.hear);
    this.ground.setVisible(d.warns > 0);
    this.clocks.setVisible(d.clocks > 0);
  }

  private drawWarnings(world: Readonly<World>, zv: DrawnGrabbers): void {
    const g = grabStatsOf(world.balance);
    if (!g || world.run.phase !== "wave") return;
    const z = world.zombies;
    const W = GRAB_LOOK.warn;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (z.type[id] !== GRABBER) continue;
      const t = zv.warnTime(id);
      if (t < 0) continue;
      const a = zv.drawnAngle(id);
      const p = grabTarget(world, zv.drawnXs[id] as number, zv.drawnYs[id] as number, Math.cos(a), Math.sin(a), this.view);
      if (!p) continue;
      const x = p.prevX + (p.x - p.prevX) * this.alpha;
      const y = p.prevY + (p.y - p.prevY) * this.alpha;
      const vis = this.vis(x, y);
      if (vis <= 0) continue;
      const q = clamp01(t / g.openS);
      this.drawn.warns++;
      this.ground.lineStyle(W.w + W.addW * q, W.color, (W.alpha + W.addAlpha * q) * vis).strokeCircle(x, y, W.r);
    }
  }

  private drawOver(s: Slot, zv: DrawnGrabbers): void {
    const img = zv.drawnImage(s.id);
    if (!img || !zv.holds(s.id)) return;
    const v = zv.drawnLook(s.id) % LOOKS.length;
    needSheet(OVER_SHEET[v] as string);
    overAt(s.loop, this.s);
    this.lay(img, v, this.s.a, 1);
    if (this.s.b >= 0 && this.s.w > 0) this.lay(img, v, this.s.b, this.s.w);
  }
  /** Picture `k` exactly on the body `img`, with its fade and its hit flash. */
  private lay(img: Phaser.GameObjects.Image, v: number, k: number, a: number): void {
    const frame = FRAMES[v]?.[k] as string;
    if (!charReady(frame)) return;
    let o = this.over[this.drawn.over];
    if (!o) this.over.push((o = this.scene.add.image(0, 0, OVER_SHEET[v] as string, frame)));
    o.setTexture(OVER_SHEET[v] as string, frame).setPosition(img.x, img.y).setRotation(img.rotation).setDisplaySize(img.displayWidth, img.displayHeight);
    o.setTint(img.tintTopLeft, img.tintTopRight, img.tintBottomLeft, img.tintBottomRight).setTintMode(img.tintMode);
    o.setAlpha(img.alpha * a).setVisible(true);
    const depth = this.overDepth + this.drawn.over * 0.0005;
    if (o.depth !== depth) o.setDepth(depth); // (as above)
    this.drawn.over++;
  }

  /** Round everybody who is held: what is left of it, red as each second hurts. */
  private readonly clock = (p: PlayerState): void => {
    const world = this.world as World;
    const g = grabStatsOf(world.balance);
    if (!g || !isGrabbed(p) || !holdShown(p, this.view)) return;
    const x = p.prevX + (p.x - p.prevX) * this.alpha;
    const y = p.prevY + (p.y - p.prevY) * this.alpha;
    const vis = this.vis(x, y);
    if (vis <= 0) return;
    const C = GRAB_LOOK.clock;
    const from = p.grabTick + g.closeS * TICK_RATE_HZ;
    const t = Math.max(0, this.view - from) / TICK_RATE_HZ;
    const left = clamp01((p.grabEndTick - this.view) / Math.max(1, p.grabEndTick - from));
    const b = clamp01(1 - (t % C.everyS) / C.pulseS);
    this.drawn.clocks++;
    this.clocks.lineStyle(C.w, 0x000000, C.darkAlpha * vis).strokeCircle(x, y, C.r);
    this.clocks.lineStyle(C.w + C.addW * b, (mix(0, b) << 16) | (mix(1, b) << 8) | mix(2, b), C.alpha * vis).beginPath().arc(x, y, C.r, TOP, TOP + TAU * left, false).strokePath();
  };

  /** Caught: heard once, by whoever saw them free before. */
  private readonly hear = (p: PlayerState): void => {
    const was = this.heard.get(p.id);
    const now = p.grabPhase >= GRAB.CAUGHT ? p.grabTick : 0;
    if (was === now) return;
    this.heard.set(p.id, now);
    if (was === undefined || now === 0 || !this.live || (this.view - now) / TICK_RATE_HZ > LATE_S + (grabStatsOf((this.world as World).balance)?.lateS ?? 0)) return;
    const x = p.prevX + (p.x - p.prevX) * this.alpha;
    const y = p.prevY + (p.y - p.prevY) * this.alpha;
    if (groanHeard(this.vis(x, y), x, y)) playSfxAt("zombie_grabber_snatch", x, y);
  };

  /** The scene ends: its objects go with it, the sound doesn't. */
  destroy(): void {
    for (const s of this.slots) this.quiet(s);
  }
}
