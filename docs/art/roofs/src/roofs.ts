/**
 * Living rooftops (designer 2026-12-24, "R3": animate the fans and vents AND add chimneys). Proposal art.
 *
 * DESIGN BRIEF: one driving idea
 *   "The roofs tell you who still has power, and who is still alive."
 *
 * Every element follows from it:
 * - FANS and STEAM run on the building's electricity and heating. They fail stage by stage as the city does, and all
 *   stop in the stage-5 blackout (the game's `powerOutFromStage`). The blades turn in the painted fan wells, under the
 *   painted grille; the steam leaves the painted vent pipes.
 * - The CHIMNEYS burn wood, so they don't need the power: somebody is upstairs with a stove. Only two in Downtown: the
 *   old apartments (people live there) and the diner (a kitchen flue). The diner's smoke stops at Ruins, because that is
 *   when its roof caves in next to the flue; the apartments' smoke goes on to the end.
 * - SMOKE and STEAM share the street's one wind (`FX_WIND`), so they lean the same way. Rain knocks them down.
 * - Soot lies where the wind lays it: on the crown round the pot in use, and on the roof down-wind of it.
 * - One light from the upper left: lit upper-left edges, shadows down-right, brick and steel drawn before the night
 *   lightmap so they get the same night as the roof.
 * - Nothing glows and nothing is red or amber: the roofs are mood, never a signal.
 *
 * Everything is a function of time (no state, no Math.random), in metres.
 */
import { FX_WIND } from "../../../../apps/client/src/render/fx/fxKitCore";
import { LIGHT_DIR, nightAt, shadowLenPx } from "../../../../apps/client/src/render/city/palette";
import type { RoofPart } from "./city";

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export type Chimney = "A" | "B" | "C" | "M";
export type AB = "A" | "B";
export interface Picks {
  ch: Chimney;
  sm: AB;
  fn: AB;
  st: AB;
}
export const RECO: Picks = { ch: "M", sm: "A", fn: "A", st: "A" };

/** The two chimneys (metres, map space). `outAt`: the stage its fire goes out (6 = never). */
export const STACKS = [
  { name: "apartments", x: 12.15, y: 2.75, outAt: 6, mix: "A" as const },
  { name: "diner", x: 1.2, y: 24.1, outAt: 4, mix: "B" as const },
];
export const ROOFS_M: Record<string, readonly [number, number, number, number]> = {
  "corner shop": [0, 0, 8, 10],
  apartments: [11, 0, 18, 10],
  kiosk: [41, 0, 48, 6],
  diner: [0, 22, 7, 32],
  offices: [30, 22, 38, 32],
  warehouse: [41, 22, 48, 32],
};
const roofOf = (x: number, y: number): string => Object.keys(ROOFS_M).find((k) => x >= ROOFS_M[k]![0] && x <= ROOFS_M[k]![2] && y >= ROOFS_M[k]![1] && y <= ROOFS_M[k]![3]) ?? "";

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const windLen = Math.hypot(FX_WIND.x, FX_WIND.y);
export const WX = FX_WIND.x / windLen;
export const WY = FX_WIND.y / windLen;

/** The night on a roof at a stage, as a colour multiplied by `v` (0–255 grey). */
function lit(stage: number, r: number, gr: number, b: number): string {
  const l = nightAt(stage).roofLight.split(",").map(Number) as [number, number, number];
  return `${Math.round((r * l[0]) / 255)},${Math.round((gr * l[1]) / 255)},${Math.round((b * l[2]) / 255)}`;
}

/* ------------------------------------------------------------------------------------------------ fans */
export interface Fan {
  x: number;
  y: number;
  r: number;
  roof: string;
  /** 0–1: a fan with rank ≥ the stage's share has stopped. */
  rank: number;
  seed: number;
}
export const FAN_SHARE: Record<AB, readonly number[]> = { A: [1, 0.75, 0.5, 0.25, 0], B: [1, 1, 1, 1, 0] };
export const STEAM_SHARE = [1, 1, 0.6, 0.4, 0] as const;

