/**
 * Story 14.5 (test helper): a scene of stand-in images and containers that can be drawn with a real Canvas 2D in node, the way the
 * game's renderer shows them (origin, scale, turn, crop, tint, alpha, additive), and the side objectives' textures baked for it.
 */
import { createCanvas, type Canvas } from "@napi-rs/canvas";
import { ObjectiveBake, setObjectiveBakeForTests } from "./city/objectiveBake";
import { OBJECTIVE_FX, objectiveFxFrames, objectiveFxLayout, paintObjectiveFx } from "./city/objectiveFx";
import type { ObjectiveCode } from "./objectivePlan";

export type G = CanvasRenderingContext2D;
export const nodeCanvas = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
interface Rect { x: number; y: number; w: number; h: number }
interface Tex { canvas: HTMLCanvasElement; frames: ReadonlyMap<string, Rect> }

export class StubImage {
  x = 0; y = 0; depth = 0; visible = true; alpha = 1; rotation = 0; ox = 0.5; oy = 0.5; sx = 1; sy = 1; tint = 0xffffff; blend = 0; width = 0; height = 0;
  isCropped = false;
  crop = [0, 0, 0, 0];
  texture = { key: "" };
  frame = "";
  constructor(readonly scene: StubScene) {}
  setTexture(k: string, f?: string): this { this.texture.key = k; return f === undefined ? this : this.setFrame(f); }
  setFrame(f: string): this {
    const r = this.scene.tex.get(this.texture.key)?.frames.get(f);
    if (!r) throw new Error(`no frame ${this.texture.key} ${f}`);
    this.frame = f; this.width = r.w; this.height = r.h;
    return this;
  }
  setPosition(x: number, y: number): this { this.x = x; this.y = y; return this; }
  setOrigin(x: number, y = x): this { this.ox = x; this.oy = y; return this; }
  setScale(x: number, y = x): this { this.sx = x; this.sy = y; return this; }
  setRotation(r: number): this { this.rotation = r; return this; }
  setAlpha(a: number): this { this.alpha = a; return this; }
  setTint(t: number): this { this.tint = t; return this; }
  setTintMode(): this { return this; }
  clearTint(): this { this.tint = 0xffffff; return this; }
  setDepth(d: number): this { this.depth = d; return this; }
  setVisible(v: boolean): this { this.visible = v; return this; }
  setBlendMode(b: number): this { this.blend = b; return this; }
  destroy(): void { this.visible = false; this.scene.top.delete(this); }
  setCrop(x: number, y: number, w: number, h: number): this { this.isCropped = true; this.crop = [x, y, w, h]; return this; }
}
export class StubContainer extends StubImage {
  readonly list: StubImage[] = [];
  /** The colour matrix the view fades the whole layer with. */
  fade = { active: false, m: [] as number[], colorMatrix: { set: (m: number[]) => (this.fade.m = m.slice()) } };
  filters: { internal: { addColorMatrix: () => unknown } } | null = null;
  add(i: StubImage): this { this.list.push(i); this.scene.top.delete(i); return this; }
  enableFilters(): this { this.filters = { internal: { addColorMatrix: () => this.fade } }; return this; }
}
export class StubScene {
  readonly tex = new Map<string, Tex>();
  readonly top = new Set<StubImage>();
  /** Objects made (the pools must stop growing). */
  made = 0;
  readonly add = {
    image: (x: number, y: number, k: string, f?: string): StubImage => {
      const i = new StubImage(this).setTexture(k, f).setPosition(x, y);
      this.made++;
      this.top.add(i);
      return i;
    },
    container: (x: number, y: number): StubContainer => {
      const c = new StubContainer(this).setPosition(x, y);
      this.made++;
      this.top.add(c);
      return c;
    },
  };
  readonly textures = { exists: (k: string): boolean => this.tex.has(k) };

