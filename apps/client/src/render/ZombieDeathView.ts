import * as Phaser from "phaser";
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { charReady, needSheet } from "./city/charactersAtlas";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import { ANIM_FRAMES, animFrame, animSheetOf } from "./city/zombieAnimFrames";
import { BRUTE_DUST_S, DEATH_S, SKIN_AT_S, SKIN_FRAME, SKIN_IN_S, SKIN_THROW_M, deathAt, newSample } from "./zombieAnimPlan";

/** Story 9.4 (layer order, page): a dying body is drawn under every living zombie (the Crawler, lowest, is 4.5). */
export const DYING_DEPTH = 4.4;
/** Pieces lying on the street: over the blood and a body that fell first, under the living (9.5's flying ones: 6.1). */
export const LANDED_PIECE_DEPTH = 4.42;
/** GL-A: when no more than this many slots are free, the oldest piece starts fading early (review L1). */
const EARLY_FADE_FREE = 2;
/** GL-A: a piece lies this long, then sinks and fades over `PIECE_FADE_MS`. */
export const PIECE_REST_MS = 15_000;
export const PIECE_FADE_MS = 1_500;
/** The Brute's chest lands this far ahead of where it stood (m): its fall dust starts there. */
const BRUTE_CHEST_M = 0.9;
/** Under the dying body (4.4), over the blood: dust pushed out along the ground (FX 5 BD-R). */
export const FALL_DUST_DEPTH = 4.35;
/**
 * The Brute's fall dust (the page's numbers): `n` soft puffs fanned ±1.1 rad ahead, pushed 0.3 → 1.1 m out, 0.5 → 1.2 m
 * wide, alpha 0.42 fading to 0 over 0.6 s; drawn with the Behemoth's dust texture (`FX_DUST`, BD-R's soft disc) in its
 * grey. `?fx=low`: half the puffs.
 */
/**
 * DE-P-A: a dead Spitter's last drool, a dark wet olive stain with no glow (dead acid: never the AC-N zone), growing
 * to 0.45 × 0.26 m from 0.4 s to 0.9 s just downrange of its head; it lies like the pieces (GL-A). Ground: with the blood.
 */
