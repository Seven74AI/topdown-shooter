import * as Phaser from "phaser";
import type { Balance, World } from "@topdown/shared";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { SpritePool, cropOrigin, type FxFrame } from "./fx/fxKit";
import { halfCap } from "./fx/fxQuality";
import { BADGE_M, BOSS_ICON_SCALE, BOSS_KEY, BOSS_TOP_M, CAP_EVERY_FRAMES, DOWNED_LABEL_LIFT_M, PLAN_PLAYERS, StatusIconPlan, pickZombieIcons, zombieKey, type PlanBody } from "./statusIconPlan";
import { MAX_FLAME_CONES, STATUS, STATUS_COUNT, STATUS_MAX_SHOWN, StatusModel, worldStatusSources, type ClientStatusSources, type StatusSources } from "./statusModel";

/**
 * Story 9.22 (AC 1, 2, 4, 5): the ST-A status icons in the game — a dark badge (normal blend), one glyph of light (ADD)
 * looping on its cause's clock, and a thin ring draining clockwise from 12 o'clock over the real time left, above the
 * head of every body under a status (`StatusModel`, laid out by `StatusIconPlan`).
 *
 * - Pictures: the `status` FX atlas (`docs/art/photoreal-5/src/atlas/status.atlas.ts`), checked ONCE here
 *   (`fxAtlasReady`); frames and their crop origins cached. Atlas missing for this run → no icons (today's cues stay:
 *   Q3 A), never a blank badge.
 * - Pools (AC 5): badges and glyphs from two `SpritePool`s sized for (4 survivors + the boss + the zombie cap) × 3
 *   icons; the rings are drawn into ONE Graphics, cleared and redrawn every frame. Every sprite is re-placed each frame
 *   (`releaseAll` + `take`): no allocation, no tween.
 * - Depth: survivors' and the Behemoth's at `ABOVE_DARK.status` (badges), +0.0005 glyphs, +0.001 rings: above the
 *   darkness. A zombie's only while its body is drawn (fog) and just UNDER the darkness (`ZOMBIE_ICON_DEPTH`): a
 *   blackout darkens them like the body (Q2 A: an unseen zombie gives nothing away).
 */

/** The card's colours (bloom), for the rings. */
const RING_COLOUR: readonly number[] = [0xff2c1e, 0xff7818, 0x96dc28, 0x96dc28, 0xffa01e, 0xff961e, 0xc8dcff, 0xd2ecff];
/** Glyph sprites one icon may use (the stun: swirl + 3 stars). */
const GLYPHS_PER_ICON = 4;
const SURVIVORS = 4;

/** The frames the view uses (names in the atlas). */
const F = {
  badge: "fx_status_badge_a",
  star: "fx_status_star_a",
  swirl: "fx_status_swirl_a",
  flame: ["fx_status_flame_0", "fx_status_flame_1", "fx_status_flame_2"],
  drop: "fx_status_drop_a",
  splash: "fx_status_splash_a",
  chevron: "fx_status_chevron_a",
  jawTop: "fx_status_jaw_top",
  jawBot: "fx_status_jaw_bot",
  heart: "fx_status_heart_a",
  plus: "fx_status_plus_a",
  shield: "fx_status_shield_a",
  sheen: ["fx_status_sheen_0", "fx_status_sheen_1", "fx_status_sheen_2", "fx_status_sheen_3", "fx_status_sheen_4", "fx_status_sheen_5"],
} as const;

interface FrameInfo {
  readonly name: string;
  /** Display size per metre of the full (uncropped) picture side: w / sw, h / sh. */
  readonly kw: number;
  readonly kh: number;
  readonly ox: number;
  readonly oy: number;
}

