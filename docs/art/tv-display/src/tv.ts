/**
 * Story 16.6 (look only): the TV's display, on the game's real street, drawn live.
 *
 * Design brief (dead-city-model §1). One idea: "the phone's field plates, read from the sofa". Every block is the picked H1
 * plate (Story 9.7a) at twice the size; the boss keeps its red warning display (P1). What stays on the screen lives in a
 * band of 107 px along the edges: the split keeps survivors 2 m (107 px at the 36 m scale) inside their view, so nothing
 * permanent covers one. Nothing is cut by a dividing line: a plate lies over it whole, or stays inside one view.
 *
 * Real: the map (capture.ts), survivors, zombies, boss, boss signs, `ScreenLayout` / `SplitMap` (Story 16.4).
 */
import { ScreenLayout, type LayoutView } from "../../../../apps/client/src/render/split/screenLayout";
import { SplitMap } from "../../../../apps/client/src/render/split/splitMap";
import { SLOT_COLOR_CSS as C } from "../../../../apps/client/src/render/playerColors";
import controls from "../../../../packages/shared/src/config/balance/controls.json";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import map2 from "./img/map-2.webp";
import map5 from "./img/map-5.webp";
import peopleUrl from "./img/people.webp";
import zombiesUrl from "./img/zombies.webp";
import bossUrl from "./img/boss.webp";
import bannerUrl from "./img/plate-banner.webp";
import slamUrl from "./img/plate-slam.webp";
import ringUrl from "./img/ring.webp";

type G = CanvasRenderingContext2D;
type State = "wave" | "event" | "boss" | "vote" | "down" | "lost" | "build" | "pause";
interface Rect { x: number; y: number; w: number; h: number }
const W = 1920, H = 1080, MW = 48, MH = 32, TAU = Math.PI * 2;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector(s) as T;
const NAMES = ["Ana", "Maximilian", "Cy", "Di"];

// ------------------------------------------------------------------------------------------------ the choices
interface Opt { id: string; name: string; text: string; why?: string }
const Q: { id: string; name: string; opts: Opt[] }[] = [
  { id: "PL", name: "Player plates", opts: [
    { id: "A", name: "Along the bottom", text: "Two on the left, two on the right. Each player always has the same place.", why: "You learn your place once, and someone who is out or lost still has a plate." },
    { id: "B", name: "In each player's own view", text: "The plate sits at the edge of the part of the screen that shows you. It moves when the lines turn." },
    { id: "C", name: "Under the survivor", text: "Name and health follow your survivor. Nothing at the edges, but zombies crowd around it." }] },
  { id: "TP", name: "Wave and news", opts: [
    { id: "A", name: "Top middle", text: "The wave in the middle, news left and right of it. An event opens a big sign below.", why: "It is where the game shows it today, and it leaves the corners free." },
    { id: "B", name: "Top left", text: "A short list in the corner. The middle stays free, the corner is covered more." },
    { id: "C", name: "Strip across the top", text: "One dark strip from side to side. The dividing lines stop at it. It covers the most street." }] },
  { id: "BO", name: "Boss health", opts: [
    { id: "A", name: "At the top", text: "A long bar next to the wave. Its attack sign lights up at the end of the bar.", why: "The bar is longest here, and everything about the fight is in one place." },
    { id: "B", name: "At the bottom", text: "The bar at the bottom middle, the attack sign on top of it. The bar is shorter with plates along the bottom." }] },
  { id: "LN", name: "Dividing lines", opts: [
    { id: "A", name: "Thin and dark", text: "As it is now: black with a thin grey core." },
    { id: "B", name: "Player colours", text: "Each side of the line glows in the colour of the players in that view.", why: "You find your part of the screen at a glance, also in the dark." },
    { id: "C", name: "Wide and black", text: "A thick black gap, like between comic pictures." }] },
];
const reco = (q: string): string => (Q.find((x) => x.id === q) as (typeof Q)[0]).opts.find((o) => o.why)?.id ?? "A";
/** What the TV shows (starts on the recommended ones); `picked`: what the reader really tapped. */
const show: Record<string, string> = Object.fromEntries(Q.map((q) => [q.id, reco(q.id)]));
const picked: Record<string, string> = {};
let views = 3, dark = false, state: State = "wave", sofa = false;

// ------------------------------------------------------------------------------------------------ the world
const tv = controls.tv as ConstructorParameters<typeof ScreenLayout>[0];
let layout = new ScreenLayout(tv);
let map = new SplitMap(layout);
interface Surv { x: number; y: number; a: number; hp: number; cd: number; home: [number, number] }
const P: Surv[] = NAMES.map((_, i) => ({ x: 24, y: 15, a: 0, hp: [0.82, 0.55, 1, 0.38][i] as number, cd: i * 0.1, home: [24, 15] }));
const SPOTS: Record<number, [number, number][]> = {
  1: [[22.6, 13.4], [25.4, 14.2], [22.8, 17.2], [25.6, 17.8]],
  2: [[9.4, 15], [12.6, 17.4], [45.2, 11.6], [42.2, 14]],
  3: [[9.5, 4.6], [9.5, 7.4], [43.6, 13.2], [22.6, 28.6]],
  4: [[9.2, 3.9], [46.4, 8.4], [8.7, 26], [39.6, 26]],
};
const SPOTS_DARK4: [number, number][] = [[9.5, 3.9], [44.6, 7.8], [8.7, 24], [28.6, 27]];
const WALLS: Rect[] = [{ x: 0, y: 0, w: 8, h: 10 }, { x: 11, y: 0, w: 7, h: 10 }, { x: 41, y: 0, w: 7, h: 6 }, { x: 0, y: 22, w: 7, h: 10 }, { x: 30, y: 22, w: 8, h: 10 }, { x: 41, y: 22, w: 7, h: 10 }, { x: 30, y: 14.5, w: 10, h: 2.6 }];
const free = (x: number, y: number, r: number): boolean => x > r && y > r && x < MW - r && y < MH - r && !WALLS.some((b) => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r);
interface Zed { x: number; y: number; a: number; hp: number; kind: number; ph: number; of: number; v: number }
const Z: Zed[] = Array.from({ length: 44 }, (_, i) => ({ x: -9, y: -9, a: 0, hp: 0, kind: i % 4, ph: Math.random() * 10, of: i % 4, v: 0.8 + Math.random() * 0.6 }));
const shots: { x0: number; y0: number; x1: number; y1: number; t: number }[] = [];
const hasBody = (i: number): boolean => !(state === "lost" && i > 1);
const isDown = (i: number): boolean => state === "down" && i === 1;
const fights = (): boolean => state !== "vote" && state !== "build" && state !== "pause";
const zeds = (): number => (state === "vote" || state === "build" ? 0 : state === "boss" ? 26 : Z.length);
const spawn = (z: Zed): void => {
  let p = P[z.of] as Surv;
  if (!hasBody(z.of)) p = P[z.of % 2] as Surv;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * TAU, d = 5 + Math.random() * 6;
    z.x = p.x + Math.cos(a) * d; z.y = p.y + Math.sin(a) * d; z.hp = 3;
    if (free(z.x, z.y, 0.5)) return;
  }
};
const boss = { x: 27, y: 15, a: Math.PI, hp: 0.72 };
let T = 0, stateT = 0;
const cyc = (len: number): number => stateT % len;
/** The boss's 9 s: walks, warns 1.2 s (game: `boss.slam.telegraphS`), hits. */
const slamP = (): number => { const t = cyc(9) - 5; return t >= 0 && t < 1.2 ? t / 1.2 : -1; };

