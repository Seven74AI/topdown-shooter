/**
 * Story 9.7 UI art, page 1 of the UI groups: the in-play HUD (wave and build phase).
 *
 * Every frame is the real game: the street is a screenshot of the game with the HUD hidden (src/bg/wave-*.jpg,
 * build-*.jpg, Practice solo, wave 1), and "Now" is the same frame with today's HUD on (now-*.jpg). The three takes
 * redraw ONLY the HUD, in Canvas 2D, at today's positions and sizes (zones, ≥ 44 px buttons and ≥ 14 px text kept),
 * with the game's own weapon / gear / consumable / build-bar icon painters.
 *
 * Design briefs (dead-city-model §1: one driving idea, every element derived from it):
 *  H1 Lumen field plates: "the menus' Field Ops kit, carried into the street". Every block sits on one kind of
 *     plate (matte charcoal glass in a thin gunmetal bevel, two corner ticks), lit from the upper left like the
 *     street. White display numerals (Oswald), steel-grey labels. Colour only where it means something: the HP fill
 *     keeps the game's green → red, money and the build prices stay amber (you can spend them), Ready carries the
 *     one amber accent line. Plates make every number readable over a street light (today's "HP 100 / 100" is lost
 *     in one).
 *  H2 Survivor's kit: "everything on screen is something the survivor carries or taped up". Real materials, one
 *     light: scuffed gunmetal plates with screws (HP, buttons, weapon), grey duct tape for the wave line, masking
 *     tape for the money, the magazine shown as real rounds. Materials explain the colours (brass rounds, amber
 *     marker on tape).
 *  H3 Night glass: "the HUD steps back so the street and the horde read". No plates: a soft dark scrim only in the
 *     corners the HUD uses, thin lines, light numerals with a dark halo, frosted round buttons. Least ink; colour
 *     only for HP, money and Ready.
 */
import { weaponIconUrl } from "../../../../apps/client/src/render/city/weaponArt";
import { gearIconUrl } from "../../../../apps/client/src/render/city/gearIcons";
import { consumableIconUrl } from "../../../../apps/client/src/render/city/consumableIcons";
import { BUILD_ICONS, buildIconFrame, paintBuildIcon, BUILD_ICON_FRAME_W, BUILD_ICON_FRAME_H, BUILD_ICON_BAKE_SCALE } from "../../../../apps/client/src/render/city/buildIcons";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import wave800 from "./bg/wave-800.jpg";
import wave568 from "./bg/wave-568.jpg";
import build800 from "./bg/build-800.jpg";
import build568 from "./bg/build-568.jpg";
import nowWave800 from "./bg/now-wave-800.jpg";
import nowWave568 from "./bg/now-wave-568.jpg";
import nowBuild800 from "./bg/now-build-800.jpg";
import nowBuild568 from "./bg/now-build-568.jpg";

export type G = CanvasRenderingContext2D;
export type Take = "now" | "H1" | "H2" | "H3";
export type Mode = "wave" | "build";

export interface Weapon { id: string; name: string; lvl: number; ammo: number; mag: number }
export interface State {
  mode: Mode; hp: number; maxHp: number; status: "" | "Burning"; money: number; wave: number; zombies: number; buildSecs: number;
  weapons: [Weapon, Weapon]; reload: number | null; gear: string[]; consumable: { id: string; n: number } | null; online: boolean;
  tiles: { type: string; price: number }[]; count: string;
}
export const SMG: Weapon = { id: "smg", name: "SMG", lvl: 2, ammo: 40, mag: 40 };
export const SHOTGUN: Weapon = { id: "shotgun", name: "Shotgun", lvl: 1, ammo: 6, mag: 6 };
export const BASE: State = {
  mode: "wave", hp: 60, maxHp: 100, status: "", money: 3000, wave: 1, zombies: 14, buildSecs: 29,
  weapons: [SMG, SHOTGUN], reload: null, gear: [], consumable: null, online: false,
  tiles: [{ type: "wood_barricade", price: 40 }, { type: "auto_turret", price: 250 }], count: "0/6",
};
/** The three states on the page. "wave" and "build" match the Now screenshots exactly; "hard" adds what they don't show. */
export const STATES: Record<string, State> = {
  wave: BASE,
  build: { ...BASE, mode: "build", hp: 100 },
  hard: {
    ...BASE, hp: 18, maxHp: 125, status: "Burning", money: 1240, wave: 7, zombies: 63, online: true,
    weapons: [{ ...SMG, ammo: 9, lvl: 3 }, SHOTGUN], reload: 0.45, gear: ["body_armor_1", "running_shoes"], consumable: { id: "medkit", n: 2 },
  },
};

// ---------------------------------------------------------------------------------------------- assets
export const IMG: Record<string, HTMLImageElement> = {};
export function loadImg(key: string, src: string): Promise<void> {
  return new Promise((ok) => { const i = new Image(); i.onload = () => ok(); i.onerror = () => ok(); i.src = src; IMG[key] = i; });
}
export const icons = new Map<string, HTMLImageElement>();
export function iconImg(url: string | null): HTMLImageElement | null {
  if (!url) return null;
  let i = icons.get(url);
  if (!i) { i = new Image(); i.src = url; icons.set(url, i); }
  return i;
}
export const buildIconCache = new Map<string, HTMLCanvasElement>();
export function buildIcon(type: string): HTMLCanvasElement | null {
  const hit = buildIconCache.get(type);
  if (hit) return hit;
  const frame = buildIconFrame(type);
  const icon = frame ? BUILD_ICONS.find((b) => b.frame === frame) : undefined;
  if (!icon) return null;
  const cv = document.createElement("canvas");
  cv.width = BUILD_ICON_FRAME_W * BUILD_ICON_BAKE_SCALE;
  cv.height = BUILD_ICON_FRAME_H * BUILD_ICON_BAKE_SCALE;
  paintBuildIcon(cv.getContext("2d") as never, icon.draw, { frame: icon.frame, x: 0, y: 0, w: cv.width, h: cv.height });
  buildIconCache.set(type, cv);
  return cv;
}
export function drawIconFit(g: G, img: CanvasImageSource | null, x: number, y: number, w: number, h: number, alpha = 1, filter = "none"): void {
  if (!img) return;
  const iw = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width;
  const ih = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height;
  if (!iw || !ih) return;
  const s = Math.min(w / iw, h / ih);
  g.save();
  g.globalAlpha *= alpha;
  g.filter = filter;
  g.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
  g.restore();
}

