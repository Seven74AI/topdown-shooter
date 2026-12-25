import * as Phaser from "phaser";
import { MUZZLE_OFFSET_M, TORCH_CONE_DEG, shotBlockT, type Balance, type World } from "@topdown/shared";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import type { ColdAir } from "./coldAir";
import { JET_SMOKE, jetSmoke } from "./firefighterPlan";
import { ATLAS_FIREFX, FIRE_FLAME_FRAMES, FX_FIRE_LIGHT, ensureFireFxAtlas } from "./city/fireFxAtlas";
import { FLAME_TINTS, FLAME_STEPS, FLAME_VARIANTS } from "./city/fireSprites";
import { fireFlicker } from "./city/fireParticles";
import { FLAME_STYLE, FlameJets, type FlameStyle, type JetDraw } from "./flameJet";
import { guardTextures } from "./city/canvasTexture";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { FrameLayer } from "./fx/frameLayer";
import type { FxFrame } from "./fx/fxKitCore";
import { FIRE_FRAMES, FIRE_FX_FAMILY, FR, PILOT_M, STREAM_POOL_ALPHA, WISPS, flameF, layoutWisps, streamStepA } from "./fireLook";

/**
 * Story 5.4: the flame streams and the burning zombies (AC 7c/7d), pooled Phaser 4 images from the
 * 4.12 fire atlas (`atlas_firefx`, additive flames: no new texture). Per frame: `begin`, one
 * `flamer` per player who is flaming (`FlameCues`), `zombies`, `end`. No allocation per frame.
 *
 * - Streams: one shared particle pool (`combat.json › fx.maxFlameParticles`) + one ground glow per
 *   flamer stretched along the cone; each particle's ray is cut at the first shot blocker on the
 *   mirror World (the sim's `shotBlockT`), so cars visibly stop the fire where they stop the damage.
 * - Burning zombies: up to `fx.maxBurningZombieFx` (nearest the camera first), two flickering
 *   flames on each body (the burning-body look of 4.12, cheaper per body: no glow sprite).
 */
const FLAME_DEPTH = 10.25;
const GLOW_DEPTH = 4.6;
const ZFLAME_DEPTH = 6.2;
/** Flames per burning zombie, and their size (× the body radius). Two (no glow sprite): fill rate on phones (stress run). */
const ZFLAMES = 2;
const ZFLAME_R = 1.5;
/** The drawn nozzle sits this far past the sim's muzzle (the FT art's nozzle at 2.25 r). */
const NOZZLE_PAST_MUZZLE_M = 0.4;
/** Ground glow alpha under a stream. */
const STREAM_GLOW_ALPHA = 0.38;
const MAX_FLAMERS = 4;
/** Story 9.17 (FS-A): the soot wisps rise under the zombies (4.5); the pilot light sits on the stream. */
const WISP_DEPTH = 4.4;
const PILOT_DEPTH = FLAME_DEPTH + 0.01;

export class FlameView {
  /**
   * Story 9.17 (9.6 B2): true = FS-A from the `fire` atlas this run (fuel burning white → amber → red-brown, FS2's
   * blue-white core, a pilot light, a warm floor pool, soot wisps); false = today's streams. Asked once, here. The
   * burning zombies keep today's look (not on the page).
   */
  readonly atlas: boolean;
  private readonly flameL: FrameLayer | null = null;
  private readonly poolL: FrameLayer | null = null;
  private readonly pilotL: FrameLayer | null = null;
  private readonly wispL: FrameLayer | null = null;
  /** Per flamer slot: when it started and last fired (s), and its stream's end, aim, length and width (the wisps). */
  private readonly wFrom = new Float64Array(MAX_FLAMERS).fill(-1e9);
  private readonly wTo = new Float64Array(MAX_FLAMERS).fill(-1e9);
  private readonly wGeo = new Float32Array(MAX_FLAMERS * 6);
  /** Story 15.5: the Firefighters' cold air: fire in it is drawn as smoke. */
  cold: ColdAir | null = null;
  private readonly smoke: Phaser.GameObjects.Image[] = [];
  private smokes = 0;
  private readonly jets: FlameJets;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly shownFrame: Int8Array;
  private readonly glows: Phaser.GameObjects.Image[] = [];
  /** Burning-zombie slots drawn last frame (the rest are hidden). */
  private zShown = 0;
  private readonly zFlames: Phaser.GameObjects.Image[] = [];
  private readonly zPick: Int32Array;
  private readonly zD2: Float32Array;
  private flamers = 0;
  private dt = 0;
  private t = 0;
  private world: Readonly<World> | null = null;
  private readonly d: JetDraw = { x: 0, y: 0, w: 0, h: 0, rot: 0, alpha: 0, tint: 0, frame: 0 };
  private readonly rate: number;
  private readonly maxZ: number;
  private readonly clip = (x0: number, y0: number, x1: number, y1: number): number => (this.world ? shotBlockT(this.world, x0, y0, x1, y1) : -1);

