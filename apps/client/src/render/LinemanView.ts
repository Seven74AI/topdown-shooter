import * as Phaser from "phaser";
import { ZOMBIE_TYPES, buildingById, buildingCentreX, buildingCentreY, drainOf, isMachine, isZombieAlive, type Building, type SimEvent, type World } from "@topdown/shared";
import type { MateLoopHandle } from "../audio/mateLoops";
import { playSfxAt, startLinemanLoop } from "../audio/placeholderSfx";
import { clamp01 } from "./animSample";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import { aboveDarkness } from "./darkness/aboveDark";
import { groanHeard } from "./groanCue";
import { MachineOffIcons } from "./MachineOffIcons";
import { PowerLook } from "./powerLook";

/** The picked page's numbers (`docs/art/new-zombies/src/z/lineman.ts`; metres, seconds). */
export const LINE = Object.freeze({
  /** The quiet ring round one that feeds: dashes on the ground. */
  ring: Object.freeze({ color: 0x8fb7d8, alpha: 0.22, lineM: 0.03, dashM: 0.18, gapM: 0.12, fadeS: 0.2 }),
  /** One spark along the ground, from the machine to him; and back. */
  flash: Object.freeze({ points: 13, offM: 0.22, perS: 14, outS: 0.35, outOver: 0.45, backS: 0.27, backAlpha: 0.7 }),
  strands: Object.freeze([
    Object.freeze({ w: 0.14, color: 0x4696ff, a: 0.18 }),
    Object.freeze({ w: 0.04, color: 0x6eb9ff, a: 0.75 }),
    Object.freeze({ w: 0.014, color: 0xebf7ff, a: 0.9 }),
  ]),
  /** The spark on who is hit. */
  hit: Object.freeze({ s: 0.24, aheadM: 0.52, r: 0.32, alpha: 0.55, tint: 0x5aa5ff, arcs: 4, arcM: 0.15, w: 0.016, perS: 20 }),
  /** The machines one Lineman switches off this close together are heard once (s). */
  groupS: 1,
});
/** On the ground: over the street and the blood, under every body. */
export const LINE_RING_DEPTH = 4.38;
/** An event older than this (s: a tab that slept) flashes and sounds nothing. */
const LATE_S = 0.5;
const MAX_FRAME_S = 0.1;
/** Two live at once; the rest is room for the rings of those that just fell. */
const SLOTS = 4;
const FLASHES = 16;
const HITS = 4;
const LINEMAN = ZOMBIE_TYPES.indexOf("lineman");

interface Slot {
  id: number;
  gen: number;
  x: number;
  y: number;
  alive: boolean;
  feeds: boolean;
  /** How much of its ring shows (0 to 1). */
  ring: number;
  loop: MateLoopHandle | null;
}
interface Flash {
  t: number;
  back: boolean;
  /** The machine's middle; the Lineman's place, and who he is while he lives (-1: only the place). */
  mx: number;
  my: number;
  x: number;
  y: number;
  id: number;
  gen: number;
}
/** What one Lineman switched off since the last frame: heard once, at the machine nearest to him. */
interface Group {
  id: number;
  gen: number;
  /** Since it was heard (s). */
  since: number;
  went: boolean;
  x: number;
  y: number;
  d2: number;
}
interface Hit {
  t: number;
  x: number;
  y: number;
}
/** Reads the drawn zombies (`ZombieView`). */
export interface DrawnLinemen {
  readonly drawnXs: ArrayLike<number>;
  readonly drawnYs: ArrayLike<number>;
  drawnAngle(id: number): number;
}
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Story 15.6 (designer picks LM-D, LM-H, LM-I, `docs/art/new-zombies`): what happens round a Lineman: the power of the
 * machines (`power`: every view of a machine reads it), whether one is in his reach (`feeds`: his pictures), his ring, the
 * flash that says who did it, the icon over each machine that is off (`icons`), the spark on who he hits, his hum and the machine's end. Each frame: `handle` for every
 * event, `tick` before the zombies and the machines are drawn, `draw` after. Pooled: nothing is made per frame.
 */