function place(jump: boolean): void {
  const s = (views === 4 && dark ? SPOTS_DARK4 : SPOTS[views]) as [number, number][];
  P.forEach((p, i) => {
    p.home = s[i] as [number, number];
    if (jump) [p.x, p.y] = p.home;
  });
  const h = (P[0] as Surv).home;
  if (views === 1) Object.assign(boss, { x: 29.7, y: 12.6 });
  else if (views === 2) Object.assign(boss, { x: 17.2, y: 14.4 });
  else Object.assign(boss, { x: h[0] + 0.1, y: 15 });
}
function reset(): void {
  stateT = 0;
  boss.hp = 0.72;
  shots.length = 0;
  Z.forEach(spawn);
}

function sim(dt: number): void {
  T += dt; stateT += dt;
  const still = state === "pause";
  P.forEach((p, i) => {
    const sway = views === 1 ? 0.5 : 0.9;
    const tx = p.home[0] + (isDown(i) ? 0 : Math.sin(T * 0.5 + i * 1.7) * (views >= 3 && i !== 2 ? 0.35 : sway)), ty = p.home[1] + (isDown(i) ? 0 : Math.cos(T * 0.42 + i) * (views === 2 ? 0.5 : sway));
    const d = Math.hypot(tx - p.x, ty - p.y);
    if (!still && d > 0.01) { const s = Math.min(d, (d > 3 ? 22 : 3) * dt); p.x += ((tx - p.x) / d) * s; p.y += ((ty - p.y) / d) * s; }
  });
  if (still) return;
  const n = zeds();
  P.forEach((p, i) => {
    p.cd -= dt;
    if (!hasBody(i) || isDown(i)) return;
    let best: Zed | null = null, bd = 7;
    for (let k = 0; k < n; k++) { const z = Z[k] as Zed, d = Math.hypot(z.x - p.x, z.y - p.y); if (d < bd) { bd = d; best = z; } }
    if (best && fights()) {
      const want = Math.atan2(best.y - p.y, best.x - p.x), da = Math.atan2(Math.sin(want - p.a), Math.cos(want - p.a));
      p.a += da * Math.min(1, dt * 12);
      if (p.cd <= 0 && Math.abs(da) < 0.2) {
        p.cd = 0.22;
        shots.push({ x0: p.x + Math.cos(p.a) * 0.75, y0: p.y + Math.sin(p.a) * 0.75, x1: best.x, y1: best.y, t: 0.07 });
        if (--best.hp <= 0) spawn(best);
      }
    }
  });
  for (let k = 0; k < n; k++) {
    const z = Z[k] as Zed;
    let t = P[z.of] as Surv;
    if (!hasBody(z.of)) t = P[z.of % 2] as Surv;
    const d = Math.hypot(t.x - z.x, t.y - z.y);
    if (d > 14) spawn(z);
    z.a = Math.atan2(t.y - z.y, t.x - z.x); z.ph += dt * z.v * 9;
    if (d > 1.3) { const nx = z.x + Math.cos(z.a) * z.v * dt, ny = z.y + Math.sin(z.a) * z.v * dt; if (free(nx, z.y, 0.35)) z.x = nx; if (free(z.x, ny, 0.35)) z.y = ny; }
    for (let j = k + 1; j < n; j++) { const o = Z[j] as Zed, ex = z.x - o.x, ey = z.y - o.y, e = Math.hypot(ex, ey); if (e < 0.75 && e > 0.01) { z.x += (ex / e) * 0.03; z.y += (ey / e) * 0.03; } }
  }
  for (let i = shots.length - 1; i >= 0; i--) if (((shots[i] as (typeof shots)[0]).t -= dt) <= 0) shots.splice(i, 1);
  if (state === "boss") { const t = P[0] as Surv; boss.a = Math.atan2(t.y - boss.y, t.x - boss.x); boss.hp = 0.72 - 0.3 * ((stateT % 36) / 36); }
}

function lay(dt: number): void {
  P.forEach((p, i) => { map.x[i] = p.x; map.y[i] = p.y; map.here[i] = hasBody(i) ? 1 : 0; });
  map.downed = isDown(1) ? 2 : 0;
  layout.update(dt, map.x, map.y, map.here, W / H, MW, MH, "diagonal");
  map.ppm = W / layout.widthM; map.screenW = W; map.screenH = H; map.on = layout.count > 1;
}

// ------------------------------------------------------------------------------------------------ pictures
const img = (src: string): HTMLImageElement => Object.assign(new Image(), { src });
const I = { map2: img(map2), map5: img(map5), people: img(peopleUrl), zombies: img(zombiesUrl), boss: img(bossUrl), banner: img(bannerUrl), slam: img(slamUrl), ring: img(ringUrl) };
/** A zombie frame's width in metres (a Walker's shoulders are about 0.8 m). */
const Z_M = 1.32;
const BOSS_M = 7;
const canvas = $<HTMLCanvasElement>("#tv");
const g = canvas.getContext("2d") as G;
const shade = Object.assign(document.createElement("canvas"), { width: W / 4, height: H / 4 });
const sg = shade.getContext("2d") as G;

const polyPath = (c: G, v: LayoutView, k = 1, inset = 0): void => {
  c.beginPath();
  for (let i = 0; i < v.poly.n; i++) {
    let x = W / 2 + (v.poly.x[i] as number) * map.ppm, y = H / 2 + (v.poly.y[i] as number) * map.ppm;
    if (inset) { const cx = W / 2 + v.poly.cx * map.ppm, cy = H / 2 + v.poly.cy * map.ppm, d = Math.hypot(cx - x, cy - y); x += ((cx - x) / d) * inset; y += ((cy - y) / d) * inset; }
    if (i) c.lineTo(x * k, y * k); else c.moveTo(x * k, y * k);
  }
  c.closePath();
};
const sprite = (im: HTMLImageElement, sx: number, sy: number, s: number, x: number, y: number, a: number, m: number): void => {
  g.save(); g.translate(x, y); g.rotate(a); g.drawImage(im, sx, sy, s, s, -m / 2, -m / 2, m, m); g.restore();
};