// Deterministic textures (no Math.random: mulberry32).
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function makeTex(w: number, h: number, paint: (g: G, r: () => number) => void, seed: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  paint(c.getContext("2d") as G, rng(seed));
  return c;
}
export let GRAIN: HTMLCanvasElement, BRUSHED: HTMLCanvasElement, TAPE: HTMLCanvasElement, PAPER: HTMLCanvasElement;
export function makeTextures(): void {
  GRAIN = makeTex(96, 96, (g, r) => {
    const d = g.createImageData(96, 96);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }, 7);
  BRUSHED = makeTex(256, 64, (g, r) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 520; i++) { const y = r() * 64, x = r() * 256, l = 20 + r() * 120, v = 100 + r() * 60; g.strokeStyle = `rgba(${v},${v},${v},0.35)`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 0.8); g.stroke(); }
    for (let i = 0; i < 14; i++) { const x = r() * 256, y = r() * 64; g.strokeStyle = "rgba(200,200,200,0.25)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 12); g.stroke(); }
  }, 11);
  TAPE = makeTex(128, 64, (g, r) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 64);
    for (let y = 0; y < 64; y += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.05})`; g.fillRect(0, y, 128, 1); }
    for (let x = 0; x < 128; x += 3) { g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.04})`; g.fillRect(x, 0, 1, 64); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.12})`; g.beginPath(); g.ellipse(r() * 128, r() * 64, 2 + r() * 8, 1 + r() * 4, 0, 0, 7); g.fill(); }
  }, 13);
  PAPER = makeTex(128, 64, (g, r) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 900; i++) { const v = 110 + r() * 40; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(r() * 128, r() * 64, 1 + r() * 2, 1); }
  }, 17);
}
/** Fills the current path with `color`, then overlays a texture in overlay mode at `amount`. */
export function texFill(g: G, color: string, tex: HTMLCanvasElement, amount: number, scale = 0.5): void {
  g.fillStyle = color; g.fill();
  g.save(); g.clip();
  const p = g.createPattern(tex, "repeat") as CanvasPattern;
  p.setTransform(new DOMMatrix().scale(scale));
  g.globalAlpha = amount; g.globalCompositeOperation = "overlay"; g.fillStyle = p; g.fill();
  g.restore();
}
export function rr(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.roundRect(x, y, w, h, r);
}
export const F = (px: number, weight = 600): string => `${weight} ${px}px Oswald, system-ui, sans-serif`;
export const SYS = (px: number, weight = 400): string => `${weight} ${px}px system-ui, sans-serif`;
export function text(g: G, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left", spacing = 0, base: CanvasTextBaseline = "middle"): number {
  g.font = font; g.textAlign = align; g.textBaseline = base; g.fillStyle = color;
  (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
  g.fillText(s, x, y);
  const w = g.measureText(s).width;
  (g as unknown as { letterSpacing: string }).letterSpacing = "0px";
  return w;
}
export function measure(g: G, s: string, font: string, spacing = 0): number {
  g.font = font; (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
  const w = g.measureText(s).width; (g as unknown as { letterSpacing: string }).letterSpacing = "0px"; return w;
}
/** The game's HP colour rule (HudScene: mix HP_LOW → HP_HIGH by fraction), muted per take. */
export function hpColor(frac: number, mute = 0): string {
  const lo = [0xe5, 0x39, 0x35], hi = [0x4c, 0xaf, 0x50];
  const c = lo.map((l, i) => l + ((hi[i] as number) - l) * Math.max(0, Math.min(1, frac)));
  const grey = (c[0]! + c[1]! + c[2]!) / 3;
  return `rgb(${c.map((v) => Math.round(v + (grey - v) * mute)).join(",")})`;
}
/** The weapon icons are dark silhouettes made for the light shop cards; on a dark HUD they get lifted. */
export const WPN_LIGHT = "brightness(2.4) contrast(1.1)";
export const roman = (n: number): string => ["", "I", "II", "III", "IV"][n] ?? "";

// ---------------------------------------------------------------------------------------------- layout (CSS px)
export interface Layout {
  w: number; h: number; hp: { x: number; y: number; w: number }; menu: { x: number; y: number; s: number }; ping: { x: number; y: number; s: number };
  swap: { x: number; y: number; r: number }; cons: { x: number; y: number; r: number }; wpnRight: number; wpnCur: number; wpnOther: number;
  ready: { x: number; y: number; w: number; h: number }; tiles: { x: number; y: number; s: number }[]; shop: { x: number; y: number; r: number };
}
/** Today's zones, measured on the game's own screenshots (568 × 320 and 800 × 360, no insets). */
export function layout(w: number, h: number, mode: Mode): Layout {
  return {
    w, h,
    hp: { x: 10, y: 8, w: w < 700 ? 200 : 216 },
    menu: { x: w - 58, y: 12, s: 46 },
    ping: { x: w - 112, y: 12, s: 46 },
    swap: { x: w - 48, y: mode === "build" ? Math.round(h * 0.33) : Math.round(h * 0.53), r: 32 },
    cons: { x: w - 48, y: Math.round(h * 0.53) - 74, r: 26 },
    wpnRight: w - 14, wpnCur: h - 47, wpnOther: h - 72,
    ready: { x: w / 2 - 40 - 84, y: h - 76, w: 168, h: 52 }, // centred left of the build cluster, as in the game
    tiles: [{ x: w - 136, y: h - 72, s: 56 }, { x: w - 72, y: h - 72, s: 56 }],
    shop: { x: w - 44, y: h - 112, r: 24 },
  };
}
export const waveText = (s: State): [string, string] => (s.mode === "build" ? [`Wave ${s.wave}`, `in ${s.buildSecs} s`] : [`Wave ${s.wave}`, `Zombies ${s.zombies}`]);

// ---------------------------------------------------------------------------------------------- H1 Lumen field plates
export const H1 = {
  face: "rgba(17,19,22,0.80)", frameA: "#6b727b", frameB: "#262a2f", tick: "#a7aeb6", label: "#9ba4ae", white: "#f2f4f6", amber: "#f0a640",
};
export function h1Plate(g: G, x: number, y: number, w: number, h: number, r = 3, ticks = true): void {
  g.save();
  // soft shadow down-right (key light upper left)
  g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2;
  rr(g, x, y, w, h, r); g.fillStyle = H1.face; g.fill();
  g.restore();
  g.save(); rr(g, x, y, w, h, r); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.06, 0.5); g.restore();
  // glass sheen, upper left
  g.save(); rr(g, x, y, w, h, r); g.clip();
  const sh = g.createLinearGradient(x, y, x + w * 0.6, y + h); sh.addColorStop(0, "rgba(255,255,255,0.07)"); sh.addColorStop(0.5, "rgba(255,255,255,0)");
  g.fillStyle = sh; g.fillRect(x, y, w, h); g.restore();
  // bevelled gunmetal frame: light edge top-left, dark bottom-right
  const fr = g.createLinearGradient(x, y, x + w, y + h); fr.addColorStop(0, H1.frameA); fr.addColorStop(1, H1.frameB);
  rr(g, x + 0.5, y + 0.5, w - 1, h - 1, r); g.strokeStyle = fr; g.lineWidth = 1.4; g.stroke();
  rr(g, x + 2, y + 2, w - 4, h - 4, Math.max(1, r - 1.5)); g.strokeStyle = "rgba(255,255,255,0.05)"; g.lineWidth = 1; g.stroke();
  if (ticks) {
    g.strokeStyle = H1.tick; g.lineWidth = 1.5; g.lineCap = "square";
    g.beginPath(); g.moveTo(x + 1, y + 8); g.lineTo(x + 1, y + 1); g.lineTo(x + 8, y + 1); g.stroke();
    g.beginPath(); g.moveTo(x + w - 1, y + h - 8); g.lineTo(x + w - 1, y + h - 1); g.lineTo(x + w - 8, y + h - 1); g.stroke();
  }
}
export function h1Disc(g: G, cx: number, cy: number, r: number, accent?: string): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2;
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = H1.face; g.fill(); g.restore();
  const sh = g.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r); sh.addColorStop(0, "rgba(255,255,255,0.08)"); sh.addColorStop(0.6, "rgba(255,255,255,0)");
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = sh; g.fill();
  const fr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); fr.addColorStop(0, H1.frameA); fr.addColorStop(1, H1.frameB);
  g.beginPath(); g.arc(cx, cy, r - 0.7, 0, 7); g.strokeStyle = accent ?? fr; g.lineWidth = accent ? 2 : 1.4; g.stroke();
  // four notches = the plates' corner ticks on a ring
  g.strokeStyle = H1.tick; g.lineWidth = 1.5;
  for (const a of [-2.36, 0.79]) { g.beginPath(); g.arc(cx, cy, r - 0.7, a - 0.18, a + 0.18); g.stroke(); }
}
export function drawH1(g: G, L: Layout, s: State, parts: "all" | "top" = "all"): void {
  // HP plate: label + numerals, status, gear, segmented bar (25 HP a segment)
  const P0 = L.hp, ph = 50;
  const numW = measure(g, "HP", F(14, 500), 1) + 6 + measure(g, `${Math.ceil(s.hp)}`, F(19, 600)) + measure(g, ` / ${s.maxHp}`, F(14, 500));
  const chipW = s.status ? measure(g, s.status.toUpperCase(), F(14, 600), 1) + 12 : 0;
  const P = { ...P0, w: Math.max(P0.w, 20 + numW + (chipW ? chipW + 8 : 0) + s.gear.length * 24 + 4) };
  h1Plate(g, P.x, P.y, P.w, ph);
  let x = P.x + 10;
  x += text(g, "HP", x, P.y + 17, F(14, 500), H1.label, "left", 1) + 6;
  x += text(g, `${Math.ceil(s.hp)}`, x, P.y + 17, F(19, 600), s.hp / s.maxHp < 0.25 ? "#ff8a80" : H1.white);
  x += text(g, ` / ${s.maxHp}`, x, P.y + 18, F(14, 500), H1.label);
  let gx = P.x + P.w - 10;
  for (let i = s.gear.length - 1; i >= 0; i--) { drawIconFit(g, iconImg(gearIconUrl(s.gear[i] as string)), gx - 20, P.y + 7, 20, 20); gx -= 24; }
  if (s.status) {
    const sx = x + 8;
    rr(g, sx, P.y + 8, chipW, 19, 2); g.fillStyle = "rgba(255,138,40,0.18)"; g.fill(); g.strokeStyle = "rgba(255,150,60,0.7)"; g.lineWidth = 1; g.stroke();
    text(g, s.status.toUpperCase(), sx + chipW / 2, P.y + 18, F(14, 600), "#ffb070", "center", 1);
  }
  const bx = P.x + 10, by = P.y + 33, bw = P.w - 20, bh = 9, frac = s.hp / s.maxHp;
  rr(g, bx, by, bw, bh, 1.5); g.fillStyle = "rgba(0,0,0,0.55)"; g.fill();
  g.save(); rr(g, bx, by, bw * frac, bh, 1.5); g.clip();
  const hg = g.createLinearGradient(0, by, 0, by + bh); hg.addColorStop(0, hpColor(frac, 0.1)); hg.addColorStop(1, hpColor(frac, 0.35));
  g.fillStyle = hg; g.fillRect(bx, by, bw, bh); g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(bx, by, bw, 2); g.restore();
  g.fillStyle = "rgba(17,19,22,0.9)";
  for (let k = 25; k < s.maxHp; k += 25) g.fillRect(bx + (bw * k) / s.maxHp - 1, by, 2, bh);
  rr(g, bx, by, bw, bh, 1.5); g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 1; g.stroke();
  // money plate (amber = you can spend it)
  const mt = `$${s.money}`, mw = measure(g, mt, F(18, 600)) + 22;
  h1Plate(g, P.x, P.y + ph + 6, mw, 28, 3, false);
  text(g, mt, P.x + 11, P.y + ph + 20, F(18, 600), H1.amber);
  // wave plate
  const [a, b] = waveText(s);
  const aw = measure(g, a.toUpperCase(), F(16, 600), 1.5), bw2 = measure(g, b.toUpperCase(), F(16, 500), 1);
  const ww = aw + bw2 + 38;
  const wx = Math.max(L.w / 2 - ww / 2, P.x + P.w + 8);
  h1Plate(g, wx, 8, ww, 32);
  text(g, a.toUpperCase(), wx + 12, 24, F(16, 600), H1.white, "left", 1.5);
  g.fillStyle = H1.tick; g.fillRect(wx + 12 + aw + 6, 17, 1.5, 14);
  text(g, b.toUpperCase(), wx + 12 + aw + 14, 24, F(16, 500), s.mode === "build" ? H1.amber : H1.label, "left", 1);
  // menu (+ ping when online)
  h1Plate(g, L.menu.x, L.menu.y, L.menu.s, L.menu.s);
  g.fillStyle = H1.white; for (let i = 0; i < 3; i++) g.fillRect(L.menu.x + 13, L.menu.y + 15 + i * 7.5, 20, 2.5);
  if (s.online) { h1Plate(g, L.ping.x, L.ping.y, L.ping.s, L.ping.s); pingGlyph(g, L.ping.x + 23, L.ping.y + 23, H1.white); }
  if (parts === "top") return;
  // swap
  h1Disc(g, L.swap.x, L.swap.y, L.swap.r); swapGlyph(g, L.swap.x, L.swap.y, H1.white, 1);
  if (s.consumable) {
    h1Disc(g, L.cons.x, L.cons.y, L.cons.r);
    drawIconFit(g, iconImg(consumableIconUrl(s.consumable.id)), L.cons.x - 17, L.cons.y - 17, 34, 34);
    badge(g, L.cons.x + 18, L.cons.y + 16, `${s.consumable.n}`, "#1a1d21", H1.white, H1.frameA);
  }
  if (s.mode === "wave") h1Weapons(g, L, s);
  else h1Build(g, L, s);
}
export function h1Weapons(g: G, L: Layout, s: State): void {
  const [cur, other] = s.weapons;
  const W = 206, H = 46, x = L.wpnRight - W, y = L.wpnCur - 26;
  // other weapon: one dim line above, no plate of its own
  const ow = measure(g, `${other.ammo} / ${other.mag}`, F(14, 500));
  text(g, `${other.ammo} / ${other.mag}`, L.wpnRight - 6, y - 12, F(14, 500), H1.label, "right");
  text(g, other.name.toUpperCase(), L.wpnRight - 14 - ow, y - 12, F(14, 500), H1.label, "right", 1);
  drawIconFit(g, iconImg(weaponIconUrl(other.id, other.lvl)), L.wpnRight - 14 - ow - measure(g, other.name.toUpperCase(), F(14, 500), 1) - 44, y - 22, 36, 20, 0.7, WPN_LIGHT);
  h1Plate(g, x, y, W, H);
  drawIconFit(g, iconImg(weaponIconUrl(cur.id, cur.lvl)), x + 8, y + 7, 58, 32, 1, WPN_LIGHT);
  text(g, cur.name.toUpperCase(), x + 72, y + 14, F(14, 600), H1.white, "left", 1);
  if (cur.lvl > 1) { const t = roman(cur.lvl); const tw = measure(g, t, F(14, 600)) + 8; const tx = x + 72 + measure(g, cur.name.toUpperCase(), F(14, 600), 1) + 6; rr(g, tx, y + 6, tw, 16, 2); g.fillStyle = "#3a3f46"; g.fill(); g.strokeStyle = H1.frameA; g.stroke(); text(g, t, tx + tw / 2, y + 14.5, F(14, 600), H1.white, "center"); }
  const low = cur.ammo / cur.mag < 0.25;
  const aw = text(g, `/ ${cur.mag}`, x + W - 10, y + 16, F(14, 500), H1.label, "right");
  text(g, `${cur.ammo}`, x + W - 14 - aw, y + 15, F(24, 600), low ? H1.amber : H1.white, "right");
  // magazine bar on the second row; reload = the bar refilling in white, with RELOAD at its right
  const bx = x + 72, by = y + 33, bw = s.reload !== null ? W - 72 - 66 : W - 72 - 10, bh = 4;
  rr(g, bx, by, bw, bh, 1); g.fillStyle = "rgba(0,0,0,0.6)"; g.fill();
  if (s.reload !== null) { rr(g, bx, by, bw * s.reload, bh, 1); g.fillStyle = "rgba(255,255,255,0.9)"; g.fill(); text(g, "RELOAD", x + W - 10, by + 2, F(14, 500), H1.white, "right", 1); }
  else { rr(g, bx, by, bw * (cur.ammo / cur.mag), bh, 1); g.fillStyle = "#c9ced4"; g.fill(); }
}
export function h1Build(g: G, L: Layout, s: State): void {
  const R = L.ready;
  h1Plate(g, R.x, R.y, R.w, R.h, 4);
  g.fillStyle = H1.amber; g.fillRect(R.x + 16, R.y + R.h - 9, R.w - 32, 2.5);
  text(g, "READY", R.x + R.w / 2, R.y + R.h / 2 - 2, F(22, 600), H1.white, "center", 3);
  for (const [i, t] of L.tiles.entries()) {
    const tile = s.tiles[i]; if (!tile) continue;
    h1Plate(g, t.x, t.y, t.s, t.s);
    drawIconFit(g, buildIcon(tile.type), t.x + 6, t.y + 4, t.s - 12, t.s - 24);
    text(g, `$${tile.price}`, t.x + t.s / 2, t.y + t.s - 11, F(15, 600), H1.amber, "center");
  }
  h1Disc(g, L.shop.x, L.shop.y, L.shop.r, H1.amber); cartGlyph(g, L.shop.x, L.shop.y, H1.white);
  const t2 = L.tiles[1] as { x: number; y: number; s: number };
  badge(g, t2.x + t2.s - 8, t2.y - 2, s.count, "#1a1d21", H1.white, H1.frameA);
}

// ---------------------------------------------------------------------------------------------- H2 Survivor's kit
export function h2Metal(g: G, x: number, y: number, w: number, h: number, r = 3, screws = true): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 5; g.shadowOffsetX = 2; g.shadowOffsetY = 2.5;
  rr(g, x, y, w, h, r); g.fillStyle = "#2c3034"; g.fill(); g.restore();
  g.save(); rr(g, x, y, w, h, r); texFill(g, "rgba(44,48,52,0.95)", BRUSHED, 0.5, 0.6); g.restore();
  g.save(); rr(g, x, y, w, h, r); g.clip();
  const lg = g.createLinearGradient(x, y, x + w * 0.5, y + h * 1.4); lg.addColorStop(0, "rgba(220,235,255,0.16)"); lg.addColorStop(0.6, "rgba(0,0,0,0)"); lg.addColorStop(1, "rgba(0,0,0,0.25)");
  g.fillStyle = lg; g.fillRect(x, y, w, h);
  // worn edges: lighter scuffs along the top-left rim
  g.strokeStyle = "rgba(255,255,255,0.18)"; g.lineWidth = 1; rr(g, x + 0.5, y + 0.5, w - 1, h - 1, r); g.stroke();
  g.restore();
  rr(g, x, y, w, h, r); g.strokeStyle = "rgba(0,0,0,0.7)"; g.lineWidth = 1; g.stroke();
  if (screws) for (const [sx, sy] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + h - 5], [x + w - 5, y + h - 5]] as const) screw(g, sx, sy);
}
export function screw(g: G, x: number, y: number): void {
  const gr = g.createRadialGradient(x - 0.6, y - 0.6, 0.2, x, y, 2.2); gr.addColorStop(0, "#9aa1a8"); gr.addColorStop(1, "#3a3f44");
  g.beginPath(); g.arc(x, y, 2, 0, 7); g.fillStyle = gr; g.fill();
  g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - 1.3, y + 0.6); g.lineTo(x + 1.3, y - 0.6); g.stroke();
}
export function h2Rubber(g: G, cx: number, cy: number, r: number, rim = "#8d949b"): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 5; g.shadowOffsetX = 2; g.shadowOffsetY = 2.5;
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = "#1c1f22"; g.fill(); g.restore();
  // machined steel rim
  const rg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); rg.addColorStop(0, "#c5ccd3"); rg.addColorStop(0.5, rim); rg.addColorStop(1, "#30353a");
  g.beginPath(); g.arc(cx, cy, r - 1.5, 0, 7); g.strokeStyle = rg; g.lineWidth = 3; g.stroke();
  // rubber face: soft dome highlight upper-left
  const fg = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r); fg.addColorStop(0, "rgba(255,255,255,0.12)"); fg.addColorStop(1, "rgba(0,0,0,0.15)");
  g.beginPath(); g.arc(cx, cy, r - 3, 0, 7); g.fillStyle = fg; g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, r - 3, 0, 7); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.08, 0.4); g.restore();
}
/** A strip of tape with torn ends (deterministic jag), its colour and texture from `tex`. */
export function tapeStrip(g: G, x: number, y: number, w: number, h: number, color: string, tex: HTMLCanvasElement, seed: number, tilt = 0): void {
  const r = rng(seed);
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(tilt); g.translate(-w / 2, -h / 2);
  g.beginPath(); g.moveTo(0, 0);
  for (let i = 1; i <= 6; i++) g.lineTo(r() * 2.5, (h * i) / 6);
  g.lineTo(w, h);
  for (let i = 5; i >= 0; i--) g.lineTo(w - r() * 2.5, (h * i) / 6);
  g.closePath();
  g.save(); g.shadowColor = "rgba(0,0,0,0.5)"; g.shadowBlur = 3; g.shadowOffsetX = 1; g.shadowOffsetY = 1.5; g.fillStyle = color; g.fill(); g.restore();
  texFill(g, "rgba(0,0,0,0)", tex, 0.55, 0.5);
  const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, "rgba(255,255,255,0.18)"); sh.addColorStop(0.4, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,0.12)");
  g.fillStyle = sh; g.fill();
  g.restore();
}
export const H2 = { ink: "#eef0f2", dim: "#a9b0b7", amberInk: "#f4b24a", tapeGrey: "#7c8187", masking: "#cdbf9c", markerDark: "#2a2622", brass: "#c9a24f" };
export function drawH2(g: G, L: Layout, s: State): void {
  const P0 = L.hp, ph = 50;
  const numW = measure(g, "HP", F(14, 500), 1) + 6 + measure(g, `${Math.ceil(s.hp)}`, F(19, 600)) + measure(g, ` / ${s.maxHp}`, F(14, 500));
  const chipW = s.status ? measure(g, s.status.toUpperCase(), F(14, 600), 1) + 12 : 0;
  const P = { ...P0, w: Math.max(P0.w, 24 + numW + (chipW ? chipW + 8 : 0) + s.gear.length * 24 + 4) };
  h2Metal(g, P.x, P.y, P.w, ph);
  let x = P.x + 13;
  x += text(g, "HP", x, P.y + 17, F(14, 600), H2.dim, "left", 1) + 6;
  x += text(g, `${Math.ceil(s.hp)}`, x, P.y + 17, F(19, 600), s.hp / s.maxHp < 0.25 ? "#ff9a8a" : H2.ink);
  x += text(g, ` / ${s.maxHp}`, x, P.y + 18, F(14, 500), H2.dim);
  let gx = P.x + P.w - 12;
  for (let i = s.gear.length - 1; i >= 0; i--) { drawIconFit(g, iconImg(gearIconUrl(s.gear[i] as string)), gx - 20, P.y + 7, 20, 20); gx -= 24; }
  if (s.status) {
    const sx = x + 8;
    rr(g, sx, P.y + 8, chipW, 19, 2); g.fillStyle = "rgba(40,20,10,0.8)"; g.fill(); g.strokeStyle = "#e07a30"; g.lineWidth = 1; g.stroke();
    text(g, s.status.toUpperCase(), sx + chipW / 2, P.y + 18, F(14, 600), "#ffb070", "center", 1);
  }
  // recessed channel with a glossy fill, in 25-HP blocks
  const bx = P.x + 12, by = P.y + 32, bw = P.w - 24, bh = 10, frac = s.hp / s.maxHp;
  rr(g, bx - 1, by - 1, bw + 2, bh + 2, 2); g.fillStyle = "#0d0f11"; g.fill();
  const blocks = Math.ceil(s.maxHp / 25), gap = 2, bwk = (bw - gap * (blocks - 1)) / blocks;
  for (let k = 0; k < blocks; k++) {
    const fx = bx + k * (bwk + gap), part = Math.max(0, Math.min(1, (frac * s.maxHp - k * 25) / 25));
    if (part <= 0) continue;
    rr(g, fx, by, bwk * part, bh, 1.5);
    const hg = g.createLinearGradient(0, by, 0, by + bh); hg.addColorStop(0, "rgba(255,255,255,0.5)"); hg.addColorStop(0.25, hpColor(frac, 0.15)); hg.addColorStop(1, hpColor(frac, 0.45));
    g.fillStyle = hg; g.fill();
  }
  g.strokeStyle = "rgba(255,255,255,0.14)"; g.beginPath(); g.moveTo(bx, by + bh + 1.5); g.lineTo(bx + bw, by + bh + 1.5); g.stroke();
  // money: amber marker on masking tape
  const mt = `$${s.money}`, mw = measure(g, mt, F(18, 600)) + 22;
  tapeStrip(g, P.x + 4, P.y + ph + 6, mw, 26, H2.masking, PAPER, 3, -0.02);
  text(g, mt, P.x + 15, P.y + ph + 19.5, F(18, 600), "#3b2a12");
  // wave: stencilled on grey duct tape
  const [a, b] = waveText(s);
  const aw = measure(g, a.toUpperCase(), F(16, 600), 2), bw2 = measure(g, b.toUpperCase(), F(16, 600), 1.5), ww = aw + bw2 + 40;
  const wx = Math.max(L.w / 2 - ww / 2, P.x + P.w + 8);
  tapeStrip(g, wx, 8, ww, 30, H2.tapeGrey, TAPE, 9, 0.012);
  g.save(); g.translate(wx + ww / 2, 23); g.rotate(0.012); g.translate(-(wx + ww / 2), -23);
  text(g, a.toUpperCase(), wx + 14, 23, F(16, 600), "#16181a", "left", 2);
  text(g, "·", wx + 14 + aw + 6, 23, F(16, 600), "#16181a");
  text(g, b.toUpperCase(), wx + 14 + aw + 16, 23, F(16, 600), s.mode === "build" ? "#5a3a08" : "#16181a", "left", 1.5);
  g.restore();
  h2Metal(g, L.menu.x, L.menu.y, L.menu.s, L.menu.s, 4);
  g.fillStyle = H2.ink; for (let i = 0; i < 3; i++) g.fillRect(L.menu.x + 13, L.menu.y + 15 + i * 7.5, 20, 2.5);
  if (s.online) { h2Metal(g, L.ping.x, L.ping.y, L.ping.s, L.ping.s, 4); pingGlyph(g, L.ping.x + 23, L.ping.y + 23, H2.ink); }
  h2Rubber(g, L.swap.x, L.swap.y, L.swap.r); swapGlyph(g, L.swap.x, L.swap.y, H2.ink, 1);
  if (s.consumable) {
    h2Rubber(g, L.cons.x, L.cons.y, L.cons.r);
    drawIconFit(g, iconImg(consumableIconUrl(s.consumable.id)), L.cons.x - 17, L.cons.y - 17, 34, 34);
    badge(g, L.cons.x + 18, L.cons.y + 16, `${s.consumable.n}`, "#2a2e33", H2.ink, "#8d949b");
  }
  if (s.mode === "wave") h2Weapons(g, L, s);
  else h2Build(g, L, s);
}
export function round(g: G, x: number, y: number, kind: "pistol" | "shell", spent: boolean): void {
  if (kind === "shell") {
    g.fillStyle = spent ? "rgba(60,64,58,0.6)" : "#4d5a3e"; rr(g, x, y + 3, 5, 11, 1); g.fill();
    g.fillStyle = spent ? "rgba(90,80,60,0.5)" : H2.brass; g.fillRect(x, y + 11, 5, 3);
    if (!spent) { g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x + 0.6, y + 3.5, 1, 7); }
  } else {
    g.fillStyle = spent ? "rgba(90,80,60,0.45)" : H2.brass; rr(g, x, y + 4, 2.6, 10, 1.2); g.fill();
    if (!spent) { g.fillStyle = "rgba(255,240,200,0.5)"; g.fillRect(x + 0.4, y + 5, 0.8, 7); }
  }
}
export function h2Weapons(g: G, L: Layout, s: State): void {
  const [cur, other] = s.weapons;
  const W = 206, H = 44, x = L.wpnRight - W, y = L.wpnCur - 25;
  const ot = `${other.name.toUpperCase()}  ${other.ammo} / ${other.mag}`;
  text(g, ot, L.wpnRight - 6, y - 12, F(14, 500), H2.dim, "right", 1);
  drawIconFit(g, iconImg(weaponIconUrl(other.id, other.lvl)), L.wpnRight - 12 - measure(g, ot, F(14, 500), 1) - 40, y - 22, 36, 20, 0.7, WPN_LIGHT);
  h2Metal(g, x, y, W, H, 4);
  drawIconFit(g, iconImg(weaponIconUrl(cur.id, cur.lvl)), x + 10, y + 6, 58, 32, 1, WPN_LIGHT);
  text(g, cur.name.toUpperCase() + (cur.lvl > 1 ? ` ${roman(cur.lvl)}` : ""), x + 74, y + 13, F(14, 600), H2.ink, "left", 1);
  const aw = text(g, `/ ${cur.mag}`, x + W - 11, y + 14, F(14, 500), H2.dim, "right");
  text(g, `${cur.ammo}`, x + W - 15 - aw, y + 13, F(20, 600), cur.ammo / cur.mag < 0.25 ? H2.amberInk : H2.ink, "right");
  // the magazine: one brass round per 2 bullets (20 marks for 40), spent ones dull
  const n = Math.min(20, cur.mag), per = cur.mag / n, rx = x + 74, ry = y + 22;
  for (let i = 0; i < n; i++) round(g, rx + i * 5.6, ry, "pistol", (i + 1) * per > cur.ammo);
  if (s.reload !== null) { g.fillStyle = "rgba(10,12,14,0.6)"; g.fillRect(rx - 2, ry + 2, n * 5.6 + 2, 14); text(g, "RELOADING", rx + (n * 5.6) / 2, ry + 9, F(14, 600), H2.ink, "center", 1.5); }
}
export function h2Build(g: G, L: Layout, s: State): void {
  const R = L.ready;
  h2Metal(g, R.x, R.y, R.w, R.h, 4);
  tapeStrip(g, R.x + 20, R.y + 10, R.w - 40, R.h - 20, "#d8cfb4", PAPER, 21, -0.015);
  text(g, "READY", R.x + R.w / 2, R.y + R.h / 2, F(22, 600), "#1b1a18", "center", 3);
  for (const [i, t] of L.tiles.entries()) {
    const tile = s.tiles[i]; if (!tile) continue;
    h2Metal(g, t.x, t.y, t.s, t.s, 4, false);
    drawIconFit(g, buildIcon(tile.type), t.x + 6, t.y + 4, t.s - 12, t.s - 24);
    text(g, `$${tile.price}`, t.x + t.s / 2, t.y + t.s - 11, F(15, 600), H2.amberInk, "center");
  }
  h2Rubber(g, L.shop.x, L.shop.y, L.shop.r, "#c99a40"); cartGlyph(g, L.shop.x, L.shop.y, H2.ink);
  const t2 = L.tiles[1] as { x: number; y: number; s: number };
  badge(g, t2.x + t2.s - 8, t2.y - 2, s.count, "#2a2e33", H2.ink, "#8d949b");
}

// ---------------------------------------------------------------------------------------------- H3 Night glass
export function scrim(g: G, cx: number, cy: number, rx: number, ry: number, a: number): void {
  g.save(); g.translate(cx, cy); g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(6,8,10,${a})`); gr.addColorStop(0.6, `rgba(6,8,10,${a * 0.6})`); gr.addColorStop(1, "rgba(6,8,10,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
}
export function halo(g: G, fn: () => void): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.85)"; g.shadowBlur = 5; g.shadowOffsetY = 1; fn(); g.restore();
}
export function frost(g: G, cx: number, cy: number, r: number, ring = "rgba(255,255,255,0.28)"): void {
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = "rgba(14,17,20,0.42)"; g.fill();
  const fg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); fg.addColorStop(0, "rgba(255,255,255,0.10)"); fg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fg; g.fill();
  g.beginPath(); g.arc(cx, cy, r - 0.5, 0, 7); g.strokeStyle = ring; g.lineWidth = 1; g.stroke();
}
export function frostRect(g: G, x: number, y: number, w: number, h: number, r: number, ring = "rgba(255,255,255,0.28)"): void {
  rr(g, x, y, w, h, r); g.fillStyle = "rgba(14,17,20,0.42)"; g.fill();
  rr(g, x + 0.5, y + 0.5, w - 1, h - 1, r); g.strokeStyle = ring; g.lineWidth = 1; g.stroke();
}
export function drawH3(g: G, L: Layout, s: State): void {
  scrim(g, 40, 20, 260, 110, 0.55);
  scrim(g, L.w / 2, 0, 190, 50, 0.4);
  if (s.mode === "wave") scrim(g, L.w - 20, L.h - 10, 260, 110, 0.55);
  const P = L.hp;
  halo(g, () => {
    let x = P.x + 6;
    x += text(g, `${Math.ceil(s.hp)}`, x, P.y + 15, F(22, 400), s.hp / s.maxHp < 0.25 ? "#ff8a80" : "#f4f6f8");
    x += text(g, ` / ${s.maxHp} HP`, x, P.y + 17, F(14, 400), "rgba(230,235,240,0.7)");
    if (s.status) text(g, `  ${s.status.toUpperCase()}`, x, P.y + 17, F(14, 500), "#ffb070", "left", 1);
  });
  let gx = P.x + P.w;
  for (let i = s.gear.length - 1; i >= 0; i--) { drawIconFit(g, iconImg(gearIconUrl(s.gear[i] as string)), gx - 20, P.y + 5, 20, 20, 0.9); gx -= 24; }
  const bx = P.x + 6, by = P.y + 32, bw = P.w - 12, frac = s.hp / s.maxHp;
  g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(bx, by, bw, 4);
  g.save(); g.shadowColor = hpColor(frac); g.shadowBlur = 6; g.fillStyle = hpColor(frac, 0.05); g.fillRect(bx, by, bw * frac, 4); g.restore();
  halo(g, () => text(g, `$${s.money}`, P.x + 6, P.y + 56, F(18, 500), "#f2b04e"));
  const [a, b] = waveText(s);
  halo(g, () => {
    const aw = measure(g, a.toUpperCase(), F(17, 500), 2), bw2 = measure(g, b.toUpperCase(), F(17, 400), 1.5), ww = aw + bw2 + 22;
    const wx = Math.max(L.w / 2 - ww / 2, P.x + P.w + 8);
    text(g, a.toUpperCase(), wx, 22, F(17, 500), "#f4f6f8", "left", 2);
    text(g, b.toUpperCase(), wx + aw + 22, 22, F(17, 400), s.mode === "build" ? "#f2b04e" : "rgba(230,235,240,0.75)", "left", 1.5);
    g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(wx + aw + 9, 16, 1, 12);
  });
  frostRect(g, L.menu.x, L.menu.y, L.menu.s, L.menu.s, 10);
  g.fillStyle = "#f4f6f8"; for (let i = 0; i < 3; i++) g.fillRect(L.menu.x + 14, L.menu.y + 16 + i * 7, 18, 2);
  if (s.online) { frostRect(g, L.ping.x, L.ping.y, L.ping.s, L.ping.s, 10); pingGlyph(g, L.ping.x + 23, L.ping.y + 23, "#f4f6f8"); }
  frost(g, L.swap.x, L.swap.y, L.swap.r); swapGlyph(g, L.swap.x, L.swap.y, "#f4f6f8", 0.9);
  if (s.consumable) {
    frost(g, L.cons.x, L.cons.y, L.cons.r);
    drawIconFit(g, iconImg(consumableIconUrl(s.consumable.id)), L.cons.x - 17, L.cons.y - 17, 34, 34);
    halo(g, () => text(g, `×${s.consumable!.n}`, L.cons.x + L.cons.r + 2, L.cons.y + 16, F(14, 500), "#f4f6f8"));
  }
  if (s.mode === "wave") {
    const [cur, other] = s.weapons;
    halo(g, () => {
      const ot = `${other.name.toUpperCase()}  ${other.ammo}/${other.mag}`;
      text(g, ot, L.wpnRight, L.wpnOther, F(14, 400), "rgba(230,235,240,0.6)", "right", 1);
      const aw = text(g, `/${cur.mag}`, L.wpnRight, L.wpnCur + 2, F(14, 400), "rgba(230,235,240,0.7)", "right");
      const nw = text(g, `${cur.ammo}`, L.wpnRight - aw - 2, L.wpnCur, F(26, 400), cur.ammo / cur.mag < 0.25 ? "#f2b04e" : "#f4f6f8", "right");
      const name = cur.name.toUpperCase() + (cur.lvl > 1 ? ` ${roman(cur.lvl)}` : "");
      const tw = text(g, name, L.wpnRight - aw - nw - 12, L.wpnCur + 2, F(14, 500), "#f4f6f8", "right", 1);
      drawIconFit(g, iconImg(weaponIconUrl(cur.id, cur.lvl)), L.wpnRight - aw - nw - tw - 70, L.wpnCur - 14, 52, 28, 1, WPN_LIGHT);
    });
    const bw3 = 120, bx3 = L.wpnRight - bw3, by3 = L.wpnCur + 17;
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(bx3, by3, bw3, 2);
    g.fillStyle = s.reload !== null ? "#ffffff" : "rgba(240,244,248,0.85)"; g.fillRect(bx3, by3, bw3 * (s.reload ?? cur.ammo / cur.mag), 2);
    if (s.reload !== null) halo(g, () => text(g, "RELOAD", bx3 - 6, by3 + 1, F(14, 400), "rgba(230,235,240,0.8)", "right", 1));
  } else {
    const R = L.ready;
    frostRect(g, R.x, R.y, R.w, R.h, 26, "rgba(242,176,78,0.85)");
    halo(g, () => text(g, "READY", R.x + R.w / 2, R.y + R.h / 2, F(22, 500), "#f4f6f8", "center", 3));
    for (const [i, t] of L.tiles.entries()) {
      const tile = s.tiles[i]; if (!tile) continue;
      frostRect(g, t.x, t.y, t.s, t.s, 10);
      drawIconFit(g, buildIcon(tile.type), t.x + 6, t.y + 4, t.s - 12, t.s - 24);
      halo(g, () => text(g, `$${tile.price}`, t.x + t.s / 2, t.y + t.s - 11, F(15, 500), "#f2b04e", "center"));
    }
    frost(g, L.shop.x, L.shop.y, L.shop.r, "rgba(242,176,78,0.85)"); cartGlyph(g, L.shop.x, L.shop.y, "#f4f6f8");
    const t2 = L.tiles[1] as { x: number; y: number; s: number };
    badge(g, t2.x + t2.s - 8, t2.y - 2, s.count, "rgba(14,17,20,0.7)", "#f4f6f8", "rgba(255,255,255,0.3)");
  }
}

