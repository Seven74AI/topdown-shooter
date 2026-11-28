import type * as Phaser from "phaser";
import { ZOMBIE_TYPES, type World, type ZombieTypeId } from "@topdown/shared";
import { addGeneratedTexture } from "./city/canvasTexture";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import type { FxFrame } from "./fx/fxKitCore";
import { PartSpec } from "./fxParts";
import { FxPartsView, frameSet } from "./FxPartsView";
import { BT, GUNFIRE_FAMILY, gf, printSide } from "./gunFx";

/** Types that leave a blood trail (Story 3.9: Crawlers drag themselves along). */
const TRAIL_TYPES: readonly ZombieTypeId[] = ["crawler"];
/** A new mark every this many metres a Crawler moves. */
const SPACING_M = 0.35;
/** Marks fade linearly from START_ALPHA to 0 over FADE_MS, then are hidden (FR22: fades after 5 s). */
const FADE_MS = 5000;
const START_ALPHA = 0.6;
/**
 * Marks in the ring. A Crawler (0.7 m/s) drops 2 marks/s, so 5 s of trail is ~10 marks: 400 covers
 * 40 Crawlers; past that the oldest mark is reused early (memory stays flat).
 */
const TRAIL_CAP = 400;
/** Mark size in metres (a smear along the crawl). */
const MARK_LENGTH_M = 0.42;
const MARK_WIDTH_M = 0.26;
const TEX_W = 32;
const TEX_H = 20;
const TEX_KEY = "blood_trail";
const BLOOD = 0x4a0c0c;
/** With the death splats, under every zombie (crawlers 4.5, walkers 5). */
const DEPTH = 1;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/**
 * Story 9.16 (BT-G, AC 6): the photoreal trail keeps 200 steps of torso smear + hand print (400 images, the same
 * ring size as today's 400 marks: 2 per step instead of 1), and the gloss of the freshest steps (it dries in 2 s:
 * 64 kept, ADD).
 */
const PHOTO_STEPS = 200;
const PHOTO_GLOSS = 64;

/**
 * The smear, drawn on a canvas (Story 4.13: through the texture registry, so a lost graphics context
 * redraws it; it was `Graphics.generateTexture` before, which nothing could redraw).
 */
function makeTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX_KEY)) return;
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  addGeneratedTexture(scene, TEX_KEY, canvas, (g) => {
    const ellipse = (cx: number, cy: number, w: number, h: number, alpha: number): void => {
      g.fillStyle = `rgba(${(BLOOD >> 16) & 255},${(BLOOD >> 8) & 255},${BLOOD & 255},${alpha})`;
      g.beginPath();
      g.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    };
    ellipse(TEX_W * 0.5, TEX_H * 0.5, TEX_W * 0.9, TEX_H * 0.55, 1);
    ellipse(TEX_W * 0.3, TEX_H * 0.38, TEX_W * 0.4, TEX_H * 0.5, 0.7);
  });
}

/**
 * Blood trails behind Crawlers (Story 3.9), client-side only. Reads the zombie pool (the local
 * World solo, the mirror online) and drops a pooled mark every SPACING_M a trail type moves. Marks
 * fade on this view's own clock, which only advances while the run isn't paused (Story 2.11: a solo
 * pause freezes FX). Nothing is allocated per frame: the marks are a ring of Images created on first
 * use, per-slot state is typed arrays.
 */
export class BloodTrailView {
  private readonly marks: Phaser.GameObjects.Image[] = [];
  private readonly bornMs = new Float64Array(TRAIL_CAP);
  private next = 0;
  private clockMs = 0;
  private frame = 0;
  private readonly lastX: Float32Array;
  private readonly lastY: Float32Array;
  private readonly seenFrame: Int32Array;
  private readonly seenGeneration: Int16Array;
  /** 1 per `ZOMBIE_TYPES` index that leaves a trail. */
  private readonly trailType = new Uint8Array(ZOMBIE_TYPES.length);

  /** Story 9.16: per zombie slot, the steps it left (the print alternates on it). */
  private readonly steps: Uint32Array;
  /** Story 9.16 (BT-G): the photoreal smears, prints and gloss (null: today's marks, for the whole run). */
  private readonly photo: { smear: FxPartsView; print: FxPartsView; gloss: FxPartsView } | null;
  private readonly spec = new PartSpec();

  constructor(
    private readonly scene: Phaser.Scene,
    capacity: number,
    lookup: ((name: string) => FxFrame | null) | null = null,
  ) {
    this.steps = new Uint32Array(capacity);
    const ready = lookup !== null || fxAtlasReady(scene, GUNFIRE_FAMILY);
    const find = lookup ?? ((n: string) => fxFrame(GUNFIRE_FAMILY, n));
    const smear = ready ? frameSet(find, [gf("trail_smear_0"), gf("trail_smear_1"), gf("trail_smear_2")]) : null;
    const gloss = ready ? frameSet(find, [gf("trail_gloss_0"), gf("trail_gloss_1"), gf("trail_gloss_2")]) : null;
    const hand = ready ? frameSet(find, [gf("hand_print_0"), gf("hand_print_1")]) : null;
    const tex = fxTextureKey(GUNFIRE_FAMILY);
    this.photo =
      smear && gloss && hand
        ? {
            print: new FxPartsView(scene, PHOTO_STEPS, tex, DEPTH, false, [hand]),
            smear: new FxPartsView(scene, PHOTO_STEPS, tex, DEPTH + 0.01, false, [smear]),
            gloss: new FxPartsView(scene, PHOTO_GLOSS, tex, DEPTH + 0.02, true, [gloss]),
          }
        : null;
    if (!this.photo) makeTexture(scene);
    this.lastX = new Float32Array(capacity);
    this.lastY = new Float32Array(capacity);
    this.seenFrame = new Int32Array(capacity).fill(-1);
    this.seenGeneration = new Int16Array(capacity).fill(-1);
    for (const t of TRAIL_TYPES) this.trailType[ZOMBIE_TYPES.indexOf(t)] = 1;
  }

