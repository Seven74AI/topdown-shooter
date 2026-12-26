import type * as Phaser from "phaser";
import { isRubble, type MapBox, type World } from "@topdown/shared";
import { ATLAS_FX, FX_DUST, FX_GRIT } from "./spriteAtlas";
import { mulberry32, RUINS_MATS } from "./ruinsArt";
import { positionalPan, tvSound } from "../../audio/ears";
import { playSfx } from "../../audio/placeholderSfx";
import { fxAtlasReady } from "../fx/fxAtlases";
import { AMBIENT, ambientImage, cropScale } from "../fx/ambientAtlas";
import { DustFalls, type ChipLook, type PuffLook } from "./dustFalls";

/** Above the street and rubble, below characters (with the lamp drop-outs). */
const DUST_DEPTH = 4.34;
const PUFF_SMOKE = 3;
const PUFF_GRIT = 8;
/** Smoke puff size (m), life (s), drift (m/s); grit life, fall height (m), size (m). */
const SMOKE_M = 0.8;
const SMOKE_GROW = 1.4;
const SMOKE_LIFE_S = 1.8;
const SMOKE_ALPHA = 0.5;
const GRIT_LIFE_S = 1.1;
const GRIT_DROP_M = 2;
const GRIT_M = 0.06;
/** The collapse burst: puffs per second per spot while it lasts. */
const BURST_RATE_HZ = 6;
/** Story 9.20: the chips' shadows lie just under the chips and puffs. */
const SHADOW_DEPTH = DUST_DEPTH - 0.002;
const FALL_DUST = ["fx_ambient_fall_dust_0", "fx_ambient_fall_dust_1", "fx_ambient_fall_dust_2"] as const;
const FALL_CHIP = ["fx_ambient_fall_chip_0", "fx_ambient_fall_chip_1", "fx_ambient_fall_chip_2"] as const;
const CHIP_SHADOW = "fx_ambient_chip_shadow";

/**
 * Story 6.2 (D9, D10; F7): Ruins ambience. Every `dustGapMinS`–`dustGapMaxS` a dust puff (smoke +
 * falling grit, the lab's `dustFx`) at a random rubble box or a roof edge in view, with a panned
 * `debris_fall`; the stage-4 collapse moment (`burst`) puffs at the closed alley and each pile for
 * `collapseBurstS` with the `ruins_rumble`. Cosmetic only: no damage, no slow, no collision.
 * Pooled (`maxDustSmoke` + `maxDustGrit` images, halved with `?fx=low`); a local seeded random, no
 * sim stream; nothing allocated per frame.
 *
 * Story 9.20 (AC 3, RD-G): with the `ambient` atlas (decided ONCE, at creation: `fxAtlasReady`) a fall is chips first,
 * their shadows closing in, then a low puff where each big chip lands, drifting along the street's wind
 * (`dustFalls.ts`); `debris_fall` plays on the first big chip's landing (B4). Chip shadows: one per chip (off with
 * `?fx=low`). Without the atlas: today's puffs (the per-run fallback).
 */
