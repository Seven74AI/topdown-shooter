import * as Phaser from "phaser";
import { PAIR_KIND, ZOMBIE_TYPES, isBerserkState, isZombieAlive, lineTight, nearestOnLine, pairKind, partnerOf, tieStatsOf, type SimEvent, type World } from "@topdown/shared";
import { playSfxAt } from "../audio/placeholderSfx";
import { clamp01, ramp } from "./animSample";
import { ROPES, anchorAt, bodyOnLine, endOfBody, lineOfBody, lineSide } from "./chainedAnchors";
import { BEND, DraggedLine, LINE_LINKS, bendAt, bendLine, hangLine, newLinePoints, type LinePoints } from "./chainedLine";
import { CORD, OWNER_LOOK } from "./city/chainedArt";
import { drawCord, hx, type CordStyle } from "./city/chainedKit";
import { LEASH } from "./city/chainedOwnerArt";
import { addGeneratedTexture } from "./city/canvasTexture";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import { groanHeard } from "./groanCue";
import { PLAN } from "./newZombiePlan";
import { ZC } from "./zombieAnimPlan";

/** The picked page's numbers (`docs/art/new-zombies/src/z/rope-kit.ts, rope-acts.ts`; metres, seconds). */
export const CHAIN_LOOK = Object.freeze({
  /** A point's shadow moves this far from it per metre of its height. */
  shadowX: 0.06,
  shadowY: 0.075,
  /** It lies this far off even on the street. */
  shadowOff: Object.freeze([0.012, 0.016]),
  /** The line tears off the dead one this long after its death, and this much of it is left. */
  tearS: 0.42,
  keep: 0.93,
  /** Something stands between the two: the line lies on the street, this much longer (m). */
  snagM: 0.5,
  /** It falls slack over this long (s); it goes tight at once. */
  slackS: 0.15,
  /** The spare part follows the way they walk this fast (per s). */
  bellyPerS: 4,
  dust: Object.freeze({ puffs: 6, s: 0.7, r0: 0.16, r1: 0.22, alpha: 0.3, tint: 0x969288, from: 0.45, to: 0.5, toS: 0.38, toM: 1 }),
  /** Tight, each line is drawn this wide (m) and this much lighter: two pixels on the smallest phone. A blackout hides it as it hides the two (designer 2026-12-25, choice 30). */
  tautM: Object.freeze([0.07, 0.07, 0.075, 0.07, 0.07, 0.075]),
  tautLight: Object.freeze([0.12, 0.12, 0, 0.12, 0.12, 0]),
  /** Tight again so soon (s): not heard again. */
  hearS: 1.5,
  /** The two change the hand that holds the line once the partner is this far (a sine) on the other side of the way they face, and this far off (m). */
  turnSin: 0.35,
  turnFromM: 0.9,
  /** The dog growls now and then as the pair walks (CH5-A): the first time after `first`, then each `every` (s), in turn. */
  growlS: Object.freeze({ first: 1, every: Object.freeze([4, 5.5, 4.7]) }),
});
/** Loose: on the street, under every foot. Tight: over the crowd, under the two that hold it. */
export const LINE_LOOSE_DEPTH = 4.9;
export const LINE_TIGHT_DEPTH = 5.672;
const SHADOW_DZ = -0.001;
const DUST_DEPTH = 4.95;
/** An event older than this (s: a tab that slept) shows and sounds nothing. */
const LATE_S = 0.5;
const MAX_FRAME_S = 0.1;
/** Gone from the World this long (s) without a word of its death: it walked out of my view, or the wave is over. */
const GONE_S = 0.15;
/** One pair lives at a time; the rest is room for the lines of those that just fell. */
const SLOTS = 3;
const CHAINED = ZOMBIE_TYPES.indexOf("chained");
const DOG = ZOMBIE_TYPES.indexOf("chained_dog");
const isTied = (type: number): boolean => type === CHAINED || type === DOG;

