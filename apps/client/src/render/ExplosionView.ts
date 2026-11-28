import * as Phaser from "phaser";
import type { Balance, SimEvent } from "@topdown/shared";
import { ATLAS_BLASTFX, BLAST_FLAME_FRAMES, BLAST_SMOKE_FRAMES, FX_BLAST_EMBER, FX_BLAST_FLASH, FX_BLAST_GLOW, FX_DEBRIS, FX_SCORCH, ensureBlastFxAtlas } from "./city/blastFxAtlas";
import { FLAME_TINTS, SMOKE_PALETTES } from "./city/fireSprites";
import { BLAST_TIMES, BlastParticles, Explosions, P_DEBRIS, P_DUST, P_EMBER, P_FLAME, P_SMOKE, STALE_EXPLOSION_S, blastLookFor, type BlastLook, type ParticleDraw } from "./grenadeFx";
import { guardTextures } from "./city/canvasTexture";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { FrameLayer } from "./fx/frameLayer";
import type { FxFrame } from "./fx/fxKitCore";
import { fxLow } from "./fx/fxQuality";
import { EDGE, EX1, EX2_FLASH_R, EX2_RING_GLOW, EX2_RING_GREY, EX2_RING_W_M, FIRE_FRAMES, FIRE_FX_FAMILY, FR, layoutEx1, layoutEx2Particle, setChunkShadowK, type Ex1Sinks, type Ex2Sinks } from "./fireLook";

/**
 * Depths: the scorch on the asphalt (under blood 1 and every body); the ground glow with the other
 * animated lights; smoke and dust below zombies (4.5–5.5: they never hide an approaching zombie, the
 * 4.12 rule); flames, flash and debris over the bodies for their split second; sparks above, below the rain.
 */
const SCORCH_DEPTH = 0.95;
const GLOW_DEPTH = 4.33;
const SMOKE_DEPTH = 4.37;
const FLAME_DEPTH = 9.55;
const FLASH_DEPTH = 9.6;
const RING_DEPTH = 9.62;
const EMBER_DEPTH = 11.62;
const MIN_ALPHA = 0.01;
/** Dust tones (EX2's rolling ring) and debris greys. */
const DUST_TINTS = [0x968068, 0x786e62, 0x645e56, 0x58544e, 0x4c4945, 0x42403e] as const;
const DEBRIS_TINTS = [0x1b1c1f, 0x2a2b2f, 0x3a3c40, 0x111214, 0x4a4c50, 0x8a8e94] as const;
const EDGE_RING_FIREBALL = 0xffb060;
const EDGE_RING_SHOCK = 0xf2eee6;
/** Story 9.17: the atlas look's extra depths (chunk shadows and scorch embers on the ground, chunks under flames, the front under the flash). */
const CHUNK_SHADOW_DEPTH = 0.97;
const SCORCH_GLOW_DEPTH = 0.96;
const CHUNK_DEPTH = 9.54;
const FRONT_DEPTH = 9.58;
/** EX1-G draws per blast: 26 flames, 8 soot, 6 chunks (+ shadows). */
const EX1_FLAMES = 26;
const EX1_SMOKE = 8;
const EX1_CHUNKS = 6;
/** How long a shockwave's per-blast layers last (the scorch embers die in 1.5 s). */
const EX2_LIFE_S = 1.52;

/** Story 9.17: the atlas look's layers (one per depth / blend). */
interface Layers extends Ex1Sinks, Ex2Sinks {
  scorch: FrameLayer;
  scorchGlow: FrameLayer;
  pool: FrameLayer;
  smoke: FrameLayer;
  chunkShadow: FrameLayer;
  chunk: FrameLayer;
  flame: FrameLayer;
  front: FrameLayer;
  flash: FrameLayer;
  ember: FrameLayer;
}