export class LinemanView {
  readonly power = new PowerLook();
  /** Over every machine that is off. */
  readonly icons: MachineOffIcons;
  private readonly slots: Slot[] = Array.from({ length: SLOTS }, () => ({ id: -1, gen: -1, x: 0, y: 0, alive: false, feeds: false, ring: 0, loop: null }));
  private readonly flashes: Flash[] = Array.from({ length: FLASHES }, () => ({ t: -1, back: false, mx: 0, my: 0, x: 0, y: 0, id: -1, gen: 0 }));
  private readonly hits: Hit[] = Array.from({ length: HITS }, () => ({ t: -1, x: 0, y: 0 }));
  private readonly rings: (Phaser.GameObjects.Graphics | null)[] = Array.from({ length: SLOTS }, () => null);
  private readonly sparks: Phaser.GameObjects.Graphics;
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly px = new Float32Array(LINE.flash.points);
  private readonly py = new Float32Array(LINE.flash.points);
  private nextFlash = 0;
  private nextHit = 0;
  private t = 0;
  private readonly groups: Group[] = Array.from({ length: SLOTS }, () => ({ id: -1, gen: -1, since: LINE.groupS, went: false, x: 0, y: 0, d2: 0 }));
  private readonly ringM: number;
  /** Flashes and rings drawn now (tests). */
  drawn = { flashes: 0, rings: 0, hits: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    world: Readonly<World>,
  ) {
    this.ringM = world.balance.zombies.types.lineman?.drain?.radiusM ?? 0;
    this.icons = new MachineOffIcons(scene);
    this.sparks = aboveDarkness(scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setVisible(false), "telegraph");
    for (let i = 0; i < HITS; i++) this.glows.push(aboveDarkness(scene.add.image(0, 0, ATLAS_FX, FX_DUST).setBlendMode(Phaser.BlendModes.ADD).setTint(LINE.hit.tint).setVisible(false), "telegraph"));
  }

  handle(e: SimEvent, world: Readonly<World>): void {
    if (e.type !== "machine.off" && e.type !== "machine.on") return;
    if ((e.ageS ?? 0) > LATE_S) return;
    const b = buildingById(world, e.buildingId);
    if (!b) return; // broken or sold in the same moment: no machine to flash from
    const f = this.flashes[this.nextFlash] as Flash;
    this.nextFlash = (this.nextFlash + 1) % FLASHES;
    f.t = 0;
    f.back = e.type === "machine.on";
    f.mx = buildingCentreX(b);
    f.my = buildingCentreY(b);
    f.x = e.x;
    f.y = e.y;
    f.id = -1;
    if (e.type === "machine.off") {
      f.id = e.zombieId;
      f.gen = world.zombies.generation[e.zombieId] as number;
      const o = this.groupOf(f.id, f.gen);
      const d2 = (f.mx - e.x) ** 2 + (f.my - e.y) ** 2;
      if (!o.went || d2 < o.d2) {
        o.went = true;
        o.x = f.mx;
        o.y = f.my;
        o.d2 = d2;
      }
    }
  }

  /** Lineman `id`'s group; a new one takes the place of the one heard longest ago (not of one that waits to be heard). */
  private groupOf(id: number, gen: number): Group {
    let old = this.groups[0] as Group;
    for (const o of this.groups) {
      if (o.id === id && o.gen === gen) return o;
      if (old.went ? !o.went || o.since > old.since : !o.went && o.since > old.since) old = o;
    }
    old.id = id;
    old.gen = gen;
    old.since = LINE.groupS;
    old.went = false;
    return old;
  }

  /** Zombie `id` hit somebody: a Lineman's spark, in front of him. */
  strike(id: number, typeIx: number, zv: DrawnLinemen): void {
    if (typeIx !== LINEMAN) return;
    const h = this.hits[this.nextHit] as Hit;
    this.nextHit = (this.nextHit + 1) % HITS;
    const a = zv.drawnAngle(id);
    h.t = 0;
    h.x = (zv.drawnXs[id] as number) + Math.cos(a) * LINE.hit.aheadM;
    h.y = (zv.drawnYs[id] as number) + Math.sin(a) * LINE.hit.aheadM;
  }