  /** Draws everything in depth order. */
  draw(g: G, only: (o: StubImage) => boolean = () => true): void {
    const all = [...this.top].filter((o) => o.visible && only(o));
    all.sort((a, b) => a.depth - b.depth);
    for (const o of all) {
      if (!(o instanceof StubContainer)) { this.image(g, o, o.alpha); continue; }
      const one = o.fade.active ? (o.fade.m[18] as number) : 1;
      const draw = (q: G): void => {
        q.save();
        q.translate(o.x, o.y);
        for (const i of o.list) if (i.visible) this.image(q, i, i.alpha * o.alpha);
        q.restore();
      };
      if (one >= 1) { draw(g); continue; }
      const c = nodeCanvas(g.canvas.width, g.canvas.height);
      const q = c.getContext("2d") as G;
      q.setTransform(g.getTransform());
      draw(q);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = one;
      g.drawImage(c, 0, 0);
      g.restore();
    }
  }
  private readonly tinted = new Map<string, HTMLCanvasElement>();
  private image(g: G, i: StubImage, alpha: number): void {
    const t = this.tex.get(i.texture.key) as Tex;
    const r = t.frames.get(i.frame) as Rect;
    const [cx, cy, cw, ch] = i.isCropped ? i.crop as [number, number, number, number] : [0, 0, r.w, r.h];
    if (cw <= 0 || ch <= 0 || alpha <= 0) return;
    const id = `${i.texture.key} ${i.frame} ${i.tint}`;
    let src = this.tinted.get(id);
    if (!src) {
      src = nodeCanvas(r.w, r.h);
      const q = src.getContext("2d") as G;
      q.drawImage(t.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      if (i.tint !== 0xffffff) {
        const d = q.getImageData(0, 0, r.w, r.h);
        for (let k = 0; k < d.data.length; k += 4) for (let j = 0; j < 3; j++) d.data[k + j] = ((d.data[k + j] as number) * ((i.tint >> (16 - 8 * j)) & 255)) / 255;
        q.putImageData(d, 0, 0);
      }
      this.tinted.set(id, src);
    }
    g.save();
    g.imageSmoothingQuality = "high";
    g.globalAlpha = Math.min(1, alpha);
    if (i.blend === 1) g.globalCompositeOperation = "lighter";
    g.translate(i.x, i.y);
    g.rotate(i.rotation);
    g.scale(i.sx, i.sy);
    g.drawImage(src, cx, cy, cw, ch, cx - i.ox * r.w, cy - i.oy * r.h, cw, ch);
    g.restore();
  }
}

/** The shared atlas for the scene. */
export function addFx(s: StubScene, holdS: readonly number[], ringM: number): void {
  const frames = objectiveFxFrames(holdS, ringM);
  const layout = objectiveFxLayout(frames);
  const canvas = nodeCanvas(layout.width, layout.height);
  paintObjectiveFx(canvas.getContext("2d") as G, frames, layout);
  s.tex.set(OBJECTIVE_FX, { canvas, frames: new Map(layout.frames.map((f) => [f.name, f])) });
}
/** Bakes these looks for real (slow: about a second each) and makes them the game's. */
export function bakeFor(s: StubScene, codes: readonly ObjectiveCode[]): ObjectiveBake {
  const b = new ObjectiveBake(nodeCanvas, (_b, spec) => {
    const canvas = nodeCanvas(spec.w, spec.h);
    s.tex.set(spec.key, { canvas, frames: spec.frames });
    return { canvas, tex: null };
  }, null);
  for (const c of codes) b.request(c);
  while (b.pump(Number.POSITIVE_INFINITY));
  setObjectiveBakeForTests(b);
  return b;
}
export const pixelsOf = (c: HTMLCanvasElement): Uint8ClampedArray => (c.getContext("2d") as G).getImageData(0, 0, c.width, c.height).data;
export const save = (c: HTMLCanvasElement): Uint8Array => (c as unknown as Canvas).toBuffer("image/png");
