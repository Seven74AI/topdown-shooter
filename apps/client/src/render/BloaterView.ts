import * as Phaser from "phaser";
import type { World } from "@topdown/shared";
import { ATLAS_FX, FX_BILE_SPLATS, FX_CLOTH_SCRAP, FX_EXPLOSION_BLOATER, FX_GAS_CLOUDS, FX_GLOW, ensureAtlases } from "./city/spriteAtlas";
import { BURST_DROP, BURST_FLASH_S, BURST_PUFF, BURST_RING_FADE_S, BURST_RING_S, BURST_SCRAP, BURST_SPLAT, type BloaterFx } from "./bloaterFx";
import type { ZombieView } from "./ZombieView";
import { aboveDarkness } from "./darkness/aboveDark";
import { guardTextures } from "./city/canvasTexture";
import { fxAtlasReady, fxTextureKey } from "./fx/fxAtlases";
import { fxLow, glowK } from "./fx/fxQuality";
import { FX_WIND } from "./fx/fxKitCore";
import { FrameImage } from "./fx/frameImage";
import { MATTER_FX_FAMILY } from "./acidLook";
import { BX_DROPS, BX_PUFFS, BX_SCRAPS, GAS_LOOK_TAIL_S, GA_FOG, GA_FRONT, GA_INNER, GA_WISPS, flashAlpha, fogAlpha, frontAlpha, gasHash, puffAt, wispU } from "./gasLook";

/** Splats on the street (above blood trails, below puddles and bodies); the fog over the bodies (translucent); flying bits above all. */
const SPLAT_DEPTH = 1.58;
const CLOUD_DEPTH = 6.6;
const RING_DEPTH = 6.7;
const AIR_DEPTH = 11.6;
/** The fog's alpha at full (the round-C page: 0.42) and its second, slowly turning layer. */
const CLOUD_ALPHA = 0.42;
const CLOUD2_ALPHA = 0.22;
const CLOUD_SPIN = 0.05;
const PUFF_TINT = 0xb9c65e;
const PUFF_ALPHA = 0.26;
const SCRAP_TINTS = [0xc9cbbd, 0xb39b33, 0x4a4f58, 0x3c5d5e, 0xa9b455] as const;
/** Rings: the fuse (faint full circle + the bright arc that fills over the swell), the shock ring, the gas edge. */
const FUSE_FAINT = 0xcde178;
const FUSE_FAINT_ALPHA = 0.3;
const FUSE_ARC = 0xd8ec7a;
const FUSE_ARC_ALPHA = 0.85;
const SHOCK = 0xe4f0a0;
const GAS_EDGE = 0xcde178;
const GAS_EDGE_ALPHA = 0.45;
const LINE_M = 0.045;
const ARC_LINE_M = 0.07;

/** Story 9.19: GA-M's layers in order (G's inside → A's fog → G's front → the rim puffs / wisps), one depth step each. */
const GA_DEPTH = Object.freeze({ inner: 6.6, fog: 6.601, front: 6.602, puff: 6.603 });
/** Splats' shadows of flying bits lie just over the splats. */
const BIT_SHADOW_DEPTH = 1.581;
const PUFF_FRAMES = ["fx_matter_puff0_0", "fx_matter_puff0_1", "fx_matter_puff0_2", "fx_matter_puff1_0", "fx_matter_puff1_1", "fx_matter_puff1_2"] as const;
const BILE_FRAMES = ["fx_matter_bile_0", "fx_matter_bile_1", "fx_matter_bile_2", "fx_matter_bile_3"] as const;
const SCRAP_FRAMES = ["fx_matter_scrap_0", "fx_matter_scrap_1", "fx_matter_scrap_2"] as const;
/** Review L1: a full cloud keeps its slot unless a challenger is closer by more than this (m). */
const GAS_FULL_HYSTERESIS_M = 1;
/** Review L3: the off-screen cull's margin past R (m): the break-up wisps reach ≈ 1.4 m past it (up to 1.4 m wide, centred at up to 1.17 R). */
const GAS_CULL_MARGIN_M = 1.5;
/** Clouds that may show their burst puffs / break-up wisps in the same frame (16 images each; more share the oldest). */
const PUFF_CLOUDS = 8;
const WIND_L = Math.hypot(FX_WIND.x, FX_WIND.y);
const WX = FX_WIND.x / WIND_L;
const WY = FX_WIND.y / WIND_L;