  constructor(private readonly scene: Phaser.Scene, balance: Balance, low = false) {
    guardTextures("ensureFireFxAtlas", () => ensureFireFxAtlas(scene));
    const fx = balance.combat.fx;
    const cap = low ? fx.maxFlameParticles >> 1 : fx.maxFlameParticles;
    this.rate = low ? fx.flameParticlesPerS / 2 : fx.flameParticlesPerS;
    this.maxZ = fx.maxBurningZombieFx;
    this.jets = new FlameJets(cap);
    this.shownFrame = new Int8Array(cap).fill(-1);
    const img = (frame: string, depth: number): Phaser.GameObjects.Image =>
      scene.add.image(0, 0, ATLAS_FIREFX, frame).setDepth(depth).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    this.atlas = fxAtlasReady(scene, FIRE_FX_FAMILY);
    if (this.atlas) {
      const meta: (FxFrame | null)[] = FIRE_FRAMES.map((n) => fxFrame(FIRE_FX_FAMILY, n));
      const key = fxTextureKey(FIRE_FX_FAMILY);
      this.flameL = new FrameLayer(scene, key, FIRE_FRAMES, meta, FLAME_DEPTH, true, cap);
      this.poolL = new FrameLayer(scene, key, FIRE_FRAMES, meta, GLOW_DEPTH, true, MAX_FLAMERS);
      this.pilotL = new FrameLayer(scene, key, FIRE_FRAMES, meta, PILOT_DEPTH, true, MAX_FLAMERS);
      this.wispL = new FrameLayer(scene, key, FIRE_FRAMES, meta, WISP_DEPTH, false, MAX_FLAMERS * WISPS);
    } else {
      for (let i = 0; i < cap; i++) this.imgs.push(img(FIRE_FLAME_FRAMES[0] as string, FLAME_DEPTH));
      for (let i = 0; i < MAX_FLAMERS; i++) this.glows.push(img(FX_FIRE_LIGHT, GLOW_DEPTH));
    }
    for (let i = 0; i < this.maxZ; i++) {
      for (let k = 0; k < ZFLAMES; k++) this.zFlames.push(img(FIRE_FLAME_FRAMES[k % FLAME_VARIANTS] as string, ZFLAME_DEPTH));
    }
    this.zPick = new Int32Array(Math.max(1, this.maxZ));
    this.zD2 = new Float32Array(Math.max(1, this.maxZ));
  }

  /** Start of a frame (`dtS` 0 while paused; `tS` the view clock in s). */
  begin(dtS: number, tS: number, world: Readonly<World>): void {
    this.dt = dtS;
    this.t = tS;
    this.world = world;
    this.flamers = 0;
  }