/**
 * Story 5.5 (shared with 5.8 and 5.12; the 5.9 mine blast moved onto it): an explosion drawn in code
 * from `explosion.happened` (both looks of round C): a flash, a ground glow 2R wide, an edge ring
 * that ends exactly on the blast radius (the damage edge), capped pooled particles (flames, smoke,
 * sparks, debris; EX2's dust ring stops on the edge) and a pooled scorch decal that fades by the end
 * of the wave. Everything is atlased (`atlas_blastfx`) and pooled: ≤ `maxLiveExplosions` flashes and
 * glows, ≤ `maxExplosionParticles` particle images, ≤ `maxScorchDecals` decals; no allocation per frame.
 */
export class ExplosionView {
  /**
   * Story 9.17 (9.6 B2): true = the photoreal look this run (EX1-G launcher blast, EX2-A mine / hand grenade with its
   * pale concrete-grey shock ring) from the `fire` atlas; false = today's look for the whole run. Asked once, here.
   */
  readonly atlas: boolean;
  private readonly L: Layers | null = null;
  /** Per explosion slot (atlas look): the start of the blast drawn there (NaN: none) and its seed. */
  private readonly photoStart: Float64Array;
  private readonly seed: Uint32Array;
  private readonly low: boolean;
  private readonly ringGlow: Phaser.GameObjects.Graphics | null = null;
  readonly particles: BlastParticles;
  readonly explosions: Explosions;
  private readonly pImg: Phaser.GameObjects.Image[] = [];
  private readonly pKind: Uint8Array;
  private readonly flash: Phaser.GameObjects.Image[] = [];
  private readonly glow: Phaser.GameObjects.Image[] = [];
  private readonly scorch: Phaser.GameObjects.Image[] = [];
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly d: ParticleDraw = {
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    rot: 0,
    alpha: 0,
    variant: 0,
    t: 0,
  };
  private readonly ringOut = { r: 0, alpha: 0 };

  constructor(scene: Phaser.Scene, balance: Balance) {
    const fx = balance.combat.explosion.fx;
    this.low = fxLow();
    this.particles = new BlastParticles(fx.maxExplosionParticles, undefined, this.low);
    this.explosions = new Explosions(fx.maxLiveExplosions, fx.maxScorchDecals);
    this.photoStart = new Float64Array(fx.maxLiveExplosions).fill(Number.NaN);
    this.seed = new Uint32Array(fx.maxLiveExplosions);
    this.pKind = new Uint8Array(fx.maxExplosionParticles);
    this.atlas = fxAtlasReady(scene, FIRE_FX_FAMILY);
    if (this.atlas) {
      const meta: (FxFrame | null)[] = FIRE_FRAMES.map((n) => fxFrame(FIRE_FX_FAMILY, n));
      for (let k = 0; k < 6; k++) setChunkShadowK(k, meta[FR.chunkShadow0 + k]?.sw ?? 0, meta[FR.chunk0 + k]?.sw ?? 0);
      const key = fxTextureKey(FIRE_FX_FAMILY);
      const live = fx.maxLiveExplosions;
      const P = fx.maxExplosionParticles;
      const layer = (depth: number, add: boolean, cap: number): FrameLayer => new FrameLayer(scene, key, FIRE_FRAMES, meta, depth, add, cap);
      this.L = {
        scorch: layer(SCORCH_DEPTH, false, fx.maxScorchDecals),
        scorchGlow: layer(SCORCH_GLOW_DEPTH, true, live),
        pool: layer(GLOW_DEPTH, true, live),
        smoke: layer(SMOKE_DEPTH, false, P + live * EX1_SMOKE),
        chunkShadow: layer(CHUNK_SHADOW_DEPTH, false, P + live * EX1_CHUNKS),
        chunk: layer(CHUNK_DEPTH, false, P + live * EX1_CHUNKS),
        flame: layer(FLAME_DEPTH, true, P + live * EX1_FLAMES),
        front: layer(FRONT_DEPTH, true, live),
        flash: layer(FLASH_DEPTH, true, live),
        ember: layer(EMBER_DEPTH, true, P),
      };
      this.rings = scene.add.graphics().setDepth(RING_DEPTH);
      this.ringGlow = scene.add.graphics().setDepth(RING_DEPTH).setBlendMode(Phaser.BlendModes.ADD);
      return;
    }
    guardTextures("ensureBlastFxAtlas", () => ensureBlastFxAtlas(scene)); // today's look only
    const img = (frame: string, depth: number, add: boolean): Phaser.GameObjects.Image => {
      const i = scene.add.image(0, 0, ATLAS_BLASTFX, frame).setDepth(depth).setVisible(false);
      if (add) i.setBlendMode(Phaser.BlendModes.ADD);
      return i;
    };
    for (let i = 0; i < fx.maxExplosionParticles; i++) this.pImg.push(img(BLAST_FLAME_FRAMES[0] as string, FLAME_DEPTH, true));
    for (let i = 0; i < fx.maxLiveExplosions; i++) {
      this.flash.push(img(FX_BLAST_FLASH, FLASH_DEPTH, true));
      this.glow.push(img(FX_BLAST_GLOW, GLOW_DEPTH, true));
    }
    for (let i = 0; i < fx.maxScorchDecals; i++) this.scorch.push(img(FX_SCORCH, SCORCH_DEPTH, false));
    this.rings = scene.add.graphics().setDepth(RING_DEPTH);
  }