  /** Before the zombies and the machines are drawn. `alpha`: how far this frame is between two ticks. */
  tick(world: Readonly<World>, alpha: number, rawS: number): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.t += dt;
    for (const o of this.groups) o.since += dt;
    this.power.update(world, rawS);
    for (const f of this.flashes) if (f.t >= 0) f.t += dt;
    for (const h of this.hits) if (h.t >= 0) h.t += dt;
    const z = world.zombies;
    for (const s of this.slots) s.alive = false;
    for (let k = 0; k < z.drainCount; k++) {
      const id = z.drainIds[k] as number;
      const s = this.slotOf(id, z.generation[id] as number);
      if (!s) continue;
      s.alive = true;
      s.x = (z.prevX[id] as number) + ((z.x[id] as number) - (z.prevX[id] as number)) * alpha;
      s.y = (z.prevY[id] as number) + ((z.y[id] as number) - (z.prevY[id] as number)) * alpha;
      s.feeds = world.run.phase === "wave" && this.inReach(world, id);
    }
    for (const s of this.slots) {
      if (s.id < 0) continue;
      if (!s.alive) s.feeds = false;
      s.ring = clamp01(s.ring + (s.feeds ? dt : -dt) / LINE.ring.fadeS);
      if (!s.alive && s.ring <= 0) {
        this.quiet(s);
        s.id = -1;
      }
    }
  }

  /** The rule's own test (`zombies/lineman.ts › drainerNear`), from where the World has him now. */
  private inReach(world: Readonly<World>, id: number): boolean {
    const r = drainOf(world, id)?.radiusM ?? 0;
    const x = world.zombies.x[id] as number;
    const y = world.zombies.y[id] as number;
    const list = world.buildings.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i] as Building;
      if ((buildingCentreX(b) - x) ** 2 + (buildingCentreY(b) - y) ** 2 <= r * r && isMachine(world.balance, b.type)) return true;
    }
    return false;
  }

  private slotOf(id: number, gen: number): Slot | null {
    let free: Slot | null = null;
    for (const s of this.slots) {
      if (s.id === id && s.gen === gen) return s;
      if (!s.alive && (free === null || (free.id >= 0 && s.id < 0))) free = s;
    }
    if (!free) return null;
    this.quiet(free);
    free.id = id;
    free.gen = gen;
    free.ring = 0;
    free.feeds = false;
    return free;
  }
  private quiet(s: Slot): void {
    s.loop?.stop();
    s.loop = null;
  }

  /** `ZombieView.feeds`: Lineman `id` has a machine in reach. */
  readonly feeds = (id: number): boolean => {
    for (const s of this.slots) if (s.alive && s.id === id) return s.feeds;
    return false;
  };

  /** After the zombies are drawn. `live`: the run goes on here (no pause, no hidden tab, my link up): it is heard. */
  draw(world: Readonly<World>, visibility: (x: number, y: number) => number, live: boolean): void {
    const d = this.drawn;
    d.flashes = d.rings = d.hits = 0;
    for (let i = 0; i < SLOTS; i++) {
      const s = this.slots[i] as Slot;
      const vis = s.id < 0 ? 0 : visibility(s.x, s.y);
      this.drawRing(i, s, vis);
      if (live && s.alive && groanHeard(vis, s.x, s.y)) {
        if (s.loop) s.loop.move(s.x, s.y);
        else s.loop = startLinemanLoop(s.x, s.y);
      } else this.quiet(s);
    }
    this.icons.draw(world, this.power, visibility);
    const g = this.sparks;
    g.clear();
    for (const f of this.flashes) this.drawFlash(g, f, world, visibility);
    for (let i = 0; i < HITS; i++) this.drawHit(g, this.hits[i] as Hit, this.glows[i] as Phaser.GameObjects.Image, visibility);
    g.setVisible(d.flashes + d.hits > 0);
    for (const o of this.groups) {
      if (o.went && live && o.since >= LINE.groupS) {
        o.since = 0;
        playSfxAt("machine_off", o.x, o.y);
      }
      o.went = false;
    }
  }

  private drawRing(i: number, s: Slot, vis: number): void {
    let g = this.rings[i] ?? null;
    const a = s.id < 0 ? 0 : s.ring * vis;
    if (a <= 0) {
      if (g?.visible) g.setVisible(false);
      return;
    }
    const R = LINE.ring;
    if (!g) {
      g = this.rings[i] = this.scene.add.graphics().setDepth(LINE_RING_DEPTH);
      g.lineStyle(R.lineM, R.color, R.alpha);
      const n = Math.round((2 * Math.PI * this.ringM) / (R.dashM + R.gapM));
      const step = (2 * Math.PI) / n;
      for (let k = 0; k < n; k++) g.beginPath().arc(0, 0, this.ringM, k * step, k * step + (step * R.dashM) / (R.dashM + R.gapM), false).strokePath();
    }
    this.drawn.rings++;
    g.setPosition(s.x, s.y).setAlpha(a).setVisible(true);
  }

  private drawFlash(g: Phaser.GameObjects.Graphics, f: Flash, world: Readonly<World>, visibility: (x: number, y: number) => number): void {
    if (f.t < 0) return;
    const F = LINE.flash;
    if (f.t >= (f.back ? F.backS : F.outS)) {
      f.t = -1;
      return;
    }
    if (f.id >= 0) {
      const z = world.zombies;
      if (isZombieAlive(z, f.id) && z.generation[f.id] === f.gen) {
        f.x = z.x[f.id] as number;
        f.y = z.y[f.id] as number;
      } else f.id = -1;
    }
    const a = (f.back ? F.backAlpha : 1 - f.t / F.outOver) * Math.max(visibility(f.mx, f.my), visibility(f.x, f.y));
    if (a <= 0) return;
    this.drawn.flashes++;
    const seed = Math.floor(this.t * F.perS) * 31 + f.mx * 7 + f.my;
    const n = F.points - 1;
    for (let i = 0; i <= n; i++) {
      const o = i === 0 || i === n ? 0 : F.offM;
      this.px[i] = f.mx + ((f.x - f.mx) * i) / n + (hash(seed + i) - 0.5) * o;
      this.py[i] = f.my + ((f.y - f.my) * i) / n + (hash(seed + i + 50) - 0.5) * o;
    }
    for (const l of LINE.strands) {
      g.lineStyle(l.w, l.color, l.a * a).beginPath().moveTo(this.px[0] as number, this.py[0] as number);
      for (let i = 1; i <= n; i++) g.lineTo(this.px[i] as number, this.py[i] as number);
      g.strokePath();
    }
  }

  private drawHit(g: Phaser.GameObjects.Graphics, h: Hit, glow: Phaser.GameObjects.Image, visibility: (x: number, y: number) => number): void {
    const H = LINE.hit;
    const u = h.t < 0 ? 1 : h.t / H.s;
    const vis = u < 1 ? visibility(h.x, h.y) : 0;
    if (vis <= 0) {
      if (u >= 1) h.t = -1;
      if (glow.visible) glow.setVisible(false);
      return;
    }
    this.drawn.hits++;
    glow.setPosition(h.x, h.y).setDisplaySize(2 * H.r, 2 * H.r).setAlpha(H.alpha * (1 - u) * vis).setVisible(true);
    const q = Math.floor(this.t * H.perS);
    const a = (1 - u * 0.5) * vis;
    for (let i = 0; i < H.arcs; i++) {
      const w = i * 1.7 + q;
      const c = Math.cos(w);
      const s = Math.sin(w);
      for (const [width, color, to] of ARC) {
        g.lineStyle(H.w * width, color, a).beginPath().moveTo(h.x, h.y);
        for (let k = 1; k <= to; k++) {
          const m = (H.arcM * k) / ARC_STEPS;
          const o = k === ARC_STEPS ? 0 : (hash(q + i * 11 + k) - 0.5) * 0.045;
          g.lineTo(h.x + c * m - s * o, h.y + s * m + c * o);
        }
        g.strokePath();
      }
    }
  }

  /** The scene ends: its objects go with it, the hum doesn't. */
  destroy(): void {
    for (const s of this.slots) this.quiet(s);
    this.icons.destroy();
  }
}
/** A short spark: its blue line, and a white core as far as the middle (share of its width, colour, steps). */
const ARC_STEPS = 7;
const ARC = [[1, 0x5fb2ff, ARC_STEPS], [0.4, 0xeaf7ff, 4]] as const;