function world(v: LayoutView): void {
  g.save(); polyPath(g, v); g.clip();
  g.translate(W / 2, H / 2); g.scale(map.ppm, map.ppm); g.translate(-v.x, -v.y);
  g.drawImage(dark ? I.map5 : I.map2, 0, 0, MW, MH);
  P.forEach((p, i) => {
    if (!isDown(i)) return;
    g.fillStyle = "rgba(100,255,218,.07)"; g.strokeStyle = "rgba(100,255,218,.55)"; g.lineWidth = 0.05;
    g.beginPath(); g.arc(p.x, p.y, 2, 0, TAU); g.fill(); g.stroke();
  });
  for (let k = 0; k < zeds(); k++) { const z = Z[k] as Zed; sprite(I.zombies, (Math.floor(z.ph) % 10) * 106, z.kind * 106, 106, z.x, z.y, z.a, Z_M); }
  if (state === "boss") {
    const s = slamP(), t = cyc(9), f = s >= 0 ? (s < 0.35 ? 0 : s < 0.75 ? 1 : 2) : t >= 6.2 && t < 7 ? 3 : 4 + (Math.floor(stateT * 2) % 2);
    sprite(I.boss, ([0, 2, 4, 6, 8, 10][f] as number) * 252, 0, 252, boss.x, boss.y, boss.a, BOSS_M);
  }
  if (!dark) { g.globalCompositeOperation = "lighter"; P.forEach((p, i) => { if (hasBody(i) && !isDown(i)) cone(g, p, "rgba(200,215,255,.10)", "rgba(200,215,255,0)"); }); g.globalCompositeOperation = "source-over"; }
  g.restore();
  if (dark) { // the blackout: black over everything, light where the flashlights point
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.globalCompositeOperation = "source-over"; sg.clearRect(0, 0, shade.width, shade.height);
    sg.fillStyle = "rgba(0,0,0,.86)"; sg.fillRect(0, 0, shade.width, shade.height);
    sg.globalCompositeOperation = "destination-out";
    sg.setTransform(map.ppm / 4, 0, 0, map.ppm / 4, W / 8 - (v.x * map.ppm) / 4, H / 8 - (v.y * map.ppm) / 4);
    P.forEach((p, i) => { if (!hasBody(i)) return; if (!isDown(i)) cone(sg, p, "rgba(0,0,0,1)", "rgba(0,0,0,0)"); glow(sg, p.x, p.y, 1.8, "rgba(0,0,0,.9)"); });
    for (const s of shots) glow(sg, s.x0, s.y0, 3, "rgba(0,0,0,.45)");
    glow(sg, 12.6, 28.4, 4.4, "rgba(0,0,0,.95)"); glow(sg, 15.6, 28.4, 4.4, "rgba(0,0,0,.95)"); // the two burning cars
    if (state === "boss") glow(sg, boss.x, boss.y, 3.4, "rgba(0,0,0,.55)");
    g.save(); polyPath(g, v); g.clip(); g.drawImage(shade, 0, 0, W, H);
    g.globalCompositeOperation = "lighter"; g.translate(W / 2, H / 2); g.scale(map.ppm, map.ppm); g.translate(-v.x, -v.y);
    P.forEach((p, i) => { if (hasBody(i) && !isDown(i)) cone(g, p, "rgba(215,220,235,.17)", "rgba(215,220,235,0)"); }); g.restore();
  }
  // above the dark: shots, the slam ring, rings and survivors
  g.save(); polyPath(g, v); g.clip(); g.translate(W / 2, H / 2); g.scale(map.ppm, map.ppm); g.translate(-v.x, -v.y);
  const sp = slamP();
  if (state === "boss" && sp >= 0) { g.globalAlpha = 0.55 + 0.45 * sp; g.drawImage(I.ring, boss.x - 4.5, boss.y - 4.5, 9, 9); g.globalAlpha = 1; }
  g.strokeStyle = "#ffe2a0"; g.lineWidth = 0.05; g.beginPath(); for (const s of shots) { g.moveTo(s.x0, s.y0); g.lineTo(s.x1, s.y1); } g.stroke();
  g.globalCompositeOperation = "lighter"; for (const s of shots) glow(g, s.x0, s.y0, 0.6, "rgba(255,200,110,.9)"); g.globalCompositeOperation = "source-over";
  P.forEach((p, i) => {
    if (!hasBody(i)) return;
    g.strokeStyle = C[i] as string; g.lineWidth = 0.09; g.beginPath(); g.arc(p.x, p.y, 0.55, 0, TAU); g.stroke();
    sprite(I.people, isDown(i) ? 250 : 0, 0, 250, p.x, p.y, isDown(i) ? 0.6 : p.a, 2.5);
  });
  g.restore();
}
function cone(c: G, p: Surv, a: string, b: string): void {
  const l = c.createRadialGradient(p.x, p.y, 0.3, p.x, p.y, 8);
  l.addColorStop(0, a); l.addColorStop(0.55, a); l.addColorStop(1, b);
  c.fillStyle = l; c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, 8, p.a - 0.52, p.a + 0.52); c.fill();
}
function glow(c: G, x: number, y: number, r: number, a: string): void {
  const l = c.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, a); l.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = l; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

// ------------------------------------------------------------------------------------------------ the kit (H1 plate, Story 9.7a, ×2)
const INK = "#f2f4f6", DIM = "#b4bcc4", AMBER = "#f0a640", RED = "#ff3b30", DOWN = "#ff6b6b", GREEN = "#4caf50";
/** Everything drawn this frame: for the see-through rule and the page's own check. */
const boxes: (Rect & { name: string; may: string })[] = [];
const minPx = { v: 99 };
const font = (px: number): void => { g.font = `600 ${px}px Oswald, "Arial Narrow", sans-serif`; minPx.v = Math.min(minPx.v, px); };
const wide = (s: string, px: number): number => { font(px); return g.measureText(s).width; };
const text = (s: string, x: number, y: number, px: number, c = INK, align: CanvasTextAlign = "left", outline = false): void => {
  font(px); g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = c;
  if (outline) { g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = 7; g.lineJoin = "round"; g.strokeText(s, x, y + px * 0.04); }
  g.fillText(s, x, y + px * 0.04);
};
const rr = (x: number, y: number, w: number, h: number, r: number): void => { g.beginPath(); g.roundRect(x, y, w, h, r); };
/** A survivor stands under this rect: the block turns see-through. */
const under = (r: Rect): boolean => P.some((p, i) => {
  if (!hasBody(i)) return false;
  const at = { x: 0, y: 0 };
  if (!map.project(p.x, p.y, at, i)) return false;
  const m = 0.6 * map.ppm;
  return at.x > r.x - m && at.x < r.x + r.w + m && at.y > r.y - m && at.y < r.y + r.h + m;
});
function block(name: string, r: Rect, draw: () => void, may = ""): void {
  boxes.push({ ...r, name, may });
  g.save(); g.globalAlpha *= under(r) ? 0.35 : 1; draw(); g.restore();
}
function plate(r: Rect, foot = ""): void {
  const { x, y, w, h } = r;
  g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 12; g.shadowOffsetX = 3; g.shadowOffsetY = 4;
  rr(x, y, w, h, 6); g.fillStyle = "rgba(17,19,22,.86)"; g.fill(); g.restore();
  const b = g.createLinearGradient(x, y, x + w * 0.4, y + h); b.addColorStop(0, "#6b727b"); b.addColorStop(1, "#262a2f");
  rr(x + 1, y + 1, w - 2, h - 2, 5); g.strokeStyle = b; g.lineWidth = 2.6; g.stroke();
  if (foot) { g.fillStyle = foot; g.fillRect(x + 5, y + h - 8, w - 10, 5); }
  g.strokeStyle = "#a7aeb6"; g.lineWidth = 3; g.lineCap = "square"; g.beginPath();
  g.moveTo(x + 1, y + 16); g.lineTo(x + 1, y + 1); g.lineTo(x + 16, y + 1); g.moveTo(x + w - 1, y + h - 16); g.lineTo(x + w - 1, y + h - 1); g.lineTo(x + w - 16, y + h - 1); g.stroke();
}
const clip = (s: string, px: number, room: number): string => { if (wide(s, px) <= room) return s; let t = s; while (t.length > 1 && wide(`${t}…`, px) > room) t = t.slice(0, -1); return `${t}…`; };