/** The strip a line is drawn with: `STRIP_M` of cord. */
const STRIP_M = 3.4;
const STRIP_H_M = 0.24;
const PX_PER_M = 110;
const END_M = 0.12;
const HOOK_M = 0.16;
/** The strip's rows: the cord, its shadow, its torn end; tight, the cord and its shadow. */
const ROWS = 6;
const texKey = (look: number): string => `chained_line_${look}`;
/** The ropes of RP-A, RP-B, RP-C, the leashes of DG-A, DG-B, DG-C. */
const STYLES: readonly CordStyle[] = [...CORD, ...LEASH];
/** The strip's rows of its ends: torn; the hook that came off the dog's collar. */
const HOOK_ROW = 5;

function bakeStrips(scene: Phaser.Scene): void {
  const w = Math.ceil(STRIP_M * PX_PER_M);
  const h = Math.ceil(STRIP_H_M * PX_PER_M);
  for (let look = 0; look < STYLES.length; look++) {
    if (scene.textures.exists(texKey(look))) continue;
    const st = STYLES[look] as CordStyle;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h * ROWS;
    addGeneratedTexture(
      scene,
      texKey(look),
      canvas,
      (g) => {
        g.save();
        g.scale(PX_PER_M, PX_PER_M);
        const y = STRIP_H_M / 2;
        const taut = { ...st, w: CHAIN_LOOK.tautM[look] as number, col: hx(st.col, CHAIN_LOOK.tautLight[look] as number) };
        for (const [cord, row] of [[st, 0], [taut, 3]] as const) {
          const y0 = y + row * STRIP_H_M;
          drawCord(g, [[0, y0, 0], [STRIP_M, y0, 0]], cord, false);
          g.lineCap = "butt";
          for (const [k, a] of [[2, 0.2], [1.15, 0.38]] as const) {
            g.strokeStyle = `rgba(0,0,0,${a})`;
            g.lineWidth = cord.w * k;
            g.beginPath();
            g.moveTo(0, y0 + STRIP_H_M);
            g.lineTo(STRIP_M, y0 + STRIP_H_M);
            g.stroke();
          }
        }
        // the torn end, frayed
        g.translate(0.02, y + 2 * STRIP_H_M);
        g.strokeStyle = st.col;
        g.lineCap = "round";
        g.lineWidth = st.w * 0.3;
        for (const k of [-0.7, -0.25, 0.25, 0.7]) {
          g.beginPath();
          g.moveTo(-0.01, k * st.w * 0.3);
          g.quadraticCurveTo(0.05, k * 0.03, 0.09, k * 0.075);
          g.stroke();
        }
        if (look >= ROPES) {
          // the snap hook, as the page has it
          g.translate(0, (HOOK_ROW - 2) * STRIP_H_M);
          for (const [col, wide] of [["#101113", 0.034], ["#a4a8ab", 0.018]] as const) {
            g.strokeStyle = col;
            g.lineWidth = wide;
            g.beginPath();
            g.moveTo(0, 0);
            g.lineTo(0.05, 0);
            g.stroke();
            g.beginPath();
            g.arc(0.085, 0, 0.032, 2.6, 2.6 + 4.6);
            g.stroke();
          }
        }
        g.restore();
      },
      (tex) => {
        tex.add("cord", 0, 0, 0, w, h);
        tex.add("shadow", 0, 0, h, w, h);
        tex.add("end", 0, 0, 2 * h, Math.ceil(END_M * PX_PER_M), h);
        tex.add("taut", 0, 0, 3 * h, w, h);
        tex.add("tautShadow", 0, 0, 4 * h, w, h);
        tex.add("hook", 0, 0, HOOK_ROW * h, Math.ceil(HOOK_M * PX_PER_M), h);
      },
    );
  }
}