  /**
   * A player flaming with `weapon` this frame, drawn at (x, y) aiming along the unit (dirX, dirY).
   * The cone's apex is the sim's muzzle (radius + 0.1 m), its reach and angle the weapon's balance.
   */
  flamer(balance: Balance, weapon: string, x: number, y: number, radiusM: number, dirX: number, dirY: number): void {
    const w = balance.weapons[weapon];
    if (!w || w.kind !== "flame" || this.flamers >= MAX_FLAMERS) return;
    const k = this.flamers++;
    const muzzleM = radiusM + MUZZLE_OFFSET_M;
    const ox = x + dirX * muzzleM;
    const oy = y + dirY * muzzleM;
    const half = ((w.coneDeg / 2) * Math.PI) / 180;
    const style: FlameStyle = w.coneDeg >= TORCH_CONE_DEG ? FLAME_STYLE.TORCH : FLAME_STYLE.JET; // FS2 wide torch, FS1 narrow jet
    this.jets.emit(k, this.dt, this.rate, style, ox, oy, dirX, dirY, w.rangeM, half, NOZZLE_PAST_MUZZLE_M, this.clip, muzzleM);
    // the floor glow along the cone, stopped at a car on the axis (as the flames are)
    const t = this.clip(ox, oy, ox + dirX * w.rangeM, oy + dirY * w.rangeM);
    const free = t >= 0 ? t * w.rangeM : w.rangeM;
    const len = this.cold ? Math.max(0, this.cold.reach(x, y, dirX, dirY, muzzleM + free) - muzzleM) : free; // Story 15.5: and at the cold air
    const wide = Math.max(0.8, 2 * len * Math.tan(half));
    if (this.poolL && this.pilotL) {
      // FS-A: the floor glow a warm pool along the cone, a pilot light at the nozzle; the wisps' source kept for 0.8 s
      this.poolL.put(FR.pool, ox + dirX * len * 0.5, oy + dirY * len * 0.5, len * 1.1, wide * 1.05, Math.atan2(dirY, dirX), STREAM_POOL_ALPHA * fireFlicker(this.t, k * 1.7));
      this.pilotL.put(FR.flash, ox + dirX * NOZZLE_PAST_MUZZLE_M, oy + dirY * NOZZLE_PAST_MUZZLE_M, PILOT_M, -1, this.t * 5, 0.5 + 0.2 * fireFlicker(this.t * 2, k));
      if (this.t - (this.wTo[k] as number) > 0.1) this.wFrom[k] = this.t;
      this.wTo[k] = this.t;
      const o = k * 6;
      this.wGeo[o] = ox + dirX * len * 0.8;
      this.wGeo[o + 1] = oy + dirY * len * 0.8;
      this.wGeo[o + 2] = dirX;
      this.wGeo[o + 3] = dirY;
      this.wGeo[o + 4] = len;
      this.wGeo[o + 5] = wide;
      return;
    }
    const g = this.glows[k] as Phaser.GameObjects.Image;
    g.setPosition(ox + dirX * len * 0.55, oy + dirY * len * 0.55)
      .setDisplaySize(len * 1.15, wide * 1.1)
      .setRotation(Math.atan2(dirY, dirX))
      .setTint(0xff9a40)
      .setAlpha(STREAM_GLOW_ALPHA * fireFlicker(this.t, k * 1.7))
      .setVisible(true);
  }

  /** Burning zombies (the pool's `igniteTicks` > 0; online the horde's burning bit), nearest (cx, cy) first. */
  zombies(world: Readonly<World>, alpha: number, cx: number, cy: number): void {
    const z = world.zombies;
    const cap = this.maxZ;
    let n = 0;
    for (let k = 0; k < z.aliveCount; k++) {
      const id = z.aliveIds[k] as number;
      if (!z.igniteTicks[id]) continue;
      const dx = (z.x[id] as number) - cx;
      const dy = (z.y[id] as number) - cy;
      const d2 = dx * dx + dy * dy;
      if (n < cap) {
        this.zPick[n] = id;
        this.zD2[n++] = d2;
        continue;
      }
      // replace the farthest picked one (cap is small)
      let far = 0;
      for (let j = 1; j < n; j++) if ((this.zD2[j] as number) > (this.zD2[far] as number)) far = j;
      if (d2 < (this.zD2[far] as number)) {
        this.zPick[far] = id;
        this.zD2[far] = d2;
      }
    }
    const radius = world.balance.zombies.types.walker?.radiusM ?? 0.35;
    for (let j = n; j < this.zShown; j++) for (let f = 0; f < ZFLAMES; f++) (this.zFlames[j * ZFLAMES + f] as Phaser.GameObjects.Image).setVisible(false);
    this.zShown = n;
    for (let j = 0; j < n; j++) {
      const id = this.zPick[j] as number;
      const x = (z.prevX[id] as number) + ((z.x[id] as number) - (z.prevX[id] as number)) * alpha;
      const y = (z.prevY[id] as number) + ((z.y[id] as number) - (z.prevY[id] as number)) * alpha;
      const ph = id * 2.399;
      for (let f = 0; f < ZFLAMES; f++) {
        const img = this.zFlames[j * ZFLAMES + f] as Phaser.GameObjects.Image;
        const a = ph + f * 2.1;
        const fl = fireFlicker(this.t * 1.3, a);
        const s = radius * ZFLAME_R * (0.75 + 0.35 * fl);
        const step = Math.floor(((this.t * 2.2 + f * 0.31 + id * 0.07) % 1) * (FLAME_STEPS - 4)) + 2;
        img
          .setPosition(x + Math.cos(a + this.t * 1.7) * radius * 0.45, y + Math.sin(a + this.t * 1.7) * radius * 0.45 - s * 0.25)
          .setDisplaySize(s, s * 0.7)
          .setRotation(-Math.PI / 2 + Math.sin(this.t * 6 + a) * 0.25)
          .setTint(FLAME_TINTS[step] as number)
          .setAlpha(0.85 * fl)
          .setVisible(true);
      }
    }
  }

