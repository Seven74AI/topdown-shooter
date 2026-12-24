// What the stills need around the looks: today's turret drawn by the game's own code, the bake, the street and the flash.
import type * as Phaser from "phaser";
import { canvas, ctx, fbm, type G } from "../../../../apps/client/src/render/city/lootObjects";
import { castShadow, raisedBevel, NIGHT_DARKEN } from "../../../../apps/client/src/render/city/raisedLook";
import { TurretView } from "../../../../apps/client/src/render/TurretView";
import { drawPlankIcon } from "../../../../apps/client/src/render/BuildingView";
import { groupShadow, renderGroup, type Look } from "../../14-5/src/kit";
import { base, gun, type State, type Take } from "./takes";

const css = (c: number, a: number): string => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
/** A Phaser Graphics on a canvas: only the calls today's turret makes. */
function pen(g: G): Phaser.GameObjects.Graphics {
  const p = {
    setDepth: () => p, setVisible: () => p, clear: () => p, destroy() {}, visible: true,
    fillStyle(c: number, a = 1) { g.fillStyle = css(c, a); return p; },
    lineStyle(w: number, c: number, a = 1) { g.lineWidth = w; g.strokeStyle = css(c, a); return p; },
    fillRect(x: number, y: number, w: number, h: number) { g.fillRect(x, y, w, h); return p; },
    strokeRect(x: number, y: number, w: number, h: number) { g.strokeRect(x, y, w, h); return p; },
    fillCircle(x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); return p; },
    strokeCircle(x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); return p; },
    lineBetween(a: number, b: number, c: number, d: number) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); return p; },
    beginPath() { g.beginPath(); return p; }, closePath() { g.closePath(); return p; }, fillPath() { g.fill(); return p; },
    moveTo(x: number, y: number) { g.moveTo(x, y); return p; }, lineTo(x: number, y: number) { g.lineTo(x, y); return p; },
  };
  return p as unknown as Phaser.GameObjects.Graphics;
}
/** Today's turret: `BuildingView`'s plank box, then the real `TurretView` drawing its plate and head. */
export function today(g: G, a: number, balance: unknown): void {
  const box = { minX: -0.5, minY: -0.5, maxX: 0.5, maxY: 0.5 };
  const q = pen(g);
  castShadow(q, box, 1.6);
  g.save();
  g.lineWidth = 0.03;
  // the plank box in canvas px of 1 m = 100, so its 1 px minimums stay what they are in the game
  g.scale(0.01, 0.01);
  drawPlankIcon(q, -50, -50, 100, 100, 100);
  g.restore();
  raisedBevel(q, box);
  const heads: { rot: number; c: HTMLCanvasElement }[] = [];
  let made = 0;
  const scene = { add: { graphics: () => {
    if (made++ === 0) return q;
    const c = canvas(800, 800);
    const hg = ctx(c);
    hg.translate(400, 400);
    hg.scale(400, 400);
    const h = { rot: 0, c };
    heads.push(h);
    return Object.assign(pen(hg), { setPosition() {}, setRotation(r: number) { h.rot = r; } });
  } } };
  const b = { ...box, id: 1, type: "auto_turret", aimX: Math.cos(a), aimY: Math.sin(a) };
  new TurretView(scene as unknown as Phaser.Scene).update({ balance, buildings: { list: [b], version: 1 } } as never, 0.016);
  for (const h of heads) {
    g.save();
    g.rotate(h.rot);
    g.drawImage(h.c, -1, -1, 2, 2);
    g.restore();
  }
}
/** The looks' frame (m): the shadow and the light cone fit. */
export const FRAME = 2.6;
export function bake(t: Take | null, s: State, RM: number, wear = s.hurt ? 0.16 : 0): { base: HTMLCanvasElement; glow: HTMLCanvasElement } {
  const mk = (): [HTMLCanvasElement, G] => {
    const c = canvas(Math.ceil(FRAME * RM), Math.ceil(FRAME * RM));
    const g = ctx(c);
    g.translate(c.width / 2, c.height / 2);
    g.scale(RM, RM);
    return [c, g];
  };
  const [b, g] = mk();
  const look = { w: FRAME, h: FRAME } as Look;
  for (const d of t ? t.groups(s) : [...base(s), ...gun(s)]) {
    groupShadow(g, d, look, RM);
    g.drawImage(renderGroup(d, RM), d.box[0], d.box[1], d.box[2] - d.box[0], d.box[3] - d.box[1]);
  }
  // the night level of everything drawn over the baked street light (`NIGHT_DARKEN`), cooler: the 14.5 stills' tint
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(14,18,30,${NIGHT_DARKEN * 0.8 + wear})`; // and the wear tint every damaged building gets
  g.fillRect(0, 0, b.width, b.height);
  g.restore();
  const [l, lg] = mk();
  lg.globalCompositeOperation = "lighter";
  t?.glow(lg, s);
  return { base: b, glow: l };
}
/** Night asphalt for the close stills. */
export function street(w: number, h: number, pxM: number): HTMLCanvasElement {
  const c = canvas(w, h);
  const g = ctx(c);
  const im = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) / pxM, y = Math.floor(i / w) / pxM;
    const v = 36 + (fbm(x * 1.4, y * 1.4, 5, 4) - 0.5) * 26 + (fbm(x * 110, y * 110, 9, 2) - 0.4) * 26;
    im.data[i * 4] = v * 0.96; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v * 1.09; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