export function fansOf(parts: readonly RoofPart[]): Fan[] {
  const fans = parts.filter((p) => p.fan).map((p, i) => ({ x: p.x + p.w * 0.62, y: p.y + p.h / 2, r: Math.min(p.w, p.h) * 0.32, roof: roofOf(p.x, p.y), rank: 0, seed: i + 1 }));
  // rank within each roof, so every roof loses its fans evenly
  for (const roof of Object.keys(ROOFS_M)) {
    const own = fans.filter((f) => f.roof === roof).sort((a, b) => hash(a.seed) - hash(b.seed));
    own.forEach((f, i) => (f.rank = i / own.length));
  }
  return fans;
}
/** Has the roof under this point caved in (the dressing's `ruinedRoofs`: diner at 4, apartments at 5)? */
const caved = (x: number, y: number, stage: number): boolean => (stage >= 4 && x > 3.5 && x < 7 && y > 22 && y < 27) || (stage >= 5 && x > 13.4 && x < 18 && y > 6.2 && y < 10);
export const fanTurns = (f: Fan, stage: number, fn: AB): boolean => f.rank < FAN_SHARE[fn][stage - 1]!;

export function fanAngle(f: Fan, stage: number, fn: AB, t: number): number {
  const rest = hash(f.seed * 3.3) * TAU;
  if (!fanTurns(f, stage, fn)) return rest;
  const w = (0.7 + 0.5 * hash(f.seed * 7.1)) * TAU; // 0.7–1.2 turns a second
  // from Breakdown on the last fans labour: the speed sags and catches (the power browns out)
  const sag = fn === "A" && stage >= 3 ? 0.55 * Math.sin(t * 1.7 + f.seed) + 0.25 * Math.sin(t * 4.3 + f.seed * 2) : 0;
  return rest + w * t * (stage >= 3 && fn === "A" ? 0.6 : 1) + sag;
}
/** One fan: well, blades, then the unit's grille and hub back over the blades. */
export function drawFan(g: G, f: Fan, ang: number, stage: number): void {
  if (caved(f.x, f.y, stage)) return;
  const { x, y, r } = f;
  g.fillStyle = `rgb(${lit(stage, 22, 23, 24)})`;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  // five swept blades; no baked highlight on them: a highlight that turned with the blade would break the one light
  g.fillStyle = `rgb(${lit(stage, 118, 124, 128)})`;
  for (let k = 0; k < 5; k++) {
    g.rotate(TAU / 5);
    g.beginPath();
    g.moveTo(r * 0.16, -r * 0.05);
    g.quadraticCurveTo(r * 0.55, -r * 0.34, r * 0.9, -r * 0.2);
    g.quadraticCurveTo(r * 0.94, r * 0.05, r * 0.82, r * 0.2);
    g.quadraticCurveTo(r * 0.5, r * 0.02, r * 0.16, r * 0.1);
    g.closePath();
    g.fill();
  }
  g.restore();
  // the well's upper-left wall shades the blades (light from the upper left)
  const sh = g.createLinearGradient(x - r, y - r, x + r * 0.5, y + r * 0.5);
  sh.addColorStop(0, "rgba(0,0,0,0.6)");
  sh.addColorStop(0.6, "rgba(0,0,0,0.05)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = sh;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  // grille (as painted: rings) and the motor hub, both above the blades and still
  g.strokeStyle = `rgba(${lit(stage, 150, 156, 160)},0.5)`;
  g.lineWidth = 0.014;
  for (const k of [0.52, 0.76, 0.98]) {
    g.beginPath();
    g.arc(x, y, r * k, 0, TAU);
    g.stroke();
  }
  g.fillStyle = `rgb(${lit(stage, 92, 97, 100)})`;
  g.beginPath();
  g.arc(x, y, r * 0.2, 0, TAU);
  g.fill();
}

/* ------------------------------------------------------------------------------------------------ puffs */
/** A soft, lumpy puff (alpha only shape, lit a little from the upper left), three variants, made once. */
const puffs: HTMLCanvasElement[] = [];
function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = x - xi;
  const v = y - yi;
  const f = (a: number): number => a * a * (3 - 2 * a);
  const h = (a: number, b: number): number => hash(a * 13.7 + b * 57.3 + s * 91.1);
  const top = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * f(u);
  const bot = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * f(u);
  return top + (bot - top) * f(v);
}
export function bakePuffs(): readonly HTMLCanvasElement[] {
  if (puffs.length) return puffs;
  const N = 96;
  for (let s = 0; s < 3; s++) {
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const g = c.getContext("2d")!;
    const im = g.createImageData(N, N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) / N - 0.5;
        const y = (j + 0.5) / N - 0.5;
        const n = 0.55 * vnoise(i / 17, j / 17, s) + 0.3 * vnoise(i / 8, j / 8, s + 5) + 0.15 * vnoise(i / 4, j / 4, s + 9);
        const d = Math.hypot(x, y) * 2;
        const e = Math.max(0, 1 - d / (0.62 + 0.42 * n));
        const a = e * e * (3 - 2 * e) * (0.55 + 0.75 * n);
        const shade = 0.86 - 0.32 * (x + y) + 0.24 * (n - 0.5);
        const o = (j * N + i) * 4;
        im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.max(0, Math.min(255, 255 * shade));
        im.data[o + 3] = Math.max(0, Math.min(255, 255 * a));
      }
    g.putImageData(im, 0, 0);
    puffs.push(c);
  }
  return puffs;
}
/** The puffs tinted to a colour (the game tints sprites; the page makes a tinted copy once). */
const tinted = new Map<string, HTMLCanvasElement[]>();
function puffIn(col: string): HTMLCanvasElement[] {
  let t = tinted.get(col);
  if (t) return t;
  t = bakePuffs().map((p) => {
    const c = document.createElement("canvas");
    c.width = c.height = p.width;
    const g = c.getContext("2d")!;
    g.drawImage(p, 0, 0);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = `rgb(${col})`;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(p, 0, 0);
    return c;
  });
  tinted.set(col, t);
  return t;
}
/** The gust every plume shares: a slow sideways sway, −1…1. */
const gust = (t: number): number => 0.6 * Math.sin(t * 0.55) + 0.4 * Math.sin(t * 1.27 + 1.9);