export const DROOL = Object.freeze({ atS: 0.4, growMs: 500, w: 0.45, aspect: 0.57, alpha: 0.8, tint: 0x242816, ahead: 0.17, depth: 1.3 });
export const FALL_DUST = Object.freeze({ n: 6, fan: 0.45, d0: 0.3, d1: 1.1, w0: 0.5, w1: 1.2, alpha: 0.42, inMs: 50, ms: 600, tint: 0x8a8580 });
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
  private readonly drool: Uint8Array;
  /** Ground marks (the Spitter's drool). */
  private readonly marks: PiecePool;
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
  /** The fall dust's pooled puffs: up to 4 Brutes' at once (the oldest burst reused). */
  private readonly dustImgs: Phaser.GameObjects.Image[] = [];
  private readonly dustAt: Float64Array;
  private readonly dustX: Float32Array;
  private readonly dustY: Float32Array;
  private readonly dustDx: Float32Array;
  private readonly dustDy: Float32Array;
  private dustNext = 0;
  private readonly dustN: number;
  /** Fall-dust bursts started (tests). */
  dustBursts = 0;
  /** My screen's fog (as ZombieView's). */
  fog: { visibility(x: number, y: number): number } | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    cap: number,
    pieceCap: number,
    capacity: number,
    low = false,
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
    this.drool = new Uint8Array(cap);
    this.standSheet = new Array<string>(cap).fill("");
    this.standFrame = new Array<string>(cap).fill("");
    this.glowFrame = new Array<string | null>(cap).fill(null);
    this.slotEntry = new Int16Array(capacity).fill(-1);
    this.slotFrame = new Int32Array(capacity).fill(-1);
    this.pieces = new PiecePool(scene, pieceCap);
    this.marks = new PiecePool(scene, cap, DROOL.depth);
    this.dustN = low ? FALL_DUST.n >> 1 : FALL_DUST.n;
    const nd = this.dustN * 4;
    this.dustAt = new Float64Array(nd).fill(-1e9);
    this.dustX = new Float32Array(nd);
    this.dustY = new Float32Array(nd);
    this.dustDx = new Float32Array(nd);
    this.dustDy = new Float32Array(nd);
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
      // full (CAP-A, nearest first): a nearer kill takes the entry of the farthest body already on the ground; a body
      // still falling is never cut (review L2): with none down, the new kill vanishes with its blood as before
      let far = -1;
      let farD = (d.x - cx) * (d.x - cx) + (d.y - cy) * (d.y - cy);
      for (let k = 0; k < this.n; k++) {
        if ((nowMs - (this.since[k] as number)) / 1000 < (DEATH_S[ZOMBIE_TYPES[this.typeIx[k] as number] as ZombieTypeId] as number)) continue;
        if (ZOMBIE_TYPES[this.typeIx[k] as number] === "bloater" && this.skin[k] === 0) continue; // re-review RR1-L1: down once its skin lies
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
    this.drool[e] = 0;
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
      if (type === "spitter" && this.drool[e] === 0 && t >= DROOL.atS) {
        this.drool[e] = 1;
        this.marks.lay(ATLAS_FX, FX_DUST, DROOL.w, (this.x[e] as number) + (this.kdx[e] as number) * DROOL.ahead, (this.y[e] as number) + (this.kdy[e] as number) * DROOL.ahead, Math.atan2(this.kdy[e] as number, this.kdx[e] as number) + 0.3, nowMs, 0, { aspect: DROOL.aspect, alpha: DROOL.alpha, growMs: DROOL.growMs, tint: DROOL.tint });
      }
      if (type === "brute" && this.dust[e] === 0 && t >= BRUTE_DUST_S) {
        this.dust[e] = 1;
        this.fallDust((this.x[e] as number) + hx * BRUTE_CHEST_M, (this.y[e] as number) + hy * BRUTE_CHEST_M, hx, hy, nowMs);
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
    this.marks.update(nowMs, this.fog);
    this.updateDust(nowMs);
  }

  /** A Brute's chest hits the ground at (x, y), facing (hx, hy): its dust puffs start (fanned ahead along the street). */
  private fallDust(x: number, y: number, hx: number, hy: number, nowMs: number): void {
    this.dustBursts++;
    const th = Math.atan2(hy, hx);
    const n = this.dustN;
    const base = this.dustNext * n;
    this.dustNext = (this.dustNext + 1) % 4;
    for (let j = 0; j < n; j++) {
      const a = th + (j - (n - 1) / 2) * FALL_DUST.fan * (FALL_DUST.n / n);
      const k = base + j;
      this.dustAt[k] = nowMs;
      this.dustX[k] = x;
      this.dustY[k] = y;
      this.dustDx[k] = Math.cos(a);
      this.dustDy[k] = Math.sin(a);
    }
  }
  private updateDust(nowMs: number): void {
    for (let k = 0; k < this.dustAt.length; k++) {
      const t = nowMs - (this.dustAt[k] as number);
      let img = this.dustImgs[k];
      if (t < 0 || t >= FALL_DUST.ms) {
        if (img?.visible) img.setVisible(false);
        continue;
      }
      if (!img) {
        img = this.scene.add.image(0, 0, ATLAS_FX, FX_DUST).setDepth(FALL_DUST_DEPTH).setTint(FALL_DUST.tint);
        this.dustImgs[k] = img;
      }
      const f = t / FALL_DUST.ms;
      const e = 1 - (1 - f) * (1 - f) * (1 - f);
      const d = FALL_DUST.d0 + (FALL_DUST.d1 - FALL_DUST.d0) * e;
      const x = (this.dustX[k] as number) + (this.dustDx[k] as number) * d;
      const y = (this.dustY[k] as number) + (this.dustDy[k] as number) * d;
      const w = FALL_DUST.w0 + (FALL_DUST.w1 - FALL_DUST.w0) * f;
      const vis = this.fog ? this.fog.visibility(x, y) : 1;
      const a = FALL_DUST.alpha * (1 - f) * Math.min(1, t / FALL_DUST.inMs) * vis;
      img.setPosition(x, y).setDisplaySize(w, w).setAlpha(a).setVisible(a > 0.003);
    }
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
    for (const list of [this.imgA, this.imgB, this.imgG, this.dustImgs]) {
      for (const i of list) i?.destroy();
      list.length = 0;
    }
    this.pieces.destroy();
    this.marks.destroy();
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
  /** Height ÷ width of each piece's picture (1: square), its peak alpha and its growth time (ms; 0: none). */
  private readonly aspect: Float32Array;
  private readonly peak: Float32Array;
  private readonly growMs: Float32Array;
  private readonly alive: Uint8Array;
  live = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly cap: number,
    private readonly depth = LANDED_PIECE_DEPTH,
  ) {
    this.aspect = new Float32Array(cap).fill(1);
    this.peak = new Float32Array(cap).fill(1);
    this.growMs = new Float32Array(cap);
    this.at = new Float64Array(cap);
    this.inMs = new Float32Array(cap);
    this.fadeAt = new Float64Array(cap);
    this.px = new Float32Array(cap);
    this.py = new Float32Array(cap);
    this.side = new Float32Array(cap);
    this.alive = new Uint8Array(cap);
  }

  lay(sheet: string, frame: string, side: number, x: number, y: number, rot: number, nowMs: number, inMs: number, opt?: { aspect?: number; alpha?: number; growMs?: number; tint?: number }): void {
    if (this.cap === 0) return;
    // review L1 (GL-A "the oldest fades early"): a free slot, else the oldest piece gives way; and while the pool is
    // nearly full the oldest piece that isn't fading yet starts its 1.5 s fade now, so a slot frees softly
    let k = -1;
    let free = 0;
    let oldest = -1;
    for (let j = 0; j < this.cap; j++) {
      if (this.alive[j] === 0) {
        if (k < 0) k = j;
        free++;
      } else if (oldest < 0 || (this.at[j] as number) < (this.at[oldest] as number)) oldest = j;
    }
    if (k < 0) k = oldest;
    if (free <= EARLY_FADE_FREE) {
      let o = -1;
      for (let j = 0; j < this.cap; j++) if (j !== k && this.alive[j] === 1 && (this.fadeAt[j] as number) > nowMs && (o < 0 || (this.at[j] as number) < (this.at[o] as number))) o = j;
      if (o >= 0) this.fadeAt[o] = nowMs;
    }
    let img = this.imgs[k];
    if (!img) {
      img = this.scene.add.image(0, 0, sheet, frame).setDepth(this.depth);
      this.imgs[k] = img;
    }
    if (opt?.tint !== undefined) img.setTint(opt.tint);
    else img.clearTint();
    this.aspect[k] = opt?.aspect ?? 1;
    this.peak[k] = opt?.alpha ?? 1;
    this.growMs[k] = opt?.growMs ?? 0;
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
      const g = this.growMs[k] as number;
      const grow = g > 0 ? Math.min(1, Math.max(0.02, t / g)) : 1;
      const side = (this.side[k] as number) * sink * grow;
      const vis = fog ? fog.visibility(this.px[k] as number, this.py[k] as number) : 1;
      img.setDisplaySize(side, side * (this.aspect[k] as number)).setAlpha(inA * outA * vis * (this.peak[k] as number)).setVisible(vis > 0);
    }
    this.live = live;
  }

  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}