// ---------------------------------------------------------------------------------------------- shared glyphs
export function swapGlyph(g: G, cx: number, cy: number, c: string, a: number): void {
  g.save(); g.globalAlpha = a; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 2.6; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx - 10, cy - 5); g.lineTo(cx + 8, cy - 5); g.stroke();
  g.beginPath(); g.moveTo(cx + 11, cy - 5); g.lineTo(cx + 5, cy - 10); g.lineTo(cx + 5, cy); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx + 10, cy + 5); g.lineTo(cx - 8, cy + 5); g.stroke();
  g.beginPath(); g.moveTo(cx - 11, cy + 5); g.lineTo(cx - 5, cy); g.lineTo(cx - 5, cy + 10); g.closePath(); g.fill();
  g.restore();
}
export function cartGlyph(g: G, cx: number, cy: number, c: string): void {
  g.save(); g.strokeStyle = c; g.lineWidth = 2; g.lineJoin = "round"; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx - 11, cy - 8); g.lineTo(cx - 7, cy - 8); g.lineTo(cx - 4, cy + 4); g.lineTo(cx + 8, cy + 4); g.lineTo(cx + 10, cy - 4); g.lineTo(cx - 5.5, cy - 4); g.stroke();
  g.fillStyle = c; for (const x of [cx - 3, cx + 7]) { g.beginPath(); g.arc(x, cy + 8, 1.8, 0, 7); g.fill(); }
  g.restore();
}
export function pingGlyph(g: G, cx: number, cy: number, c: string): void {
  g.save(); g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - 11); g.lineTo(cx + 9, cy - 2); g.lineTo(cx, cy + 11); g.lineTo(cx - 9, cy - 2); g.closePath(); g.stroke();
  g.fillStyle = c; g.fillRect(cx - 1.2, cy - 6, 2.4, 6); g.beginPath(); g.arc(cx, cy + 3.5, 1.4, 0, 7); g.fill(); g.restore();
}
export function badge(g: G, cx: number, cy: number, t: string, bg: string, fg: string, edge: string): void {
  const w = Math.max(22, measure(g, t, F(14, 600)) + 12);
  rr(g, cx - w / 2, cy - 10, w, 20, 10); g.fillStyle = bg; g.fill(); g.strokeStyle = edge; g.lineWidth = 1; g.stroke();
  text(g, t, cx, cy + 0.5, F(14, 600), fg, "center");
}

