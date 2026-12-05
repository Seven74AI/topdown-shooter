import * as Phaser from "phaser";
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { charReady, needSheet } from "./city/charactersAtlas";
import { ANIM_FRAMES, animFrame, animSheetOf } from "./city/zombieAnimFrames";
import { BRUTE_DUST_S, SKIN_AT_S, SKIN_FRAME, SKIN_IN_S, SKIN_THROW_M, deathAt, newSample } from "./zombieAnimPlan";

/** Story 9.4 (layer order, page): a dying body is drawn under every living zombie (the Crawler, lowest, is 4.5). */
export const DYING_DEPTH = 4.4;
/** Pieces lying on the street: over the blood and a body that fell first, under the living (9.5's flying ones: 6.1). */
export const LANDED_PIECE_DEPTH = 4.42;
/** GL-A: a piece lies this long, then sinks and fades over `PIECE_FADE_MS`. */
export const PIECE_REST_MS = 15_000;
export const PIECE_FADE_MS = 1_500;
/** The Brute's chest lands this far ahead of where it stood (m): its fall dust starts there. */
const BRUTE_CHEST_M = 0.9;
/** A kill this far outside the camera's view (m) plays no death (it is not seen). */
const VIEW_MARGIN_M = 2;

/** What the dying zombie looked like the frame it died (`ZombieView.killed` fills it). */
export interface DeathStart {
  type: ZombieTypeId;
  variant: number;
  x: number;
  y: number;
  /** Its heading (rad): a pitch falls forward along it. */
  rot: number;
  /** Its radius (m): the pictures' size. */
  radiusM: number;
  /** The picture it showed (sheet + frame) and that picture's side (m): the death starts from it. */
  standSheet: string;
  standFrame: string;
  standSide: number;
  /** A Spitter's glow frame of that picture (null: none). */
  glowFrame: string | null;
}

/** Each look's attack / death frame names (built once: no string per frame). */
const FRAMES: readonly (readonly (readonly string[])[])[] = ZOMBIE_TYPES.map((t) => {
  const looks = t === "walker" ? 4 : t === "brute" || t === "bloater" ? 5 : 2;
  return Array.from({ length: looks }, (_, v) => ANIM_FRAMES[t].map((f) => animFrame(t, v, f.key)));
});
const SHEETS: readonly (readonly string[])[] = ZOMBIE_TYPES.map((t, ti) => (FRAMES[ti] as readonly (readonly string[])[]).map((_, v) => animSheetOf(t, v)));

/**
 * Story 9.4 (DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A, DE-X, ZC-A, CAP-A): the zombies' death animations, client only.
 * On `zombie.killed` the dying zombie's picture is taken over here (its slot's image is gone the same frame): it plays
 * its type's fall (`zombieAnimPlan.deathAt`), darkens, and fades 0.8 → 1.2 s after the kill (ZC-A), leaving 9.16's
 * pool. A Bloater shows its last swell picture 0.06 s, then BX-G's flash, and leaves its empty skin (a piece: 15 s +
 * 1.5 s fade, GL-A). Pooled: at most `maxDeathAnims` at once (`?fx=low` halves it), nearest the camera first; beyond
 * the cap (or before the look's pictures are baked) a zombie vanishes as before. Never touches the simulation.
 */