interface Plume {
  n: number;
  life: number;
  reach: number;
  size0: number;
  size1: number;
  alpha: number;
  col: string;
  shadow: boolean;
}
/** Sprites drawn since the last reset (the page's counter). */
export const count = { sprites: 0 };
/** A continuous plume as a pure function of time: puff k is born every life / n, drifts with the wind, grows, fades. */
function plume(g: G, ox: number, oy: number, t: number, seed: number, p: Plume): void {
  const gap = p.life / p.n;
  const newest = Math.floor(t / gap);
  for (const pass of p.shadow ? [0, 1] : [1]) {
    const pics = puffIn(pass ? p.col : "0,0,0");
    for (let i = p.n - 1; i >= 0; i--) {
      const k = newest - i;
      if (!pass && k % 2) continue; // half the puffs are enough for the soft shadow
      const age = t - k * gap;
      const u = age / p.life;
      if (u < 0 || u >= 1) continue;
      const h1 = hash(k * 1.7 + seed);
      const h2 = hash(k * 5.1 + seed * 3);
      const d = p.reach * (0.25 * u + 0.75 * u ** 1.35); // it climbs first, then the wind takes it
      const side = (gust(t - age * 0.5) * 0.16 + (h1 - 0.5) * 0.3) * d * 0.75;
      const s = p.size0 + (p.size1 - p.size0) * u ** 0.8 * (0.85 + 0.3 * h2);
      const a = p.alpha * Math.min(1, u * 9) * (1 - u) ** 0.85 * (0.75 + 0.25 * h1);
      const lift = pass ? 0 : 0.12 + 0.35 * u; // the shadow slides away as the smoke rises
      g.globalAlpha = pass ? a : a * 0.26;
      g.save();
      g.translate(ox + WX * d - WY * side + LIGHT_DIR.x * lift, oy + WY * d + WX * side + LIGHT_DIR.y * lift);
      g.rotate((h2 - 0.5) * 0.9 + (h1 - 0.5) * 0.5 * u);
      g.drawImage(pics[((k % 3) + 3) % 3]!, -s / 2, -s / 2, s, s);
      g.restore();
      count.sprites++;
    }
  }
  g.globalAlpha = 1;
}
/** How far (m) the smoke travels from the pot: rain knocks it down (`nightAt().rain`: 0.5, then 1 from stage 3). */
export const smokeReach = (sm: AB, stage: number): number => (sm === "A" ? 3 : 3.6) * (nightAt(stage).rain >= 1 ? 0.75 : 1);
export const smokeSize = (sm: AB): number => (sm === "A" ? 1.05 : 1.5);

