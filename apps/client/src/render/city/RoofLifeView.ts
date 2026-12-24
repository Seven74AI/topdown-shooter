import type * as Phaser from "phaser";
import type { TakeLook } from "./takeLook";
import {
  SMOKE,
  SMOKE_ALPHA,
  SMOKE_REACH,
  SMOKE_SHADOWS,
  SMOKE_SHADOW_K,
  STACKS,
  STEAM,
  STEAM_REACH,
  fanSpeed,
  fanTurns,
  fansOf,
  newPuff,
  newestPuff,
  onCavedCorner,
  puffAt,
  puffBorn,
  smokeReachK,
  stackLit,
  steamAlpha,
  steamVentsOf,
  ventSteams,
  type Plume,
  type Reach,
  type RoofFan,
} from "./roofLife";
import { PUFF_FRAMES, PUFF_PX, ROOF_LIFE, ensureRoofLifeArt, fanFrame, fanScale, fanSizeOf, roofTint } from "./roofLifeArt";
import { VENT_R } from "./roofLayout";

/**
 * Depths: just over the baked city (0), so under everything that lives on the street or signals anything (scorch 0.95,
 * rain 1.45, warnings, characters, silhouettes, icons, darkness, fog). Bottom to top: the fan's well, its blades, its shade
 * and grille, all under the rain's wet patches (0.05), which gloss them like the painted roof; the smoke's shadow; steam; smoke.
 */
export const ROOF_DEPTH = Object.freeze({ well: 0.04, blades: 0.041, top: 0.042, shadow: 0.064, steam: 0.07, smoke: 0.075 });
/** A fan that loses its power runs down in this long (s). */
const COAST_S = 1.2;
const STEAM_TINT = [244, 247, 250] as const;
const SMOKE_TINT = [226, 229, 234] as const;

type Img = Phaser.GameObjects.Image;

/** One thing that smokes or steams. `until`: the clock when it went out (its last puffs still drift off); Infinity: on. */
interface Source {
  x: number;
  y: number;
  seed: number;
  clock: number;
  until: number;
}
const newSource = (): Source => ({ x: 0, y: 0, seed: 0, clock: 0, until: Number.NEGATIVE_INFINITY });

/** Keeps the `cap` nearest of the ids offered, nearest first (no allocation after construction). */
export class Nearest {
  readonly ids: Int32Array;
  private readonly d: Float64Array;
  count = 0;
  constructor(readonly cap: number) {
    this.ids = new Int32Array(cap);
    this.d = new Float64Array(cap);
  }
  offer(id: number, dist: number): void {
    let i = this.count;
    if (i === this.cap) {
      if (this.cap === 0 || dist >= (this.d[i - 1] as number)) return;
      i--;
    } else this.count++;
    for (; i > 0 && (this.d[i - 1] as number) > dist; i--) {
      this.d[i] = this.d[i - 1] as number;
      this.ids[i] = this.ids[i - 1] as number;
    }
    this.d[i] = dist;
    this.ids[i] = id;
  }
}

/** A row of puff images filled from the first one each frame. */
class PuffRow {
  readonly imgs: Img[] = [];
  private readonly pic: Int8Array;
  used = 0;
  private shown = 0;
  constructor(scene: Phaser.Scene, n: number, depth: number) {
    for (let i = 0; i < n; i++) this.imgs.push(scene.add.image(0, 0, ROOF_LIFE, PUFF_FRAMES[0]).setDepth(depth).setVisible(false));
    this.pic = new Int8Array(n);
  }
  put(x: number, y: number, size: number, rot: number, alpha: number, pic: number): void {
    const i = this.used++;
    const img = this.imgs[i] as Img;
    if (this.pic[i] !== pic) {
      this.pic[i] = pic;
      img.setFrame(PUFF_FRAMES[pic] as string);
    }
    img.setPosition(x, y).setScale(size / PUFF_PX).setRotation(rot).setAlpha(alpha);
    if (!img.visible) img.setVisible(true);
  }
  /** Hides what the last frame showed and this one didn't fill. */
  end(): void {
    for (let i = this.used; i < this.shown; i++) (this.imgs[i] as Img).setVisible(false);
    this.shown = this.used;
  }
}