export class StatusIconView {
  readonly model: StatusModel;
  readonly plan: StatusIconPlan;
  /** False: the atlas did not load for this run (no icons; today's cues stay). */
  readonly ready: boolean;
  /** AC 4: the zombie icon cap (`fx.maxZombieStatusIcons`, halved by `?fx=low`). */
  readonly zombieCap: number;
  /** Survivors and the Behemoth: above the darkness. */
  private readonly hi: IconLayer | null = null;
  /** Zombies: under the darkness, like their bodies (Q2 A: an unseen zombie gives nothing away; lit: they read). */
  private readonly lo: IconLayer | null = null;
  private readonly frames = new Map<string, FrameInfo>();
  private readonly body: PlanBody = { key: 0, mask: 0, left: new Int32Array(STATUS_COUNT), total: new Int32Array(STATUS_COUNT), base: 0, revive: 0, x: 0, y: 0, radiusM: 0, scale: 1, lift: 0, alphaK: 1 };
  /** Survivors' drawn positions this frame, by the model's player order (`playerAt`). */
  private readonly drawnId: (string | null)[] = new Array<string | null>(PLAN_PLAYERS).fill(null);
  private readonly drawnX = new Float32Array(PLAN_PLAYERS);
  private readonly drawnY = new Float32Array(PLAN_PLAYERS);
  private nDrawn = 0;
  private readonly chosen: Uint8Array;
  private readonly bestId: Int32Array;
  private readonly bestKey: Float64Array;
  private readonly zGen: Int16Array;
  private frame = 0;
  private readonly radiusByType: Float32Array;
  /** This frame's zombie body alpha (ZombieView: 0 = not drawn; the fog edge fades it). */
  private alphaOf: (id: number) => number = () => 0;
  private readonly isDrawn = (id: number): boolean => this.alphaOf(id) > 0;
  private nowMs = 0;
  private readonly isFading = (id: number): boolean => this.plan.fading(zombieKey(id), this.nowMs);
  /** Review L4: the survivor id each plan key showed last (a key is the model's player index). */
  private readonly keyId: (string | null)[] = new Array<string | null>(PLAN_PLAYERS).fill(null);
  /** Zombies shown this frame (tests, perf overlay). */
  zombiesShown = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    balance: Balance,
    zombieCapacity: number,
    private readonly sources: StatusSources = worldStatusSources,
    zombieRadiusByType?: Float32Array,
  ) {
    this.model = new StatusModel(balance, zombieCapacity);
    this.zombieCap = halfCap(balance.controls.fx.maxZombieStatusIcons);
    const bodies = SURVIVORS + 1 + this.zombieCap;
    this.plan = new StatusIconPlan(PLAN_PLAYERS + 1 + zombieCapacity, bodies * STATUS_MAX_SHOWN);
    this.chosen = new Uint8Array(zombieCapacity);
    this.bestId = new Int32Array(Math.max(1, this.zombieCap));
    this.bestKey = new Float64Array(Math.max(1, this.zombieCap));
    this.zGen = new Int16Array(zombieCapacity).fill(-1);
    this.radiusByType = zombieRadiusByType ?? new Float32Array(8).fill(0.3);
    this.ready = fxAtlasReady(scene, "status") && this.cacheFrames();
    if (!this.ready) return;
    this.hi = new IconLayer(scene, SURVIVORS + 1, ABOVE_DARK.status);
    this.lo = new IconLayer(scene, Math.max(1, this.zombieCap), ZOMBIE_ICON_DEPTH);
  }

  /** Online: the scene's flame cones for this frame (B3). */
  get clientSources(): ClientStatusSources | null {
    return this.sources.online ? (this.sources as ClientStatusSources) : null;
  }

  private cacheFrames(): boolean {
    const o = { x: 0.5, y: 0.5 };
    const names: string[] = [F.badge, F.star, F.swirl, ...F.flame, F.drop, F.splash, F.chevron, F.jawTop, F.jawBot, F.heart, F.plus, F.shield, ...F.sheen];
    for (const name of names) {
      const f: FxFrame | null = fxFrame("status", name);
      if (!f) return false;
      cropOrigin(f, o);
      this.frames.set(name, { name, kw: f.sw > 0 ? f.w / f.sw : 1, kh: f.sh > 0 ? f.h / f.sh : 1, ox: o.x, oy: o.y });
    }
    return true;
  }

  /** Start of a frame (before the scene's per-player loop): forget last frame's survivor positions and cones. */
  beginFrame(): void {
    this.nDrawn = 0;
    const cs = this.clientSources;
    if (cs) cs.coneCount = 0;
  }

  /** A survivor's drawn position this frame (the scene's player loop; bodies not given show no icons). */
  playerAt(id: string, x: number, y: number): void {
    if (this.nDrawn >= PLAN_PLAYERS) return;
    this.drawnId[this.nDrawn] = id;
    this.drawnX[this.nDrawn] = x;
    this.drawnY[this.nDrawn] = y;
    this.nDrawn++;
  }

  /** Online B3: a flamer's cone this frame (player slot 0–3; the weapon's flame stats). */
  flameCone(slot: number, ox: number, oy: number, dirX: number, dirY: number, reachM: number, coneDeg: number, pulseS: number, igniteS: number, ownerId: string): void {
    const cs = this.clientSources;
    if (!cs || cs.coneCount >= MAX_FLAME_CONES) return;
    cs.setCone(cs.coneCount++, slot, ox, oy, dirX, dirY, reachM, coneDeg, pulseS, igniteS, ownerId);
  }

  /**
   * The frame: the model, the zombie cap (every 8 frames), the plan, the sprites. `zx` / `zy` are the zombies' drawn
   * positions (the ZombieView's), `drawn(id)` whether a zombie's body is drawn (fog, blackout); the boss at (bx, by).
   */
  update(world: Readonly<World>, nowMs: number, subTick: number, zx: ArrayLike<number>, zy: ArrayLike<number>, drawnAlpha: (id: number) => number, bx: number, by: number, camX: number, camY: number): void {
    const m = this.model;
    m.update(world, this.sources);
    const z = world.zombies;
    this.alphaOf = drawnAlpha;
    this.nowMs = nowMs;
    if (this.frame++ % CAP_EVERY_FRAMES === 0) pickZombieIcons(z.aliveIds, z.aliveCount, z.type, zx, zy, m.zMask, this.isDrawn, camX, camY, this.zombieCap, this.chosen, this.bestId, this.bestKey, this.isFading);
    if (!this.ready) return;
    const plan = this.plan;
    plan.begin();
    const b = this.body;
    // Survivors (always; at their drawn position).
    for (let i = 0; i < PLAN_PLAYERS; i++) {
      const r = i < m.playerCount ? m.players[i] : undefined;
      // Review L4: a key whose survivor changed (someone left: the list moved up) or that is empty forgets at once.
      const id = r ? r.id : null;
      if (this.keyId[i] !== id) {
        this.keyId[i] = id;
        plan.forget(i);
      }
      if (!r) continue;
      let k = -1;
      for (let j = 0; j < this.nDrawn; j++) if (this.drawnId[j] === r.id) k = j;
      if (k < 0) {
        plan.forget(i);
        continue;
      }
      b.key = i;
      b.mask = r.mask;
      b.left = r.left;
      b.total = r.total;
      b.base = 0;
      b.revive = r.reviveNeed > 0 ? Math.min(1, r.reviveTicks / r.reviveNeed) : 0;
      b.x = this.drawnX[k] as number;
      b.y = this.drawnY[k] as number;
      b.radiusM = r.radiusM;
      b.scale = 1;
      b.lift = r.has(STATUS.DOWNED) ? DOWNED_LABEL_LIFT_M : 0;
      plan.body(b, nowMs, subTick);
      b.lift = 0;
    }
    // The Behemoth (always; × 1.5).
    const boss = m.boss;
    b.key = BOSS_KEY;
    b.mask = boss.mask;
    b.left = boss.left;
    b.total = boss.total;
    b.base = 0;
    b.revive = 0;
    b.x = bx;
    b.y = by;
    b.radiusM = Math.max(boss.radiusM, BOSS_TOP_M); // over the drawn body, not its hit circle
    b.scale = BOSS_ICON_SCALE;
    plan.body(b, nowMs, subTick);
    // Zombies: the cap's choice, drawn only (Q2 A); a new zombie in a slot starts clean; out of the choice: gone at once.
    let shown = 0;
    b.left = m.zLeft;
    b.total = m.zTotal;
    b.revive = 0;
    b.scale = 1;
    for (let k = 0; k < z.aliveCount; k++) {
      const id = z.aliveIds[k] as number;
      const key = zombieKey(id);
      const gen = z.generation[id] as number;
      if (this.zGen[id] !== gen) {
        this.zGen[id] = gen;
        plan.forget(key);
      }
      const alpha = this.alphaOf(id);
      if (this.chosen[id] !== 1 || alpha <= 0) {
        plan.forget(key); // out of the cap or not drawn: gone at once (a status that just ended fades: review L2)
        continue;
      }
      b.key = key;
      b.mask = m.zMask[id] as number;
      b.base = id * STATUS_COUNT;
      b.x = zx[id] as number;
      b.y = zy[id] as number;
      b.radiusM = this.radiusByType[z.type[id] as number] ?? 0.3;
      b.alphaK = alpha; // review L6: fades with its body at the fog edge
      const before = plan.count;
      plan.body(b, nowMs, subTick);
      b.alphaK = 1;
      if (plan.count > before) shown++;
    }
    this.zombiesShown = shown;
    this.draw();
  }

  /** The plan → sprites and rings. */
  private draw(): void {
    const hi = this.hi as IconLayer;
    const lo = this.lo as IconLayer;
    hi.clear();
    lo.clear();
    const p = this.plan;
    for (let j = 0; j < p.count; j++) {
      const layer = p.key[j] as number > BOSS_KEY ? lo : hi;
      const badges = layer.badges;
      const glyphs = layer.glyphs;
      const g = layer.rings;
      const s = p.status[j] as number;
      const x = p.x[j] as number;
      const y = p.y[j] as number;
      const pop = p.pop[j] as number;
      const k = (0.6 + 0.4 * (1 - Math.pow(1 - pop, 3))) * (p.scale[j] as number);
      const al = p.alpha[j] as number;
      if (al <= 0) continue;
      const B = BADGE_M * k;
      const u = B / BADGE_M;
      const t = p.ageS[j] as number;
      this.put(badges, F.badge, x, y, B * 1.12, 0, al);
      switch (s) {
        case STATUS.STUNNED: {
          this.put(glyphs, F.swirl, x, y, B, -t * Math.PI, al * 0.4);
          for (let i = 0; i < 3; i++) {
            const ang = t * Math.PI * 2 + (i * Math.PI * 2) / 3;
            const front = 0.5 + 0.5 * Math.sin(ang);
            this.put(glyphs, F.star, x + Math.cos(ang) * 0.17 * u, y + Math.sin(ang) * 0.09 * u, B * (0.42 + 0.16 * front), ang * 0.5, al * (0.6 + 0.4 * front));
          }
          break;
        }
        case STATUS.BURNING: {
          const f = ((t / 0.5) % 1) * 3;
          const i0 = Math.floor(f) % 3;
          const w = f - Math.floor(f);
          this.put(glyphs, F.flame[i0] as string, x, y, B * 1.3, 0, al * (1 - w));
          this.put(glyphs, F.flame[(i0 + 1) % 3] as string, x, y, B * 1.3, 0, al * w);
          break;
        }
        case STATUS.ACID: {
          const ph = (t / 0.8) % 1;
          const fall = Math.min(1, ph / 0.7);
          this.put(glyphs, F.drop, x, y + (-0.08 + 0.13 * fall * fall) * u, B * 0.9, 0, al * (1 - Math.max(0, ph - 0.7) / 0.3));
          if (ph > 0.65) this.put(glyphs, F.splash, x, y + 0.13 * u, B * (0.45 + (0.4 * (ph - 0.65)) / 0.35), 0, al * (1 - (ph - 0.65) / 0.35));
          break;
        }
        case STATUS.SLOWED: {
          for (let i = 0; i < 2; i++) {
            const ph = (t + i * 0.5) % 1;
            this.put(glyphs, F.chevron, x + (0.1 - 0.2 * ph) * u, y, B * 0.9, 0, al * Math.sin(ph * Math.PI));
          }
          break;
        }
        case STATUS.TRAPPED: {
          const c = 0.5 + 0.5 * Math.cos((t / 0.5) * Math.PI * 2);
          const gap = (0.02 + 0.05 * c) * u;
          this.put(glyphs, F.jawTop, x, y - gap, B * 1.05, 0, al);
          this.put(glyphs, F.jawBot, x, y + gap, B * 1.05, 0, al);
          break;
        }
        case STATUS.DOWNED: {
          const ph = t % 1;
          const beat = Math.exp(-Math.pow((ph - 0.1) / 0.06, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.3) / 0.06, 2));
          this.put(glyphs, F.heart, x, y, B * (0.92 + 0.1 * beat), 0, al * (0.6 + 0.4 * beat));
          break;
        }
        case STATUS.HEALING: {
          const ph = t % 1;
          this.put(glyphs, F.plus, x, y + (0.08 - 0.18 * ph) * u, B * (0.62 + 0.16 * (1 - ph)), 0, al * Math.sin(ph * Math.PI));
          break;
        }
        case STATUS.PROTECTED: {
          this.put(glyphs, F.shield, x, y, B * 0.98, 0, al * 0.9);
          const ph = (t / 1.2) % 1;
          if (ph < 0.5) this.put(glyphs, F.sheen[Math.min(5, Math.floor((ph / 0.5) * 6))] as string, x, y, B * 0.98, 0, al * 0.8);
          break;
        }
      }
      // The ring: a dim track and the time left (none for a zone status; DOWNED always, with the revive ring outside).
      const ring = p.ring[j] as number;
      if (ring < 0 && s !== STATUS.DOWNED) continue;
      const r = (B / 2) * 0.98;
      const col = RING_COLOUR[s] as number;
      g.lineStyle(0.045 * k, col, 0.22 * al);
      g.strokeCircle(x, y, r);
      if (ring > 0) {
        g.lineStyle(0.045 * k, col, 0.95 * al);
        g.beginPath();
        g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + ring * Math.PI * 2, false);
        g.strokePath();
      }
      const rev = p.revive[j] as number;
      if (s === STATUS.DOWNED && rev > 0) {
        g.lineStyle(0.06 * k, 0xffffff, al);
        g.beginPath();
        g.arc(x, y, r + 0.07 * k, -Math.PI / 2, -Math.PI / 2 + rev * Math.PI * 2, false);
        g.strokePath();
      }
    }
  }

  /** One picture: `sizeM` = the full picture's side in metres (cropped frames keep their place via `cropOrigin`). */
  private put(pool: SpritePool, name: string, x: number, y: number, sizeM: number, rot: number, alpha: number): void {
    if (alpha <= 0.002) return;
    const f = this.frames.get(name);
    if (!f) return;
    pool.take(name).setOrigin(f.ox, f.oy).setPosition(x, y).setDisplaySize(sizeM * f.kw, sizeM * f.kh).setRotation(rot).setAlpha(alpha);
  }

  /** Game objects in use (AC 5 budget; tests). */
  get liveObjects(): number {
    return (this.hi?.live ?? 0) + (this.lo?.live ?? 0);
  }

  destroy(): void {
    this.hi?.destroy();
    this.lo?.destroy();
  }
}