/** Per cloud slot: GA-M's six layers, the flash and the blackout ghost (G's rim). */
interface CloudImages {
  inner1: FrameImage;
  inner2: FrameImage;
  fogA: FrameImage;
  fogB: FrameImage;
  front1: FrameImage;
  front2: FrameImage;
  flash: FrameImage;
  ghost: FrameImage;
  /** B13: the cheap tier (pre-blended body and rim) for the clouds past `maxGasFull`. */
  body: FrameImage;
  rim: FrameImage;
}

/**
 * Story 5.8 (AC 8b–d): draws the swelling Bloaters' fuse rings at the exact blast radius, and a
 * `BloaterFx`'s bursts and gas clouds: per cloud slot two fog discs and a flash (pooled, created
 * once: `blasts.maxGasClouds`), one image per particle slot (`fx.maxBloaterParticles`), one Graphics
 * for every ring (redrawn only while something swells or a cloud lives). Positions, alpha, tint
 * and size per frame: no allocation.
 */
export class BloaterView {
  private readonly clouds: Phaser.GameObjects.Image[] = [];
  private readonly clouds2: Phaser.GameObjects.Image[] = [];
  private readonly flashes: Phaser.GameObjects.Image[] = [];
  private readonly bits: Phaser.GameObjects.Image[] = [];
  /** The kind each particle image was last set up for (frame, tint, depth change only then); -1 = none. */
  private readonly shownKind: Int8Array;
  private readonly shownTone: Int8Array;
  private readonly rings: Phaser.GameObjects.Graphics;
  /** Story 6.3 (B3): gas ghosts above the darkness — 0 = none (no blackout), else their share of the look (0.1). */
  darkGhost = 0;
  private readonly ghosts: Phaser.GameObjects.Image[] = [];
  private readonly ghosts2: Phaser.GameObjects.Image[] = [];
  private readonly ghostRings: Phaser.GameObjects.Graphics;
  private ghostRingsDrawn = false;
  private ringsDrawn = false;
  private fuseCount = 0;
  private readonly drawFuse = (x: number, y: number, p: number): void => {
    if (this.fuseCount >= this.maxFuseRings) return;
    this.fuseCount++;
    const g = this.rings;
    g.lineStyle(LINE_M, FUSE_FAINT, FUSE_FAINT_ALPHA).strokeCircle(x, y, this.blastRadiusM);
    if (p > 0) {
      g.lineStyle(ARC_LINE_M, FUSE_ARC, FUSE_ARC_ALPHA);
      g.beginPath();
      g.arc(x, y, this.blastRadiusM, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false);
      g.strokePath();
    }
  };