export const stackLit = (i: number, stage: number): boolean => stage < STACKS[i]!.outAt;
export const styleOf = (i: number, ch: Chimney): "A" | "B" | "C" => (ch === "M" ? STACKS[i]!.mix : ch);
/** Where the smoke leaves each chimney style (offset from its centre, m). */
/** The long stack sits further in, so it clears the parapet. */
const C_SHIFT = 0.3;
const MOUTH = { A: [0.27, 0], B: [0, 0], C: [0.2, 0] } as const;

export function drawSmoke(g: G, i: number, t: number, stage: number, pk: Picks): void {
  if (!stackLit(i, stage)) return;
  const s = STACKS[i]!;
  const k = styleOf(i, pk.ch);
  const m = [MOUTH[k][0] + (k === "C" ? C_SHIFT : 0), 0] as const;
  const B = pk.sm === "B";
  plume(g, s.x + m[0], s.y + m[1], t + i * 7.3 + 40, 11 + i * 31, {
    n: B ? 16 : 11,
    life: B ? 4.6 : 4.4,
    reach: smokeReach(pk.sm, stage),
    size0: B ? 0.34 : 0.24,
    size1: smokeSize(pk.sm),
    alpha: B ? 0.8 : 0.62,
    col: B ? lit(stage, 74, 68, 63) : lit(stage, 226, 229, 234),
    shadow: true,
  });
}

/* ------------------------------------------------------------------------------------------------ steam */
export interface Vent {
  x: number;
  y: number;
  roof: string;
  first: boolean;
  rank: number;
  seed: number;
}
export function ventsOf(parts: readonly RoofPart[]): Vent[] {
  const seen = new Set<string>();
  return parts
    .filter((p) => p.k === "vent")
    .map((p, i) => {
      const roof = roofOf(p.x, p.y);
      const first = !seen.has(roof);
      seen.add(roof);
      return { x: p.x, y: p.y, roof, first, rank: hash(i * 2.3 + 4), seed: i + 1 };
    });
}
export const ventSteams = (v: Vent, stage: number, st: AB): boolean => stage < 5 && (st === "B" || v.first) && v.rank < STEAM_SHARE[stage - 1]! && !caved(v.x, v.y, stage);
export function drawSteam(g: G, v: Vent, t: number, stage: number, st: AB): void {
  if (!ventSteams(v, stage, st)) return;
  // a boiler breathes: it puffs for about 3 s, then rests
  const puff = 0.5 + 0.5 * Math.sin(t * 0.9 + v.seed * 2.1);
  plume(g, v.x, v.y, t + v.seed * 3.7 + 20, v.seed * 17, { n: 7, life: 2, reach: 0.9, size0: 0.14, size1: 0.62, alpha: 0.2 + 0.5 * puff, col: lit(stage, 244, 247, 250), shadow: false });
}