export class ZombieDeathView {
  private readonly n: number;
  private readonly on: Uint8Array;
  private readonly typeIx: Uint8Array;
  private readonly variant: Uint8Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly rot: Float32Array;
  private readonly kdx: Float32Array;
  private readonly kdy: Float32Array;
  private readonly r: Float32Array;
  private readonly standSide: Float32Array;
  private readonly since: Float64Array;
  private readonly dust: Uint8Array;
  private readonly skin: Uint8Array;
  private readonly standSheet: string[];
  private readonly standFrame: string[];
  private readonly glowFrame: (string | null)[];
  /** Two pictures (the crossfade) and a Spitter's dying glow, per entry. */
  private readonly imgA: Phaser.GameObjects.Image[] = [];
  private readonly imgB: Phaser.GameObjects.Image[] = [];
  private readonly imgG: Phaser.GameObjects.Image[] = [];
  /** The entry each zombie slot's kill started this frame (its blood's direction comes later in the frame). */
  private readonly slotEntry: Int16Array;
  private readonly slotFrame: Int32Array;
  private frameNo = 0;
  private readonly s = newSample();
  /** Lying pieces (DE-X's skins; 9.5 adds the gore). */
  private readonly pieces: PiecePool;
  /** Deaths playing now (tests, the perf overlay) and kills that vanished at the cap. */
  playing = 0;
  skipped = 0;
  /** Story 9.4: a Brute's chest hits the ground at (x, y), facing (hx, hy) (`GunfireFx.fallDust`). */
  fallDust: ((x: number, y: number, hx: number, hy: number) => void) | null = null;
  /** My screen's fog (as ZombieView's). */
  fog: { visibility(x: number, y: number): number } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    cap: number,
    pieceCap: number,
    capacity: number,
  ) {
    this.n = cap;
    this.on = new Uint8Array(cap);
    this.typeIx = new Uint8Array(cap);
    this.variant = new Uint8Array(cap);
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.kdx = new Float32Array(cap);
    this.kdy = new Float32Array(cap);
    this.r = new Float32Array(cap);
    this.standSide = new Float32Array(cap);
    this.since = new Float64Array(cap);
    this.dust = new Uint8Array(cap);
    this.skin = new Uint8Array(cap);
    this.standSheet = new Array<string>(cap).fill("");
    this.standFrame = new Array<string>(cap).fill("");
    this.glowFrame = new Array<string | null>(cap).fill(null);
    this.slotEntry = new Int16Array(capacity).fill(-1);
    this.slotFrame = new Int32Array(capacity).fill(-1);
    this.pieces = new PiecePool(scene, pieceCap);
  }

  /** The look's death pictures are all relit and uploaded (else the zombie vanishes as before). */
  private ready(ti: number, v: number): boolean {
    const names = FRAMES[ti]?.[v];
    if (!names) return false;
    for (let k = 0; k < names.length; k++) if (!charReady(names[k] as string)) return false;
    return true;
  }

  /**
   * Zombie slot `slot` died now, looking like `d`: plays its death if the cap allows (nearest the camera first) and
   * its pictures are in. Returns true when it plays. The kill direction defaults to straight back from its facing
   * until `killDir` gives the real one (9.16's blood, later this frame).
   */
  start(slot: number, d: DeathStart, nowMs: number): boolean {
    if (this.n === 0) return this.skip();
    const ti = ZOMBIE_TYPES.indexOf(d.type);
    if (ti < 0 || !this.ready(ti, d.variant)) return this.skip();
    const v = this.scene.cameras.main.worldView;
    const cx = v.x + v.width / 2;
    const cy = v.y + v.height / 2;
    if (d.x < v.x - VIEW_MARGIN_M || d.y < v.y - VIEW_MARGIN_M || d.x > v.right + VIEW_MARGIN_M || d.y > v.bottom + VIEW_MARGIN_M) return this.skip();
    let e = -1;
    for (let k = 0; k < this.n; k++) {
      if (this.on[k] === 0) {
        e = k;
        break;
      }
    }
    if (e < 0) {
      // full: the farthest from the camera's centre gives way to a nearer one (CAP-A, nearest first)
      let far = -1;
      let farD = (d.x - cx) * (d.x - cx) + (d.y - cy) * (d.y - cy);
      for (let k = 0; k < this.n; k++) {
        const dd = ((this.x[k] as number) - cx) ** 2 + ((this.y[k] as number) - cy) ** 2;
        if (dd > farD) {
          farD = dd;
          far = k;
        }
      }
      if (far < 0) return this.skip();
      this.end(far);
      e = far;
    }
    this.on[e] = 1;
    this.typeIx[e] = ti;
    this.variant[e] = d.variant;
    this.x[e] = d.x;
    this.y[e] = d.y;
    this.rot[e] = d.rot;
    this.kdx[e] = -Math.cos(d.rot);
    this.kdy[e] = -Math.sin(d.rot);
    this.r[e] = d.radiusM;
    this.standSide[e] = d.standSide;
    this.standSheet[e] = d.standSheet;
    this.standFrame[e] = d.standFrame;
    this.glowFrame[e] = d.glowFrame;
    this.since[e] = nowMs;
    this.dust[e] = 0;
    this.skin[e] = 0;
    needSheet(SHEETS[ti]?.[d.variant] as string);
    if (slot >= 0 && slot < this.slotEntry.length) {
      this.slotEntry[slot] = e;
      this.slotFrame[slot] = this.frameNo;
    }
    return true;
  }
  private skip(): false {
    this.skipped++;
    return false;
  }

  /** The kill direction of slot `slot`'s death started this frame (9.16's blood: it falls onto its pool). */
  killDir(slot: number, dx: number, dy: number): void {
    if (slot < 0 || slot >= this.slotEntry.length || this.slotFrame[slot] !== this.frameNo) return;
    const e = this.slotEntry[slot] as number;
    const l = Math.hypot(dx, dy);
    if (e < 0 || this.on[e] === 0 || !(l > 1e-6)) return;
    this.kdx[e] = dx / l;
    this.kdy[e] = dy / l;
  }

  private img(list: Phaser.GameObjects.Image[], e: number, depth: number, add: boolean): Phaser.GameObjects.Image {
    let i = list[e];
    if (!i) {
      i = this.scene.add.image(0, 0, "__WHITE").setVisible(false).setDepth(depth);
      if (add) i.setBlendMode(Phaser.BlendModes.ADD);
      list[e] = i;
    }
    return i;
  }
  private end(e: number): void {
    this.on[e] = 0;
    this.imgA[e]?.setVisible(false);
    this.imgB[e]?.setVisible(false);
    this.imgG[e]?.setVisible(false);
  }

  /** Once per frame (after the frame's events): every death plays on; the pieces lie and fade. */
  update(nowMs: number): void {
    this.frameNo++;
    let playing = 0;
    const s = this.s;
    for (let e = 0; e < this.n; e++) {
      if (this.on[e] === 0) continue;
      const ti = this.typeIx[e] as number;
      const type = ZOMBIE_TYPES[ti] as ZombieTypeId;
      const v = this.variant[e] as number;
      const t = (nowMs - (this.since[e] as number)) / 1000;
      const hx = Math.cos(this.rot[e] as number);
      const hy = Math.sin(this.rot[e] as number);
      if (type === "bloater" && this.skin[e] === 0 && t >= SKIN_AT_S) {
        // DE-X: the empty skin lies in the bile, thrown a little downrange
        this.skin[e] = 1;
        this.pieces.lay(SHEETS[ti]?.[v] as string, FRAMES[ti]?.[v]?.[SKIN_FRAME] as string, this.picSide(ti, SKIN_FRAME, this.r[e] as number), (this.x[e] as number) + (this.kdx[e] as number) * SKIN_THROW_M, (this.y[e] as number) + (this.kdy[e] as number) * SKIN_THROW_M, (this.rot[e] as number) + 0.2, nowMs, SKIN_IN_S * 1000);
      }
      if (type === "brute" && this.dust[e] === 0 && t >= BRUTE_DUST_S) {
        this.dust[e] = 1;
        this.fallDust?.((this.x[e] as number) + hx * BRUTE_CHEST_M, (this.y[e] as number) + hy * BRUTE_CHEST_M, hx, hy);
      }
      if (!deathAt(type, t, s)) {
        if (type !== "bloater" || this.skin[e] === 1) {
          this.end(e);
          continue;
        }
        this.hide(e);
        continue;
      }
      playing++;
      const x = (this.x[e] as number) + hx * s.fwd + (this.kdx[e] as number) * s.back;
      const y = (this.y[e] as number) + hy * s.fwd + (this.kdy[e] as number) * s.back;
      const vis = this.fog ? this.fog.visibility(x, y) : 1;
      const alpha = s.alpha * vis;
      const g = Math.round(255 * (1 - s.dark));
      const tint = (g << 16) | (g << 8) | g;
      this.show(this.img(this.imgA, e, DYING_DEPTH, false), e, ti, v, s.a, x, y, alpha, tint);
      if (s.b >= -1 && s.w > 0) this.show(this.img(this.imgB, e, DYING_DEPTH + 0.0001, false), e, ti, v, s.b, x, y, alpha * s.w, tint);
      else this.imgB[e]?.setVisible(false);
      const gf = this.glowFrame[e];
      if (gf && s.glow > 0 && s.a === -1) {
        const gi = this.img(this.imgG, e, DYING_DEPTH + 0.0002, true);
        const side = this.standSide[e] as number;
        gi.setTexture(this.standSheet[e] as string, gf).setPosition(x, y).setRotation(this.rot[e] as number).setDisplaySize(side, side).setAlpha(alpha * s.glow).setVisible(alpha * s.glow > 0.003);
      } else this.imgG[e]?.setVisible(false);
    }
    this.playing = playing;
    this.pieces.update(nowMs, this.fog);
  }
  private hide(e: number): void {
    this.imgA[e]?.setVisible(false);
    this.imgB[e]?.setVisible(false);
    this.imgG[e]?.setVisible(false);
  }

  /** A picture's side (m) for a zombie of radius `r`. */
  private picSide(ti: number, k: number, r: number): number {
    const f = ANIM_FRAMES[ZOMBIE_TYPES[ti] as ZombieTypeId][k];
    return f ? 2 * f.ext * r : 2 * r;
  }

  private show(img: Phaser.GameObjects.Image, e: number, ti: number, v: number, k: number, x: number, y: number, alpha: number, tint: number): void {
    let side: number;
    if (k < 0) {
      if (img.texture.key !== this.standSheet[e] || img.frame.name !== this.standFrame[e]) img.setTexture(this.standSheet[e] as string, this.standFrame[e] as string);
      side = this.standSide[e] as number;
    } else {
      const sheet = SHEETS[ti]?.[v] as string;
      const frame = FRAMES[ti]?.[v]?.[k] as string;
      if (img.texture.key !== sheet || img.frame.name !== frame) img.setTexture(sheet, frame);
      side = this.picSide(ti, k, this.r[e] as number);
    }
    img.setPosition(x, y).setRotation(this.rot[e] as number).setDisplaySize(side, side).setAlpha(alpha).setVisible(alpha > 0.003);
    if (tint === 0xffffff) img.clearTint();
    else img.setTint(tint).setTintMode(Phaser.TintModes.MULTIPLY);
  }

  /** Lying pieces now (tests). */
  get pieceCount(): number {
    return this.pieces.live;
  }

  destroy(): void {
    for (const list of [this.imgA, this.imgB, this.imgG]) {
      for (const i of list) i?.destroy();
      list.length = 0;
    }
    this.pieces.destroy();
  }
}