  constructor(
    scene: Phaser.Scene,
    private readonly fx: BloaterFx,
    private readonly zombies: ZombieView,
    private readonly blastRadiusM: number,
    private readonly maxFuseRings: number,
    maxGasFull = 4,
  ) {
    this.photo = fxAtlasReady(scene, MATTER_FX_FAMILY);
    this.low = fxLow();
    this.rings = scene.add.graphics().setDepth(RING_DEPTH);
    this.ghostRings = aboveDarkness(scene.add.graphics(), "hazard");
    this.shownKind = new Int8Array(fx.maxParticles).fill(-1);
    this.shownTone = new Int8Array(fx.maxParticles).fill(-1);
    if (this.photo) {
      const low = this.low;
      this.nPuffs = low ? BX_PUFFS >> 1 : BX_PUFFS;
      this.nWisps = low ? GA_WISPS >> 1 : GA_WISPS;
      this.maxFull = low ? maxGasFull >> 1 : maxGasFull;
      this.full = new Uint8Array(fx.maxClouds);
      this.wasFull = new Uint8Array(fx.maxClouds);
      this.seenStart = new Float64Array(fx.maxClouds).fill(Number.NaN);
      this.cdist = new Float64Array(fx.maxClouds);
      fx.look = { drops: low ? BX_DROPS >> 1 : BX_DROPS, scraps: low ? BX_SCRAPS - 1 : BX_SCRAPS, puffs: 0, tailS: GAS_LOOK_TAIL_S, inside: true };
      const key = fxTextureKey(MATTER_FX_FAMILY);
      const img = (frame: string, depth: number, add = false): FrameImage =>
        new FrameImage(
          scene.add
            .image(0, 0, key, frame)
            .setDepth(depth)
            .setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
            .setVisible(false),
          MATTER_FX_FAMILY,
        );
      for (let i = 0; i < fx.maxClouds; i++) {
        const ghost = img("fx_matter_gasfront_0", 0);
        aboveDarkness(ghost.img, "hazard");
        this.cl.push({
          inner1: img("fx_matter_gasinner_0", GA_DEPTH.inner),
          inner2: img("fx_matter_gasinner_0", GA_DEPTH.inner),
          fogA: img("fx_matter_fog_a", GA_DEPTH.fog),
          fogB: img("fx_matter_fog_b", GA_DEPTH.fog),
          front1: img("fx_matter_gasfront_0", GA_DEPTH.front),
          front2: img("fx_matter_gasfront_0", GA_DEPTH.front),
          flash: img("fx_matter_flash_0", AIR_DEPTH, true),
          ghost,
          body: img("fx_matter_gasbody_0", GA_DEPTH.fog),
          rim: img("fx_matter_gasrim_0", GA_DEPTH.front),
        });
      }
      const nPuff = Math.min(fx.maxClouds, PUFF_CLOUDS) * Math.max(this.nPuffs, this.nWisps);
      for (let i = 0; i < nPuff; i++) this.puffs.push(img(PUFF_FRAMES[0], GA_DEPTH.puff));
      for (let i = 0; i < fx.maxParticles; i++) {
        this.bits2.push(img(BILE_FRAMES[0], AIR_DEPTH));
        this.bitShadows.push(img("fx_matter_bileshadow_0", BIT_SHADOW_DEPTH));
      }
      return;
    }
    guardTextures("ensureAtlases", () => ensureAtlases(scene));
    const d = 2 * fx.gasRadiusM;
    for (let i = 0; i < fx.maxClouds; i++) {
      this.clouds.push(scene.add.image(0, 0, ATLAS_FX, FX_GAS_CLOUDS[0] as string).setDisplaySize(d, d).setDepth(CLOUD_DEPTH).setVisible(false));
      this.clouds2.push(scene.add.image(0, 0, ATLAS_FX, FX_GAS_CLOUDS[1] as string).setDisplaySize(d, d).setDepth(CLOUD_DEPTH).setVisible(false));
      // Story 6.3 (designer B3): both cloud layers again above the darkness at `darkGhost` strength (blackout only).
      this.ghosts.push(aboveDarkness(scene.add.image(0, 0, ATLAS_FX, FX_GAS_CLOUDS[0] as string).setDisplaySize(d, d).setVisible(false), "hazard"));
      this.ghosts2.push(aboveDarkness(scene.add.image(0, 0, ATLAS_FX, FX_GAS_CLOUDS[1] as string).setDisplaySize(d, d).setVisible(false), "hazard"));
      this.flashes.push(scene.add.image(0, 0, ATLAS_FX, FX_EXPLOSION_BLOATER).setDisplaySize(d * 0.9, d * 0.9).setDepth(AIR_DEPTH).setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    }
    for (let i = 0; i < fx.maxParticles; i++) this.bits.push(scene.add.image(0, 0, ATLAS_FX, FX_GLOW).setVisible(false));
  }

  /** Story 9.19: true = the BX-G / GA-M look this run (decided once, at creation). */
  readonly photo: boolean;
  private readonly low: boolean;
  private nPuffs = 0;
  /** B13: clouds drawn with all six layers (nearest the camera centre), and the per-frame pick. */
  private maxFull = 0;
  private full = new Uint8Array(0);
  private cdist = new Float64Array(0);
  /** Review L1: last frame's full clouds (they keep their slot unless a challenger is `GAS_FULL_HYSTERESIS_M` closer). */
  private wasFull = new Uint8Array(0);
  /** Re-review L: the burst time each slot held at the last pick (a slot refilled by a new burst loses the bonus). */
  private seenStart = new Float64Array(0);
  private nWisps = 0;
  private readonly cl: CloudImages[] = [];
  private readonly puffs: FrameImage[] = [];
  private puffUsed = 0;
  private readonly bits2: FrameImage[] = [];
  private readonly bitShadows: FrameImage[] = [];
  private readonly pf = { x: 0, y: 0, s: 0, a: 0 };

  /**
   * One frame. Story 9.19: (camX, camY) the camera's centre and (halfW, halfH) its half size (m): GA-M's full layers go
   * to the `maxGasFull` clouds nearest the centre, and a cloud wholly off screen draws no layer (B13).
   */
  update(world: Readonly<World>, nowS: number, camX = 0, camY = 0, halfW = Infinity, halfH = Infinity): void {
    const fx = this.fx;
    fx.update(nowS);
    if (this.photo) {
      this.updatePhoto(world, nowS, camX, camY, halfW, halfH);
      return;
    }
    // fuse rings and gas edges
    const g = this.rings;
    if (this.ringsDrawn) {
      g.clear();
      this.ringsDrawn = false;
    }
    if (this.ghostRingsDrawn) {
      this.ghostRings.clear();
      this.ghostRingsDrawn = false;
    }
    const k = this.darkGhost;
    this.fuseCount = 0;
    this.zombies.forEachSwell(world, this.drawFuse);
    if (this.fuseCount > 0) this.ringsDrawn = true;
    for (let c = 0; c < fx.maxClouds; c++) {
      const cl = this.clouds[c] as Phaser.GameObjects.Image;
      const cl2 = this.clouds2[c] as Phaser.GameObjects.Image;
      const fl = this.flashes[c] as Phaser.GameObjects.Image;
      const a = fx.cloudAlpha(c, nowS);
      const gh = this.ghosts[c] as Phaser.GameObjects.Image;
      const gh2 = this.ghosts2[c] as Phaser.GameObjects.Image;
      if (a <= 0 || k <= 0) {
        if (gh.visible) {
          gh.setVisible(false);
          gh2.setVisible(false);
        }
      }
      if (a <= 0) {
        if (cl.visible) {
          cl.setVisible(false);
          cl2.setVisible(false);
          fl.setVisible(false);
        }
        continue;
      }
      const x = fx.cloudX[c] as number;
      const y = fx.cloudY[c] as number;
      const t = fx.cloudAge(c, nowS);
      cl.setPosition(x, y).setRotation(c * 1.7 + t * CLOUD_SPIN).setAlpha(CLOUD_ALPHA * a).setVisible(true);
      cl2.setPosition(x, y).setRotation(c * 0.9 - t * CLOUD_SPIN * 1.6).setAlpha(CLOUD2_ALPHA * a).setVisible(true);
      if (t < BURST_FLASH_S) {
        const f = 1 - t / BURST_FLASH_S;
        fl.setPosition(x, y).setAlpha(f * f).setVisible(true);
      } else if (fl.visible) fl.setVisible(false);
      g.lineStyle(LINE_M, GAS_EDGE, GAS_EDGE_ALPHA * a).strokeCircle(x, y, fx.gasRadiusM);
      if (k > 0) {
        gh.setPosition(x, y).setRotation(cl.rotation).setAlpha(CLOUD_ALPHA * a * k).setVisible(true);
        gh2.setPosition(x, y).setRotation(cl2.rotation).setAlpha(CLOUD2_ALPHA * a * k).setVisible(true);
        this.ghostRings.lineStyle(LINE_M, GAS_EDGE, GAS_EDGE_ALPHA * a * k).strokeCircle(x, y, fx.gasRadiusM);
        this.ghostRingsDrawn = true;
      }
      const ra = t < BURST_RING_S ? 0.85 : Math.max(0, 0.85 - (t - BURST_RING_S) / BURST_RING_FADE_S);
      if (ra > 0) g.lineStyle(ARC_LINE_M, SHOCK, ra).strokeCircle(x, y, this.blastRadiusM * Math.min(1, t / BURST_RING_S));
      this.ringsDrawn = true;
    }
    // particles
    for (let i = 0; i < fx.maxParticles; i++) {
      const img = this.bits[i] as Phaser.GameObjects.Image;
      if (fx.on[i] !== 1) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const k = fx.kind[i] as number;
      const owner = fx.owner[i] as number;
      const ca = owner >= 0 ? fx.cloudAlpha(owner, nowS) : 1;
      const s = fx.size[i] as number;
      const z = fx.z[i] as number;
      const x = fx.x[i] as number;
      const y = fx.y[i] as number;
      const tone = fx.tone[i] as number;
      if (this.shownKind[i] !== k || this.shownTone[i] !== tone) {
        this.shownKind[i] = k;
        this.shownTone[i] = tone;
        if (k === BURST_PUFF) img.setFrame(FX_GLOW).setTint(PUFF_TINT).setDepth(CLOUD_DEPTH).setRotation(0);
        else if (k === BURST_SCRAP) img.setFrame(FX_CLOTH_SCRAP).setTint(SCRAP_TINTS[tone % SCRAP_TINTS.length] as number);
        else img.setFrame(FX_BILE_SPLATS[tone & 3] as string).clearTint().setDepth(k === BURST_SPLAT ? SPLAT_DEPTH : AIR_DEPTH);
      }
      if (k === BURST_PUFF) {
        const grow = 1 + Math.min(1, (fx.age[i] as number) / 1.5) * 0.25;
        img.setDisplaySize(s * grow * 2, s * grow * 2).setPosition(x, y).setAlpha(PUFF_ALPHA * ca).setVisible(true);
      } else if (k === BURST_SPLAT) {
        img.setDisplaySize(s, s * 0.8).setRotation(fx.rot[i] as number).setPosition(x, y).setAlpha(0.9 * ca).setVisible(true);
      } else if (k === BURST_DROP) {
        const sp = Math.hypot(fx.vx[i] as number, fx.vy[i] as number);
        const st = 1 + Math.min(1.5, sp * 0.25);
        img.setDisplaySize(s * (1.6 + z * 0.4) * st, s * (1.6 + z * 0.4)).setRotation(Math.atan2(fx.vy[i] as number, fx.vx[i] as number)).setPosition(x, y - z * 0.15).setAlpha(0.95).setVisible(true);
      } else if (k === BURST_SCRAP) {
        img.setDepth(z > 0 ? AIR_DEPTH : SPLAT_DEPTH).setDisplaySize(s * 1.6, s).setRotation(fx.rot[i] as number).setPosition(x, y - z * 0.15).setAlpha(ca).setVisible(true);
      }
    }
  }

  /* ---------------- Story 9.19: BX-G burst + GA-M cloud ---------------- */

  private hideCloud(L: CloudImages): void {
    L.inner1.hide();
    L.inner2.hide();
    L.fogA.hide();
    L.fogB.hide();
    L.front1.hide();
    L.front2.hide();
    L.flash.hide();
    L.ghost.hide();
    L.body.hide();
    L.rim.hide();
  }

  private updatePhoto(world: Readonly<World>, nowS: number, camX: number, camY: number, halfW: number, halfH: number): void {
    const fx = this.fx;
    const g = this.rings;
    if (this.ringsDrawn) {
      g.clear();
      this.ringsDrawn = false;
    }
    // the fuse rings while swelling stay as today; the shock ring and the gas edge ring are cut (AC 6)
    this.fuseCount = 0;
    this.zombies.forEachSwell(world, this.drawFuse);
    if (this.fuseCount > 0) this.ringsDrawn = true;
    const k = this.darkGhost;
    const R = fx.gasRadiusM;
    const D = 2 * R;
    const gasS = fx.gasS;
    const gk = glowK();
    this.puffUsed = 0;
    // B13: on-screen clouds by distance to the camera centre; the nearest `maxFull` get all six layers
    const n = fx.maxClouds;
    for (let c = 0; c < n; c++) {
      const start = fx.cloudStartS[c] as number;
      this.wasFull[c] = start === this.seenStart[c] ? (this.full[c] as number) : 0;
      this.seenStart[c] = start;
      this.full[c] = 0;
      const t = fx.cloudAge(c, nowS);
      const dx = (fx.cloudX[c] as number) - camX;
      const dy = (fx.cloudY[c] as number) - camY;
      const on = fx.cloudOn[c] === 1 && t >= 0 && t < gasS + GAS_LOOK_TAIL_S && Math.abs(dx) < halfW + R + GAS_CULL_MARGIN_M && Math.abs(dy) < halfH + R + GAS_CULL_MARGIN_M;
      // review L1: ranked by distance, less the hysteresis for last frame's full clouds (no flip-flop at a tie)
      this.cdist[c] = on ? Math.max(0, Math.sqrt(dx * dx + dy * dy) - (this.wasFull[c] === 1 ? GAS_FULL_HYSTERESIS_M : 0)) : -1;
    }
    for (let f = 0; f < this.maxFull; f++) {
      let best = -1;
      let bd = Infinity;
      for (let c = 0; c < n; c++) {
        const d = this.cdist[c] as number;
        if (d >= 0 && this.full[c] === 0 && d < bd) {
          bd = d;
          best = c;
        }
      }
      if (best < 0) break;
      this.full[best] = 1;
    }
    for (let c = 0; c < n; c++) {
      const L = this.cl[c] as CloudImages;
      const t = fx.cloudAge(c, nowS);
      if ((this.cdist[c] as number) < 0) {
        this.hideCloud(L);
        continue;
      }
      const x = fx.cloudX[c] as number;
      const y = fx.cloudY[c] as number;
      const seed = c * 1.7;
      const full = this.full[c] === 1;
      // GA-M: G's inside → A's fog (≤ 0.96 R) → G's front (outside face = R), on G's clock (B3)
      const fa = fogAlpha(t, gasS);
      if (!full) {
        // the cheap tier: the same layers pre-blended, turning together slowly, on the same clocks
        L.inner1.hide();
        L.inner2.hide();
        L.fogA.hide();
        L.fogB.hide();
        L.front1.hide();
        L.front2.hide();
        if (fa > 0) L.body.show("fx_matter_gasbody_0", x, y, D, D, seed + t * GA_FOG.aSpin, fa);
        else L.body.hide();
      } else if (fa > 0) {
        L.body.hide();
        L.rim.hide();
        L.inner1.show("fx_matter_gasinner_0", x, y, D, D, seed + GA_INNER.r1 + t * GA_INNER.s1, GA_INNER.a1 * fa);
        L.inner2.show("fx_matter_gasinner_0", x, y, D, D, seed + GA_INNER.r2 + t * GA_INNER.s2, GA_INNER.a2 * fa);
        L.fogA.show("fx_matter_fog_a", x, y, D * GA_FOG.aK, D * GA_FOG.aK, seed + GA_FOG.aRot0 + t * GA_FOG.aSpin, GA_FOG.aAlpha * fa);
        L.fogB.show("fx_matter_fog_b", x, y, D * GA_FOG.bK, D * GA_FOG.bK, seed + GA_FOG.bRot0 + t * GA_FOG.bSpin, GA_FOG.bAlpha * fa);
      } else {
        L.body.hide();
        L.rim.hide();
        L.inner1.hide();
        L.inner2.hide();
        L.fogA.hide();
        L.fogB.hide();
      }
      const fr = frontAlpha(t, gasS);
      if (!full) {
        if (fr > 0) L.rim.show("fx_matter_gasrim_0", x, y, D, D, t * GA_FRONT.s1, fr);
        else L.rim.hide();
        if (fr > 0 && k > 0) L.ghost.show("fx_matter_gasfront_0", x, y, D, D, GA_FRONT.r1 + t * GA_FRONT.s1, GA_FRONT.a1 * fr * k);
        else L.ghost.hide();
      } else if (fr > 0) {
        L.front1.show("fx_matter_gasfront_0", x, y, D, D, GA_FRONT.r1 + t * GA_FRONT.s1, GA_FRONT.a1 * fr);
        L.front2.show("fx_matter_gasfront_0", x, y, D, D, GA_FRONT.r2 + t * GA_FRONT.s2, GA_FRONT.a2 * fr);
        // Q5: the blackout copy is G's rim at the hazard ghost strength, no ring
        if (k > 0) L.ghost.show("fx_matter_gasfront_0", x, y, D, D, GA_FRONT.r1 + t * GA_FRONT.s1, GA_FRONT.a1 * fr * k);
        else L.ghost.hide();
      } else {
        L.front1.hide();
        L.front2.hide();
        L.ghost.hide();
      }
      // BX-G: the flash (the only light), 0.1 s
      const fl = flashAlpha(t) * gk;
      if (fl > 0) L.flash.show("fx_matter_flash_0", x, y, R * 1.5, R * 1.5, 0.3, fl);
      else L.flash.hide();
      // BX-G: 16 rim puffs thrown out to R in 0.1 s, handing over to G's rim by 0.4 s
      if (t < 0.4) {
        for (let p = 0; p < this.nPuffs; p++) {
          puffAt(p, this.nPuffs, t, R, c, this.pf);
          if (this.pf.a <= 0) continue;
          const img = this.nextPuff();
          if (!img) break;
          img.show(PUFF_FRAMES[(t < 0.3 ? 0 : 3) + (p % 3)] as string, x + this.pf.x, y + this.pf.y, this.pf.s, this.pf.s, p + t * 0.1, this.pf.a);
        }
      }
      // GA-G: the rim breaks at exactly gasS; its wisps drift out by gasS + 0.2 s (only then may gas cross R)
      const u = wispU(t, gasS);
      if (u >= 0) {
        for (let w = 0; w < this.nWisps; w++) {
          const img = this.nextPuff();
          if (!img) break;
          const ang = (w / this.nWisps) * Math.PI * 2 + gasHash(w * 3 + 1) * 0.6;
          const r = R * (0.92 + 0.25 * u);
          const s = 0.8 + 0.6 * u;
          img.show("fx_matter_gaswisp_0", x + Math.cos(ang) * r + WX * u * 0.3, y + Math.sin(ang) * r + WY * u * 0.3, s, s, 0, 0.5 * (1 - u));
        }
      }
    }
    for (let i = this.puffUsed; i < this.puffs.length; i++) (this.puffs[i] as FrameImage).hide();
    // particles: splats under the cloud, flying drops and scraps over it (with their shadows on the street)
    for (let i = 0; i < fx.maxParticles; i++) {
      const b = this.bits2[i] as FrameImage;
      const sh = this.bitShadows[i] as FrameImage;
      if (fx.on[i] !== 1) {
        b.hide();
        sh.hide();
        continue;
      }
      const kind = fx.kind[i] as number;
      const owner = fx.owner[i] as number;
      const t = owner >= 0 ? fx.cloudAge(owner, nowS) : 0;
      // the splats and the landed scraps leave with the cloud (they clear with its inside)
      const clear = owner >= 0 ? (t < 0.4 ? 1 : fogAlpha(t, gasS)) : 1;
      const x = fx.x[i] as number;
      const y = fx.y[i] as number;
      const z = fx.z[i] as number;
      const rot = fx.rot[i] as number;
      const tone = fx.tone[i] as number;
      if (kind === BURST_SPLAT) {
        sh.hide();
        if (clear <= 0) {
          b.hide();
          continue;
        }
        const s = fx.size[i] as number;
        b.show(BILE_FRAMES[tone & 3] as string, x, y, s, s * 0.8, rot, 0.9 * clear).setDepth(SPLAT_DEPTH);
      } else if (kind === BURST_DROP) {
        const zk = 1 + z * 0.3;
        const dir = Math.atan2(fx.vy[i] as number, fx.vx[i] as number);
        sh.show("fx_matter_bileshadow_0", x + z * 0.35, y + z * 0.45, 0.22, 0.22, dir, 0.4);
        b.show(BILE_FRAMES[2], x, y - z * 0.15, 0.26 * zk, 0.18 * zk, dir, 0.95).setDepth(AIR_DEPTH);
      } else if (kind === BURST_SCRAP) {
        const a = clear;
        if (a <= 0) {
          b.hide();
          sh.hide();
          continue;
        }
        const sway = z > 0 ? Math.sin(t * 5 + i) * 0.15 * Math.min(1, z) : 0;
        if (z > 0) sh.show("fx_matter_bileshadow_0", x + z * 0.35, y + z * 0.45, 0.3, 0.3, rot, 0.3 * a);
        else sh.hide();
        b.show(SCRAP_FRAMES[tone % 3] as string, x + sway, y - z * 0.15, 0.32, 0.32, rot, a).setDepth(z > 0 ? AIR_DEPTH : SPLAT_DEPTH);
      } else {
        b.hide();
        sh.hide();
      }
    }
  }

  /** The next burst puff / wisp image this frame (null: all in use). */
  private nextPuff(): FrameImage | null {
    return this.puffUsed < this.puffs.length ? (this.puffs[this.puffUsed++] as FrameImage) : null;
  }

  /** Story 9.19 (tests, perf): the BX-G / GA-M images visible now. */
  photoVisible(): number {
    let n = 0;
    for (const L of this.cl) for (const f of [L.inner1, L.inner2, L.fogA, L.fogB, L.front1, L.front2, L.flash, L.body, L.rim]) if (f.visible) n++;
    for (const f of this.puffs) if (f.visible) n++;
    for (const f of this.bits2) if (f.visible) n++;
    for (const f of this.bitShadows) if (f.visible) n++;
    return n;
  }

  destroy(): void {
    for (const L of this.cl) for (const f of [L.inner1, L.inner2, L.fogA, L.fogB, L.front1, L.front2, L.flash, L.ghost, L.body, L.rim]) f.destroy();
    for (const f of [...this.puffs, ...this.bits2, ...this.bitShadows]) f.destroy();
    this.cl.length = 0;
    this.puffs.length = 0;
    this.bits2.length = 0;
    this.bitShadows.length = 0;
    for (const g of this.ghosts) g.destroy();
    for (const g of this.ghosts2) g.destroy();
    this.ghostRings.destroy();
    for (const img of [...this.clouds, ...this.clouds2, ...this.flashes, ...this.bits]) img.destroy();
    this.clouds.length = 0;
    this.clouds2.length = 0;
    this.flashes.length = 0;
    this.bits.length = 0;
    this.rings.destroy();
  }
}