// ------------------------------------------------------------------------------------------------ who says what
const secs = (from: number, len: number): number => Math.max(0, Math.ceil(from - (stateT % len)));
const VOTES = (i: number): number => (stateT % 11 > [2, 4, 6, 8][i]! ? (i === 2 ? 2 : 1) : 0);
interface Status { s: string; c: string; dim: boolean; hp: number }
function status(i: number): Status {
  const hp = (P[i] as Surv).hp;
  if (isDown(i)) return { s: `Down ${secs(18, 18)} s`, c: DOWN, dim: false, hp: 0 };
  if (state === "lost" && i === 2) return { s: `Phone lost 1:${String(43 - (Math.floor(stateT) % 40)).padStart(2, "0")}`, c: DIM, dim: true, hp: 0 };
  if (state === "lost" && i === 3) return { s: "Out this wave", c: DIM, dim: true, hp: 0 };
  if (state === "vote") { const v = VOTES(i); return { s: v === 1 ? "Extract" : v === 2 ? "Stay" : "Voting…", c: v ? AMBER : DIM, dim: false, hp }; }
  if (state === "build") return stateT % 8 > 2 + i * 1.6 ? { s: "Ready", c: "#7fd483", dim: false, hp } : { s: "Shopping", c: DIM, dim: false, hp };
  return { s: "", c: INK, dim: false, hp };
}
const PW = 316, PH = 76, M = 26;
function playerPlate(i: number, x: number, y: number): void {
  const st = status(i), r = { x, y, w: PW, h: PH };
  block(`player ${i}`, r, () => {
    plate(r);
    if (isDown(i)) { g.fillStyle = `rgba(200,20,20,${0.25 + 0.15 * Math.sin(T * 6)})`; rr(x + 3, y + 3, PW - 6, PH - 6, 4); g.fill(); }
    if (st.dim) g.globalAlpha *= 0.75;
    g.fillStyle = C[i] as string; g.fillRect(x + 8, y + 8, 12, PH - 16);
    const sw = st.s ? wide(st.s, 28) + 14 : 0, room = PW - 46 - sw;
    text(clip(NAMES[i] as string, 34, room), x + 32, y + 27, 34);
    if (st.s) text(st.s, x + PW - 14, y + 27, 28, st.c, "right");
    hpBar(x + 32, y + 51, PW - 46, 14, st.hp);
  });
}
function hpBar(x: number, y: number, w: number, h: number, v: number): void {
  g.fillStyle = "rgba(0,0,0,.75)"; g.fillRect(x - 2, y - 2, w + 4, h + 4);
  g.fillStyle = "#3a3f46"; g.fillRect(x, y, w, h);
  g.fillStyle = v > 0.3 ? GREEN : "#e53935"; g.fillRect(x, y, w * v, h);
  g.fillStyle = "rgba(0,0,0,.6)"; for (let k = 1; k < 4; k++) g.fillRect(x + (w * k) / 4 - 1, y, 2, h);
}

/** PL-B: a spot for `n` plates along the screen's edge, inside view `v` and off `taken`; the nearest to a corner of the screen. */
const spotOf: Record<string, { x: number; y: number; tx: number; ty: number; cols: number }> = {};
function ownSpot(v: LayoutView, n: number, taken: Rect[], dt: number): { x: number; y: number; cols: number } {
  const inside = (x: number, y: number): boolean => v.poly.holds((x - W / 2) / map.ppm, (y - H / 2) / map.ppm);
  const ok = (x: number, y: number, w: number, h: number): boolean => {
    for (let k = 0; k <= 8; k++) { const t = k / 8; if (!inside(x - 8 + (w + 16) * t, Math.max(2, y - 8)) || !inside(x - 8 + (w + 16) * t, Math.min(H - 2, y + h + 8))) return false; }
    return !taken.some((r) => x < r.x + r.w + 12 && x + w + 12 > r.x && y < r.y + r.h + 12 && y + h + 12 > r.y);
  };
  // never on a survivor or a name
  const near = (x: number, y: number, w: number, h: number): boolean => P.some((p, i) => {
    if (!(v.mask & (1 << i))) return false;
    const px = W / 2 + (p.x - v.x) * map.ppm, py = H / 2 + (p.y - v.y) * map.ppm;
    return px > x - 90 && px < x + w + 90 && py > y - 60 && py < y + h + 100;
  });
  let best: { x: number; y: number; cols: number } | null = null, bs = Infinity;
  const old = spotOf[v.mask];
  for (const cols of n === 1 ? [1] : n === 2 ? [2, 1] : [n, 2]) {
    const w = cols * (PW + 12) - 12, h = Math.ceil(n / cols) * (PH + 10) - 10;
    const tryAt = (x: number, y: number): void => {
      if (!ok(x, y, w, h)) return;
      const s = Math.min(x - M, W - M - w - x) + (y < H / 2 ? 40 : 0) + Math.min(y - M, H - M - h - y) * 1.5 - (old && Math.abs(old.tx - x) + Math.abs(old.ty - y) < 60 ? 90 : 0) + (cols === n ? 0 : 60) + (near(x, y, w, h) ? 700 : 0);
      if (s < bs) { bs = s; best = { x, y, cols }; }
    };
    for (let x = M; x <= W - M - w; x += 12) { tryAt(x, H - M - h); tryAt(x, M); }
    for (let y = M; y <= H - M - h; y += 12) { tryAt(M, y); tryAt(W - M - w, y); }
  }
  const b = (best ?? { x: Math.min(W - M - PW, Math.max(M, W / 2 + v.poly.cx * map.ppm - PW / 2)), y: H / 2 + v.poly.cy * map.ppm, cols: 1 }) as { x: number; y: number; cols: number };
  const s = (spotOf[v.mask] = old && old.cols === b.cols && Math.hypot(old.x - b.x, old.y - b.y) < 260 ? { ...old, tx: b.x, ty: b.y } : { ...b, tx: b.x, ty: b.y });
  const e = dt === 0 ? 1 : 1 - Math.exp(-dt * 10);
  s.x += (s.tx - s.x) * e; s.y += (s.ty - s.y) * e;
  return { x: s.x, y: s.y, cols: b.cols };
}