// ---------------------------------------------------------------------------------------------- frames
export const DRAW: Record<Exclude<Take, "now">, (g: G, L: Layout, s: State) => void> = { H1: drawH1, H2: drawH2, H3: drawH3 };
/** One phone frame. "now" = the game's own screenshot; a take = the HUD-less frame + the take's HUD. */
export function frame(take: Take, state: string, w: number, h: number, scale = 2): HTMLCanvasElement {
  const s = STATES[state] as State;
  const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
  const g = c.getContext("2d") as G;
  const bgKey = (take === "now" ? "now-" : "") + (s.mode === "build" ? "build" : "wave") + "-" + w;
  const img = IMG[bgKey];
  if (img?.naturalWidth) g.drawImage(img, 0, 0, c.width, c.height);
  if (take !== "now") { g.save(); g.scale(scale, scale); DRAW[take](g, layout(w, h, s.mode), s); g.restore(); }
  return c;
}
/** A zoomed crop (CSS-px rect of a 2× frame) shown at `zoom`. */
export function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, zoom: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w * zoom * 2; c.height = h * zoom * 2;
  const g = c.getContext("2d") as G; g.imageSmoothingQuality = "high";
  g.drawImage(src, x * 4, y * 4, w * 4, h * 4, 0, 0, c.width, c.height);
  c.style.width = `${w * zoom}px`;
  return c;
}