  /** Marks currently visible (tests and automated browser checks). */
  get visibleCount(): number {
    let n = 0;
    for (const m of this.marks) if (m.visible) n++;
    if (this.photo) n += this.photo.smear.visibleCount + this.photo.print.visibleCount;
    return n;
  }

  /** Story 9.16: true when the photoreal trail is drawn this run. */
  get photoreal(): boolean {
    return this.photo !== null;
  }

  /** Story 6.4 review L5 (D3): my screen's fog — a fog-hidden Crawler leaves no new mark (its path would show it). */
  fog: { visibility(x: number, y: number): number } | null = null;

  update(world: Readonly<World>, alpha: number, frameDtMs: number, paused: boolean): void {
    if (!paused && frameDtMs > 0) this.clockMs += frameDtMs;
    const f = ++this.frame;
    const z = world.zombies;
    const spacing2 = SPACING_M * SPACING_M;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (this.trailType[z.type[id] as number] !== 1) continue;
      const x = lerp(z.prevX[id] as number, z.x[id] as number, alpha);
      const y = lerp(z.prevY[id] as number, z.y[id] as number, alpha);
      const gen = z.generation[id] as number;
      if (this.seenFrame[id] !== f - 1 || this.seenGeneration[id] !== gen) {
        // (Re)appearing or a new zombie in this slot: start its trail here, no mark yet.
        this.seenGeneration[id] = gen;
        this.steps[id] = 0;
        this.lastX[id] = x;
        this.lastY[id] = y;
      } else {
        const dx = x - (this.lastX[id] as number);
        const dy = y - (this.lastY[id] as number);
        if (dx * dx + dy * dy >= spacing2) {
          if (!this.fog || this.fog.visibility(x, y) > 0) {
            const k = (this.steps[id] = (this.steps[id] as number) + 1);
            if (this.photo) this.step(x, y, Math.atan2(dy, dx), k);
            else this.drop(x, y, Math.atan2(dy, dx));
          }
          this.lastX[id] = x;
          this.lastY[id] = y;
        }
      }
      this.seenFrame[id] = f;
    }
    if (this.photo) {
      this.photo.print.update(this.clockMs);
      this.photo.smear.update(this.clockMs);
      this.photo.gloss.update(this.clockMs);
    } else this.fade();
  }

  /** Story 9.16 (BT-G): step `k` of a Crawler at (x, y) going `angle`: a torso smear, its gloss, a hand print. */
  private step(x: number, y: number, angle: number, k: number): void {
    const p = this.photo;
    if (!p) return;
    const now = this.clockMs;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const lat = Math.sin(k * 2.3) * 0.03;
    const s = this.spec.reset();
    s.frame = k % 3;
    s.lifeMs = FADE_MS;
    s.x = x - sn * lat;
    s.y = y + c * lat;
    s.w0 = s.w1 = BT.smearW;
    s.h0 = s.h1 = BT.smearH;
    s.rot = angle + Math.sin(k * 1.7) * 0.12;
    s.alpha = BT.smearAlpha;
    s.outTo = FADE_MS;
    p.smear.spawn(s, now);
    s.lifeMs = BT.glossDryTo;
    s.alpha = BT.glossAlpha;
    s.out2From = BT.glossDryFrom;
    s.out2To = BT.glossDryTo;
    p.gloss.spawn(s, now);
    const side = printSide(k);
    s.reset();
    s.frame = k & 1;
    s.lifeMs = FADE_MS;
    s.x = x + c * BT.printAheadM - sn * side * BT.printSideM;
    s.y = y + sn * BT.printAheadM + c * side * BT.printSideM;
    s.w0 = s.w1 = BT.printW;
    s.h0 = s.h1 = BT.printH * side;
    s.rot = angle + side * BT.printTurn;
    s.alpha = BT.printAlpha;
    s.outTo = FADE_MS;
    p.print.spawn(s, now);
  }

  private drop(x: number, y: number, angle: number): void {
    let m = this.marks[this.next];
    if (!m) {
      m = this.scene.add.image(0, 0, TEX_KEY).setDepth(DEPTH).setDisplaySize(MARK_LENGTH_M, MARK_WIDTH_M);
      this.marks[this.next] = m;
    }
    this.bornMs[this.next] = this.clockMs;
    this.next = (this.next + 1) % TRAIL_CAP;
    m.setPosition(x, y).setRotation(angle).setAlpha(START_ALPHA).setVisible(true);
  }

  private fade(): void {
    const now = this.clockMs;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i] as Phaser.GameObjects.Image;
      if (!m.visible) continue;
      const age = now - (this.bornMs[i] as number);
      if (age >= FADE_MS) m.setVisible(false);
      else m.setAlpha(START_ALPHA * (1 - age / FADE_MS));
    }
  }

  destroy(): void {
    for (const m of this.marks) m.destroy();
    this.marks.length = 0;
    this.photo?.smear.destroy();
    this.photo?.print.destroy();
    this.photo?.gloss.destroy();
  }
}