/** The plates of the picture before (PL-C steps off them). */
let lastTaken: Rect[] = [];
/** Name above the survivor (PL-A, PL-B), or name, health and status under them (PL-C). */
function tags(): void {
  const at = { x: 0, y: 0 }, mv = { x: 0, y: 0 };
  P.forEach((p, i) => {
    if (!hasBody(i)) return;
    map.project(p.x, p.y, at, i);
    const st = status(i), own = show.PL === "C", R = 0.6 * map.ppm;
    const w = own ? Math.max(150, wide(NAMES[i] as string, 30), st.s ? wide(st.s, 28) : 0) + 8 : Math.max(wide(NAMES[i] as string, 28), isDown(i) ? wide("18 s", 34) : 0) + 8;
    const h = own ? (st.s ? 92 : 58) : isDown(i) ? 72 : 34;
    const cy = own ? at.y + R + 8 + h / 2 : at.y - R - 6 - h / 2;
    map.keepIn(p.x, p.y, i, at.x, cy, w / 2 + 6, h / 2 + 6, mv);
    let x = at.x + mv.x, y = cy + mv.y - h / 2;
    const hit = lastTaken.some((r) => x - w / 2 < r.x + r.w && x + w / 2 > r.x && y < r.y + r.h && y + h > r.y);
    if (hit || (own && Math.abs(mv.y) > 8)) { y = own ? at.y - R - 8 - h : at.y + R + 6; x = at.x; }
    boxes.push({ x: x - w / 2, y, w, h, name: `tag ${i}`, may: "body" });
    if (!own) { text(NAMES[i] as string, x, y + 17, 28, INK, "center", true); if (isDown(i)) text(`${secs(18, 18)} s`, x, y + 54, 34, DOWN, "center", true); return; }
    text(NAMES[i] as string, x, y + 17, 30, INK, "center", true);
    hpBar(x - 75, y + 38, 150, 14, st.hp);
    if (st.s) text(st.s, x, y + 76, 28, st.c, "center", true);
  });
}

// ------------------------------------------------------------------------------------------------ the top: wave, news, vote
const waveBits = (): [string, string] =>
  state === "boss" ? ["Wave 10", "24 left"] : state === "vote" ? ["Wave 10", "Evac vote"] : state === "build" ? ["Wave 8", `in ${secs(22, 22)} s`] : ["Wave 7", `${43 - (Math.floor(stateT / 1.5) % 30)} left`];
const news = (): { s: string; c: string }[] => {
  if (state === "build") return [{ s: "Next: Bounty", c: AMBER }];
  if (state === "boss" || state === "vote") return [];
  const o = [{ s: "Bounty", c: AMBER }, { s: `Generator: ${secs(24, 24)} s left`, c: INK }];
  if (state === "event" && !eventOpen()) o[0] = { s: "Car alarm", c: AMBER };
  return o;
};
const eventOpen = (): boolean => state === "event" && cyc(8) < 5;
const chip = (name: string, s: string, c: string, x: number, y: number, right = false): Rect => {
  const w = wide(s, 32) + 40, r = { x: right ? x - w : x, y, w, h: 60 };
  block(name, r, () => { plate(r); text(s, r.x + 20, y + 30, 32, c); });
  return r;
};
const waveW = (px: number): number => { const [a, b] = waveBits(); return wide(a.toUpperCase(), px) + wide(b.toUpperCase(), px) + 92; };
function wavePlate(x: number, y: number): Rect {
  const [a, b] = waveBits(), r = { x, y, w: waveW(44), h: 76 };
  block("wave", r, () => { plate(r); waveText(r.x + 26, y + 38, a, b); });
  return r;
}
function waveText(x: number, y: number, a: string, b: string): number {
  text(a.toUpperCase(), x, y, 44); const w = wide(a.toUpperCase(), 44);
  g.fillStyle = "#6b727b"; g.fillRect(x + w + 19, y - 19, 3, 38);
  text(b.toUpperCase(), x + w + 40, y, 44, state === "build" || state === "vote" ? AMBER : INK);
  return w + 40 + wide(b.toUpperCase(), 44);
}
/** The big sign of an event, and the vote. */
function sign(r: Rect, align: "center" | "left"): void {
  const x = align === "center" ? r.x + r.w / 2 : r.x + 30;
  if (state === "event") {
    block("sign", r, () => { plate(r, AMBER); text("CAR ALARM", x, r.y + 46, 60, AMBER, align); text("Shoot it to set it off", x, r.y + 101, 32, INK, align); });
    return;
  }
  const left = secs(15, 11 + 4), n = [0, 1, 2, 3].map(VOTES), ex = n.filter((v) => v === 1).length, st = n.filter((v) => v === 2).length;
  const wideOne = align === "center"; // one row: it must stay above the survivors
  block("sign", r, () => {
    plate(r, AMBER);
    text("EVAC IS HERE", r.x + 30, r.y + 46, 60); text(`Vote on your phone · ${left} s`, r.x + 30, r.y + 101, 32, AMBER);
    ([["EXTRACT", ex, "#2e6b3a"], ["STAY", st, "#454c55"]] as const).forEach(([s, k, c], j) => {
      const w = wideOne ? [222, 158][j] : 240, bx = r.x + (wideOne ? r.w - 30 - 394 + j * 236 : 30 + j * 254), by = r.y + (wideOne ? 34 : 138);
      g.fillStyle = c; rr(bx, by, w, 72, 5); g.fill(); text(s, bx + 20, by + 36, 36); text(String(k), bx + w - 20, by + 36, 50, INK, "right");
    });
  });
}
const SIGN = { event: { w: 620, h: 136 }, vote: { w: 820, h: 140 } };