  /** Routes one drained event. Returns true when it started an explosion. */
  handle(e: SimEvent, nowS: number): boolean {
    if (e.type === "build.started") {
      this.explosions.fadeScorches(nowS);
      return false;
    }
    if (e.type !== "explosion.happened") return false;
    if ((e.ageS ?? 0) > STALE_EXPLOSION_S) return false; // a woken tab: no late blasts
    this.blast(blastLookFor(e.kind), e.x, e.y, e.radiusM, nowS);
    return true;
  }

  /** One explosion of `look` (also the browser checks' entry point). */
  blast(look: BlastLook, x: number, y: number, r: number, nowS: number): void {
    const i = this.explosions.start(look, x, y, r, nowS);
    if (this.L) {
      // EX1-G is drawn statelessly from the blast's age and seed; EX2-A keeps today's particles in take A's pictures
      this.photoStart[i] = nowS;
      this.seed[i] = this.explosions.started & 0xffff;
      if (look === "shockwave") this.particles.burst(look, x, y, r, 4, 3);
      return;
    }
    this.particles.burst(look, x, y, r, BLAST_FLAME_FRAMES.length, BLAST_SMOKE_FRAMES.length);
    (this.flash[i] as Phaser.GameObjects.Image).setPosition(x, y);
    (this.glow[i] as Phaser.GameObjects.Image).setPosition(x, y).setDisplaySize(2 * r, 2 * r);
  }

  /** Live explosion particles (browser checks). */
  liveParticles(): number {
    return this.particles.live();
  }