/**
 * Story 9.24: the living rooftops (designer 2026-12-24: CH-A + CH-C, SM-A, FN-A, 1–4 steaming vents per roof): the fans
 * turn in their painted wells, some vents steam and the two chimneys smoke, dying stage by stage with the power
 * (`roofLife.ts` has the brief and the rules). Made by `CityView` for a run on the approved city look only. Pooled and
 * capped (`controls.json › fx.maxRoofFans / maxRoofPuffs`, nearest the view's centre first), culled, nothing allocated
 * per frame. Mood only: no light, no sound, no meaning.
 */
export class RoofLifeView {
  private readonly fans: readonly RoofFan[];
  /** Per fan: angle, speed now, whether a caved corner took it, its sprite slot (−1: none), wanted this frame. */
  private readonly angle: Float64Array;
  private readonly spin: Float64Array;
  private readonly gone: Uint8Array;
  private readonly slotOf: Int16Array;
  private readonly wanted: Uint8Array;
  /** Per slot: its fan (−1: free). */
  private readonly fanOfSlot: Int16Array;
  private readonly wells: Img[] = [];
  private readonly blades: Img[] = [];
  private readonly tops: Img[] = [];
  private readonly nearFans: Nearest;

  /** The chimneys first, then the steaming vents. */
  private readonly sources: Source[];
  private readonly nStacks: number;
  private nSources: number;
  private readonly nearPlumes: Nearest;
  private readonly smoke: PuffRow;
  private readonly shadows: PuffRow;
  private readonly steam: PuffRow;
  private readonly puffCap: number;
  private readonly puff = newPuff();

