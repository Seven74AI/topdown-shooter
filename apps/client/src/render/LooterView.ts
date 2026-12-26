import type Phaser from "phaser";
import { ZOMBIE_TYPES, isFleeingState, type SimEvent, type World } from "@topdown/shared";
import type { MateLoopHandle } from "../audio/mateLoops";
import { playSfxAt, startLooterLoop } from "../audio/placeholderSfx";
import { addGeneratedTexture } from "./city/canvasTexture";
import { clamp01, ramp } from "./animSample";
import { aboveDarkness } from "./darkness/aboveDark";
import { LOOT, LooterBag, LooterClock, LooterPayback, STOLEN_END_S, amountAlpha, burstNote, goneFade, ringShown, stolenNote, type NoteAt } from "./looterPlan";

/** Notes on the street: under the bodies that lie there. */
export const TRAIL_DEPTH = 1.27;
/** Notes in the air: over the zombies and the sparks. */
const AIR_DEPTH = 6.06;
const NOTE_TEX = "looter_note";
/** px of a note's picture per metre. */
const NOTE_PX_PER_M = 160;
const LOOTER = ZOMBIE_TYPES.indexOf("looter");
/** An event older than this (s: a tab that slept) shows and sounds nothing. */
const LATE_S = 1;
/** One frame counts at most this long (s): an app switch uses nothing up. */
const MAX_FRAME_S = 0.1;
/** Thefts whose notes fly at once, and amounts taken shown at once. */
const FLIGHTS = 4;
const TAKEN = 4;
/** One more than lie there: the oldest fades while the next one falls. */
const TRAIL = LOOT.trail.notes + 1;
const TRAIL_STEPS_M = 0.02;
/** Thefts sound at most this often (s; picked page). */
const STEAL_SOUND_S = 0.4;
/** What is left of the trail once nobody runs goes in this time (s). */
const TRAIL_OUT_S = 1;
const OFF = 1e6;