  /** One frame: `dtS` 0 while paused. */
  update(dtS: number, nowS: number): void {
    if (this.L) {
      this.updateAtlas(dtS, nowS, this.L);
      return;
    }
    const ex = this.explosions;
    ex.update(nowS);
    this.particles.step(dtS);
    // flashes, glows, edge rings
    this.rings.clear();
    for (let i = 0; i < ex.capacity; i++) {
      const f = this.flash[i] as Phaser.GameObjects.Image;
      const g = this.glow[i] as Phaser.GameObjects.Image;
      if (ex.active[i] !== 1) {
        if (f.visible) f.setVisible(false);
        if (g.visible) g.setVisible(false);
        continue;
      }
      const look = ex.lookOf(i);
      const t = BLAST_TIMES[look];
      const age = nowS - (ex.startS[i] as number);
      const R = ex.r[i] as number;
      const fa = age < t.flashS ? 1 - age / t.flashS : 0;
      if (fa > 0) {
        const size = (look === "fireball" ? 2.2 : 2.6) * R * (0.7 + 0.3 * (age / t.flashS));
        f.setDisplaySize(size, size).setAlpha(fa).setVisible(true);
      } else if (f.visible) f.setVisible(false);
      const ga = age < 0.05 ? 1 : Math.max(0, 1 - (age - 0.05) / t.glowS);
      if (ga > 0) g.setAlpha(0.55 * ga).setVisible(true);
      else if (g.visible) g.setVisible(false);
      const ring = ex.ring(i, nowS, this.ringOut);
      if (ring.alpha > MIN_ALPHA && ring.r > 0) {
        this.rings.lineStyle(look === "fireball" ? 0.05 : 0.08, look === "fireball" ? EDGE_RING_FIREBALL : EDGE_RING_SHOCK, ring.alpha);
        this.rings.strokeCircle(ex.x[i] as number, ex.y[i] as number, ring.r);
      }
    }
    // scorch decals
    for (let s = 0; s < ex.scorchCapacity; s++) {
      const img = this.scorch[s] as Phaser.GameObjects.Image;
      if (ex.scorchOn[s] !== 1) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const a = ex.scorchAlpha(s, nowS);
      const R = ex.scorchR[s] as number;
      img.setPosition(ex.scorchX[s] as number, ex.scorchY[s] as number).setDisplaySize(2 * R, 2 * R).setRotation(ex.scorchRot[s] as number).setAlpha(a).setVisible(a > MIN_ALPHA);
    }
    // particles
    const p = this.particles;
    const d = this.d;
    for (let i = 0; i < p.capacity; i++) {
      const img = this.pImg[i] as Phaser.GameObjects.Image;
      if (!p.draw(i, d) || d.alpha < MIN_ALPHA) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const kind = p.kind[i] as number;
      if (this.pKind[i] !== kind) this.setKind(img, i, kind);
      if (kind === P_FLAME) img.setFrame(BLAST_FLAME_FRAMES[d.variant % BLAST_FLAME_FRAMES.length] as string).setTint(FLAME_TINTS[Math.min(FLAME_TINTS.length - 1, Math.floor(d.t * FLAME_TINTS.length))] as number);
      else if (kind === P_SMOKE) img.setFrame(BLAST_SMOKE_FRAMES[d.variant % BLAST_SMOKE_FRAMES.length] as string).setTint(SMOKE_PALETTES.black[Math.min(5, Math.floor(d.t * 6))] as number);
      else if (kind === P_DUST) img.setFrame(BLAST_SMOKE_FRAMES[d.variant % BLAST_SMOKE_FRAMES.length] as string).setTint(DUST_TINTS[Math.min(5, Math.floor(d.t * 6))] as number);
      else if (kind === P_DEBRIS) img.setTint(DEBRIS_TINTS[i % DEBRIS_TINTS.length] as number);
      img.setPosition(d.x, d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha);
      if (!img.visible) img.setVisible(true);
    }
  }