/** The boss's bar; returns the place of the attack sign beside it. */
function bossBar(r: Rect, bare = false): void {
  block("boss", r, () => {
    if (!bare) plate(r);
    const x = r.x + 18, w = r.w - 36;
    text("THE BEHEMOTH", r.x + r.w / 2, r.y + 23, 32, INK, "center");
    g.fillStyle = "#101012"; g.fillRect(x - 3, r.y + 43, w + 6, 26);
    const red = g.createLinearGradient(0, r.y + 46, 0, r.y + 66); red.addColorStop(0, "#d8262b"); red.addColorStop(1, "#8f0f14");
    g.fillStyle = red; g.fillRect(x, r.y + 46, w * boss.hp, 20);
    g.fillStyle = "#f2c14e"; g.fillRect(x + w / 2 - 2, r.y + 40, 4, 32);
  });
}
function attackSign(cx: number, cy: number): void {
  const p = slamP();
  if (p < 0) return;
  const w = 330, h = (w * 180) / 520;
  boxes.push({ x: cx - w / 2 + 18, y: cy - h / 2 + 12, w: w - 36, h: h - 24, name: "attack", may: "warn" });
  g.save(); g.fillStyle = "rgba(14,3,3,.94)"; g.fillRect(cx - w / 2 + 20, cy - h / 2 + 16, w - 40, h - 32);
  g.globalAlpha = 0.8 + 0.2 * p; g.drawImage(I.slam, cx - w / 2, cy - h / 2, w, h);
  g.fillStyle = "rgba(60,0,0,.8)"; g.fillRect(cx - 120, cy + 34, 240, 8); g.fillStyle = RED; g.fillRect(cx - 120, cy + 34, 240 * p, 8); g.restore();
}

// ------------------------------------------------------------------------------------------------ lines and arrows
function lines(): void {
  const n = layout.count;
  if (n < 2) return;
  const top = show.TP === "C" ? stripH() : 0;
  g.save(); g.beginPath(); g.rect(0, top, W, H - top); g.clip();
  for (let i = 0; i < n; i++) {
    const v = layout.views[i] as LayoutView, p = v.poly;
    for (let k = 0; k < p.n; k++) {
      const j = (k + 1) % p.n, ax = p.x[k] as number, ay = p.y[k] as number, ex = (p.x[j] as number) - ax, ey = (p.y[j] as number) - ay, len = Math.hypot(ex, ey);
      if (len < 1e-3) continue;
      const mx = ax + ex / 2 + (ey / len) * 0.02, my = ay + ey / 2 - (ex / len) * 0.02;
      let o: LayoutView | null = null;
      for (let q = 0; q < n && !o; q++) if (q !== i && (layout.views[q] as LayoutView).poly.holds(mx, my)) o = layout.views[q] as LayoutView;
      if (!o) continue;
      const al = Math.min(1, Math.hypot(o.x - v.x, o.y - v.y) / tv.lineFullM);
      const x0 = W / 2 + ax * map.ppm, y0 = H / 2 + ay * map.ppm, x1 = x0 + ex * map.ppm, y1 = y0 + ey * map.ppm, nx = -ey / len, ny = ex / len; // inside
      const line = (off: number, w: number, c: string | CanvasGradient, a = 1): void => { g.globalAlpha = al * a; g.strokeStyle = c; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(x0 + nx * off, y0 + ny * off); g.lineTo(x1 + nx * off, y1 + ny * off); g.stroke(); };
      if (show.LN === "A") { line(0, 4.9, "#050607"); line(0, 1.4, "#9aa3ad", 0.75); }
      else if (show.LN === "C") line(0, 18, "#040505");
      else {
        const who = [0, 1, 2, 3].filter((s) => (v.mask & (1 << s)) !== 0);
        const L = len * map.ppm, c = g.createLinearGradient(x0, y0, x1, y1), seg = Math.max(who.length, Math.round(L / 170));
        if (who.length < 2) c.addColorStop(0, C[who[0] ?? 0] as string);
        else for (let q = 0; q < seg; q++) { const col = C[who[q % who.length] as number] as string; c.addColorStop(q / seg, col); c.addColorStop((q + 1) / seg, col); }
        g.save(); polyPath(g, v); g.clip(); // each side keeps its own colour
        line(8, 30, c, 0.14); line(6, 16, c, 0.22); line(5, 6, c); g.restore(); line(0, 5, "#050607");
      }
    }
  }
  g.restore(); g.globalAlpha = 1;
}
function arrows(taken: Rect[]): void {
  const at = { x: 0, y: 0, angle: 0 };
  if (layout.count < 2) return;
  const free2 = (x: number, y: number): boolean => !taken.some((r) => x > r.x - 26 && x < r.x + r.w + 26 && y > r.y - 26 && y < r.y + r.h + 26);
  for (let i = 0; i < layout.count; i++) {
    const v = layout.views[i] as LayoutView;
    const tri = (x: number, y: number, a: number, s: number, c: string): void => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.strokeStyle = "#fff"; g.lineWidth = 2.4; g.lineJoin = "round";
      g.beginPath(); g.moveTo(s, 0); g.lineTo(-0.6 * s, 0.7 * s); g.lineTo(-0.6 * s, -0.7 * s); g.closePath(); g.fill(); g.stroke(); g.restore();
    };
    for (let s = 0; s < 4; s++) {
      if (!hasBody(s) || (v.mask & (1 << s)) !== 0 || !map.arrow(i, map.x[s] as number, map.y[s] as number, 28, at)) continue;
      const k = isDown(s) ? 1.5 + 0.2 * Math.sin(T * 6) : 1;
      if (free2(at.x, at.y)) tri(at.x, at.y, at.angle, 17 * k, C[s] as string);
    }
    if (state === "boss" && map.arrow(i, boss.x, boss.y, 62, at) && free2(at.x, at.y)) {
      g.save(); g.shadowColor = "rgba(255,40,30,.9)"; g.shadowBlur = 18; tri(at.x, at.y, at.angle, slamP() >= 0 ? 34 : 25, RED); g.restore();
    }
  }
}