interface End {
  id: number;
  gen: number;
  /** Where it was last drawn, and which way it faced. */
  x: number;
  y: number;
  rot: number;
  /** It is drawn the other way round. */
  mirror: boolean;
  phase: number;
  /** Seconds since it died (−1: it lives, or nobody said so). */
  dead: number;
}
interface Line {
  on: boolean;
  /** Which of the three ropes (0 to 2) or leashes (3 to 5). */
  look: number;
  a: End;
  b: End;
  /** Seconds since one of them died (−1: both live), and which one is left (0, 1; −1: none). */
  broken: number;
  left: number;
  torn: boolean;
  /** Seconds the pair has been gone without a death. */
  gone: number;
  tight: boolean;
  /** Spare line because something is between them, 0 to 1. */
  snag: number;
  belly: number;
  quietS: number;
  /** The sweep that bends it: seconds since, where, which way it moved. */
  bend: number;
  bendX: number;
  bendY: number;
  bendDx: number;
  bendDy: number;
  alpha: number;
  readonly pts: LinePoints;
  readonly drag: DraggedLine;
  cord: Phaser.GameObjects.Rope | null;
  shadow: Phaser.GameObjects.Rope | null;
  end: Phaser.GameObjects.Image | null;
  depth: number;
}
interface Puff {
  t: number;
  x: number;
  y: number;
  r: number;
}

/** What this view reads of the drawn zombies (`ZombieView`). */
export interface DrawnChained {
  readonly drawnXs: ArrayLike<number>;
  readonly drawnYs: ArrayLike<number>;
  drawnAngle(id: number): number;
  drawnImage(id: number): Phaser.GameObjects.Image | undefined;
  drawnMirror(id: number): boolean;
  /** How far through its step it is (0 to 1): in the walk, and in the berserk run. */
  walkPhaseOf(id: number): number;
  /** −1: it doesn't run (yet). */
  runPhaseOf(id: number): number;
}
/** Which look the bodies of the tied pair have (`ZombieView`): the same pair for both, on every screen. −1: not known (any more). */
export interface PairLooks {
  lookOf(world: Readonly<World>, id: number, gen: number): number;
  /** Whether zombie `id`, drawn with body `v` at (x, y) facing `rot`, is drawn the other way round. `was`: it is now; `fresh`: nobody saw it a moment ago. */
  mirrorOf(world: Readonly<World>, id: number, v: number, x: number, y: number, rot: number, was: boolean, fresh: boolean): boolean;
}

const newEnd = (): End => ({ id: -1, gen: 0, x: 0, y: 0, rot: 0, mirror: false, phase: 0, dead: -1 });
const alive = (world: Readonly<World>, e: End): boolean => isZombieAlive(world.zombies, e.id) && world.zombies.generation[e.id] === e.gen && isTied(world.zombies.type[e.id] as number);

/**
 * Story 15.8 (designer picks RP-A, RP-B, RP-C, `docs/art/new-zombies`): the line between the two Chained, drawn live. Whether it is
 * tight is asked of the rule that sweeps (`lineTight`), at the places the two are drawn at. Loose it lies on the street and drags
 * behind them; tight it is straight and in the air, and its shadow leaves it; who it catches bends it. One of them dies: it tears
 * off and drags behind the other. A body this screen doesn't know: no line. Each frame `handle` for every event, then `draw` after
 * the zombies. Pooled; two strips of one small baked picture per line, nothing is made per frame.
 */
export class ChainedView implements PairLooks {
  private readonly lines: Line[] = Array.from({ length: SLOTS }, () => ({ on: false, look: 0, a: newEnd(), b: newEnd(), broken: -1, left: -1, torn: false, gone: 0, tight: false, snag: 0, belly: 0, quietS: CHAIN_LOOK.hearS, bend: -1, bendX: 0, bendY: 0, bendDx: 0, bendDy: 0, alpha: 1, pts: newLinePoints(), drag: new DraggedLine(), cord: null, shadow: null, end: null, depth: LINE_LOOSE_DEPTH }));
  private readonly puffs: Puff[] = Array.from({ length: CHAIN_LOOK.dust.puffs * 2 * 2 }, () => ({ t: -1, x: 0, y: 0, r: 0 }));
  private readonly dust: Phaser.GameObjects.Image[] = [];
  private nextPuff = 0;
  private vis: (x: number, y: number) => number = () => 1;
  /** The last pair I had a line for (slot and generation of A). */
  private lastA = -1;
  private lastGen = 0;
  /** Seconds until its dog growls, and how often it did: they go on where they were when the pair is back in my view. */
  private growlS = 0;
  private growls = 0;
  /** Drawn now (tests). */
  drawn = { lines: 0, tight: 0, dragged: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    bakeStrips(scene);
  }