/* ------------------------------------------------------------------------------------------------ chimneys */
function boxShadow(g: G, x: number, y: number, w: number, h: number, hM: number): void {
  const len = shadowLenPx(hM) / 32;
  const n = 10;
  for (let q = n; q >= 1; q--) {
    const k = (len * q) / n;
    g.fillStyle = "rgba(0,0,0,0.075)";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w + LIGHT_DIR.x * k, y + LIGHT_DIR.y * k);
    g.lineTo(x + w + LIGHT_DIR.x * k, y + h + LIGHT_DIR.y * k);
    g.lineTo(x + LIGHT_DIR.x * k, y + h + LIGHT_DIR.y * k);
    g.lineTo(x, y + h);
    g.closePath();
    g.fill();
  }
}
function blob(g: G, x: number, y: number, rx: number, ry: number, col: string, a: number, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(0.5, `rgba(${col},${a * 0.55})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
/** A brick stack seen from straight above: the brick rim, the sloped mortar crown inside it, the pots on the crown. */
function brickStack(g: G, cx: number, cy: number, w: number, h: number, pots: readonly { x: number; y: number; r: number; use: boolean; broken?: boolean }[], seed: number): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  // lead flashing where the stack goes through the deck
  g.fillStyle = "#4d5054";
  g.fillRect(x - 0.07, y - 0.07, w + 0.14, h + 0.14);
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(x - 0.07, y - 0.07, w + 0.14, 0.02);
  g.fillRect(x - 0.07, y - 0.07, 0.02, h + 0.14);
  boxShadow(g, x, y, w, h, 1.6);
  // mortar bed, then the top course: headers laid round the rim
  g.fillStyle = "#544a42";
  g.fillRect(x, y, w, h);
  const cols = ["#66493d", "#5b4138", "#6e5345", "#4f3a33", "#614a40"];
  const d = 0.15;
  const brick = (bx: number, by: number, bw: number, bh: number, k: number): void => {
    g.fillStyle = cols[Math.floor(hash(k + seed) * cols.length)]!;
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = "rgba(255,235,215,0.2)";
    g.fillRect(bx, by, bw, 0.018);
    g.fillRect(bx, by, 0.018, bh);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(bx, by + bh - 0.018, bw, 0.018);
  };
  const nx = Math.round(w / 0.115);
  const ny = Math.round((h - 2 * d) / 0.115);
  const m = 0.014;
  for (let i = 0; i < nx; i++) {
    brick(x + (i * w) / nx + m / 2, y + m / 2, w / nx - m, d - m, i);
    brick(x + (i * w) / nx + m / 2, y + h - d + m / 2, w / nx - m, d - m, i + 40);
  }
  for (let i = 0; i < ny; i++) {
    brick(x + m / 2, y + d + (i * (h - 2 * d)) / ny + m / 2, d - m, (h - 2 * d) / ny - m, i + 80);
    brick(x + w - d + m / 2, y + d + (i * (h - 2 * d)) / ny + m / 2, d - m, (h - 2 * d) / ny - m, i + 120);
  }
  // the crown: weathered mortar sloping up to the pots (lit upper-left, dark lower-right)
  const gr = g.createLinearGradient(x + d, y + d, x + w - d, y + h - d);
  gr.addColorStop(0, "#96918a");
  gr.addColorStop(0.55, "#79746d");
  gr.addColorStop(1, "#57534e");
  g.fillStyle = gr;
  g.fillRect(x + d, y + d, w - 2 * d, h - 2 * d);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (let i = 0; i < 9; i++) blob(g, x + d + hash(i + seed * 2) * (w - 2 * d), y + d + hash(i * 3 + seed) * (h - 2 * d), 0.12, 0.09, i % 2 ? "40,36,32" : "190,185,175", 0.16);
  for (const p of pots) if (p.use) blob(g, p.x + WX * 0.12, p.y + WY * 0.12, 0.42, 0.3, "12,11,10", 0.6, Math.atan2(WY, WX));
  g.restore();
  for (const p of pots) pot(g, p.x, p.y, p.r, p.use, !!p.broken);
}
/** A clay chimney pot from above: its shadow, the rounded rim, the black flue. */
function pot(g: G, x: number, y: number, r: number, use: boolean, broken: boolean): void {
  for (let q = 6; q >= 1; q--) {
    g.fillStyle = "rgba(0,0,0,0.1)";
    g.beginPath();
    g.arc(x + LIGHT_DIR.x * 0.018 * q, y + LIGHT_DIR.y * 0.018 * q, r, 0, TAU);
    g.fill();
  }
  const gr = g.createRadialGradient(x - r * 0.45, y - r * 0.55, r * 0.1, x, y, r);
  gr.addColorStop(0, use ? "#8d7060" : "#a08470");
  gr.addColorStop(0.75, use ? "#675044" : "#7a6051");
  gr.addColorStop(1, "#4c3027");
  g.fillStyle = gr;
  g.beginPath();
  if (broken) {
    g.arc(x, y, r, 0.9, TAU - 0.1);
    g.lineTo(x + r * 0.55, y + r * 0.12);
    g.lineTo(x + r * 0.72, y + r * 0.42);
  } else g.arc(x, y, r, 0, TAU);
  g.closePath();
  g.fill();
  const fl = g.createRadialGradient(x + r * 0.2, y + r * 0.25, 0, x, y, r * 0.66);
  fl.addColorStop(0, "#2a2320");
  fl.addColorStop(1, "#181413");
  g.fillStyle = fl;
  g.beginPath();
  g.arc(x, y, r * 0.64, 0, TAU);
  g.fill();
}
/** A steel stove flue: tar patch, collar, pipe, a cone rain cap on three legs, three guy wires. */
function steelFlue(g: G, cx: number, cy: number): void {
  // a tarred patch: the hole was cut later
  g.fillStyle = "#2b2b2c";
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const r = 0.5 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7);
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9);
  }
  g.fill();
  blob(g, cx - 0.2, cy - 0.22, 0.25, 0.14, "150,155,165", 0.22, -0.6);
  for (const a of [0.4, 2.5, 4.6]) {
    const ex = cx + Math.cos(a) * 0.82;
    const ey = cy + Math.sin(a) * 0.82;
    g.strokeStyle = "rgba(0,0,0,0.4)";
    g.lineWidth = 0.025;
    g.beginPath();
    g.moveTo(cx + 0.05, cy + 0.08);
    g.lineTo(ex + 0.01, ey + 0.015);
    g.stroke();
    g.strokeStyle = "#8d9296";
    g.lineWidth = 0.018;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(ex, ey);
    g.stroke();
    g.fillStyle = "#6a6e71";
    g.fillRect(ex - 0.035, ey - 0.035, 0.07, 0.07);
  }
  const R = 0.29;
  for (let q = 10; q >= 1; q--) {
    g.fillStyle = "rgba(0,0,0,0.085)";
    g.beginPath();
    g.arc(cx + LIGHT_DIR.x * 0.028 * q, cy + LIGHT_DIR.y * 0.028 * q, R * 0.92, 0, TAU);
    g.fill();
  }
  // under the cap: the sooty mouth shows as a dark ring
  g.fillStyle = "#1c1b1a";
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.fill();
  // the cone cap: a conic sheen, brightest toward the light, sooted down-wind
  const n = 28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = Math.cos(a - Math.atan2(-LIGHT_DIR.y, -LIGHT_DIR.x));
    const v = Math.round(112 + 62 * k + 8 * hash(i));
    g.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, R * 0.88, a - 0.01, a + TAU / n + 0.01);
    g.closePath();
    g.fill();
  }
  g.save();
  g.beginPath();
  g.arc(cx, cy, R * 0.88, 0, TAU);
  g.clip();
  blob(g, cx + WX * 0.2, cy + WY * 0.2, 0.24, 0.2, "20,17,15", 0.65);
  g.restore();
  g.fillStyle = "#c3c8cc";
  g.beginPath();
  g.arc(cx - 0.012, cy - 0.016, 0.03, 0, TAU);
  g.fill();
}
/** The still part of chimney `i` (drawn on the roof before the night's light, like every other roof unit). */
export function drawStack(g: G, i: number, ch: Chimney): void {
  const k = styleOf(i, ch);
  const y = STACKS[i]!.y;
  const x = STACKS[i]!.x + (k === "C" ? C_SHIFT : 0);
  const m = MOUTH[k];
  // soot the wind has laid on the roof
  blob(g, x + m[0] + WX * 1.05, y + m[1] + WY * 1.05, 1.15, 0.42, "14,13,12", 0.24, Math.atan2(WY, WX));
  if (k === "B") return steelFlue(g, x, y);
  if (k === "A") {
    brickStack(g, x, y, 1.18, 0.78, [
      { x: x - 0.25, y, r: 0.17, use: false },
      { x: x + 0.27, y, r: 0.17, use: true },
    ], 3 + i * 9);
    return;
  }
  brickStack(g, x, y, 1.9, 0.78, [
    { x: x - 0.6, y, r: 0.16, use: false },
    { x: x - 0.2, y, r: 0.16, use: false, broken: true },
    { x: x + 0.2, y, r: 0.16, use: true },
    { x: x + 0.6, y, r: 0.16, use: false },
  ], 5 + i * 9);
}