// ------------------------------------------------------------------------------------------------ one picture
const stripH = (): number => 84;
function hud(dt: number): void {
  boxes.length = 0; minPx.v = 99;
  const { PL, TP, BO } = show, isBoss = state === "boss", top: Rect[] = [];
  const intro = isBoss && stateT < 2.6; // the arrival: the game's own sign, then the bar
  lines();
  tags();
  // --- the top
  const bigSign = eventOpen() || state === "vote", sz = state === "vote" ? SIGN.vote : SIGN.event;
  if (TP === "C") {
    const r = { x: 0, y: 0, w: W, h: stripH() };
    block("strip", r, () => { g.fillStyle = "rgba(13,15,17,.92)"; g.fillRect(0, 0, W, r.h); g.fillStyle = "#4a515a"; g.fillRect(0, r.h - 3, W, 3); });
    top.push(r);
    g.save(); if (under(r)) g.globalAlpha = 0.35;
    const [a, b] = waveBits(); waveText(M + 8, 41, a, b);
    const ns = news(); if (ns[0]) text(ns[0].s, W / 2, 41, 34, ns[0].c, "center"); if (ns[1]) text(ns[1].s, W - M - 8, 41, 34, ns[1].c, "right");
    g.restore();
    if (bigSign) { const s = { x: W / 2 - sz.w / 2, y: r.h + 14, ...sz }; sign(s, "center"); top.push(s); }
  } else if (TP === "A") {
    const ww = waveW(44), row = isBoss && BO === "A" ? M : W / 2 - ww / 2, r = wavePlate(row, M); top.push(r);
    const ns = news();
    if (ns[0]) top.push(chip("news 0", ns[0].s, ns[0].c, r.x - 14, M + 8, true));
    if (ns[1]) top.push(chip("news 1", ns[1].s, ns[1].c, r.x + r.w + 14, M + 8));
    if (bigSign) { const s = { x: W / 2 - sz.w / 2, y: M + 76 + 14, ...sz }; sign(s, "center"); top.push(s); }
  } else {
    const r = wavePlate(M, M); top.push(r); let y = M + 76 + 10;
    if (bigSign) { const s = { x: M, y, w: 556, h: state === "vote" ? 232 : sz.h }; sign(s, "left"); top.push(s); y += s.h + 10; }
    if (state !== "vote") news().forEach((o, k) => { top.push(chip(`news ${k}`, o.s, o.c, M, y)); y += 68; });
  }
  // --- the boss
  let attack: [number, number] | null = null;
  if (isBoss && !intro) {
    let r: Rect;
    if (BO === "A") {
      const x = TP === "C" ? 470 : M + waveW(44) + 16, w = W - M - 300 - x;
      r = { x, y: TP === "C" ? 2 : M, w, h: TP === "C" ? 78 : 78 }; bossBar(r, TP === "C"); attack = [W - M - 146, TP === "C" ? 47 : M + 38]; top.push({ x: W - 330, y: 0, w: 330, h: 110 });
    } else {
      const w = PL === "A" ? W - 4 * PW - 2 * M - 2 * 12 - 2 * 16 : 900;
      r = { x: W / 2 - w / 2, y: H - M - 78, w, h: 78 }; bossBar(r); attack = [W / 2, r.y + 39];
    }
    top.push(r);
  } const AW = 760, AH = (AW * 234) / 972, ay = TP === "C" ? stripH() - 8 : TP === "A" && BO === "B" ? 92 : 4;
  if (intro) { top.push({ x: W / 2 - AW / 2, y: ay, w: AW, h: AH }); if (BO === "B") top.push({ x: W / 2 - 450, y: H - M - 78, w: 900, h: 78 }); }
  // --- the players
  const taken = [...top];
  if (PL === "A") [M, M + PW + 12, W - M - 2 * PW - 12, W - M - PW].forEach((x, i) => { playerPlate(i, x, H - M - PH); taken.push({ x, y: H - M - PH, w: PW, h: PH }); });
  else {
    // no body, so no view and no place under a survivor: a plate at the bottom, in the middle
    const gone = [0, 1, 2, 3].filter((s) => !hasBody(s));
    gone.forEach((s, k) => { const x = W / 2 + (k - gone.length / 2) * (PW + 12) + 6; playerPlate(s, x, H - M - PH); taken.push({ x, y: H - M - PH, w: PW, h: PH }); });
    if (PL === "B") for (let i = 0; i < layout.count; i++) {
      const v = layout.views[i] as LayoutView, who = [0, 1, 2, 3].filter((s) => v.mask & (1 << s));
      if (!who.length) continue;
      const at = ownSpot(v, who.length, taken, dt);
      who.forEach((s, k) => { const x = at.x + (k % at.cols) * (PW + 12), y = at.y + Math.floor(k / at.cols) * (PH + 10); playerPlate(s, x, y); taken.push({ x, y, w: PW, h: PH }); });
    }
  }
  lastTaken = taken;
  arrows(taken);
  if (attack) attackSign(...attack);
  if (intro) { g.globalAlpha = 0.85 + 0.15 * Math.sin(T * 6); g.drawImage(I.banner, W / 2 - AW / 2, ay, AW, AH); g.globalAlpha = 1; boxes.push({ x: W / 2 - AW / 2 + 30, y: ay + 26, w: AW - 60, h: AH - 52, name: "arrival", may: "warn" }); }
  if (state === "pause") {
    const t = cyc(8), back = t > 4.5;
    g.fillStyle = `rgba(4,6,8,${back ? 0.35 : 0.62})`; g.fillRect(0, 0, W, H);
    const r = { x: W / 2 - 430, y: H / 2 - 130, w: 860, h: 260 };
    boxes.push({ ...r, name: "pause", may: "all" }); plate(r, AMBER);
    if (back) { text("GET READY", W / 2, r.y + 72, 60, INK, "center"); text(String(Math.min(3, Math.max(1, Math.ceil(8 - t)))), W / 2, r.y + 172, 120, AMBER, "center"); }
    else { text("PAUSED", W / 2, r.y + 96, 90, INK, "center"); text("No phone is connected. The game waits.", W / 2, r.y + 190, 40, DIM, "center"); }
  }
}
function frame(dt: number): void {
  lay(dt);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < layout.count; i++) if ((layout.views[i] as LayoutView).poly.n > 2) world(layout.views[i] as LayoutView);
  hud(dt);
}
/** Jumps straight to the picture at rest (after a button). */
function settle(): void { layout = new ScreenLayout(tv); map = new SplitMap(layout); for (const k in spotOf) delete spotOf[k]; for (let i = 0; i < 90; i++) lay(0.05); }