// ---------------------------------------------------------------------------------------------- page
export const TAKES: Take[] = ["now", "H1", "H2", "H3"];
export const NAMES: Record<Take, string> = { now: "Now (the game today)", H1: "H1 · Lumen field plates", H2: "H2 · Survivor's kit", H3: "H3 · Night glass" };
export function el(tag: string, cls?: string, html?: string): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
export function figure(c: HTMLCanvasElement, cap: string, cssW: number): HTMLElement {
  const f = el("figure"); c.style.width = `${cssW}px`; c.style.maxWidth = "100%"; f.append(c, el("figcaption", "", cap)); return f;
}
export function section(id: string, title: string, intro: string): HTMLElement {
  const s = el("section"); s.id = id; s.append(el("h2", "", title), el("p", "intro", intro)); document.getElementById("main")!.append(s); return s;
}
async function main(): Promise<void> {
  const fonts = [new FontFace("Oswald", `url(${oswald400})`, { weight: "400" }), new FontFace("Oswald", `url(${oswald500})`, { weight: "500" }), new FontFace("Oswald", `url(${oswald600})`, { weight: "600" })];
  for (const f of fonts) { await f.load(); document.fonts.add(f); }
  await Promise.all([
    loadImg("wave-800", wave800), loadImg("wave-568", wave568), loadImg("build-800", build800), loadImg("build-568", build568),
    loadImg("now-wave-800", nowWave800), loadImg("now-wave-568", nowWave568), loadImg("now-build-800", nowBuild800), loadImg("now-build-568", nowBuild568),
  ]);
  makeTextures();
  // warm the game's icon painters, then wait for the data-URL images to decode
  for (const st of Object.values(STATES)) { for (const wp of st.weapons) iconImg(weaponIconUrl(wp.id, wp.lvl)); for (const gi of st.gear) iconImg(gearIconUrl(gi)); if (st.consumable) iconImg(consumableIconUrl(st.consumable.id)); }
  await Promise.all([...icons.values()].map((i) => i.decode().catch(() => undefined)));

  const rows: [string, string, string][] = [
    ["wave", "In a wave", "Wave 1, SMG II in hand, Shotgun on the back, 60 / 100 HP. The Now frame is the game's own screenshot; every take is the same frame with only the HUD redrawn."],
    ["build", "Build phase", "The 30 s build phase: Ready, the two build tiles, the shop and the 0/6 count."],
    ["hard", "A hard moment (wave 7, online)", "What the two screenshots don't show: low HP while Burning, two gear items, a medkit (consumable button), reloading, the ping button (online). No Now frame: today's game draws these as plain text."],
  ];
  for (const [state, title, intro] of rows) {
    const sec = section(state, title, intro);
    for (const [w, h] of [[800, 360], [568, 320]] as const) {
      sec.append(el("h3", "", `${w} × ${h}`));
      const grid = el("div", "grid");
      for (const t of TAKES) { if (t === "now" && state === "hard") continue; grid.append(figure(frame(t, state, w, h), NAMES[t], w)); }
      sec.append(grid);
    }
  }
  // zoomed crops of the SAME frame (designer 2026-11-28: side by side, zoomed, same frame)
  const zs = section("zoom", "Zoomed: the same frame side by side (3×)", "The top-left HP block, the wave line and the weapon block of the 568 × 320 wave frame, and the build tiles of the build frame, each at 3×.");
  const crops: [string, string, number, number, number, number][] = [
    ["HP and money", "wave", 0, 0, 240, 92], ["Wave line", "wave", 190, 0, 220, 48], ["Weapons", "wave", 330, 206, 238, 114], ["Ready and build tiles", "build", 150, 180, 418, 140], ["Hard moment: HP + weapons", "hard", 0, 0, 240, 92], ["Hard moment: weapons, medkit", "hard", 330, 60, 238, 260],
  ];
  for (const [name, state, x, y, w, h] of crops) {
    zs.append(el("h3", "", name));
    const grid = el("div", "grid zoom");
    for (const t of TAKES) { if (t === "now" && state === "hard") continue; const f = frame(t, state, 568, 320, 4); const c = crop(f, x, y, w, h, name.startsWith("Ready") || name.includes("medkit") ? 2 : 3); grid.append(figure(c, NAMES[t], parseFloat(c.style.width))); }
    zs.append(grid);
  }
  document.getElementById("loading")?.remove();
}
if (document.querySelector('[data-page="hud"]')) void main();
