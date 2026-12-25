/** The Stalker's new legs, the pages: takes C and D of `gait.ts`, over the run and the blow, beside what the game shows now. */
import { charBakeSteps } from "../../../../apps/client/src/render/city/charactersFrames";
import { STALKER_PICS } from "../../../../apps/client/src/render/city/newZombieFrames";
import { newPoseSample, reachAt } from "../../../../apps/client/src/render/newZombiePlan";
import { drawStalker } from "../../../../apps/client/src/render/city/stalkerArt";
import { drawRunner2, drawWalker2 } from "../../../../apps/client/src/render/city/commonzArt";
import { street } from "../../new-zombies/src/stage";
import { FOOT, LUNGE_S, type LegPose, type Take, SPEED, TAKES, WINDUP, blowPlants, legAt } from "./gait";
import { drawStalker2, hipsOf } from "./stalkerNew";

const PPM = 97, EXT = 2.7, R = 0.35;
const make = (w: number, h: number): HTMLCanvasElement => Object.assign(document.createElement("canvas"), { width: w, height: h });
const cache = new Map<string, HTMLCanvasElement>();
function bake(id: string, look: number, draw: (g: CanvasRenderingContext2D, r: number) => void, ppm = PPM): HTMLCanvasElement {
  let c = cache.get(id + ppm);
  if (!c) { const g = charBakeSteps(draw as never, EXT, 1500 + look, false, undefined, make as never, false, ppm * R); let s = g.next(); while (!s.done) s = g.next(); cache.set(id + ppm, (c = s.value.base as HTMLCanvasElement)); }
  return c;
}
/** Seconds are counted to the blow: it lands at 0, its arms begin to open at -0.6. */
const phaseAt = (T: Take, t: number): number => { const e = T.lunge ? LUNGE_S : 0; return t <= -e ? (t + e) * T.hz : 0; };
export function legsAt(T: Take, t: number): [LegPose, LegPose] {
  const hipY = hipsOf(phaseAt(T, t) + 0.25, t + WINDUP, T.upright);
  return [-1, 1].map((m) => legAt(T, m, blowPlants(T, m, t - 1), t, hipY)) as [LegPose, LegPose];
}
/** Its shade on the street, straight below (so it is right whichever way it turns): wide and faint under the body, tight and dark under a foot that is down, almost none under one in the air. */
function ground(c: HTMLCanvasElement, T: Take, t: number): void {
  const g = c.getContext("2d")!, k = c.width / (2 * EXT * R), blob = (y: number, x: number, rx: number, ry: number, a: number): void => { // y ahead, x to its right
    g.save(); g.translate(c.width / 2 + y * k, c.height / 2 - x * k); g.scale(rx * k, ry * k); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(0.55, `rgba(0,0,0,${a * 0.6})`); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  blob(-0.02, 0, 0.46, 0.36, 0.4);
  for (const l of legsAt(T, t)) { const low = Math.max(0, 1 - l.ankle[2] / 0.45); blob(l.ankle[1] + 0.04, l.ankle[0], 0.2 - 0.05 * low, 0.13 - 0.03 * low, 0.1 + 0.6 * low * low); }
}
export function frameOf(T: Take | null, look: number, t: number, ppm = PPM): HTMLCanvasElement {
  if (T) {
    const id = `${T.code}${look}${t.toFixed(3)}s${ppm}`; let c = cache.get(id);
    if (!c) { const b = bake(id, look, (g, r) => drawStalker2(g as never, r, look, phaseAt(T, t) + 0.25, t + WINDUP, legsAt(T, t), T.upright), ppm); c = make(b.width, b.height); ground(c, T, t); c.getContext("2d")!.drawImage(b, 0, 0); cache.set(id, c); }
    return c;
  }
  if (t < -WINDUP) { const k = ((Math.round((t * 2.6 + 0.25 + 9) * 10) % 10) / 10); return bake(`old${look}run${k}`, look, (g, r) => drawStalker(g as never, r, look, "run", k), ppm); }
  const s = newPoseSample(); reachAt(t + WINDUP, WINDUP, s);
  const pic = (i: number): HTMLCanvasElement => { const p = STALKER_PICS[i]!; return bake(`old${look}p${i}`, look, (g, r) => drawStalker(g as never, r, look, p.pose, p.k), ppm); };
  if (s.b < 0) return pic(s.a);
  const a = pic(s.a), c = make(a.width, a.height), g = c.getContext("2d")!; g.drawImage(a, 0, 0); g.globalAlpha = s.w; g.drawImage(pic(s.b), 0, 0); return c;
}
const put = (g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, ppm: number): void => { const d = 2 * EXT * R * ppm; g.drawImage(c, x - d / 2, y - d / 2, d, d); };
/** A contact sheet to look at: rows = takes, `n` frames between two times. */
export function contact(codes: string, look: number, t0: number, t1: number, n: number, ppm: number): HTMLCanvasElement {
  const w = Math.round(1.45 * ppm), h = Math.round(1.05 * ppm), rows = [...codes], c = make(n * w, rows.length * h), g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high"; g.drawImage(street(c.width, c.height, 60), 0, 0);
  rows.forEach((code, j) => { const T = TAKES.find((q) => q.code === code) ?? null; for (let i = 0; i < n; i++) put(g, frameOf(T, look, t0 + ((t1 - t0) * i) / Math.max(1, n - 1), ppm > 120 ? ppm : PPM), i * w + w * 0.52, j * h + h / 2, ppm); });
  return c;
}
/** Numbers: does a foot that is down stay where it is on the ground, and how far do the joints jump from one 60th to the next. */
export function measure(): unknown {
  return TAKES.map((T) => {
    let slide = 0, jump = 0, when = '', short = 9, far = 0;
    for (const i of [0, 1]) { let p: LegPose | null = null, x0 = 0;
      for (let t = -2.5; t <= 0; t += 1 / 240) { const l = legsAt(T, t)[i]!; const hip = hipsOf(phaseAt(T, t) + 0.25, t + WINDUP, T.upright);
        const ball = l.ankle[1] - hip + Math.cos(l.pitch) * FOOT + SPEED * t;
        if (p?.down && l.down && Math.abs(ball - x0) > slide) slide = Math.abs(ball - x0);
        if (!p?.down && l.down) x0 = ball;
        if (p) for (const w of ["hip", "knee", "ankle"] as const) { const j = Math.hypot(l[w][0] - p[w][0], l[w][1] - p[w][1]); if (j > jump) { jump = j; when = `${w} ${i ? "right" : "left"} ${t.toFixed(3)} ${p.down}>${l.down}`; } }
        const s = Math.hypot(...([0, 1, 2].map((k) => l.knee[k]! - l.ankle[k]!) as [number, number, number])); short = Math.min(short, s); far = Math.max(far, s); p = l; } }
    return { take: T.code, slideMm: +(slide * 1000).toFixed(1), jumpMm240: +(jump * 1000).toFixed(1), when, shin: [short.toFixed(3), far.toFixed(3)] };
  });
}
const TIMES = [0, 0.09, 0.17, 0.26, 0.34, 0.43, 0.51, 0.6];
const ROWS: readonly (Take | null)[] = [null, ...TAKES];
function page(title: string, sub: string, w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D; text: (t: string, x: number, y: number, px: number, col?: string) => void } {
  const c = make(w, h), g = c.getContext("2d")!; g.fillStyle = "#16171a"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high";
  const text = (t: string, x: number, y: number, px: number, col = "#fff"): void => { g.font = `bold ${px}px sans-serif`; g.fillStyle = col; g.fillText(t, x, y); };
  text(title, 20, 38, 28); text(sub, 20, 66, 17, "#aaacb2"); return { c, g, text };
}
const label = (text: (t: string, x: number, y: number, px: number, col?: string) => void, T: Take | null, y: number): void => { text(T ? T.code : "NOW", 20, y, 26, T ? "#8fd694" : "#aaacb2"); };
/** Eight moments of the blow (or of one loop of the run), enlarged, every take under the present one. */
export function moments(no: number, look: number, run: boolean): HTMLCanvasElement {
  const CELL = 262, H = 196, X0 = 100, PX = 165, { c, g, text } = page(`${no}  Stalker, ${["ST-A", "ST-B"][look]}: ${run ? "the run" : "the blow"}, new legs`, "NOW = in the game. C a lunge: one last big step into the grab. D the most upright, feet under the body. Proposal, not in the game.", X0 + 8 * CELL + 16, 116 + ROWS.length * H);
  for (let i = 0; i < 8; i++) text(run ? `${i + 1} of 8` : `${TIMES[i]!.toFixed(2)} s${i === 7 ? " the blow" : ""}`, X0 + i * CELL + 8, 98, 17, "#ffc85a");
  ROWS.forEach((T, j) => { const y = 108 + j * H; label(text, T, y + H / 2 + 8);
    for (let i = 0; i < 8; i++) { const x = X0 + i * CELL; g.save(); g.beginPath(); g.rect(x, y, CELL - 4, H - 4); g.clip(); g.drawImage(street(CELL, H, 60), x, y); put(g, frameOf(T, look, run ? -1.8 + i / 8 / (T?.hz ?? 2.6) : TIMES[i]! - WINDUP), x + CELL / 2 + 6, y + H / 2, PX); g.restore(); } });
  return c;
}
/** Game size on both phones: the last loop of the run, then the blow. */
export function small(no: number): HTMLCanvasElement {
  const n = 14, { c, g, text } = page(`${no}  Stalker: from the run into the blow, as many pixels as on the phone`, "Left 6 pictures: it runs. Then its arms open and close, 0.60 s; the last is the blow. ST-A above, ST-B below.", 1760, 1040); let y = 110;
  for (const [w, ppm] of [[844, 70.3], [568, 47.4]] as const) { text(`${w} wide`, 20, y, 20, "#ffc85a"); y += 12;
    for (const T of ROWS) { const h = Math.round(ppm * 1.15); label(text, T, y + h + 8); g.drawImage(street(1640, h * 2, 40), 100, y);
      for (const look of [0, 1]) for (let i = 0; i < n; i++) put(g, frameOf(T, look, i < 6 ? -WINDUP - (6 - i) * 0.066 : -WINDUP + ((i - 6) * WINDUP) / 7), 170 + i * 116, y + h * (look + 0.5), ppm);
      y += h * 2 + 8; } y += 40; }
  return c;
}
/** A plain strip: one row, equal square frames, see-through. The run's loop ends where the blow begins. */
export function strip(code: string, look: number, what: "run" | "blow", ppm: number): { c: HTMLCanvasElement; n: number; ms: number; side: number; cut: number } {
  const T = TAKES.find((t) => t.code === code) ?? null, hz = T?.hz ?? 2.6, n = what === "run" ? (code === "O" ? 10 : 12) : 22, dt = what === "run" ? 1 / hz / n : 1 / 30, t0 = what === "run" ? -WINDUP - 1 / hz : -WINDUP;
  const side = Math.round(2 * EXT * R * ppm), c = make(side * n, side), g = c.getContext("2d")!; let cut = 0;
  for (let i = 0; i < n; i++) { const f = frameOf(T, look, t0 + i * dt - (what === "run" ? 1e-4 : -1e-4), ppm); g.drawImage(f, i * side, 0, side, side);
    const d = f.getContext("2d")!.getImageData(0, 0, f.width, f.height).data, W = f.width; for (let k = 0; k < W; k++) for (const q of [k, (W - 1) * W + k, k * W, k * W + W - 1]) if (d[q * 4 + 3]! > 8) cut++; }
  return { c, n, ms: +(dt * 1000).toFixed(1), side, cut };
}
/** The game's Runner and Walker, whose legs were accepted: ten pictures of the loop each. */
export function family(ppm: number): HTMLCanvasElement {
  const w = Math.round(1.3 * ppm), h = Math.round(1.0 * ppm), rows: [string, (g: never, r: number, v: number, ph: number) => void, number][] = [["r", drawRunner2 as never, 0], ["r", drawRunner2 as never, 1], ["w", drawWalker2 as never, 0]], c = make(10 * w, rows.length * h), g = c.getContext("2d")!;
  g.drawImage(street(c.width, c.height, 60), 0, 0);
  rows.forEach(([id, d, v], j) => { for (let i = 0; i < 10; i++) put(g, bake(`fam${id}${v}${i}`, v, (q, r) => d(q as never, r, v, i / 10), ppm), i * w + w / 2, j * h + h / 2, ppm); });
  return c;
}

/** The film: it runs over the street at 5 m/s (the camera stands still) and grabs; `t` s from the film's start, the blow lands at 1.5 s. One lane for each code. */
export function film(codes: string, look: number, t: number, ppm: number): HTMLCanvasElement {
  const lane = Math.round(1.25 * ppm), w = Math.round(9 * ppm), c = make(w, lane * codes.length), g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(street(c.width, c.height, 60), 0, 0);
  [...codes].forEach((code, j) => { const T = TAKES.find((q) => q.code === code) ?? null, at = Math.min(t, 1.5) - 1.5, x = (0.7 + SPEED * Math.min(t, 1.5)) * ppm; put(g, frameOf(T, look, Math.round(at * 60) / 60), x, lane * (j + 0.5), ppm); });
  return c;
}