export class DustView {
  private readonly smoke: Phaser.GameObjects.Image[] = [];
  private readonly grit: Phaser.GameObjects.Image[] = [];
  private readonly sAge: Float32Array;
  private readonly sX: Float32Array;
  private readonly sY: Float32Array;
  private readonly sVx: Float32Array;
  private readonly gAge: Float32Array;
  private readonly gX: Float32Array;
  private readonly gY: Float32Array;
  private readonly gVx: Float32Array;
  private readonly rnd = mulberry32(0x6d2);
  private next = 0.4;
  private burstLeft = 0;
  private burstAcc = 0;
  private readonly spots: MapBox[] = [];
  private spotsVersion = -1;
  private tint = 0xb8b0a0;
  private lastLook = -1;
  /** Puffs started (tests). */
  puffs = 0;
  /** Story 9.20: the RD-G look this run (the `ambient` atlas was in when the view was made). */
  readonly photo: boolean;
  private readonly falls: DustFalls | null = null;
  private readonly fallPuffs: Phaser.GameObjects.Image[] = [];
  private readonly fallChips: Phaser.GameObjects.Image[] = [];
  private readonly chipShadows: Phaser.GameObjects.Image[] = [];
  private readonly chipLook: ChipLook = { x: 0, y: 0, size: 0, alpha: 0, sx: 0, sy: 0, sSize: 0, sAlpha: 0 };
  private readonly puffLook: PuffLook = { x: 0, y: 0, w: 0, h: 0, alpha: 0 };
  /** The frames' crop scales (looked up once). */
  private readonly chipK = [0, 1, 2].map((i) => cropScale(FALL_CHIP[i] as string, { x: 1, y: 1 }));
  private readonly dustK = [0, 1, 2].map((i) => cropScale(FALL_DUST[i] as string, { x: 1, y: 1 }));
  private readonly shadowK = cropScale(CHIP_SHADOW, { x: 1, y: 1 });
  private readonly onLanding = (pan: number): void => playSfx("debris_fall", pan);

  constructor(scene: Phaser.Scene, maxSmoke: number, maxGrit: number, lowFx: boolean) {
    const ns = lowFx ? Math.floor(maxSmoke / 2) : maxSmoke;
    const ng = lowFx ? Math.floor(maxGrit / 2) : maxGrit;
    this.photo = fxAtlasReady(scene, AMBIENT);
    if (this.photo) {
      this.falls = new DustFalls(ns, ng, this.rnd, lowFx);
      for (let i = 0; i < ns; i++) this.fallPuffs.push(ambientImage(scene, FALL_DUST[i % 3] as string, DUST_DEPTH));
      for (let i = 0; i < ng; i++) this.fallChips.push(ambientImage(scene, FALL_CHIP[i % 3] as string, DUST_DEPTH));
      if (!lowFx) for (let i = 0; i < ng; i++) this.chipShadows.push(ambientImage(scene, CHIP_SHADOW, SHADOW_DEPTH));
      this.sAge = this.sX = this.sY = this.sVx = new Float32Array(0);
      this.gAge = this.gX = this.gY = this.gVx = new Float32Array(0);
      return;
    }
    for (let i = 0; i < ns; i++) this.smoke.push(scene.add.image(0, 0, ATLAS_FX, FX_DUST).setDepth(DUST_DEPTH).setVisible(false));
    for (let i = 0; i < ng; i++) this.grit.push(scene.add.image(0, 0, ATLAS_FX, FX_GRIT).setDisplaySize(GRIT_M, GRIT_M).setDepth(DUST_DEPTH).setVisible(false));
    this.sAge = new Float32Array(ns).fill(-1);
    this.sX = new Float32Array(ns);
    this.sY = new Float32Array(ns);
    this.sVx = new Float32Array(ns);
    this.gAge = new Float32Array(ng).fill(-1);
    this.gX = new Float32Array(ng);
    this.gY = new Float32Array(ng);
    this.gVx = new Float32Array(ng);
  }

  /** Story 6.2 (D9): the collapse moment (only on the live `decay.stage_changed` to 4; a woken tab skips it). */
  burst(world: World, burstS: number): void {
    this.refreshSpots(world);
    this.burstLeft = burstS;
    playSfx("ruins_rumble");
  }

  private refreshSpots(world: World): void {
    if (this.spotsVersion === world.obstacles.version) return;
    this.spotsVersion = world.obstacles.version;
    this.spots.length = 0;
    for (const w of world.obstacles.walls) if (isRubble(w)) this.spots.push(w);
  }