  /** End of a frame: ages the particles, draws them, hides the unused flamer glows. */
  end(): void {
    if (this.flameL) {
      this.endAtlas(this.flameL);
      this.endSmoke();
      return;
    }
    for (let k = this.flamers; k < MAX_FLAMERS; k++) {
      const g = this.glows[k] as Phaser.GameObjects.Image;
      if (g.visible) g.setVisible(false);
    }
    const J = this.jets;
    J.step(this.dt);
    const d = this.d;
    for (let i = 0; i < J.cap; i++) {
      const img = this.imgs[i] as Phaser.GameObjects.Image;
      if (!J.draw(i, this.t, d) || this.smothered(i, d)) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      if (this.shownFrame[i] !== d.frame) {
        this.shownFrame[i] = d.frame;
        img.setFrame(FIRE_FLAME_FRAMES[d.frame] as string);
      }
      img.setPosition(d.x, d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha).setTint(d.tint);
      if (!img.visible) img.setVisible(true);
    }
    this.endSmoke();
    this.world = null;
  }

  /** Story 15.5: a stream particle past the edge of the cold air is a puff of smoke, thinner the farther it is; nothing flies on behind it. */
  private smothered(i: number, d: Readonly<JetDraw>): boolean {
    const deep = this.cold ? this.cold.jetDepth(this.jets.px[i] as number, this.jets.py[i] as number, d.x, d.y) : 0;
    if (deep <= 0) return false;
    const a = jetSmoke(deep) * Math.min(1, 2 * d.alpha);
    if (a > 0) {
      let img = this.smoke[this.smokes];
      if (!img) {
        img = this.scene.add.image(0, 0, ATLAS_FX, FX_DUST).setDepth(FLAME_DEPTH).setTint(JET_SMOKE.tint);
        this.smoke.push(img);
      }
      this.smokes++;
      img.setPosition(d.x, d.y).setDisplaySize(d.h * JET_SMOKE.size, d.h * JET_SMOKE.size).setAlpha(a).setVisible(true);
    }
    return true;
  }
  private endSmoke(): void {
    for (let i = this.smokes; i < this.smoke.length && this.smoke[i]?.visible; i++) this.smoke[i]?.setVisible(false);
    this.smokes = 0;
  }

  /** Story 9.17 (FS-A): the stream in take A's pictures, then the pools, pilots and wisps of this frame. */
  private endAtlas(flameL: FrameLayer): void {
    const J = this.jets;
    J.step(this.dt);
    const d = this.d;
    for (let i = 0; i < J.cap; i++) {
      if (!J.draw(i, this.t, d) || this.smothered(i, d)) continue;
      const step = d.step ?? 0;
      const f = step < 0 ? FR.torch0 + (d.frame & 3) : flameF(streamStepA(step), d.frame);
      flameL.put(f, d.x, d.y, d.w * 1.08, d.h * 1.1, d.rot, d.alpha);
    }
    const wl = this.wispL as FrameLayer;
    for (let k = 0; k < MAX_FLAMERS; k++) {
      const o = k * 6;
      layoutWisps(this.t, this.wFrom[k] as number, this.wTo[k] as number, this.wGeo[o] as number, this.wGeo[o + 1] as number, this.wGeo[o + 2] as number, this.wGeo[o + 3] as number, this.wGeo[o + 4] as number, this.wGeo[o + 5] as number, wl);
    }
    flameL.end();
    (this.poolL as FrameLayer).end();
    (this.pilotL as FrameLayer).end();
    wl.end();
    this.world = null;
  }

  /** Live stream particles (browser checks and the stress run read it). */
  particleCount(): number {
    return this.jets.n;
  }

  destroy(): void {
    this.flameL?.destroy();
    this.poolL?.destroy();
    this.pilotL?.destroy();
    this.wispL?.destroy();
    for (const i of this.imgs) i.destroy();
    for (const i of this.smoke) i.destroy();
    for (const i of this.glows) i.destroy();
    for (const i of this.zFlames) i.destroy();
    this.imgs.length = 0;
  }
}