  lookOf(world: Readonly<World>, id: number, gen: number): number {
    const c = world.chained;
    // (its partner may still be out of my view, or dead before I joined: the look is known all the same)
    const a = c.a >= 0 ? c.a : c.tornA;
    const b = c.a >= 0 ? c.b : c.tornB;
    if (a < 0) return -1;
    const body = id === a && gen === c.genA ? 0 : id === b && gen === c.genB ? 1 : -1;
    if (body < 0) return -1;
    const pair = lookOfPair(a, c.genA);
    return c.kind !== PAIR_KIND.LEASH ? pair * 2 + body : body === 1 ? pair : OWNER_LOOK + pair;
  }

  /**
   * The hand with the line is on the partner's side. They change it when they turn, not while the partner is about ahead of them,
   * behind them or right beside them (`turnSin`, `turnFromM`). With no partner any more it stays as it is.
   */
  mirrorOf(world: Readonly<World>, id: number, v: number, x: number, y: number, rot: number, was: boolean, fresh: boolean): boolean {
    const other = partnerOf(world, id);
    if (other < 0) return was;
    const dx = (world.zombies.x[other] as number) - x;
    const dy = (world.zombies.y[other] as number) - y;
    const d = Math.hypot(dx, dy);
    const off = (Math.cos(rot) * dy - Math.sin(rot) * dx) * lineSide(v); // (> 0: on the side it is drawn with the line)
    if (!fresh && (d < CHAIN_LOOK.turnFromM || Math.abs(off) < d * CHAIN_LOOK.turnSin)) return was;
    return off < 0;
  }

  handle(e: SimEvent): void {
    if (e.type === "zombie.killed") {
      for (const l of this.lines) {
        if (!l.on) continue;
        if (l.a.id === e.zombieId && l.a.dead < 0) l.a.dead = 0;
        if (l.b.id === e.zombieId && l.b.dead < 0) l.b.dead = 0;
      }
      return;
    }
    if (e.type !== "chained.swept" || (e.ageS ?? 0) > LATE_S) return;
    for (const l of this.lines) {
      if (!l.on || l.broken >= 0) continue;
      l.bend = e.ageS ?? 0;
      l.bendX = e.x;
      l.bendY = e.y;
      l.bendDx = e.dirX;
      l.bendDy = e.dirY;
    }
    const D = CHAIN_LOOK.dust;
    this.puff(e.x, e.y, 0, D.from);
    this.puff(e.x + e.dirX * D.toM, e.y + e.dirY * D.toM, -D.toS, D.to);
    if (groanHeard(this.vis(e.x, e.y), e.x, e.y)) playSfxAt("zombie_chained_hit", e.x, e.y);
  }
  private puff(x: number, y: number, t: number, r: number): void {
    for (let i = 0; i < CHAIN_LOOK.dust.puffs; i++) {
      const p = this.puffs[this.nextPuff] as Puff;
      this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
      // (below −1 it is free: a puff that waits counts up from just under 0)
      p.t = t - 1e-6;
      p.x = x;
      p.y = y;
      p.r = r;
    }
  }

