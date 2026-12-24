import * as Phaser from "phaser";
import type { ProjectilePool } from "@topdown/shared";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { cropOrigin, type FxFrame } from "./fx/fxKitCore";
import { anchorOrigin } from "./FxPartsView";
import { GUNFIRE_FAMILY, TR, gf, tailNowM } from "./gunFx";

const STREAK_M = 0.6;
const STREAK_W_M = 0.07;
const COLOR = 0xffd27a;
/** Story 3.6: turret shots (a projectile with a building id) are cyan, shorter and thinner. */
const TURRET_COLOR = 0x6fe3ff;
const TURRET_STREAK_SCALE = 0.7;
/** Story 5.3: a pellet is a short, hotter streak (8 of them read as one spray). */
const PELLET_COLOR = 0xffe7b0;
const LOOK_GUN = 0;
const LOOK_TURRET = 1;
const LOOK_PELLET = 2;
/** Story 9.16: a slot whose round moved this far between two frames holds a new round (the old one ended). */
const NEW_ROUND_JUMP_M = 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Story 9.16 (TR-G): the photoreal round's frames (looked up once). */
interface RoundFrames {
  head: [string, string];
  tail: [string, string];
  headO: [number, number, number, number];
  tailO: [number, number, number, number];
  headSw: number;
  tailSw: number;
  tailSh: number;
}

function roundFrames(lookup: (name: string) => FxFrame | null): RoundFrames | null {
  const hg = lookup(gf("round_head_gun"));
  const ht = lookup(gf("round_head_turret"));
  const tg = lookup(gf("round_tail_gun"));
  const tt = lookup(gf("round_tail_turret"));
  if (!hg || !ht || !tg || !tt) return null;
  const o = { x: 0.5, y: 0.5 };
  const h0 = cropOrigin(hg, o);
  const hgo = [h0.x, h0.y] as const;
  const h1 = cropOrigin(ht, o);
  const hto = [h1.x, h1.y] as const;
  // the tail's head end (its right edge) sits on the round
  const t0 = anchorOrigin(tg, 1, 0.5, o);
  const tgo = [t0.x, t0.y] as const;
  const t1 = anchorOrigin(tt, 1, 0.5, o);
  const tto = [t1.x, t1.y] as const;
  return {
    head: [gf("round_head_gun"), gf("round_head_turret")],
    tail: [gf("round_tail_gun"), gf("round_tail_turret")],
    headO: [hgo[0], hgo[1], hto[0], hto[1]],
    tailO: [tgo[0], tgo[1], tto[0], tto[1]],
    headSw: hg.sw,
    tailSw: tg.sw,
    tailSh: tg.sh,
  };
}

/**
 * Pooled bullet streaks, one per projectile slot, interpolated with alpha. Takes a projectile pool as
 * input (local mode reads the World; Epic 2 can feed a cosmetic pool spawned from `weapon.fired`).
 *
 * Story 9.16 (TR-G, AC 3): when the `gunfire` atlas was ready at this view's creation (asked once, 9.6 B2), every
 * slot is a white-hot head (0.09 m, ADD) at the round's interpolated position + a thin tail one frame's travel long
 * (speed / 60: 1 m for guns at 60 m/s, 0.67 m for the turret at 40 m/s), amber for players, cyan for the turret,
 * pellets the same head with a thinner, dimmer tail; the tail grows to full length over its first metre so it never
 * starts behind the muzzle. Two images per slot (lazily made, pool size = the projectile pool's). When a pellet's
 * slot ends, `onPelletEnd(x, y)` (SG-G's dust kick where it stopped). Otherwise today's streaks for the whole run.
 */
