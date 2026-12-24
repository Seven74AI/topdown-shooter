import * as Phaser from "phaser";
import { BF } from "./gunFx";
import { FX_BAND_REPAIR, FX_BAND_UPGRADE, FX_BRASS, FX_STEEL, FX_WOOD, TURRET_FX_KEY, TURRET_FX_SCALE } from "./city/turretBake";
import { TURRET, brassAt, c01, type Case } from "./turretPlan";

/** Lying on the road, under every building; in the air, over the turrets, under the zombies. */
const ROAD_DEPTH = 2.94;
const AIR_DEPTH = 4.95;
/** Chips of all turrets at once: the oldest is used again. */
const CHIP_CAP = 72;
/** A repeatable 0..1. */
const spray = (i: number, n: number): number => {
  const v = Math.sin(i * 91.7 + n * 47.3) * 43758.5;
  return v - Math.floor(v);
};

/** One turret's spent cases: a ring of `cap`. */
export class Brass {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly at: Float64Array;
  private readonly angle: Float64Array;
  private readonly no: Int32Array;
  /** 0 hidden, 1 flying, 2 lying still. */
  private readonly state: Uint8Array;
  private shots = 0;
  private live = 0;
  private readonly c: Case = { x: 0, y: 0, r: 0, k: 0, alpha: 0 };

  constructor(private readonly scene: Phaser.Scene, readonly cap: number) {
    this.at = new Float64Array(cap);
    this.angle = new Float64Array(cap);
    this.no = new Int32Array(cap);
    this.state = new Uint8Array(cap);
  }
  /** Cases to be seen now. */
  get count(): number { return this.live; }

  add(now: number, a: number): void {
    const i = this.shots % this.cap;
    if (!this.imgs[i]) this.imgs[i] = this.scene.add.image(0, 0, TURRET_FX_KEY, FX_BRASS).setScale(TURRET_FX_SCALE).setVisible(false);
    if (this.state[i] === 0) this.live++;
    this.at[i] = now;
    this.angle[i] = a;
    this.no[i] = this.shots++;
    this.state[i] = 1;
    (this.imgs[i] as Phaser.GameObjects.Image).setDepth(AIR_DEPTH);
  }
  /** `seen` false: off screen, nothing is drawn. */
  update(now: number, x: number, y: number, seen: boolean): void {
    if (this.live === 0) return;
    const B = TURRET.brass;
    for (let i = 0; i < this.cap; i++) {
      if (this.state[i] === 0) continue;
      const img = this.imgs[i] as Phaser.GameObjects.Image;
      const age = now - (this.at[i] as number);
      if (age >= B.flyS + B.stayS) {
        this.state[i] = 0;
        this.live--;
        img.setVisible(false);
        continue;
      }
      if (img.visible !== seen) img.setVisible(seen);
      if (!seen) continue;
      if (this.state[i] === 2) { // it lies there: only its fade changes
        if (age > B.flyS + B.stayS - 0.5) img.setAlpha(c01((B.flyS + B.stayS - age) / 0.5));
        continue;
      }
      const c = brassAt(this.c, this.angle[i] as number, this.no[i] as number, Math.max(0, age));
      img.setPosition(x + c.x, y + c.y).setRotation(c.r).setAlpha(c.alpha);
      if (c.k >= 1) {
        this.state[i] = 2;
        img.setDepth(ROAD_DEPTH);
      }
    }
  }
  clear(): void {
    this.state.fill(0);
    this.live = 0;
    for (const i of this.imgs) i?.setVisible(false);
  }
  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}

/** The chips that fly off at a step of damage. */
export class Chips {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly f = new Float64Array(CHIP_CAP * 4); // born, x, y, seed
  private readonly n = new Int32Array(CHIP_CAP);
  private next = 0;
  private live = 0;
  constructor(private readonly scene: Phaser.Scene) {}
  get count(): number { return this.live; }