// ------------------------------------------------------------------------------------------------ the page
const SAY: Record<State, string> = {
  wave: "A normal wave: 43 zombies left, a Bounty twist, and a generator to hold.",
  event: "A car alarm starts. The big sign shows for a few seconds, then it shrinks to a line.",
  boss: "The Behemoth arrives, then its health bar. Every few seconds it warns: SLAM.",
  vote: "The evacuation vote. The choices come in one by one.",
  down: "Maximilian is down. A friend has 18 seconds to help.",
  lost: "Cy's phone lost its connection and Di is out. They have no survivor on the street, so there are at most two views.",
  build: "Between waves: who is still shopping, and who is ready.",
  pause: "Every phone is gone, so the game pauses. When one is back: get ready, 3, 2, 1.",
};
const SETS: { name: string; n: number; get: () => string; set: (v: string) => void; items: [string, string][] }[] = [
  { name: "Views", n: 4, get: () => String(views), set: (v) => { views = Number(v); place(false); }, items: [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]] },
  { name: "What happens", n: 4, get: () => state, set: (v) => { state = v as State; reset(); }, items: [["wave", "Wave"], ["event", "Event"], ["boss", "Boss"], ["vote", "Vote"], ["down", "Down"], ["lost", "Out, lost"], ["build", "Get ready"], ["pause", "Pause"]] },
  { name: "Light", n: 2, get: () => (dark ? "1" : "0"), set: (v) => { dark = v === "1"; place(false); }, items: [["0", "Evening"], ["1", "Blackout"]] },
  { name: "Size", n: 2, get: () => (sofa ? "1" : "0"), set: (v) => { sofa = v === "1"; size(); }, items: [["0", "Fit the page"], ["1", "Seen from the sofa"]] },
];
/** A 50-inch TV (110.7 cm wide) at 3 m, as wide to the eye as this many CSS px: a phone at 35 cm (163 px an inch), a computer at 60 cm (96 px an inch). */
const phoneLike = (): boolean => Math.min(screen.width, innerWidth) < 600 || matchMedia("(pointer:coarse)").matches;
const sofaPx = (): number => Math.round(phoneLike() ? ((110.7 / 300) * 35 * 163) / 2.54 : ((110.7 / 300) * 60 * 96) / 2.54);
function size(): void {
  document.body.classList.toggle("sofa", sofa);
  $("#tv").style.setProperty("--sofa", `${sofaPx()}px`);
  const box = $("#box");
  if (sofa) { box.tabIndex = 0; box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; } else { box.removeAttribute("tabindex"); box.scrollLeft = 0; }
  say();
}
function say(): void {
  const box = $("#box");
  $("#say").textContent = sofa ? `This is how big a 50-inch TV looks from 3 m. ${box.scrollWidth > box.clientWidth + 2 ? "Slide the picture left and right, or turn your phone. " : ""}Can you read it all?` : SAY[state];
}
$("#sets").innerHTML = SETS.map((s, i) => `<div class="set" role="group" aria-label="${s.name}"><span>${s.name}</span><div style="--n:${s.n}">${s.items.map(([v, t]) => `<button data-s="${i}" data-v="${v}">${t}</button>`).join("")}</div></div>`).join("");
$("#picks").innerHTML = Q.map((q) => `<section class="pick"><h2>${q.id} · ${q.name}</h2><div class="opts">${q.opts.map((o) => `<button data-q="${q.id}" data-o="${o.id}"><b>${o.id} · ${o.name}</b>${o.text}${o.why ? `<em>Recommended: ${o.why.charAt(0).toLowerCase()}${o.why.slice(1)}</em>` : ""}</button>`).join("")}</div></section>`).join("");
const answer = (): string => {
  const notes = $<HTMLTextAreaElement>("#notes").value.trim();
  return ["TV display picks", ...Q.map((q) => { const o = q.opts.find((x) => x.id === picked[q.id]); return `${q.id}: ${o ? `${o.id} (${o.name})` : "not picked"}`; }), ...(notes ? [`Notes: ${notes}`] : [])].join("\n");
};
function paint(): void {
  document.querySelectorAll<HTMLElement>("#sets button").forEach((b) => b.setAttribute("aria-pressed", String((SETS[Number(b.dataset.s)] as (typeof SETS)[0]).get() === b.dataset.v)));
  document.querySelectorAll<HTMLElement>("#picks button").forEach((b) => b.setAttribute("aria-pressed", String(picked[b.dataset.q as string] === b.dataset.o)));
  const out = $<HTMLTextAreaElement>("#out"); out.value = answer(); out.style.height = "auto"; out.style.height = `${out.scrollHeight + 4}px`;
  $("#msg").textContent = ""; say();
}
$("#sets").onclick = (e) => { const b = (e.target as HTMLElement).closest("button"); if (!b) return; (SETS[Number(b.dataset.s)] as (typeof SETS)[0]).set(b.dataset.v as string); paint(); if (!on) redraw(); };
$("#picks").onclick = (e) => { const b = (e.target as HTMLElement).closest("button"); if (!b) return; const q = b.dataset.q as string; picked[q] = show[q] = b.dataset.o as string; paint(); if (!on) redraw(); };
$("#reco").onclick = () => { for (const q of Q) picked[q.id] = show[q.id] = reco(q.id); paint(); if (!on) redraw(); };
$("#notes").oninput = paint;
$("#copy").onclick = async () => {
  const left = Q.filter((q) => !picked[q.id]).length, more = left ? ` ${left} not picked yet.` : "";
  try { await navigator.clipboard.writeText(answer()); $("#msg").textContent = `Copied.${more}`; }
  catch { const t = $<HTMLTextAreaElement>("#out"); t.focus(); t.select(); $("#msg").textContent = `Copying is blocked here. The text above is selected: copy it by hand.${more}`; }
};
addEventListener("resize", size);

const on = !matchMedia("(prefers-reduced-motion:reduce)").matches;
let last = 0, seen = true, hold = false;
const redraw = (): void => { P.forEach((p) => { [p.x, p.y] = p.home; }); settle(); frame(0); };
new IntersectionObserver((e) => { seen = (e[0] as IntersectionObserverEntry).isIntersecting; }).observe(canvas);
const loop = (t: number): void => {
  requestAnimationFrame(loop);
  if (t - last < 30) return; // 30 pictures a second are enough here
  const dt = Math.min(0.06, (t - last) / 1000); last = t;
  if (seen && !hold) { sim(dt); frame(dt); }
};
// for the page's own check (check.mjs): one state at rest, and what was drawn where
Object.assign(window, { __tv: {
  set(o: { views?: number; dark?: boolean; state?: State; show?: Record<string, string>; t?: number; at?: [number, number][] }) {
    hold = true; if (o.views) views = o.views; if (o.dark !== undefined) dark = o.dark; if (o.state) state = o.state; Object.assign(show, o.show);
    place(true); reset(); if (o.at) o.at.forEach((q, i) => { const p = P[i] as Surv; p.home = q; [p.x, p.y] = q; });
    settle(); for (let k = 0; k < 20; k++) { sim(0.05); } stateT = o.t ?? 1; if (o.at) o.at.forEach((q, i) => { const p = P[i] as Surv; [p.x, p.y] = q; }); lay(0.05); for (let k = 0; k < 60; k++) lay(0.05); for (const k in spotOf) delete spotOf[k]; frame(0); frame(0);
    const at = { x: 0, y: 0 };
    return { count: layout.count, minPx: minPx.v, boxes: boxes.map((b) => ({ ...b })), bodies: P.map((p, i) => (hasBody(i) ? { seen: map.project(p.x, p.y, at, i), x: at.x, y: at.y } : null)), ppm: map.ppm,
      cut: boxes.filter((b) => /^player/.test(b.name)).map((b) => { const s = Number(b.name.slice(7)); const v = layout.views.find((w, k) => k < layout.count && (w.mask & (1 << s)) !== 0); const h = (x: number, y: number) => !!v?.poly.holds((x - W / 2) / map.ppm, (y - H / 2) / map.ppm); return { s, inside: !v || (h(b.x, b.y + 1) && h(b.x + b.w, b.y + 1) && h(b.x, b.y + b.h - 1) && h(b.x + b.w, b.y + b.h - 1)) }; }) };
  },
  play() { hold = false; }, sofaPx,
} });
place(true);
void Promise.all([new FontFace("Oswald", `url(${oswald600})`, { weight: "600" }).load().then((f) => document.fonts.add(f)), ...Object.values(I).map((i) => i.decode())]).then(() => {
  settle(); reset(); size(); paint();
  if (on) requestAnimationFrame(loop); else { for (let i = 0; i < 20; i++) sim(0.05); redraw(); }
  document.documentElement.dataset.ready = "1";
});