const PX = 48;
/** Story 16.6: the amounts' letters on a TV (m): 28 of 1080 in its widest view on its narrowest screen, as the events' labels. */
export const LOOT_TV_TEXT_M = 0.7;
const font = (sizeM: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({ fontFamily: '"Arial Narrow", sans-serif', fontStyle: "800", fontSize: `${PX}px`, color, stroke: "rgba(0,0,0,0.75)", strokeThickness: (0.05 / sizeM) * PX });

/** What it needs of `ZombieView`. */
export interface DrawnZombies {
  readonly drawnXs: ArrayLike<number>;
  readonly drawnYs: ArrayLike<number>;
  drawn(id: number): boolean;
  /** Drawn this frame or gone within the last few (its picture is hidden before the bag's event comes). */
  shownRecently(id: number): boolean;
  drawnAngle(id: number): number;
}

/** One amount: its text, its age (s, `OFF` = none) and its place. */
interface Amount {
  readonly text: Phaser.GameObjects.Text;
  t: number;
  x: number;
  y: number;
  sum: number;
  shown: string;
}

/**
 * Story 15.3 (designer picks LO-A, LO-B, LO-C, `docs/art/new-zombies`): what happens round the Looter: the notes that fly into its bag,
 * "−$N", the pale ring that empties while it runs, the notes it loses, "$N LOST", the bag that bursts and "+$N"; and its sounds.
 * Each frame: `handle` for every event, `tick` before the zombies are drawn (its clock, which fades it out), `draw` after.
 * Pooled: nothing is made per frame; one Looter lives at a time.
 */
export class LooterView {
  private readonly clock: LooterClock;
  private readonly payback: LooterPayback;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly trail: Phaser.GameObjects.Image[] = [];
  private readonly flying: Phaser.GameObjects.Image[] = [];
  private readonly burst: Phaser.GameObjects.Image[] = [];
  private readonly note: NoteAt = { x: 0, y: 0, rot: 0, a: 0 };
  // the living Looter this frame
  private id = -1;
  private gen = -1;
  private leftS = -1;
  private readonly bag = new LooterBag();
  private carries = 0;
  // thefts in the air
  private readonly flightT = new Float32Array(FLIGHTS).fill(OFF);
  private readonly flightX = new Float32Array(FLIGHTS);
  private readonly flightY = new Float32Array(FLIGHTS);
  private flight = 0;
  private bagX = 0;
  private bagY = 0;
  private sinceStealSound = OFF;
  // amounts
  private readonly taken: Amount[] = [];
  private readonly lost: Amount;
  private readonly back: Amount;
  // the trail: a ring of notes, `dropped` = how many ever, `sinceDrop` s since the last
  private readonly trailX = new Float32Array(TRAIL);
  private readonly trailY = new Float32Array(TRAIL);
  private dropped = 0;
  private lying = 0;
  private sinceDrop = 0;
  private trailOut = 0;
  private lastX = 0;
  private lastY = 0;
  private lastGen = -1;
  // the burst bag
  private burstT = OFF;
  private burstX = 0;
  private burstY = 0;
  private mine = false;
  private paidTakes = 0;
  private loop: MateLoopHandle | null = null;
  /** Notes drawn now (tests). */
  notes = 0;

  constructor(
    scene: Phaser.Scene,
    world: Readonly<World>,
    /** The place is on my screen: an amount there is seen. */
    private readonly onScreen: (x: number, y: number) => boolean,
    private readonly newCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
    /** The smallest letters (m): larger on a TV (`LOOT_TV_TEXT_M`). */
    leastM = 0,
  ) {
    const b = world.balance;
    const stats = b.zombies.types.looter;
    const reward = stats?.reward ?? 0;
    this.clock = new LooterClock(world.zombies.capacity, stats?.steal?.goneS ?? 0);
    this.payback = new LooterPayback([reward, Math.floor(reward * b.economy.buildingKillShare), Math.floor(reward * b.economy.assistShare)]);
    this.paintNote(scene);
    const many = (n: number, depth: number, to: Phaser.GameObjects.Image[]): void => {
      for (let i = 0; i < n; i++) to.push(scene.add.image(0, 0, NOTE_TEX).setDisplaySize(LOOT.noteL, LOOT.noteW).setDepth(depth).setVisible(false));
    };
    many(TRAIL, TRAIL_DEPTH, this.trail);
    many(FLIGHTS * LOOT.steal.notes, AIR_DEPTH, this.flying);
    many(LOOT.back.notes, AIR_DEPTH, this.burst);
    this.ring = aboveDarkness(scene.add.graphics().setVisible(false), "marker");
    const amount = (lookM: number, color: string, sizeM = Math.max(lookM, leastM)): Amount => ({
      text: aboveDarkness(scene.add.text(0, 0, "", font(sizeM, color)).setOrigin(0.5).setScale(sizeM / PX).setVisible(false), "marker"),
      t: OFF,
      x: 0,
      y: 0,
      sum: 0,
      shown: "",
    });
    for (let i = 0; i < TAKEN; i++) this.taken.push(amount(0.3, "#e9e6d8"));
    this.lost = amount(0.32, "#b9b6aa");
    this.back = amount(0.4, "#f4f1e4");
  }

  private paintNote(scene: Phaser.Scene): void {
    if (scene.textures.exists(NOTE_TEX)) return;
    const w = Math.round(LOOT.noteL * NOTE_PX_PER_M);
    const h = Math.round(LOOT.noteW * NOTE_PX_PER_M);
    const canvas = this.newCanvas();
    canvas.width = w;
    canvas.height = h;
    addGeneratedTexture(scene, NOTE_TEX, canvas, (g) => {
      g.fillStyle = "#b9b9a6";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#7d8471";
      g.beginPath();
      g.arc(w / 2, h / 2, LOOT.spotR * NOTE_PX_PER_M, 0, Math.PI * 2);
      g.fill();
    });
  }

  /**
   * Every event of the frame, in order. True: this money of mine is in the "+$N" over the bag, so the HUD's "+N" leaves it out.
   */
  handle(e: SimEvent, localId: string, zv: DrawnZombies): boolean {
    if (e.type === "money.earned") {
      if (e.playerId !== localId || this.payback.mine(e.reason, e.amount) < 0) return false;
      this.mine = true;
      for (const a of this.taken) a.t = OFF; // "+$N" takes the place of a "−$N" still up there
      this.back.sum += e.amount;
      return true;
    }
    if (e.type !== "looter.stole" && e.type !== "looter.escaped" && e.type !== "looter.returned") return false;
    if ((e.ageS ?? 0) > LATE_S) return false;
    if (e.type === "looter.stole") this.stole(e.x, e.y, e.amount);
    else if (e.type === "looter.escaped") {
      if (e.amount > 0) this.start(this.lost, e.x, e.y - LOOT.lost.upM, e.amount);
    } else {
      // killed before "−$N" came up: only what it gives back is told
      for (const a of this.taken) if (a.t < LOOT.taken.fromS) a.t = OFF;
      const rot = zv.shownRecently(e.zombieId) ? zv.drawnAngle(e.zombieId) : 0;
      this.burstT = 0;
      this.burstX = e.x + Math.cos(rot) * LOOT.back.bagM;
      this.burstY = e.y + Math.sin(rot) * LOOT.back.bagM;
      this.mine = false;
      this.start(this.back, e.x + Math.cos(rot) * LOOT.back.amountM, e.y - LOOT.back.amountUpM, 0);
      if (this.onScreen(this.back.x, this.back.y)) this.payback.open(e.zombieId, 0);
      playSfxAt("zombie_looter_paid", e.x, e.y, 0, 0, 0, this.paidTakes++ % 2);
    }
    return false;
  }

  private start(a: Amount, x: number, y: number, sum: number): void {
    a.t = 0;
    a.x = x;
    a.y = y;
    a.sum = sum;
  }

  private stole(x: number, y: number, amount: number): void {
    // (its thief is out of my view: nowhere to fly to)
    if (this.id >= 0) {
      const k = this.flight;
      this.flight = (k + 1) % FLIGHTS;
      this.flightT[k] = 0;
      this.flightX[k] = x;
      this.flightY[k] = y;
    }
    if (this.sinceStealSound >= STEAL_SOUND_S) {
      this.sinceStealSound = 0;
      playSfxAt("zombie_looter_steal", x, y);
    }
    // thefts on each other's heels are one amount
    let free: Amount | null = null;
    for (const a of this.taken) {
      if (a.t < LOOT.taken.fromS) {
        a.sum += amount;
        return;
      }
      if (free === null || a.t > free.t) free = a;
    }
    if (free) this.start(free, x, y - LOOT.taken.upM, amount);
  }

  /** Before the zombies are drawn. */
  tick(world: Readonly<World>, rawS: number): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.payback.close();
    this.sinceStealSound += dt;
    const z = world.zombies;
    this.id = -1;
    this.leftS = -1;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (z.type[id] !== LOOTER) continue;
      const gen = z.generation[id] as number;
      this.id = id;
      this.gen = gen;
      this.carries = this.bag.of(id, gen, world.looter.bag);
      if (isFleeingState(z.state[id] as number)) this.leftS = this.clock.runs(id, gen, world.looter.left, dt);
      else this.clock.sneaks(id, gen);
      break;
    }
    this.clock.heard(world.looter.left);
    for (let i = 0; i < FLIGHTS; i++) this.flightT[i] = (this.flightT[i] as number) + dt;
    for (const a of this.taken) a.t += dt;
    this.lost.t += dt;
    this.back.t += dt;
    this.burstT += dt;
    this.sinceDrop += dt;
    if (this.leftS < 0) this.trailOut += dt;
  }

  /** `ZombieView.fadeOf`. */
  readonly fade = (id: number): number => (id === this.id && this.leftS >= 0 ? goneFade(this.leftS) : 1);

  /** After the zombies are drawn; `meX`, `meY`: my survivor; `live`: the run goes on here (no pause, no hidden tab, my link up): it is heard. */
  draw(world: Readonly<World>, zv: DrawnZombies, meX: number, meY: number, visibility: (x: number, y: number) => number, live: boolean): void {
    this.notes = 0;
    const id = this.id;
    // (a zombie off my screen has no drawn place)
    const seen = id >= 0 && zv.drawn(id);
    const x = id < 0 ? 0 : seen ? (zv.drawnXs[id] as number) : (world.zombies.x[id] as number);
    const y = id < 0 ? 0 : seen ? (zv.drawnYs[id] as number) : (world.zombies.y[id] as number);
    const vis = id >= 0 ? visibility(x, y) : 0;
    if (id >= 0) {
      const rot = zv.drawnAngle(id);
      this.bagX = x + Math.cos(rot) * LOOT.steal.bagM;
      this.bagY = y + Math.sin(rot) * LOOT.steal.bagM;
    }
    this.drawRing(x, y, vis);
    this.drawTrail(x, y, zv, visibility);
    this.drawFlights(visibility);
    this.drawBurst(meX, meY, visibility);
    const T = LOOT.taken;
    for (const a of this.taken) {
      if (id >= 0 && a.t < T.endS) {
        a.x = x;
        a.y = y - T.upM;
      }
      this.drawAmount(a, "−$", "", T.riseM * ramp(a.t, T.riseFromS, T.riseToS), a.t < T.endS ? amountAlpha(a.t, T.fromS, T.inS, T.outS, T.endS) * visibility(a.x, a.y + T.upM) : 0);
    }
    const L = LOOT.lost;
    this.drawAmount(this.lost, "$", " LOST", 0, this.lost.t < L.endS ? amountAlpha(this.lost.t, 0, L.inS, L.outS, L.endS) * visibility(this.lost.x, this.lost.y + L.upM) : 0);
    const B = LOOT.back;
    this.drawAmount(this.back, "+$", "", 0.2 * ramp(this.back.t, 0.5, 1.7), this.back.sum > 0 && this.back.t < B.amountEndS ? amountAlpha(this.back.t, B.amountInS, 0.15, B.amountOutS, B.amountEndS) : 0);
    // its cackle, from where it runs
    if (live && this.leftS > 0) {
      if (this.loop) this.loop.move(x, y);
      else this.loop = startLooterLoop(x, y);
    } else this.quiet();
  }

  private drawAmount(a: Amount, before: string, after: string, up: number, alpha: number): void {
    if (alpha <= 0) {
      if (a.text.visible) a.text.setVisible(false);
      return;
    }
    const s = `${before}${a.sum}${after}`;
    if (a.shown !== s) {
      a.shown = s;
      a.text.setText(s);
    }
    a.text.setPosition(a.x, a.y - up).setAlpha(alpha).setVisible(true);
  }

  private drawRing(x: number, y: number, vis: number): void {
    const g = this.ring;
    if (this.leftS <= 0 || vis <= 0) {
      if (g.visible) g.setVisible(false);
      return;
    }
    const R = LOOT.ring;
    const goneS = this.clock.goneS;
    g.clear().setVisible(true).setPosition(x, y).setAlpha(vis);
    g.lineStyle(R.lineM, 0x000000, R.underAlpha).strokeCircle(0, 0, R.radiusM);
    g.lineStyle(R.lineM, 0xd9d6c6, ringShown(this.leftS));
    g.beginPath();
    g.arc(0, 0, R.radiusM, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(this.leftS / goneS), false);
    g.strokePath();
  }

  private drawTrail(x: number, y: number, zv: DrawnZombies, visibility: (x: number, y: number) => number): void {
    const T = LOOT.trail;
    if (this.leftS >= 0) {
      if (this.lastGen !== this.gen || this.trailOut > 0) {
        this.lastGen = this.gen;
        this.trailOut = 0;
        this.lying = 0;
        this.sinceDrop = 0;
      } else if (this.carries > 0 && this.sinceDrop >= T.everyS && Math.hypot(x - this.lastX, y - this.lastY) > TRAIL_STEPS_M && Math.hypot(x - this.lastX, y - this.lastY) < 1) {
        const k = this.dropped % TRAIL;
        const rot = zv.drawnAngle(this.id);
        const side = this.dropped % 2 ? T.rightM : T.leftM;
        this.trailX[k] = x - Math.cos(rot) * T.backM - Math.sin(rot) * side;
        this.trailY[k] = y - Math.sin(rot) * T.backM + Math.cos(rot) * side;
        this.dropped++;
        this.lying = Math.min(TRAIL, this.lying + 1);
        this.sinceDrop = 0;
      }
      this.lastX = x;
      this.lastY = y;
    }
    const out = 1 - clamp01(this.trailOut / TRAIL_OUT_S);
    for (let i = 0; i < TRAIL; i++) {
      const img = this.trail[i] as Phaser.GameObjects.Image;
      const age = (((this.dropped - 1 - i) % TRAIL) + TRAIL) % TRAIL; // 0: the last one that fell
      let a = age < this.lying ? T.alpha * out : 0;
      if (age === TRAIL - 1) a *= 1 - clamp01(this.sinceDrop / T.everyS);
      if (a > 0) a *= visibility(this.trailX[i] as number, this.trailY[i] as number);
      this.put(img, this.trailX[i] as number, this.trailY[i] as number, (this.dropped - 1 - age) * 1.7, a);
    }
  }

  private drawFlights(visibility: (x: number, y: number) => number): void {
    const n = LOOT.steal.notes;
    const o = this.note;
    for (let f = 0; f < FLIGHTS; f++) {
      const t = this.flightT[f] as number;
      for (let i = 0; i < n; i++) {
        const img = this.flying[f * n + i] as Phaser.GameObjects.Image;
        if (t >= STOLEN_END_S) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        stolenNote(i, t, this.flightX[f] as number, this.flightY[f] as number, this.bagX, this.bagY, o);
        this.put(img, o.x, o.y, o.rot, o.a > 0 ? o.a * visibility(o.x, o.y) : 0);
      }
    }
  }

  private drawBurst(meX: number, meY: number, visibility: (x: number, y: number) => number): void {
    const o = this.note;
    for (let i = 0; i < LOOT.back.notes; i++) {
      const img = this.burst[i] as Phaser.GameObjects.Image;
      if (this.burstT >= LOOT.back.endS) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      burstNote(i, this.burstT, this.burstX, this.burstY, this.mine, meX, meY, o);
      this.put(img, o.x, o.y, o.rot, o.a > 0 ? o.a * visibility(o.x, o.y) : 0);
    }
  }

  private put(img: Phaser.GameObjects.Image, x: number, y: number, rot: number, a: number): void {
    if (a <= 0) {
      if (img.visible) img.setVisible(false);
      return;
    }
    this.notes++;
    img.setPosition(x, y).setRotation(rot).setAlpha(a).setVisible(true);
  }

  private quiet(): void {
    this.loop?.stop();
    this.loop = null;
  }
  /** The scene ends: its objects go with it, the loop doesn't. */
  destroy(): void {
    this.quiet();
  }
}