/**
 * Pieces lying on the street (DE-X's empty skins; 9.5's gore lands here): GL-A, each lies `PIECE_REST_MS` then sinks
 * and fades over `PIECE_FADE_MS`; at most `cap` (the oldest fades early when full). Pooled images.
 */
class PiecePool {
  private readonly imgs: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly at: Float64Array;
  private readonly inMs: Float32Array;
  /** When the piece starts fading (normally at + rest; earlier when the pool is full). */
  private readonly fadeAt: Float64Array;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly side: Float32Array;
  private readonly alive: Uint8Array;
  private next = 0;
  live = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly cap: number,
  ) {
    this.at = new Float64Array(cap);
    this.inMs = new Float32Array(cap);
    this.fadeAt = new Float64Array(cap);
    this.px = new Float32Array(cap);
    this.py = new Float32Array(cap);
    this.side = new Float32Array(cap);
    this.alive = new Uint8Array(cap);
  }

  lay(sheet: string, frame: string, side: number, x: number, y: number, rot: number, nowMs: number, inMs: number): void {
    if (this.cap === 0) return;
    let k = -1;
    for (let j = 0; j < this.cap; j++) {
      if (this.alive[j] === 0) {
        k = j;
        break;
      }
    }
    if (k < 0) {
      // full: the oldest gives way (it fades out quickly, GL-A "the oldest fades early")
      k = this.next;
      this.next = (this.next + 1) % this.cap;
    }
    let img = this.imgs[k];
    if (!img) {
      img = this.scene.add.image(0, 0, sheet, frame).setDepth(LANDED_PIECE_DEPTH);
      this.imgs[k] = img;
    }
    img.setTexture(sheet, frame).setPosition(x, y).setRotation(rot).setDisplaySize(side, side).setAlpha(0).setVisible(true);
    this.alive[k] = 1;
    this.at[k] = nowMs;
    this.inMs[k] = inMs;
    this.fadeAt[k] = nowMs + PIECE_REST_MS;
    this.px[k] = x;
    this.py[k] = y;
    this.side[k] = side;
  }

  update(nowMs: number, fog: { visibility(x: number, y: number): number } | null): void {
    let live = 0;
    for (let k = 0; k < this.cap; k++) {
      if (this.alive[k] === 0) continue;
      const img = this.imgs[k] as Phaser.GameObjects.Image;
      const t = nowMs - (this.at[k] as number);
      const f = nowMs - (this.fadeAt[k] as number);
      if (f >= PIECE_FADE_MS) {
        this.alive[k] = 0;
        img.setVisible(false);
        continue;
      }
      live++;
      const inA = (this.inMs[k] as number) > 0 ? Math.min(1, Math.max(0, t / (this.inMs[k] as number))) : 1;
      const outA = f > 0 ? 1 - f / PIECE_FADE_MS : 1;
      // sinks as it fades: shrinks to 85 %
      const sink = f > 0 ? 1 - 0.15 * (f / PIECE_FADE_MS) : 1;
      const side = (this.side[k] as number) * sink;
      const vis = fog ? fog.visibility(this.px[k] as number, this.py[k] as number) : 1;
      img.setDisplaySize(side, side).setAlpha(inA * outA * vis).setVisible(vis > 0);
    }
    this.live = live;
  }

  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}