  /** After the zombies are drawn. `rawS`: this frame (0 while paused). `live`: the run goes on here: it is heard. */
  draw(world: Readonly<World>, zv: DrawnChained, rawS: number, visibility: (x: number, y: number) => number, live: boolean): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.vis = visibility;
    const d = this.drawn;
    d.lines = d.tight = d.dragged = 0;
    this.meet(world);
    for (const l of this.lines) {
      if (!l.on) continue;
      if (!this.step(l, world, zv, dt, live)) {
        this.drop(l);
        continue;
      }
      this.show(l);
      d.lines++;
      if (l.tight) d.tight++;
      if (l.torn) d.dragged++;
    }
    this.drawDust(dt);
  }

  /** The pair (or the one that is left of a pair I never saw) gets a line. */
  private meet(world: Readonly<World>): void {
    const c = world.chained;
    const kind = pairKind(world);
    if (kind !== PAIR_KIND.NONE && !this.has(c.a, c.genA, c.b, c.genB)) {
      const l = this.take();
      l.look = lookOfPair(c.a, c.genA) + (kind === PAIR_KIND.LEASH ? ROPES : 0);
      this.setEnd(l.a, c.a, c.genA);
      this.setEnd(l.b, c.b, c.genB);
      if (c.a === this.lastA && c.genA === this.lastGen) l.quietS = 0; // back in my view: it doesn't go tight, it is
      else {
        this.growlS = CHAIN_LOOK.growlS.first;
        this.growls = 0;
      }
      this.lastA = c.a;
      this.lastGen = c.genA;
    }
    const z = world.zombies;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (!isTied(z.type[id] as number) || !isBerserkState(z.state[id] as number)) continue;
      const gen = z.generation[id] as number;
      if (this.has(id, gen, -1, 0)) continue;
      const l = this.take();
      l.look = -1; // its body's: `step`
      this.setEnd(l.a, id, gen);
      this.setEnd(l.b, -1, 0);
      l.broken = CHAIN_LOOK.tearS;
      l.left = 0;
    }
  }
  /** There is a line with body `id` (and `other`, −1: any) at its ends. */
  private has(id: number, gen: number, other: number, otherGen: number): boolean {
    for (const l of this.lines) {
      if (!l.on) continue;
      const a = l.a.id === id && l.a.gen === gen;
      if (other < 0 ? a || (l.b.id === id && l.b.gen === gen) : a && l.b.id === other && l.b.gen === otherGen) return true;
    }
    return false;
  }
  private setEnd(e: End, id: number, gen: number): void {
    e.id = id;
    e.gen = gen;
    e.dead = -1;
    e.x = NaN;
  }
  private take(): Line {
    const l = this.lines.find((q) => !q.on) ?? (this.lines.reduce((a, b) => (b.broken > a.broken ? b : a)) as Line);
    l.on = true;
    l.broken = l.left = l.bend = -1;
    l.torn = l.tight = false;
    l.gone = l.snag = l.belly = 0;
    l.quietS = CHAIN_LOOK.hearS;
    l.alpha = 1;
    return l;
  }
  private drop(l: Line): void {
    l.on = false;
    l.cord?.setVisible(false);
    l.shadow?.setVisible(false);
    l.end?.setVisible(false);
  }

  /** Where body `e` is drawn now; false: this screen has never drawn it. */
  private place(e: End, world: Readonly<World>, zv: DrawnChained): boolean {
    if (alive(world, e)) {
      e.x = zv.drawnXs[e.id] as number;
      e.y = zv.drawnYs[e.id] as number;
      e.rot = zv.drawnAngle(e.id);
      e.mirror = zv.drawnMirror(e.id);
      e.phase = zv.walkPhaseOf(e.id);
    }
    return !Number.isNaN(e.x);
  }

  /** One frame of a line into its points; false: it is over. */
  private step(l: Line, world: Readonly<World>, zv: DrawnChained, dt: number, live: boolean): boolean {
    if (l.a.dead >= 0) l.a.dead += dt;
    if (l.b.dead >= 0) l.b.dead += dt;
    if (l.broken >= 0) l.broken += dt;
    const la = alive(world, l.a);
    const lb = l.b.id >= 0 && alive(world, l.b);
    if (l.broken < 0 && !(la && lb)) {
      const mad = (la && isBerserkState(world.zombies.state[l.a.id] as number)) || (lb && isBerserkState(world.zombies.state[l.b.id] as number));
      if (mad || l.a.dead >= 0 || l.b.dead >= 0) {
        l.broken = 0;
        l.left = la ? 0 : lb ? 1 : -1;
        if (mad && live && !Number.isNaN(l.a.x) && !Number.isNaN(l.b.x)) {
          const s = la ? l.a : l.b;
          if (groanHeard(this.vis(s.x, s.y), s.x, s.y)) playSfxAt(world.zombies.type[s.id] === DOG ? "zombie_dog_berserk" : "zombie_chained_berserk", s.x, s.y);
        }
      } else if ((l.gone += dt) >= GONE_S) return false; // gone without a death: no line without its bodies
    } else if (l.broken < 0) l.gone = 0; // (a torn one counts for itself: `stepBroken`)
    if ((l.a.id >= 0 && !this.place(l.a, world, zv)) || (l.b.id >= 0 && !this.place(l.b, world, zv))) return false;
    if (l.broken >= 0) return this.stepBroken(l, world, zv, dt, la, lb);
    this.stepTied(l, world, dt, live);
    return true;
  }

  private stepTied(l: Line, world: Readonly<World>, dt: number, live: boolean): void {
    const { a, b } = l;
    const tightM = tieStatsOf(world)?.tightM ?? 0;
    const apart = Math.hypot(b.x - a.x, b.y - a.y);
    const tight = world.run.phase === "wave" && lineTight(world, a.x, a.y, b.x, b.y);
    // it is tight at once (what sweeps shows), and falls slack softly
    l.snag = tight ? 0 : clamp01(l.snag + (apart >= tightM ? dt : -dt) / CHAIN_LOOK.slackS);
    l.quietS += dt;
    if (tight && !l.tight && l.quietS >= CHAIN_LOOK.hearS && live) {
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      if (groanHeard(this.vis(x, y), x, y)) playSfxAt("zombie_chained_tight", x, y);
    }
    if (tight) l.quietS = 0;
    if (l.look >= ROPES && live && (this.growlS -= dt) <= 0) {
      const every = CHAIN_LOOK.growlS.every;
      this.growlS = every[this.growls++ % every.length] as number;
      if (groanHeard(this.vis(b.x, b.y), b.x, b.y)) playSfxAt("zombie_dog_growl", b.x, b.y);
    }
    l.tight = tight;
    this.hang(l, Math.max(0, tightM - apart) + l.snag * CHAIN_LOOK.snagM, dt, tieOf(l, a, 0, "walk", a.phase, P0), tieOf(l, b, 1, "walk", b.phase, P1));
    if (l.bend >= 0) {
      l.bend += dt;
      const m = bendAt(l.bend);
      if (l.bend >= BEND.endS) l.bend = -1;
      else if (tight) bendLine(l.pts, nearestOnLine(P0.x, P0.y, P1.x, P1.y, l.bendX, l.bendY), -l.bendDx, -l.bendDy, m);
    }
  }
  private hang(l: Line, spareM: number, dt: number, p: Tie, q: Tie): void {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    // which side of the line they walk away from
    const wx = Math.cos(l.a.rot) + Math.cos(l.b.rot);
    const wy = Math.sin(l.a.rot) + Math.sin(l.b.rot);
    const back = -(wx * -dy + wy * dx) / len;
    const want = back >= 0 ? 1 : -1;
    l.belly = l.belly === 0 ? want : Math.abs(back) < 0.3 ? l.belly : Math.max(-1, Math.min(1, l.belly + want * dt * CHAIN_LOOK.bellyPerS));
    hangLine(l.pts, p.x, p.y, p.h, q.x, q.y, q.h, spareM, l.belly || 1e-3);
  }

  private stepBroken(l: Line, world: Readonly<World>, zv: DrawnChained, dt: number, la: boolean, lb: boolean): boolean {
    l.tight = false;
    const left = l.left === 0 ? l.a : l.left === 1 ? l.b : null;
    if (l.look < 0) {
      // I never saw the pair: its look is its body's
      const v = this.bodyLook?.(l.a.id) ?? 0;
      l.look = lineOfBody(v);
      l.left = endOfBody(v);
      if (l.left === 1) {
        this.setEnd(l.b, l.a.id, l.a.gen);
        this.setEnd(l.a, -1, 0);
        this.place(l.b, world, zv);
      }
      return this.stepBroken(l, world, zv, dt, l.left === 0, l.left === 1);
    }
    const stands = l.left === 0 ? la : l.left === 1 ? lb : false;
    if (stands) l.gone = 0;
    else if (left && left.dead < 0 && (l.gone += dt) >= GONE_S) return false; // out of my view
    // the line goes with the last body that falls
    const last = left ? left.dead : Math.min(l.a.dead < 0 ? Infinity : l.a.dead, l.b.dead < 0 ? Infinity : l.b.dead);
    l.alpha = stands || last < 0 || last === Infinity ? 1 : 1 - ramp(last, ZC.fadeFromS, ZC.fadeToS);
    if (l.alpha <= 0) return false;
    if (left && l.broken >= CHAIN_LOOK.tearS) {
      const t = this.brokenTie(l, left, l.left as 0 | 1, stands, zv, P0);
      if (!l.torn) {
        l.torn = true;
        const other = l.left === 0 ? l.b : l.a;
        if (other.id < 0) l.drag.lay(t.x, t.y, -Math.cos(left.rot), -Math.sin(left.rot), (tieStatsOf(world)?.tightM ?? 0) * CHAIN_LOOK.keep);
        else l.drag.tear(l.pts, CHAIN_LOOK.keep, l.left === 1);
      }
      l.drag.follow(t.x, t.y, t.h, l.pts);
      return true;
    }
    const tightM = tieStatsOf(world)?.tightM ?? 0;
    // it falls to the street as soon as nobody pulls
    l.snag = clamp01(l.snag + dt / CHAIN_LOOK.slackS);
    this.hang(l, Math.max(0, tightM - Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y)) + l.snag * CHAIN_LOOK.snagM, dt, this.brokenTie(l, l.a, 0, stands, zv, P0), this.brokenTie(l, l.b, 1, stands, zv, P1));
    return true;
  }
  /** Where the line leaves body `e` once one of them died: it falls, rears up or runs. */
  private brokenTie(l: Line, e: End, i: 0 | 1, stands: boolean, zv: DrawnChained, out: Tie): Tie {
    if (l.left !== i || !stands) return tieOf(l, e, i, "dead", (e.dead >= 0 ? e.dead : l.broken) / PLAN.chained.deathS, out);
    const run = zv.runPhaseOf(e.id);
    return run >= 0 ? tieOf(l, e, i, "berserk", run, out) : tieOf(l, e, i, "rage", l.broken / PLAN.chained.rageS, out);
  }
  /** The body it is drawn with (`chainedAnchors.ts`): for one whose pair this screen never saw. */
  bodyLook: ((id: number) => number) | null = null;

  private show(l: Line): void {
    if (!l.cord || !l.shadow || !l.end) {
      const points = (): Phaser.Math.Vector2[] => Array.from({ length: LINE_LINKS + 1 }, (_, i) => new Phaser.Math.Vector2(i, 0));
      l.shadow = this.scene.add.rope(0, 0, texKey(l.look), "shadow", points()).setScale(1 / PX_PER_M).setDepth(l.depth + SHADOW_DZ);
      l.cord = this.scene.add.rope(0, 0, texKey(l.look), "cord", points()).setScale(1 / PX_PER_M).setDepth(l.depth);
      l.end = this.scene.add.image(0, 0, texKey(l.look), "end").setScale(1 / PX_PER_M).setOrigin(0.02 / END_M, 0.5).setDepth(l.depth);
    }
    const { cord, shadow, end, pts } = l;
    const key = texKey(l.look);
    const strip = l.tight ? "taut" : "cord";
    if (cord.texture.key !== key || cord.frame.name !== strip) {
      shadow.setTexture(key, l.tight ? "tautShadow" : "shadow");
      cord.setTexture(key, strip);
      shadow.updateUVs();
      cord.updateUVs();
    }
    // the dog died: the hook came out of its collar; else the end is torn
    const tip = l.look >= ROPES && l.left === 0 ? "hook" : "end";
    if (end.texture.key !== key || end.frame.name !== tip) {
      end.setTexture(key, tip);
      end.setOrigin(0.02 / (tip === "hook" ? HOOK_M : END_M), 0.5);
    }
    // only on a change: every depth that is set sorts the whole display list again
    const depth = l.tight ? LINE_TIGHT_DEPTH : LINE_LOOSE_DEPTH;
    if (depth !== l.depth) {
      l.depth = depth;
      cord.setDepth(depth);
      end.setDepth(depth);
      shadow.setDepth(depth + SHADOW_DZ);
    }
    const L = CHAIN_LOOK;
    const n = LINE_LINKS;
    for (let i = 0; i <= n; i++) {
      const x = pts.x[i] as number;
      const y = pts.y[i] as number;
      const h = pts.h[i] as number;
      const p = cord.points[i] as Phaser.Math.Vector2;
      const s = shadow.points[i] as Phaser.Math.Vector2;
      p.x = x * PX_PER_M;
      // (two points on one spot have no direction: never exactly)
      p.y = y * PX_PER_M + (i & 1) * 1e-3;
      s.x = (x + (L.shadowOff[0] as number) + h * L.shadowX) * PX_PER_M;
      s.y = (y + (L.shadowOff[1] as number) + h * L.shadowY) * PX_PER_M + (i & 1) * 1e-3;
      const a = l.alpha * this.vis(x, y);
      cord.alphas[i * 2] = cord.alphas[i * 2 + 1] = a;
      shadow.alphas[i * 2] = shadow.alphas[i * 2 + 1] = a;
    }
    cord.setDirty().setVisible(true);
    shadow.setDirty().setVisible(true);
    end.setVisible(l.torn);
    if (l.torn) end.setPosition(pts.x[n] as number, pts.y[n] as number).setRotation(Math.atan2((pts.y[n] as number) - (pts.y[n - 3] as number), (pts.x[n] as number) - (pts.x[n - 3] as number))).setAlpha(l.alpha * this.vis(pts.x[n] as number, pts.y[n] as number));
  }

  private drawDust(dt: number): void {
    const D = CHAIN_LOOK.dust;
    let n = 0;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i] as Puff;
      if (p.t <= -1 || p.r === 0) continue;
      p.t += dt;
      const u = p.t / D.s;
      if (u >= 1) {
        p.r = 0;
        continue;
      }
      if (u < 0) continue;
      const k = i % D.puffs;
      const a = k * 1.05 + 0.3;
      const m = p.r * (0.3 + 0.7 * Math.sqrt(u));
      const x = p.x + Math.cos(a) * m;
      const y = p.y + Math.sin(a) * m * 0.8;
      let img = this.dust[n];
      if (!img) this.dust.push((img = this.scene.add.image(0, 0, ATLAS_FX, FX_DUST).setTint(D.tint).setDepth(DUST_DEPTH)));
      const side = 2 * (D.r0 + D.r1 * u);
      img.setPosition(x, y).setDisplaySize(side, side).setAlpha(D.alpha * (1 - u) * this.vis(x, y)).setVisible(true);
      n++;
    }
    for (let i = n; i < this.dust.length; i++) (this.dust[i] as Phaser.GameObjects.Image).setVisible(false);
  }
}

/** Which of the three pairs: one of the two decides for both. */
const lookOfPair = (a: number, genA: number): number => (a * 7 + genA) % ROPES;

interface Tie {
  x: number;
  y: number;
  h: number;
}
const P0: Tie = { x: 0, y: 0, h: 0 };
const P1: Tie = { x: 0, y: 0, h: 0 };
/** Where the line leaves body `i`, on the street. */
function tieOf(l: Line, e: End, i: 0 | 1, pose: "walk" | "rage" | "berserk" | "dead", k: number, out: Tie): Tie {
  const a = anchorAt(bodyOnLine(l.look, i), pose, k);
  const c = Math.cos(e.rot);
  const s = Math.sin(e.rot);
  const side = e.mirror ? -a.side : a.side;
  out.x = e.x + c * a.fwd - s * side;
  out.y = e.y + s * a.fwd + c * side;
  out.h = a.h;
  return out;
}