  /** One frame: `look` = the Ruins material (dust colour); view in metres; `dtS` 0 while paused. */
  update(world: World, look: number, viewX: number, viewY: number, viewW: number, viewH: number, dtS: number): void {
    const active = world.decay.stage === 4;
    if (look !== this.lastLook) {
      this.lastLook = look;
      const d = (RUINS_MATS[look] ?? RUINS_MATS[0])?.dust.split(",").map(Number) ?? [184, 176, 160];
      this.tint = ((d[0] ?? 0) << 16) | ((d[1] ?? 0) << 8) | (d[2] ?? 0);
      for (const img of this.fallPuffs) img.setTint(this.tint); // Story 9.20: the material's own grey
      for (const img of this.fallChips) img.setTint(this.tint);
    }
    if (active && dtS > 0) {
      this.refreshSpots(world);
      const cfg = world.balance.decay.ruins;
      this.next -= dtS;
      if (this.next <= 0) {
        this.next = cfg.dustGapMinS + this.rnd() * (cfg.dustGapMaxS - cfg.dustGapMinS);
        this.puffInView(viewX, viewY, viewW, viewH);
      }
      if (this.burstLeft > 0) {
        this.burstLeft -= dtS;
        this.burstAcc += dtS * BURST_RATE_HZ;
        while (this.burstAcc >= 1) {
          this.burstAcc--;
          for (const s of this.spots) this.puffAt(s.minX + this.rnd() * (s.maxX - s.minX), s.minY + this.rnd() * (s.maxY - s.minY));
        }
      }
    } else if (!active) this.burstLeft = 0;
    this.step(dtS);
  }

  /** Story 16.5 (a TV with several views): is this place shown by one of them? */
  seen: ((x: number, y: number) => boolean) | null = null;

  /** A puff at a rubble box in view (a random point on it), else nothing (no puff off screen). */
  private puffInView(vx: number, vy: number, vw: number, vh: number): void {
    const n = this.spots.length;
    if (n === 0) return;
    const start = Math.floor(this.rnd() * n);
    for (let k = 0; k < n; k++) {
      const s = this.spots[(start + k) % n] as MapBox;
      if (s.maxX < vx || s.minX > vx + vw || s.maxY < vy || s.minY > vy + vh) continue;
      const x = s.minX + this.rnd() * (s.maxX - s.minX);
      const y = s.minY + this.rnd() * (s.maxY - s.minY);
      if (this.seen && !this.seen(x, y)) continue;
      const pan = tvSound() ? positionalPan(x, y) : Math.max(-1, Math.min(1, ((x - vx) / vw) * 2 - 1));
      if (this.falls) {
        this.puffs++;
        this.falls.spawn(x, y, pan); // B4: the sound on the first big chip's landing
      } else {
        this.puffAt(x, y);
        playSfx("debris_fall", pan);
      }
      return;
    }
  }

  private puffAt(x: number, y: number): void {
    this.puffs++;
    if (this.falls) {
      this.falls.spawn(x, y, Number.NaN); // the collapse burst: the same falls, silent (its ruins_rumble plays)
      return;
    }
    let placed = 0;
    for (let i = 0; i < this.sAge.length && placed < PUFF_SMOKE; i++) {
      if ((this.sAge[i] as number) >= 0) continue;
      this.sAge[i] = 0;
      this.sX[i] = x + (this.rnd() - 0.5) * 0.6;
      this.sY[i] = y + (this.rnd() - 0.5) * 0.4;
      this.sVx[i] = (this.rnd() - 0.3) * 0.3;
      (this.smoke[i] as Phaser.GameObjects.Image).setTint(this.tint).setVisible(true);
      placed++;
    }
    placed = 0;
    for (let i = 0; i < this.gAge.length && placed < PUFF_GRIT; i++) {
      if ((this.gAge[i] as number) >= 0) continue;
      this.gAge[i] = 0;
      this.gX[i] = x + (this.rnd() - 0.5) * 0.5;
      this.gY[i] = y + (this.rnd() - 0.5) * 0.3;
      this.gVx[i] = (this.rnd() - 0.5) * 0.6;
      (this.grit[i] as Phaser.GameObjects.Image).setTint(this.tint).setVisible(true);
      placed++;
    }
  }

