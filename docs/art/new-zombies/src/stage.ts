/** Composes sprites on the night street (shared by the shots and the page). */
import { make, type ActionDef, type G, type Sprite } from "./lib";
export interface Pic { c: CanvasImageSource; sx: number; sy: number; sw: number; sh: number; wM: number }
export type PicOf = (frame: string, look: number, k: number, glow: boolean) => Pic | null;

const streets = new Map<string, HTMLCanvasElement>();
export function street(w: number, h: number, pxm: number): HTMLCanvasElement {
  const key = `${w}x${h}@${pxm}`;
  const hit = streets.get(key);
  if (hit) return hit;
  const c = make(w, h);
  const g = c.getContext("2d")!;
  g.fillStyle = "#23282d";
  g.fillRect(0, 0, w, h);
  let s = 7;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = Math.min(26000, Math.round((w * h) / 45));
  const grain = Math.max(1, Math.min(2.4, pxm / 48));
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "120,130,140"},${0.04 + rnd() * 0.08})`;
    g.fillRect(rnd() * w, rnd() * h, grain * (1 + rnd() * 1.5), grain * (1 + rnd() * 1.5));
  }
  const vg = g.createRadialGradient(w * 0.35, h * 0.3, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.8);
  vg.addColorStop(0, "rgba(255,226,170,0.05)");
  vg.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  streets.set(key, c);
  return c;
}
let shadowC: HTMLCanvasElement | null = null;
/** One sprite at stage metres (ox, oy = the stage's centre in px), with its soft shadow down-right. */
export function put(g: G, pic: PicOf, s: Sprite, look: number, ox: number, oy: number, pxm: number): void {
  const p = pic(s.frame, s.look ?? look, s.k ?? 0, false);
  if (!p) return;
  const a = s.a ?? 1;
  if (a <= 0.003) return;
  const w = p.wM * pxm * (s.scale ?? 1);
  const x = ox + s.x * pxm;
  const y = oy + s.y * pxm;
  const n = Math.ceil(w) + 2;
  shadowC ??= make(n, n);
  if (shadowC.width < n) { shadowC.width = n; shadowC.height = n; }
  const q = shadowC.getContext("2d")!;
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.globalCompositeOperation = "copy";
  q.drawImage(p.c, p.sx, p.sy, p.sw, p.sh, 0, 0, w, w);
  q.globalCompositeOperation = "source-in";
  q.fillStyle = "#000";
  q.fillRect(0, 0, shadowC.width, shadowC.height);
  const one = (c: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, al: number, add: boolean): void => {
    g.save();
    g.globalAlpha = Math.min(1, al);
    if (add) g.globalCompositeOperation = "lighter";
    g.translate(x + dx, y + dy);
    g.rotate(s.rot ?? 0);
    g.drawImage(c, sx, sy, sw, sh, -w / 2, -w / 2, w, w);
    g.restore();
  };
  for (const d of [0.03, 0.055, 0.08]) one(shadowC, 0, 0, w, w, d * pxm, d * 1.25 * pxm, 0.16 * a, false);
  one(p.c, p.sx, p.sy, p.sw, p.sh, 0, 0, a, false);
  const gl = pic(s.frame, s.look ?? look, s.k ?? 0, true);
  if (gl && (s.glow ?? 1) > 0.01) one(gl.c, gl.sx, gl.sy, gl.sw, gl.sh, 0, 0, a * (s.glow ?? 1), true);
}
/** One moment of an action, centred in a w × h px rectangle at (x0, y0). */
export function drawAction(g: G, pic: PicOf, a: ActionDef, t: number, look: number, x0: number, y0: number, w: number, h: number, pxm: number): void {
  g.save();
  g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.drawImage(street(Math.round(w), Math.round(h), pxm), x0, y0);
  const ox = x0 + w / 2;
  const oy = y0 + h / 2;
  const fx = (fn?: (g: G, t: number, look: number) => void): void => {
    if (!fn) return;
    g.save(); g.translate(ox, oy); g.scale(pxm, pxm); fn(g, t, look); g.restore();
  };
  fx(a.under?.bind(a));
  for (const s of a.stage(t, look)) put(g, pic, s, look, ox, oy, pxm);
  fx(a.over?.bind(a));
  g.restore();
}