  /** Story 9.17: the photoreal look's frame (EX1-G, EX2-A). */
  private updateAtlas(dtS: number, nowS: number, L: Layers): void {
    const ex = this.explosions;
    ex.update(nowS);
    this.particles.step(dtS);
    const rings = this.rings;
    const glow = this.ringGlow as Phaser.GameObjects.Graphics;
    rings.clear();
    glow.clear();
    // scorches (30 s, or to the next build): EX1-G's rays end at R, EX2-A's lighter mark a little inside
    for (let s = 0; s < ex.scorchCapacity; s++) {
      if (ex.scorchOn[s] !== 1) continue;
      const fire = ex.scorchLook[s] === 0;
      const R = ex.scorchR[s] as number;
      const a = (ex.scorchAlpha(s, nowS) / 0.85) * (fire ? 0.9 : 0.92);
      L.scorch.put(FR.scorch, ex.scorchX[s] as number, ex.scorchY[s] as number, 2 * R * (fire ? EDGE : 0.95), -1, ex.scorchRot[s] as number, a);
    }
    for (let i = 0; i < ex.capacity; i++) {
      const s0 = this.photoStart[i] as number;
      if (Number.isNaN(s0)) continue;
      const age = nowS - s0;
      const x = ex.x[i] as number;
      const y = ex.y[i] as number;
      const R = ex.r[i] as number;
      if (ex.lookOf(i) === "fireball") {
        if (age > EX1.lifeS) this.photoStart[i] = Number.NaN;
        else layoutEx1(age, x, y, R, this.seed[i] as number, this.low, L);
        continue;
      }
      if (age > EX2_LIFE_S) {
        this.photoStart[i] = Number.NaN;
        continue;
      }
      const T = BLAST_TIMES.shockwave;
      const ea = age < 0.12 ? age / 0.12 : Math.max(0, 1 - (age - 0.12) / 1.4);
      L.scorchGlow.put(FR.scorchGlow, x, y, R * 1.3, -1, 0.7, ea * 0.5);
      const ga = age < 0.05 ? 1 : Math.max(0, 1 - (age - 0.05) / T.glowS);
      if (ga > 0) L.pool.put(FR.pool, x, y, 2 * R, -1, 0, 0.6 * ga);
      if (age < T.flashS) {
        const fa = 1 - age / T.flashS;
        L.flash.put(FR.flash, x, y, EX2_FLASH_R * R * (0.7 + 0.3 * (age / T.flashS)), -1, 0.4, Math.pow(fa, 0.7));
      }
      if (ex.active[i] === 1) {
        const ring = ex.ring(i, nowS, this.ringOut);
        if (ring.alpha > MIN_ALPHA && ring.r > 0) {
          glow.lineStyle(EX2_RING_W_M * 4, EX2_RING_GREY, ring.alpha * EX2_RING_GLOW);
          glow.strokeCircle(x, y, ring.r);
          rings.lineStyle(EX2_RING_W_M, EX2_RING_GREY, ring.alpha);
          rings.strokeCircle(x, y, ring.r);
        }
      }
    }
    const p = this.particles;
    const d = this.d;
    for (let i = 0; i < p.capacity; i++) {
      if (!p.draw(i, d) || d.alpha < MIN_ALPHA) continue;
      layoutEx2Particle(p.kind[i] as number, i, p.z[i] as number, d, L);
    }
    L.scorch.end();
    L.scorchGlow.end();
    L.pool.end();
    L.smoke.end();
    L.chunkShadow.end();
    L.chunk.end();
    L.flame.end();
    L.front.end();
    L.flash.end();
    L.ember.end();
  }

  /** Atlas look: images drawn last frame per layer (browser checks, perf). */
  atlasSprites(): { total: number; add: number } {
    const L = this.L;
    if (!L) return { total: 0, add: 0 };
    const add = L.scorchGlow.visible + L.pool.visible + L.flame.visible + L.front.visible + L.flash.visible + L.ember.visible;
    return {
      total: add + L.scorch.visible + L.smoke.visible + L.chunkShadow.visible + L.chunk.visible,
      add,
    };
  }

  /** A slot changed kind: its frame, blend and depth (only when a new blast takes the slot). */
  private setKind(img: Phaser.GameObjects.Image, i: number, kind: number): void {
    this.pKind[i] = kind;
    if (kind === P_FLAME) img.setFrame(BLAST_FLAME_FRAMES[0] as string).setBlendMode(Phaser.BlendModes.ADD).setDepth(FLAME_DEPTH);
    else if (kind === P_EMBER) img.setFrame(FX_BLAST_EMBER).setBlendMode(Phaser.BlendModes.ADD).setDepth(EMBER_DEPTH).clearTint();
    else if (kind === P_DEBRIS) img.setFrame(FX_DEBRIS).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(FLAME_DEPTH);
    else img.setFrame(BLAST_SMOKE_FRAMES[0] as string).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(SMOKE_DEPTH); // smoke, dust
  }

  destroy(): void {
    if (this.L) for (const l of Object.values(this.L) as FrameLayer[]) l.destroy();
    this.ringGlow?.destroy();
    for (const i of this.pImg) i.destroy();
    for (const i of this.flash) i.destroy();
    for (const i of this.glow) i.destroy();
    for (const i of this.scorch) i.destroy();
    this.rings.destroy();
    this.pImg.length = 0;
  }
}
