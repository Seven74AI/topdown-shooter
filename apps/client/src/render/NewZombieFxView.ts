import type Phaser from "phaser";
import { ATLAS_FX, FX_GLOW } from "./city/spriteAtlas";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { glowK } from "./fx/fxQuality";
import { RING_OUT_ALPHA, RING_OUT_S, PLAN, ringAlpha, ringRadius, waveAlpha, waveRadius } from "./newZombiePlan";

/** The ring and the wave lie on the street: over the blood, under every body. */
export const SCREAM_RING_DEPTH = 4.3;
/** Sparks fly off the front of the shield: over the bodies. */
const SPARK_DEPTH = 6.05;
/** The plan's danger red. */
const RED = 0xe0402e;
/** At most two Screamers live at once (balance `maxAlive`); the rest is room for the ones that just died. */
const RINGS = 8;
const SPARKS = 12;
const SPARK_S = 0.12;
const SPARK_COLOUR = 0xfffaec;
const GLOW_TINT = 0xfff8e6;
/** The shield's front face: this far ahead of him, this far to either side (m). */
const SHIELD_FRONT_M = 0.47;
const SHIELD_HALF_M = 0.36;

const FREE = 0;
const WARN = 1;
const SCREAM = 2;

/** Who warns or screams now: `t` s into the warning (−1: not), `u` s into the scream (−1: not), `vis` its drawn alpha. */
export interface ScreamSource {
  forEachScream(fn: (id: number, x: number, y: number, t: number, warnS: number, u: number, vis: number) => void): void;
}

/**
 * Stories 14.3 / 14.4: the effects of the approved action plan. The red ring that closes in on a warning Screamer, the red wave
 * out to the scream's reach, and the white sparks where a shield stops a bullet. Pooled, no allocation per frame; ring and wave
 * follow the times the zombie itself is drawn at (the simulation's). `?fx=low`: fewer sparks, no spark glow, one wave line; the
 * warning ring is never reduced.
 */