  private step(dtS: number): void {
    if (this.falls) {
      this.stepFalls(this.falls, dtS);
      return;
    }
    for (let i = 0; i < this.sAge.length; i++) {
      const age = this.sAge[i] as number;
      if (age < 0) continue;
      const a = age + dtS;
      const img = this.smoke[i] as Phaser.GameObjects.Image;
      if (a >= SMOKE_LIFE_S) {
        this.sAge[i] = -1;
        img.setVisible(false);
        continue;
      }
      this.sAge[i] = a;
      const u = a / SMOKE_LIFE_S;
      const size = SMOKE_M * (1 + SMOKE_GROW * u);
      img.setPosition((this.sX[i] as number) + (this.sVx[i] as number) * a, (this.sY[i] as number) + 0.15 * a).setDisplaySize(size, size).setAlpha(SMOKE_ALPHA * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u));
    }
    for (let i = 0; i < this.gAge.length; i++) {
      const age = this.gAge[i] as number;
      if (age < 0) continue;
      const a = age + dtS;
      const img = this.grit[i] as Phaser.GameObjects.Image;
      if (a >= GRIT_LIFE_S) {
        this.gAge[i] = -1;
        img.setVisible(false);
        continue;
      }
      this.gAge[i] = a;
      const u = a / GRIT_LIFE_S;
      // A top-down fall: the chip drops toward its landing point "up the screen" and settles.
      const lift = GRIT_DROP_M * (1 - u) * (1 - u) * 0.3;
      img.setPosition((this.gX[i] as number) + (this.gVx[i] as number) * a * 0.3, (this.gY[i] as number) - lift).setRotation(a * 6).setAlpha(1 - u);
    }
  }

  /** Story 9.20: advances the falls and places their images (frames fixed per slot; no allocation). */
  private stepFalls(f: DustFalls, dtS: number): void {
    if (dtS > 0) f.step(dtS, this.onLanding);
    const c = this.chipLook;
    for (let i = 0; i < this.fallChips.length; i++) {
      const img = this.fallChips[i] as Phaser.GameObjects.Image;
      const sh = this.chipShadows[i];
      if (!f.chip(i, c)) {
        if (img.visible) img.setVisible(false);
        if (sh?.visible) sh.setVisible(false);
        continue;
      }
      const k = this.chipK[i % 3] as { x: number; y: number };
      img.setPosition(c.x, c.y).setAlpha(c.alpha).setDisplaySize(c.size * k.x, c.size * k.y).setVisible(true);
      // the shadow picture is the chip's blurred silhouette with its blur margin (26 px for the chip's 20)
      if (sh) sh.setPosition(c.sx, c.sy).setAlpha(c.sAlpha).setDisplaySize(c.sSize * 1.3 * this.shadowK.x, c.sSize * 1.3 * this.shadowK.y).setVisible(true);
    }
    const p = this.puffLook;
    for (let i = 0; i < this.fallPuffs.length; i++) {
      const img = this.fallPuffs[i] as Phaser.GameObjects.Image;
      if (!f.puff(i, p)) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const k = this.dustK[i % 3] as { x: number; y: number };
      img.setPosition(p.x, p.y).setAlpha(p.alpha).setDisplaySize(p.w * k.x, p.h * k.y).setVisible(true);
    }
  }

  /** Story 9.20 (tests): the falls' clock (null: today's look this run). */
  get fallsCore(): DustFalls | null {
    return this.falls;
  }

  /** Live particles (tests: the caps hold). */
  get live(): number {
    if (this.falls) return this.falls.live;
    let n = 0;
    for (const a of this.sAge) if (a >= 0) n++;
    for (const a of this.gAge) if (a >= 0) n++;
    return n;
  }

  destroy(): void {
    for (const img of [...this.smoke, ...this.grit, ...this.fallPuffs, ...this.fallChips, ...this.chipShadows]) img.destroy();
    this.smoke.length = 0;
    this.grit.length = 0;
    this.fallPuffs.length = 0;
    this.fallChips.length = 0;
    this.chipShadows.length = 0;
  }
}
