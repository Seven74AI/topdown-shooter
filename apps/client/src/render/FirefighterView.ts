import type Phaser from "phaser";
import { sdMolotovZone, type FireRecord, type SimEvent, type World } from "@topdown/shared";
import { playSfxAt } from "../audio/placeholderSfx";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import { ColdAir, coldStatsOf } from "./coldAir";
import { MIST, mistAlpha, mistPuff, mistReach, mistThin, type MistPuff } from "./firefighterPlan";
import { FIREFIGHTER_BREATH, GroanCues, groanHeard } from "./groanCue";
import type { MolotovZoneDraw } from "./molotovFx";

/** Low on the ground: over the street, the blood and the fires, under every body. */
export const MIST_DEPTH = 4.39;
/** Two live at once; the rest is room for the mist of those that just fell. */
const SLOTS = 4;
/** One frame counts at most this long (s): an app switch uses nothing up. */
const MAX_FRAME_S = 0.1;
/** Something went out: heard at most this often (s; story). */
const HISS_S = 1;
/** An event older than this (s: a tab that slept) sounds nothing. */
const LATE_S = 1;

interface Mist {
  id: number;
  gen: number;
  x: number;
  y: number;
  /** Its reach (m). */
  r: number;
  /** s since it began to roll out (−1: not yet) and since he fell. */
  t: number;
  out: number;
  alive: boolean;
  /** Fire near him this frame; his place in the cold air's list. */
  fire: boolean;
  at: number;
}

/**
 * Story 15.5 (designer picks FF-A, FF-B, FF-C, `docs/art/new-zombies`): what happens round a Firefighter: his cold air (`cold`:
 * the jets read it), the mist that rolls out when fire first comes near him and stays with him, whether fire is near (his
 * pictures), his breath, and the hiss when something goes out. Each frame: `handle` for every event, `tick` before the zombies
 * are drawn, `draw` after. Pooled: nothing is made per frame.
 */