export class NewZombieFxView {
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly glows: (Phaser.GameObjects.Image | undefined)[] = new Array<undefined>(SPARKS).fill(undefined);
  private readonly mode = new Uint8Array(RINGS);
  private readonly owner = new Int32Array(RINGS).fill(-1);
  private readonly seen = new Uint8Array(RINGS);
  private readonly x = new Float32Array(RINGS);
  private readonly y = new Float32Array(RINGS);
  private readonly t = new Float32Array(RINGS);
  private readonly total = new Float32Array(RINGS);
  private readonly out = new Float32Array(RINGS);
  private readonly vis = new Float32Array(RINGS);
  private readonly sx = new Float32Array(SPARKS);
  private readonly sy = new Float32Array(SPARKS);
  private readonly sa = new Float32Array(SPARKS);
  private readonly sAge = new Float32Array(SPARKS).fill(1);
  private next = 0;
  private shots = 0;
  private drawn = false;
  private sparking = false;
  /** Rings and waves drawn now, sparks drawn now (tests). */
  live = 0;
  sparks = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    /** The scream's reach (m; balance). */
    private readonly reachM: number = PLAN.screamer.waveM,
    private readonly low = false,
  ) {
    this.rings = scene.add.graphics().setDepth(SCREAM_RING_DEPTH);
    this.lines = scene.add.graphics().setDepth(SPARK_DEPTH);
  }

  private readonly take = (id: number, x: number, y: number, t: number, warnS: number, u: number, vis: number): void => {
    let k = -1;
    for (let i = 0; i < RINGS; i++) if (this.mode[i] !== FREE && this.owner[i] === id && this.seen[i] === 0) k = i;
    // a new zombie in a dead one's slot gets its own entry: a warning never follows its own scream's wave
    if (k >= 0 && t >= 0 && (this.mode[k] === SCREAM || (this.out[k] as number) > 0)) k = -1;
    if (k < 0) {
      if (u >= PLAN.screamer.waveS) return;
      k = this.mode.indexOf(FREE);
      if (k < 0) return;
      this.out[k] = 0;
    }
    this.owner[k] = id;
    this.seen[k] = 1;
    this.mode[k] = t >= 0 ? WARN : SCREAM;
    this.t[k] = t >= 0 ? t : u;
    this.total[k] = warnS;
    this.x[k] = x;
    this.y[k] = y;
    this.vis[k] = vis;
  };

  /**
   * A shield stopped a bullet flying along the unit (dirX, dirY): sparks on the face of the shield of the zombie at (x, y)
   * that points along `facing`.
   */
  shieldHit(x: number, y: number, facing: number, dirX: number, dirY: number): void {
    const k = this.next;
    this.next = (k + 1) % SPARKS;
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    const ahead = Math.max(0.35, -(dirX * c + dirY * s));
    const across = dirX * s - dirY * c; // toward the zombie's right hand (+y of its frame)
    // where the bullet's line crosses the shield, a little apart from the one before
    const jitter = ((this.shots++ * 0.618) % 1) * 0.3 - 0.15;
    const lat = Math.max(-SHIELD_HALF_M, Math.min(SHIELD_HALF_M, (across / ahead) * SHIELD_FRONT_M + jitter));
    this.sx[k] = x + c * SHIELD_FRONT_M - s * lat;
    this.sy[k] = y + s * SHIELD_FRONT_M + c * lat;
    this.sa[k] = facing;
    this.sAge[k] = 0;
  }

  /** Once per frame, after the zombies are placed. `dark`: a blackout: the ring and the wave read above the dark. */
  update(src: ScreamSource, dtS: number, dark = false): void {
    this.seen.fill(0);
    src.forEachScream(this.take);
    this.drawRings(dtS, dark);
    this.drawSparks(dtS);
  }

  private drawRings(dtS: number, dark: boolean): void {
    const g = this.rings;
    let live = 0;
    for (let k = 0; k < RINGS; k++) {
      if (this.mode[k] === FREE) continue;
      if (live === 0) {
        g.clear();
        g.setDepth(dark ? ABOVE_DARK.hazard : SCREAM_RING_DEPTH);
      }
      const v = this.vis[k] as number;
      if (this.mode[k] === WARN) {
        let a: number;
        if (this.seen[k] === 1) a = ringAlpha(this.t[k] as number, this.total[k] as number);
        else {
          // dead in the warning: the ring dies with it
          this.out[k] = (this.out[k] as number) + dtS;
          a = RING_OUT_ALPHA * (1 - (this.out[k] as number) / RING_OUT_S);
          if (a <= 0) {
            this.mode[k] = FREE;
            continue;
          }
        }
        g.lineStyle(0.05 + 0.03 * a, RED, a * v).strokeCircle(this.x[k] as number, this.y[k] as number, ringRadius(this.t[k] as number, this.total[k] as number));
      } else {
        if (this.seen[k] === 0) this.t[k] = (this.t[k] as number) + dtS; // it died screaming: the wave is out already
        const u = this.t[k] as number;
        const a = waveAlpha(u);
        if (a <= 0) {
          this.mode[k] = FREE;
          continue;
        }
        const r = waveRadius(u, this.reachM);
        if (r > 0) {
          g.lineStyle(0.14, RED, a * v).strokeCircle(this.x[k] as number, this.y[k] as number, r);
          if (!this.low) g.lineStyle(0.07, RED, a * 0.4 * v).strokeCircle(this.x[k] as number, this.y[k] as number, r * 0.86);
        }
      }
      live++;
    }
    if (live === 0 && this.drawn) g.clear();
    this.drawn = live > 0;
    this.live = live;
  }

  private drawSparks(dtS: number): void {
    const g = this.lines;
    let live = 0;
    const n = this.low ? 3 : 5;
    const k0 = this.low ? 0 : glowK();
    for (let k = 0; k < SPARKS; k++) {
      const age = this.sAge[k] as number;
      if (age >= SPARK_S) {
        if (this.glows[k]?.visible) this.glows[k]?.setVisible(false);
        continue;
      }
      if (live === 0) g.clear();
      live++;
      const p = 1 - age / SPARK_S;
      const x = this.sx[k] as number;
      const y = this.sy[k] as number;
      g.lineStyle(0.024, SPARK_COLOUR, p);
      for (let i = 0; i < n; i++) {
        // fanned over the half circle ahead of the shield
        const a = (this.sa[k] as number) + (spread(i, n) - 0.5) * 2.4;
        const r0 = 0.05 + 0.16 * (1 - p);
        const r1 = r0 + 0.09 * p;
        g.lineBetween(x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      }
      if (k0 > 0) {
        let im = this.glows[k];
        if (!im) {
          im = this.scene.add.image(0, 0, ATLAS_FX, FX_GLOW).setDepth(SPARK_DEPTH).setTint(GLOW_TINT);
          this.glows[k] = im;
        }
        im.setPosition(x, y).setDisplaySize(0.4, 0.4).setAlpha(0.8 * p * k0).setVisible(true);
      }
      this.sAge[k] = age + dtS;
    }
    if (live === 0 && this.sparking) g.clear();
    this.sparking = live > 0;
    this.sparks = live;
  }

  destroy(): void {
    this.rings.destroy();
    this.lines.destroy();
    for (const im of this.glows) im?.destroy();
    this.glows.fill(undefined);
  }
}
/** Spark `i` of `n`, spread 0–1. */
const spread = (i: number, n: number): number => (n > 1 ? i / (n - 1) : 0.5);