  burst(now: number, x: number, y: number, n: number, seed: number): void {
    for (let i = 0; i < n; i++) {
      const s = this.next;
      this.next = (s + 1) % CHIP_CAP;
      const frame = i % 3 ? FX_WOOD : FX_STEEL;
      let img = this.imgs[s];
      if (!img) img = this.imgs[s] = this.scene.add.image(0, 0, TURRET_FX_KEY, frame).setDepth(AIR_DEPTH).setVisible(false);
      if (!img.visible) this.live++;
      img.setFrame(frame).setScale(TURRET_FX_SCALE * (0.55 + 0.55 * spray(i, seed + 3)), TURRET_FX_SCALE).setVisible(true);
      this.f[s * 4] = now;
      this.f[s * 4 + 1] = x;
      this.f[s * 4 + 2] = y;
      this.f[s * 4 + 3] = seed;
      this.n[s] = i;
    }
  }
  update(now: number): void {
    if (this.live === 0) return;
    const H = TURRET.hurt;
    for (let s = 0; s < this.imgs.length; s++) {
      const img = this.imgs[s];
      if (!img?.visible) continue;
      const age = now - (this.f[s * 4] as number);
      if (age >= H.chipsS + H.chipsFadeS) {
        img.setVisible(false);
        this.live--;
        continue;
      }
      const i = this.n[s] as number;
      const seed = this.f[s * 4 + 3] as number;
      const k = 1 - (1 - c01(age / H.chipsS)) ** 2;
      const a = spray(i, seed) * Math.PI * 2;
      const d = 0.28 + (0.2 + 0.45 * spray(i, seed + 1)) * k;
      img
        .setPosition((this.f[s * 4 + 1] as number) + Math.cos(a) * d, (this.f[s * 4 + 2] as number) + Math.sin(a) * d - 0.5 * k * (1 - k))
        .setRotation(spray(i, seed + 2) * 6 + k * 7)
        .setAlpha(1 - c01((age - H.chipsS) / H.chipsFadeS));
    }
  }
  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}

/** As `GunfireFx`'s building bands. */
const BAND_DEPTH = 9;
const BAND_CAP = 8;
/** The band round a turret at an upgrade (closes in) or a repair (spreads): `GunfireFx`'s times, on a square foot. */
export class Bands {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly at = new Float64Array(BAND_CAP);
  private readonly repair = new Uint8Array(BAND_CAP);
  private next = 0;
  private live = 0;
  constructor(private readonly scene: Phaser.Scene) {}
  get count(): number { return this.live; }

  show(now: number, x: number, y: number, repair: boolean): void {
    const i = this.next;
    this.next = (i + 1) % BAND_CAP;
    let img = this.imgs[i];
    if (!img) img = this.imgs[i] = this.scene.add.image(0, 0, TURRET_FX_KEY, FX_BAND_UPGRADE).setDepth(BAND_DEPTH).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    if (!img.visible) this.live++;
    img.setFrame(repair ? FX_BAND_REPAIR : FX_BAND_UPGRADE).setPosition(x, y).setVisible(true);
    this.at[i] = now;
    this.repair[i] = repair ? 1 : 0;
    this.pose(img, i, now);
  }
  update(now: number): void {
    if (this.live === 0) return;
    for (let i = 0; i < this.imgs.length; i++) {
      const img = this.imgs[i];
      if (!img?.visible) continue;
      this.pose(img, i, now);
      if ((now - (this.at[i] as number)) * 1000 < BF.ms) continue;
      img.setVisible(false);
      this.live--;
    }
  }
  private pose(img: Phaser.GameObjects.Image, i: number, now: number): void {
    const ms = (now - (this.at[i] as number)) * 1000;
    const repair = this.repair[i] === 1;
    const k = repair ? 1 + BF.repairGrow * c01(ms / BF.ms) : BF.upgradeFrom - (BF.upgradeFrom - 1) * c01(ms / BF.upgradeClampMs);
    const from = repair ? BF.ms * 0.3 : BF.upgradeHoldMs;
    img.setScale(TURRET_FX_SCALE * k).setAlpha(1 - c01((ms - from) / (BF.ms - from)));
  }
  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}