export class FirefighterView {
  readonly cold = new ColdAir();
  private readonly slots: Mist[] = Array.from({ length: SLOTS }, () => ({ id: -1, gen: -1, x: 0, y: 0, r: 0, t: -1, out: 0, alive: false, fire: false, at: 0 }));
  private readonly puffs: Phaser.GameObjects.Image[] = [];
  /** Whose mist was out already: it is there at once when he comes back into view. */
  private readonly rolled: Int32Array;
  private readonly burning: Int32Array;
  private watching = false;
  private readonly breaths: GroanCues;
  private readonly first: number;
  private readonly walls = new Int32Array(32);
  private readonly p: MistPuff = { x: 0, y: 0, r: 0, a: 0 };
  private t = 0;
  private sinceHiss = HISS_S;
  private hissX = 0;
  private hissY = 0;
  private hiss = false;
  /** Puffs drawn now (tests). */
  drawn = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    world: Readonly<World>,
    /** The molotov fires on my screen (`MolotovFires.live`). */
    private readonly molotovs: readonly MolotovZoneDraw[],
    low = false,
  ) {
    const n = world.zombies.capacity;
    this.rolled = new Int32Array(n).fill(-1);
    this.burning = new Int32Array(n).fill(-1);
    this.breaths = new GroanCues(n);
    this.first = low ? MIST.edgeFrom : 0;
  }

  handle(e: SimEvent, world: Readonly<World>): void {
    if (e.type !== "fire.doused" && e.type !== "molotov.doused") return;
    if ((e.ageS ?? 0) > LATE_S) return;
    if (e.type === "fire.doused") {
      for (const f of world.decay.fires) if (f.index === e.index) this.wentOut(f.x, f.y);
    } else for (const z of this.molotovs) if (z.id === e.zoneId) this.wentOut(z.lightX, z.lightY);
  }

  private wentOut(x: number, y: number): void {
    this.hiss = true;
    this.hissX = x;
    this.hissY = y;
  }

  /** Before the zombies are drawn. `alpha`: how far this frame is between two ticks. */
  tick(world: Readonly<World>, alpha: number, rawS: number): void {
    const dt = Math.min(MAX_FRAME_S, Math.max(0, rawS));
    this.t += dt;
    this.sinceHiss += dt;
    const z = world.zombies;
    const stats = coldStatsOf(world.balance);
    for (const m of this.slots) {
      m.fire = m.alive && this.cold.jet[m.at] === 1; // a jet died in his air in the last frame
      m.alive = false;
    }
    this.cold.clear();
    if (stats) {
      for (let k = 0; k < z.coldCount; k++) {
        const id = z.coldIds[k] as number;
        const m = this.slotOf(id, z.generation[id] as number);
        if (!m) continue;
        m.alive = true;
        m.out = 0;
        m.r = stats.radiusM;
        m.x = (z.prevX[id] as number) + ((z.x[id] as number) - (z.prevX[id] as number)) * alpha;
        m.y = (z.prevY[id] as number) + ((z.y[id] as number) - (z.prevY[id] as number)) * alpha;
        m.at = this.cold.n;
        this.cold.add(m.x, m.y, m.r);
      }
    }
    if (this.cold.n > 0) this.watchFires(world);
    else if (this.watching) this.burning.fill(-1); // nobody watched meanwhile: old news sounds nothing later
    this.watching = this.cold.n > 0;
    for (const m of this.slots) {
      if (m.id < 0) continue;
      if (m.fire && m.t < 0) {
        m.t = 0;
        this.rolled[m.id] = m.gen;
      } else if (m.t >= 0) m.t += dt;
      if (m.alive) continue;
      m.out += dt;
      if (m.t < 0 || m.out >= MIST.outS) m.id = -1;
    }
  }

  /** The slot of Firefighter `id`: his own, a free one, or the one that fell longest ago; null: all are alive. */
  private slotOf(id: number, gen: number): Mist | null {
    let free: Mist | null = null;
    for (const m of this.slots) {
      if (m.id === id && m.gen === gen) return m;
      if (m.alive) continue;
      if (free === null || (free.id >= 0 && (m.id < 0 || m.out > free.out))) free = m;
    }
    if (!free) return null;
    free.id = id;
    free.gen = gen;
    free.fire = false;
    free.t = this.rolled[id] === gen ? MIST.rollS : -1;
    return free;
  }

  /** Marks who has fire in his cold air, and hears the zombies that go out in it. */
  private watchFires(world: Readonly<World>): void {
    const z = world.zombies;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      const gen = z.generation[id] as number;
      if ((z.igniteTicks[id] as number) > 0) {
        this.burning[id] = gen;
        for (const m of this.slots) if (m.alive && Math.hypot((z.x[id] as number) - m.x, (z.y[id] as number) - m.y) < m.r) m.fire = true;
      } else if (this.burning[id] === gen) {
        this.burning[id] = -1;
        if (this.cold.has(z.x[id] as number, z.y[id] as number)) this.wentOut(z.x[id] as number, z.y[id] as number);
      }
    }
    for (const m of this.slots) {
      if (!m.alive || m.fire) continue;
      for (let i = 0; i < world.decay.fires.length && !m.fire; i++) {
        const f = world.decay.fires[i] as FireRecord;
        if (Math.hypot(f.x - m.x, f.y - m.y) < m.r + f.radiusM) m.fire = true;
      }
      for (let i = 0; i < this.molotovs.length && !m.fire; i++) {
        const f = this.molotovs[i] as MolotovZoneDraw;
        if (!f.cone) continue;
        const dx = m.x - f.x;
        const dy = m.y - f.y;
        if (sdMolotovZone(f.cone, f.k, f.clipM, dx * f.dirX + dy * f.dirY, dy * f.dirX - dx * f.dirY) < m.r) m.fire = true;
      }
    }
  }

  /** `ZombieView.fireNear`: Firefighter `id` has fire in his cold air. */
  readonly fireNear = (id: number): boolean => {
    for (const m of this.slots) if (m.alive && m.id === id) return m.fire;
    return false;
  };

  /** After the zombies are drawn, for the view (m); `live`: the run goes on here (no pause, no hidden tab, my link up): it is heard. */
  draw(world: Readonly<World>, visibility: (x: number, y: number) => number, vx: number, vy: number, vw: number, vh: number, live: boolean): void {
    this.drawn = 0;
    for (let s = 0; s < SLOTS; s++) {
      const m = this.slots[s] as Mist;
      const vis = m.id < 0 ? 0 : visibility(m.x, m.y);
      const seen = vis > 0 && m.x > vx - m.r - 1 && m.x < vx + vw + m.r + 1 && m.y > vy - m.r - 1 && m.y < vy + vh + m.r + 1;
      this.drawMist(world, s, m, seen && m.t >= 0 ? vis * mistAlpha(m.t, m.out) : 0);
      if (live && m.alive && groanHeard(vis, m.x, m.y) && this.breaths.check(m.id, m.gen, this.t, FIREFIGHTER_BREATH)) playSfxAt("zombie_firefighter_breath", m.x, m.y);
    }
    if (this.hiss && live && this.sinceHiss >= HISS_S) {
      this.sinceHiss = 0;
      playSfxAt("fire_doused", this.hissX, this.hissY);
    }
    this.hiss = false;
  }

  private drawMist(world: Readonly<World>, s: number, m: Mist, a: number): void {
    const base = s * MIST.puffs;
    if (a <= 0) {
      for (let i = base; i < base + MIST.puffs && i < this.puffs.length; i++) if (this.puffs[i]?.visible) this.puffs[i]?.setVisible(false);
      return;
    }
    // (roofs are part of the street's picture: the mist stays off them)
    const list = world.obstacles.walls;
    let near = 0;
    for (let i = 0; i < list.length && near < this.walls.length; i++) {
      const w = list[i] as (typeof list)[number];
      if (w.maxX > m.x - m.r && w.minX < m.x + m.r && w.maxY > m.y - m.r && w.minY < m.y + m.r) this.walls[near++] = i;
    }
    while (this.puffs.length < base + MIST.puffs) this.puffs.push(this.scene.add.image(0, 0, ATLAS_FX, FX_DUST).setDepth(MIST_DEPTH).setTint(MIST.tint).setVisible(false));
    const reach = mistReach(m.t, m.r);
    const show = a * mistThin(reach, m.r);
    const p = this.p;
    for (let i = this.first; i < MIST.puffs; i++) {
      const img = this.puffs[base + i] as Phaser.GameObjects.Image;
      mistPuff(i, this.t, m.x, m.y, reach, m.r, p);
      let roof = false;
      for (let k = 0; k < near && !roof; k++) {
        const w = list[this.walls[k] as number] as (typeof list)[number];
        roof = p.x > w.minX && p.x < w.maxX && p.y > w.minY && p.y < w.maxY;
      }
      if (roof) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      this.drawn++;
      img.setPosition(p.x, p.y).setDisplaySize(2 * p.r, 2 * p.r).setAlpha(p.a * show).setVisible(true);
    }
  }
}