  private stage = 0;
  private powerOut = false;
  private seed = Number.NaN;
  private clockS = 0;
  /** Drawn this frame (tests, browser checks). */
  fansShown = 0;
  puffsShown = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly look: TakeLook,
    caps: { readonly maxRoofFans: number; readonly maxRoofPuffs: number },
    lowFx: boolean,
  ) {
    ensureRoofLifeArt(scene);
    this.fans = fansOf(look.roofs.values());
    const n = this.fans.length;
    this.angle = Float64Array.from(this.fans, (f) => f.rest);
    this.spin = new Float64Array(n);
    this.gone = new Uint8Array(n);
    this.slotOf = new Int16Array(n).fill(-1);
    this.wanted = new Uint8Array(n);
    const nf = Math.min(n, caps.maxRoofFans);
    this.fanOfSlot = new Int16Array(nf).fill(-1);
    this.nearFans = new Nearest(nf);
    for (const [layer, imgs] of [["well", this.wells], ["blades", this.blades], ["top", this.tops]] as const) {
      for (let i = 0; i < nf; i++) imgs.push(scene.add.image(0, 0, ROOF_LIFE, fanFrame(layer, 0)).setDepth(ROOF_DEPTH[layer]).setVisible(false));
    }

    this.puffCap = lowFx ? caps.maxRoofPuffs >> 1 : caps.maxRoofPuffs;
    this.nStacks = this.nSources = look.stacks.length;
    let maxVents = 0;
    for (const l of look.roofs.values()) maxVents += l.vents.length;
    this.sources = Array.from({ length: this.nStacks + maxVents }, newSource);
    look.stacks.forEach((s, i) => {
      const src = this.sources[i] as Source;
      const k = STACKS[s.kind];
      src.x = s.x + k.mouthX;
      src.y = s.y;
      src.seed = k.smokeSeed;
      src.clock = k.clock;
    });
    this.nearPlumes = new Nearest(this.sources.length);
    this.shadows = new PuffRow(scene, lowFx ? 0 : Math.min(this.puffCap, this.nStacks * SMOKE_SHADOWS), ROOF_DEPTH.shadow);
    this.steam = new PuffRow(scene, Math.min(this.puffCap, maxVents * STEAM.n), ROOF_DEPTH.steam);
    this.smoke = new PuffRow(scene, Math.min(this.puffCap, this.nStacks * SMOKE.n), ROOF_DEPTH.smoke);
    for (const img of this.shadows.imgs) img.setTint(0);
  }

  /** The city shows `stage` now (`CityView.finishStage`): the night's tint, what has lost its power, what a corner took. */
  setStage(stage: number, powerOut: boolean): void {
    const first = this.stage === 0;
    this.stage = stage;
    this.powerOut = powerOut;
    const d = this.look.dressing;
    const night = roofTint(stage, 255, 255, 255);
    for (const row of [this.wells, this.blades, this.tops]) for (const img of row) img.setTint(night);
    for (const img of this.steam.imgs) img.setTint(roofTint(stage, ...STEAM_TINT));
    for (const img of this.smoke.imgs) img.setTint(roofTint(stage, ...SMOKE_TINT));
    this.fans.forEach((f, i) => {
      this.gone[i] = onCavedCorner(d, stage, f.x, f.y, f.r) ? 1 : 0;
      if (first) this.spin[i] = this.target(i);
    });
    this.look.stacks.forEach((s, i) => this.light(this.sources[i] as Source, stackLit(s.kind, stage), false));
    this.lightVents();
  }

  /** The steaming vents of the run (its seed: the server's online), kept until the seed changes. */
  private chooseVents(seed: number): void {
    this.seed = seed;
    const vents = steamVentsOf(this.look.roofs.values(), seed);
    this.nSources = this.nStacks + vents.length;
    vents.forEach((v, i) => {
      const src = this.sources[this.nStacks + i] as Source;
      src.x = v.x;
      src.y = v.y;
      src.seed = v.seed;
      src.clock = v.seed * 3.7 + 20;
      src.until = Number.NEGATIVE_INFINITY;
    });
    this.ventRanks = vents;
    this.lightVents();
  }
  private ventRanks: ReturnType<typeof steamVentsOf> = [];
  private lightVents(): void {
    this.ventRanks.forEach((v, i) => {
      const taken = onCavedCorner(this.look.dressing, this.stage, v.x, v.y, VENT_R);
      this.light(this.sources[this.nStacks + i] as Source, !this.powerOut && !taken && ventSteams(v, this.stage), taken);
    });
  }
  /** Turns a source on or off; off, no new puff leaves it, and the ones in the air drift off (`cut`: gone at once). */
  private light(s: Source, on: boolean, cut: boolean): void {
    if (on) s.until = Number.POSITIVE_INFINITY;
    else if (cut) s.until = Number.NEGATIVE_INFINITY;
    else if (s.until === Number.POSITIVE_INFINITY) s.until = this.clockS;
  }

  private target(i: number): number {
    const f = this.fans[i] as RoofFan;
    return !this.powerOut && fanTurns(f, this.stage) ? fanSpeed(f, this.stage, this.clockS) : 0;
  }

  /** One frame: the view in metres; `dtS` 0 while paused (everything holds still); `runSeed` once it is known. */
  update(runSeed: number, viewX: number, viewY: number, viewW: number, viewH: number, dtS: number): void {
    if (this.stage === 0) return;
    if (runSeed !== this.seed) this.chooseVents(runSeed);
    this.clockS += dtS;
    this.updateFans(viewX, viewY, viewW, viewH, dtS);
    this.updatePlumes(viewX, viewY, viewW, viewH);
  }

  private updateFans(vx: number, vy: number, vw: number, vh: number, dtS: number): void {
    const near = this.nearFans;
    near.count = 0;
    for (let i = 0; i < this.fans.length; i++) {
      const f = this.fans[i] as RoofFan;
      this.wanted[i] = 0;
      if (this.gone[i] || f.x + f.r < vx || f.x - f.r > vx + vw || f.y + f.r < vy || f.y - f.r > vy + vh) continue;
      near.offer(i, (f.x - vx - vw / 2) ** 2 + (f.y - vy - vh / 2) ** 2);
    }
    for (let k = 0; k < near.count; k++) this.wanted[near.ids[k] as number] = 1;
    for (let s = 0; s < this.fanOfSlot.length; s++) {
      const i = this.fanOfSlot[s] as number;
      if (i >= 0 && !this.wanted[i]) {
        this.fanOfSlot[s] = -1;
        this.slotOf[i] = -1;
        this.showFan(s, false);
      }
    }
    let free = 0;
    for (let k = 0; k < near.count; k++) {
      const i = near.ids[k] as number;
      const target = this.target(i);
      let s = this.slotOf[i] as number;
      if (s < 0) {
        while ((this.fanOfSlot[free] as number) >= 0) free++;
        s = free;
        this.fanOfSlot[s] = i;
        this.slotOf[i] = s;
        this.spin[i] = target; // it ran on unseen
        this.placeFan(s, this.fans[i] as RoofFan);
      }
      // without power the blades run down, never jump
      const now = this.spin[i] as number;
      this.spin[i] = target > 0 ? target : Math.max(0, now - ((this.fans[i] as RoofFan).speed / COAST_S) * dtS);
      this.angle[i] = ((this.angle[i] as number) + (this.spin[i] as number) * dtS) % (2 * Math.PI);
      (this.blades[s] as Img).setRotation(this.angle[i] as number);
    }
    this.fansShown = near.count;
  }
  private placeFan(s: number, f: RoofFan): void {
    const size = fanSizeOf(f.r);
    const k = fanScale(f.r, size);
    (this.wells[s] as Img).setFrame(fanFrame("well", size)).setPosition(f.x, f.y).setScale(k);
    (this.blades[s] as Img).setFrame(fanFrame("blades", size)).setPosition(f.x, f.y).setScale(k);
    (this.tops[s] as Img).setFrame(fanFrame("top", size)).setPosition(f.x, f.y).setScale(k);
    this.showFan(s, true);
  }
  private showFan(s: number, on: boolean): void {
    (this.wells[s] as Img).setVisible(on);
    (this.blades[s] as Img).setVisible(on);
    (this.tops[s] as Img).setVisible(on);
  }

  private updatePlumes(vx: number, vy: number, vw: number, vh: number): void {
    const near = this.nearPlumes;
    near.count = 0;
    for (let i = 0; i < this.nSources; i++) {
      const s = this.sources[i] as Source;
      const smoke = i < this.nStacks;
      const reach: Reach = smoke ? SMOKE_REACH : STEAM_REACH;
      if (this.clockS > s.until + (smoke ? SMOKE.life : STEAM.life)) continue;
      if (s.x + reach.right < vx || s.x - reach.left > vx + vw || s.y + reach.down < vy || s.y - reach.up > vy + vh) continue;
      near.offer(i, (s.x - vx - vw / 2) ** 2 + (s.y - vy - vh / 2) ** 2);
    }
    this.smoke.used = this.shadows.used = this.steam.used = 0;
    const withShadow = this.shadows.imgs.length > 0;
    let left = this.puffCap;
    for (let q = 0; q < near.count; q++) {
      const i = near.ids[q] as number;
      const smoke = i < this.nStacks;
      const cost = smoke ? SMOKE.n + (withShadow ? SMOKE_SHADOWS : 0) : STEAM.n;
      if (cost > left) break; // whole plumes only, nearest first
      left -= cost;
      this.drawPlume(this.sources[i] as Source, smoke, withShadow);
    }
    this.smoke.end();
    this.shadows.end();
    this.steam.end();
    this.puffsShown = this.smoke.used + this.shadows.used + this.steam.used;
  }
  private drawPlume(s: Source, smoke: boolean, withShadow: boolean): void {
    const p: Plume = smoke ? SMOKE : STEAM;
    const reachK = smoke ? smokeReachK(this.stage) : 1;
    const t = this.clockS + s.clock;
    const alpha = smoke ? SMOKE_ALPHA : steamAlpha(t - s.clock, s.seed);
    const seed = smoke ? s.seed : s.seed * 17;
    const o = this.puff;
    const newest = newestPuff(p, t);
    // oldest first: the young puffs lie over the ones that have drifted on
    for (let k = newest - p.n + 1; k <= newest; k++) {
      if (puffBorn(p, k) > s.until + s.clock || !puffAt(p, reachK, s.x, s.y, t, k, seed, o)) continue;
      const a = alpha * o.alpha;
      if (smoke) {
        this.smoke.put(o.x, o.y, o.size, o.rot, a, o.pic);
        if (withShadow && k % 2 === 0) this.shadows.put(o.sx, o.sy, o.size, o.rot, a * SMOKE_SHADOW_K, o.pic);
      } else this.steam.put(o.x, o.y, o.size, o.rot, a, o.pic);
    }
  }

  /** What every player must see alike (tests, browser checks): the vents steaming now and the fans still powered. */
  get state(): { stage: number; seed: number; steaming: string[]; turning: number[]; smoking: string[] } {
    const on = (s: Source | undefined): boolean => s?.until === Number.POSITIVE_INFINITY;
    return {
      stage: this.stage,
      seed: this.seed,
      steaming: this.sources.slice(this.nStacks, this.nSources).filter(on).map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)}`),
      turning: this.fans.flatMap((f, i) => (!this.gone[i] && !this.powerOut && fanTurns(f, this.stage) ? [i] : [])),
      smoking: this.look.stacks.filter((_, i) => on(this.sources[i])).map((s) => s.kind),
    };
  }

  destroy(): void {
    for (const row of [this.wells, this.blades, this.tops, this.smoke.imgs, this.shadows.imgs, this.steam.imgs]) {
      for (const img of row) img.destroy();
      row.length = 0;
    }
  }
}