/**
 * Zombies' icons: under the darkness (`DARKNESS_DEPTH` 11.7) and the fog (11.65), above every other world depth (≤ 11.62), so a
 * blackout darkens them exactly like the body they sit over (a lit zombie's read; one in the dark gives nothing away).
 */
const ZOMBIE_ICON_DEPTH = 11.64; // review L6: under the fog (FOG_DEPTH 11.65) too

/** One depth's pools: badges, glyphs (ADD) and one ring Graphics (ADD), for `bodies` × 3 icons. */
class IconLayer {
  readonly badges: SpritePool;
  readonly glyphs: SpritePool;
  readonly rings: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, bodies: number, depth: number) {
    const tex = fxTextureKey("status");
    this.badges = new SpritePool(scene, bodies * STATUS_MAX_SHOWN, tex, depth, "normal");
    this.glyphs = new SpritePool(scene, bodies * STATUS_MAX_SHOWN * 2 + GLYPHS_PER_ICON * 2, tex, depth + 0.0005, "add");
    this.rings = scene.add.graphics().setDepth(depth + 0.001).setBlendMode(Phaser.BlendModes.ADD);
  }

  clear(): void {
    this.badges.releaseAll();
    this.glyphs.releaseAll();
    this.rings.clear();
  }

  get live(): number {
    return this.badges.live + this.glyphs.live;
  }

  destroy(): void {
    this.badges.destroy();
    this.glyphs.destroy();
    this.rings.destroy();
  }
}