export class ProjectileView {
  private readonly streaks: (Phaser.GameObjects.Rectangle | undefined)[] = [];
  private readonly heads: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly tails: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly shownFrame: Int32Array;
  /**
   * Per slot: the look drawn (the look changes only when a slot's kind does): `LOOK_GUN`, `LOOK_TURRET`,
   * or `LOOK_PELLET` (Story 5.3: a pellet gun's short streak, same pool, no new object per pellet).
   */
  private readonly look: Uint8Array;
  private frame = 0;
  /** Story 9.16: per slot, where its round started, where it was last drawn and its direction. */
  private readonly ox: Float32Array;
  private readonly oy: Float32Array;
  private readonly lastX: Float32Array;
  private readonly lastY: Float32Array;
  private readonly lastDx: Float32Array;
  private readonly lastDy: Float32Array;
  private readonly rf: RoundFrames | null;
  /** True: the photoreal rounds this run. */
  readonly photo: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    capacity: number,
    /** Story 5.3: streak length scale by weapon index (`streakScales`); absent = every gun shot full length. */
    private readonly weaponScale: Float32Array | null = null,
    /** Story 9.16: a pellet's round ended at (x, y) (photoreal look only). */
    private readonly onPelletEnd: ((x: number, y: number) => void) | null = null,
    /** Story 15.2: a drawn round flew from (x0, y0) to (x1, y1) this frame; `first`: from where it was fired. */
    private readonly onTravel: ((x0: number, y0: number, x1: number, y1: number, first: boolean) => void) | null = null,
    lookup: ((name: string) => FxFrame | null) | null = null,
  ) {
    this.shownFrame = new Int32Array(capacity).fill(-1);
    this.look = new Uint8Array(capacity);
    this.ox = new Float32Array(capacity);
    this.oy = new Float32Array(capacity);
    this.lastX = new Float32Array(capacity);
    this.lastY = new Float32Array(capacity);
    this.lastDx = new Float32Array(capacity);
    this.lastDy = new Float32Array(capacity);
    const ready = lookup !== null || fxAtlasReady(scene, GUNFIRE_FAMILY);
    this.rf = ready ? roundFrames(lookup ?? ((n) => fxFrame(GUNFIRE_FAMILY, n))) : null;
    this.photo = this.rf !== null;
  }

  update(pool: ProjectilePool, alpha: number): void {
    if (this.rf) {
      this.updatePhoto(pool, alpha, this.rf);
      return;
    }
    const f = ++this.frame;
    for (let i = 0; i < pool.aliveCount; i++) {
      const id = pool.aliveIds[i] as number;
      let s = this.streaks[id];
      if (!s) {
        s = this.scene.add.rectangle(0, 0, STREAK_M, STREAK_W_M, COLOR).setOrigin(1, 0.5).setDepth(8);
        this.streaks[id] = s;
        this.look[id] = LOOK_GUN;
      }
      const scale = (pool.building[id] as number) > 0 ? -1 : (this.weaponScale?.[pool.weapon[id] as number] ?? 1);
      const look = scale < 0 ? LOOK_TURRET : scale < 1 ? LOOK_PELLET : LOOK_GUN;
      if (this.look[id] !== look) {
        this.look[id] = look;
        if (look === LOOK_TURRET) s.setFillStyle(TURRET_COLOR).setScale(TURRET_STREAK_SCALE);
        else if (look === LOOK_PELLET) s.setFillStyle(PELLET_COLOR).setScale(scale, 1);
        else s.setFillStyle(COLOR).setScale(1);
      }
      const dx = pool.dirX[id] as number;
      const dy = pool.dirY[id] as number;
      // Rotation every frame: a slot freed and refilled within one frame must not keep the old direction.
      s.setRotation(Math.atan2(dy, dx)).setVisible(true);
      s.setPosition(lerp(pool.prevX[id] as number, pool.x[id] as number, alpha), lerp(pool.prevY[id] as number, pool.y[id] as number, alpha));
      this.shownFrame[id] = f;
    }
    for (let id = 0; id < this.streaks.length; id++) {
      const s = this.streaks[id];
      if (s?.visible && this.shownFrame[id] !== f) s.setVisible(false);
    }
  }

  private updatePhoto(pool: ProjectilePool, alpha: number, rf: RoundFrames): void {
    const f = ++this.frame;
    const tex = fxTextureKey(GUNFIRE_FAMILY);
    for (let i = 0; i < pool.aliveCount; i++) {
      const id = pool.aliveIds[i] as number;
      let h = this.heads[id];
      let t = this.tails[id];
      if (!h || !t) {
        h = this.scene.add.image(0, 0, tex, rf.head[0]).setOrigin(rf.headO[0], rf.headO[1]).setDepth(8.01).setBlendMode(Phaser.BlendModes.ADD);
        t = this.scene.add.image(0, 0, tex, rf.tail[0]).setOrigin(rf.tailO[0], rf.tailO[1]).setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
        this.heads[id] = h;
        this.tails[id] = t;
        this.look[id] = LOOK_GUN;
      }
      const scale = (pool.building[id] as number) > 0 ? -1 : (this.weaponScale?.[pool.weapon[id] as number] ?? 1);
      const look = scale < 0 ? LOOK_TURRET : scale < 1 ? LOOK_PELLET : LOOK_GUN;
      const dx = pool.dirX[id] as number;
      const dy = pool.dirY[id] as number;
      const x = lerp(pool.prevX[id] as number, pool.x[id] as number, alpha);
      const y = lerp(pool.prevY[id] as number, pool.y[id] as number, alpha);
      const was = this.shownFrame[id] === f - 1;
      const jumped = was && (Math.abs(x - (this.lastX[id] as number)) + Math.abs(y - (this.lastY[id] as number)) > NEW_ROUND_JUMP_M || dx * (this.lastDx[id] as number) + dy * (this.lastDy[id] as number) < 0.999);
      if (jumped && this.look[id] === LOOK_PELLET) this.onPelletEnd?.(this.lastX[id] as number, this.lastY[id] as number);
      if (!was || jumped) {
        // a new round in this slot: it starts where the sim spawned it (the tail grows from there)
        this.ox[id] = pool.prevX[id] as number;
        this.oy[id] = pool.prevY[id] as number;
      }
      const first = !was || jumped;
      this.onTravel?.(first ? (this.ox[id] as number) : (this.lastX[id] as number), first ? (this.oy[id] as number) : (this.lastY[id] as number), x, y, first);
      if (this.look[id] !== look || !was) {
        this.look[id] = look;
        const k = look === LOOK_TURRET ? 1 : 0;
        h.setFrame(rf.head[k]).setOrigin(rf.headO[2 * k] as number, rf.headO[2 * k + 1] as number);
        t.setFrame(rf.tail[k]).setOrigin(rf.tailO[2 * k] as number, rf.tailO[2 * k + 1] as number);
        const hm = look === LOOK_PELLET ? TR.pelletHeadM : TR.headM;
        h.setScale(hm / rf.headSw);
        t.setAlpha(look === LOOK_PELLET ? TR.pelletTailAlpha : TR.tailAlpha);
      }
      const travelled = Math.hypot(x - (this.ox[id] as number), y - (this.oy[id] as number));
      const len = tailNowM(pool.speedMps[id] as number, travelled);
      const w = look === LOOK_PELLET ? TR.pelletTailW : TR.tailW;
      h.setPosition(x, y).setVisible(true);
      t.setPosition(x, y)
        .setRotation(Math.atan2(dy, dx))
        .setScale(len / rf.tailSw, w / rf.tailSh)
        .setVisible(len > 0.01);
      this.lastX[id] = x;
      this.lastY[id] = y;
      this.lastDx[id] = dx;
      this.lastDy[id] = dy;
      this.shownFrame[id] = f;
    }
    for (let id = 0; id < this.heads.length; id++) {
      const h = this.heads[id];
      if (!h?.visible || this.shownFrame[id] === f) continue;
      h.setVisible(false);
      this.tails[id]?.setVisible(false);
      // Story 15.2: the rest of its way, to where the simulation ended it
      if (Math.abs((pool.x[id] as number) - (this.lastX[id] as number)) + Math.abs((pool.y[id] as number) - (this.lastY[id] as number)) <= 2 * NEW_ROUND_JUMP_M) this.onTravel?.(this.lastX[id] as number, this.lastY[id] as number, pool.x[id] as number, pool.y[id] as number, false);
      if (this.look[id] === LOOK_PELLET) this.onPelletEnd?.(this.lastX[id] as number, this.lastY[id] as number);
    }
  }

  /** Story 9.16: images visible now (tests, the browser check). */
  get visibleCount(): number {
    let n = 0;
    for (const s of this.streaks) if (s?.visible) n++;
    for (const h of this.heads) if (h?.visible) n++;
    for (const t of this.tails) if (t?.visible) n++;
    return n;
  }

  destroy(): void {
    for (const s of this.streaks) s?.destroy();
    for (const h of this.heads) h?.destroy();
    for (const t of this.tails) t?.destroy();
    this.streaks.length = 0;
    this.heads.length = 0;
    this.tails.length = 0;
  }
}
