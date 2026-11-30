/**
 * Story 9.3 proposal page: survivor poses per weapon family + downed. Built by `build.mjs` into `../compare.html`.
 * Sections: brief, today in the game, choices, family cards (Now | A | B live, plan, composed moments), downed,
 * action player, night street stills, decomposition drawer, numbers, findings.
 */
import { make } from "../../photoreal-5/src/kit";
import {
  DOWN_KEYS,
  DOWN_KEYS_B,
  ELEMS,
  FAMILY_OF,
  GAME_MUZZLE_R,
  KEYS,
  KEYS_B,
  MUZZLE_R,
  STORY_FAMILY,
  WEAPONS,
  WEAPON_NAME,
  drawArms,
  handAt,
  wpt,
  zOf,
  weaponZ,
  LAYER_TABLE,
  Z_WHY,
  type Elem,
  type Family,
  type Key,
} from "./model";
import { ACTION_NAME, BAL, DOWNED_S, LANES, PULSE_S, REVIVE_S, SWAP_S, downPlan, familyKeys, planFor, poseAt, type ActionId, type Plan, type PoseNow } from "./plan";
import { LOOKS, N, PXR, armsPic, armsPics, bootNow, downPictures, drawSurvivor, headPic, lookOf, lookPictures, timing, torsoPic, weaponPic, backPic, itemPic, shoePic, type Opts } from "./bake";
import { SLOT_COLORS } from "../../../../apps/client/src/render/playerColors";
import { RING_ALPHA, RING_GAP_M, RING_WIDTH_M } from "../../../../apps/client/src/render/playerRing";
import { pulseAlpha, pulseScale } from "../../../../apps/client/src/render/pulse";
import { NIGHT_BY_STAGE } from "../../../../apps/client/src/render/city/palette";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ""): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (html) e.innerHTML = html;
  return e;
};
const DPR = Math.min(2, window.devicePixelRatio || 1);
/** Game scale: 36 px per metre at 1× (r = 0.4 m → 14.4 px per radius). */
const GAME_PXM = 36;
const R_M = 0.4;
const GAME_PXR = GAME_PXM * R_M;
let speed = 1;
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let muzzleAt: "game" | "drawn" = "game";

/* ================================================================================================
 * The night street
 * ================================================================================================ */
const streets = new Map<string, HTMLCanvasElement>();
function street(w: number, h: number, pxm: number, stage = 2): HTMLCanvasElement {
  const key = `${w}x${h}@${pxm}/${stage}`;
  const hit = streets.get(key);
  if (hit) return hit;
  const c = make(w, h);
  const g = c.getContext("2d")!;
  g.fillStyle = "#23282d";
  g.fillRect(0, 0, w, h);
  let s = 7;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = Math.round((w * h) / 45);
  const grain = Math.max(1, Math.min(2, pxm / 48));
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "120,130,140"},${0.04 + rnd() * 0.08})`;
    g.fillRect(rnd() * w, rnd() * h, grain * (1 + rnd() * 1.5), grain * (1 + rnd() * 1.5));
  }
  g.fillStyle = "rgba(200,196,170,0.10)";
  for (let x = 0; x < w; x += pxm * 3) g.fillRect(x, h * 0.86, pxm * 1.8, pxm * 0.12);
  // the stage's night (the lightmap's ambient, as a multiply), one warm street-lamp pool
  const a = (NIGHT_BY_STAGE[Math.max(0, Math.min(4, stage - 1))]?.ambient ?? "104,114,140").split(",").map(Number) as [number, number, number];
  g.globalCompositeOperation = "multiply";
  g.fillStyle = `rgb(${a[0] + 60},${a[1] + 60},${a[2] + 60})`;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  const lg = g.createRadialGradient(w * 0.22, h * 0.25, 0, w * 0.22, h * 0.25, Math.max(w, h) * 0.55);
  lg.addColorStop(0, stage >= 5 ? "rgba(60,48,30,0.0)" : "rgba(80,52,28,0.22)");
  lg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
  const vg = g.createRadialGradient(w * 0.35, h * 0.3, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.8);
  vg.addColorStop(0, "rgba(255,226,170,0.03)");
  vg.addColorStop(1, `rgba(0,0,0,${stage >= 5 ? 0.6 : 0.38})`);
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  streets.set(key, c);
  return c;
}
function rain(g: CanvasRenderingContext2D, w: number, h: number, t: number, pxm: number): void {
  g.save();
  g.strokeStyle = "rgba(170,190,215,0.28)";
  g.lineWidth = Math.max(1, pxm / 40);
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 97.13) % 1) * w;
    const ph = (t * 1.6 + i * 0.137) % 1;
    const x = (sx + ph * 0.3 * w + i * 37) % w;
    const y = ((i * 53.7) % h + ph * h * 1.4) % h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - pxm * 0.08, y + pxm * 0.35);
    g.stroke();
  }
  g.restore();
}

/* ================================================================================================
 * Game FX sketches (rough, the game's own timings; group 5 owns their looks)
 * ================================================================================================ */
function fxSketch(g: CanvasRenderingContext2D, p: Plan, t: number, pose: PoseNow | null, x: number, y: number, face: number, pxr: number): void {
  const pxm = pxr / R_M;
  const cs = Math.cos(face);
  const sn = Math.sin(face);
  const W = (bx: number, by: number): [number, number] => [x + (cs * bx - sn * by) * pxr, y + (sn * bx + cs * by) * pxr];
  for (const f of p.fx) {
    const d = t - f.t;
    if (d < 0) continue;
    if (f.kind === "flash" && d < 0.05) {
      const mr = muzzleAt === "game" || !pose ? GAME_MUZZLE_R : wpt(pose.w, [MUZZLE_R[p.weapon] ?? 2, 0])[0] - pose.kick;
      const [mx, my] = W(mr, 0);
      const k = 1 - d / 0.05;
      const gr = g.createRadialGradient(mx, my, 0, mx, my, pxm * 0.25 * (BAL[p.weapon]?.pellets ? 1.6 : 1));
      gr.addColorStop(0, `rgba(255,240,190,${0.95 * k})`);
      gr.addColorStop(1, "rgba(255,170,60,0)");
      g.globalCompositeOperation = "lighter";
      g.fillStyle = gr;
      g.fillRect(mx - pxm, my - pxm, pxm * 2, pxm * 2);
      g.globalCompositeOperation = "source-over";
    }
    if (f.kind === "shell" && d < 0.9) {
      const k = Math.min(1, d / 0.35);
      const [sx, sy] = W(0.85 + k * 0.4, 0.2 + k * 1.6);
      g.fillStyle = BAL[p.weapon]?.pellets ? "#8e2a22" : "#b8963e";
      g.save();
      g.translate(sx, sy);
      g.rotate(d * 25);
      g.fillRect(-pxr * 0.07, -pxr * 0.03, pxr * 0.14, pxr * 0.06);
      g.restore();
    }
    if ((f.kind === "pmag" || f.kind === "rmag" || f.kind === "canister") && d < 2.5) {
      const k = Math.min(1, d / 0.3);
      const [sx, sy] = W(0.55 - k * 0.1, 0.3 + k * 0.5);
      g.globalAlpha = d > 2 ? 1 - (d - 2) / 0.5 : 1;
      g.fillStyle = f.kind === "canister" ? "#9a2a1f" : "#202226";
      g.save();
      g.translate(sx, sy);
      g.rotate(0.8 + k);
      const L2 = f.kind === "canister" ? 0.46 : f.kind === "rmag" ? 0.36 : 0.18;
      g.fillRect(-pxr * L2 / 2, -pxr * 0.07, pxr * L2, pxr * (f.kind === "canister" ? 0.3 : 0.12));
      g.restore();
      g.globalAlpha = 1;
    }
    if ((f.kind === "arc" || f.kind === "heavyArc") && d < (f.kind === "arc" ? 0.12 : 0.2)) {
      const dur = f.kind === "arc" ? 0.12 : 0.2;
      const st = BAL[p.weapon] as { arcDeg?: number; rangeM?: number };
      const half = ((st.arcDeg ?? 90) * Math.PI) / 360;
      const rr = (st as { rangeM?: number }).rangeM ?? 1.8;
      g.fillStyle = `rgba(255,255,255,${0.35 * (1 - d / dur)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, rr * pxm, face - half, face + half);
      g.closePath();
      g.fill();
    }
    if (f.kind === "saw" && d < (f.dur ?? 0)) {
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, 1.5 * pxm, face - 0.52, face + 0.52);
      g.closePath();
      g.fill();
      for (let i = 0; i < 4; i++) {
        const a = face + Math.sin(t * 40 + i * 2) * 0.4;
        const rr = (1.2 + ((t * 7 + i * 0.3) % 0.4)) * pxm;
        g.fillStyle = "rgba(255,200,120,0.8)";
        g.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2, 2);
      }
    }
    if (f.kind === "flame" && d < (f.dur ?? 0)) {
      const st = BAL[p.weapon] as { coneDeg?: number; rangeM?: number };
      const half = ((st.coneDeg ?? 20) * Math.PI) / 360;
      const [mx, my] = W(GAME_MUZZLE_R + 0.6, 0);
      const len = (st.rangeM ?? 6) * pxm;
      const gr = g.createRadialGradient(mx, my, 0, mx, my, len);
      gr.addColorStop(0, "rgba(255,220,140,0.75)");
      gr.addColorStop(0.5, "rgba(255,120,40,0.35)");
      gr.addColorStop(1, "rgba(120,40,10,0)");
      g.globalCompositeOperation = "lighter";
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(mx, my);
      g.arc(mx, my, len, face - half, face + half);
      g.closePath();
      g.fill();
      g.globalCompositeOperation = "source-over";
    }
    if (f.kind === "thump" && d < 0.6) {
      const [mx, my] = W(GAME_MUZZLE_R, 0);
      g.fillStyle = `rgba(150,150,150,${0.35 * (1 - d / 0.6)})`;
      g.beginPath();
      g.arc(mx, my, pxm * (0.2 + d * 0.8), 0, Math.PI * 2);
      g.fill();
      if (d < 0.06) {
        g.globalCompositeOperation = "lighter";
        g.fillStyle = "rgba(255,220,160,0.8)";
        g.beginPath();
        g.arc(mx, my, pxm * 0.25, 0, Math.PI * 2);
        g.fill();
        g.globalCompositeOperation = "source-over";
      }
    }
    if (f.kind === "hiss" && d < (f.dur ?? 0)) {
      const [hx, hy] = W(-0.9, -0.3);
      for (let i = 0; i < 3; i++) {
        const q = (d * 1.5 + i / 3) % 1;
        g.fillStyle = `rgba(210,220,230,${0.18 * (1 - q)})`;
        g.beginPath();
        g.arc(hx - q * pxr * 0.6, hy - q * pxr * 0.5, pxr * (0.12 + q * 0.3), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

/* ================================================================================================
 * One stage: a canvas showing one survivor (Now / A / B) playing a plan, with its ring, on the street
 * ================================================================================================ */
interface Stage {
  readonly cv: HTMLCanvasElement;
  readonly w: number;
  readonly h: number;
  pxr: number;
  take: "Now" | "A" | "B";
  li: number;
  weapon: string;
  plan: Plan | null;
  downV?: "A" | "B";
  slot: number;
  t: number;
  frozen?: number;
  /** a game-size inset in the corner */
  inset?: boolean;
  feet?: boolean;
  visible: boolean;
  label?: string;
}
const stages: Stage[] = [];
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    const s = stages.find((x) => x.cv === e.target);
    if (s) s.visible = e.isIntersecting;
  }
});
function newStage(cssW: number, cssH: number, o: Partial<Stage>): Stage {
  const cv = make(cssW * DPR, cssH * DPR);
  cv.style.aspectRatio = `${cssW} / ${cssH}`;
  const s: Stage = { cv, w: cssW, h: cssH, pxr: 46, take: "A", li: 0, weapon: "pistol", plan: null, slot: 0, t: 0, visible: false, ...o };
  stages.push(s);
  io.observe(cv);
  return s;
}
function ring(g: CanvasRenderingContext2D, x: number, y: number, pxr: number, slot: number, down: boolean, tMs: number): void {
  const col = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
  const hex = `#${(col as number).toString(16).padStart(6, "0")}`;
  const sc = down ? pulseScale(tMs) : 1;
  g.save();
  g.globalAlpha = (down ? pulseAlpha(tMs) : 1) * RING_ALPHA;
  g.strokeStyle = hex;
  g.lineWidth = (RING_WIDTH_M / R_M) * pxr;
  g.beginPath();
  g.arc(x, y, ((R_M + RING_GAP_M) / R_M) * pxr * sc, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
function reviveZone(g: CanvasRenderingContext2D, x: number, y: number, pxr: number, t: number, active: boolean, frac: number): void {
  const pxm = pxr / R_M;
  g.save();
  g.fillStyle = `rgba(110,231,168,${active ? 0.1 : 0.05 + 0.03 * Math.sin(t * 4)})`;
  g.beginPath();
  g.arc(x, y, 2 * pxm, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(110,231,168,0.35)";
  g.lineWidth = Math.max(1, pxm * 0.04);
  g.stroke();
  // the revive progress ring (DownedView): dark track + fill from 12 o'clock
  const rr = (R_M + 0.25) * pxm;
  g.lineWidth = 0.1 * pxm;
  g.strokeStyle = "rgba(0,0,0,0.55)";
  g.beginPath();
  g.arc(x, y, rr, 0, Math.PI * 2);
  g.stroke();
  if (frac > 0) {
    g.strokeStyle = "#6ee7a8";
    g.beginPath();
    g.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    g.stroke();
  }
  g.restore();
}
/** Where the reviver stands in the revive demo (m, from the downed body), and the head turn toward them (facing check). */
const REVIVER_AT: readonly [number, number] = [1.05, 0.3];
function reviverTurn(face: number): number {
  const a = Math.atan2(REVIVER_AT[1], REVIVER_AT[0]) - face;
  return Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(a), Math.cos(a))));
}
function drawOne(g: CanvasRenderingContext2D, x: number, y: number, pxr: number, face: number, s: Stage, t: number): void {
  const p = s.plan;
  const down = p?.fam === "down";
  const tMs = t * 1000;
  if (down && p?.action === "revive") {
    // a teammate kneels in the revive zone, facing the downed survivor
    const pxm = pxr / R_M;
    const rx = x + REVIVER_AT[0] * pxm;
    const ry = y + REVIVER_AT[1] * pxm;
    const tf = Math.atan2(-REVIVER_AT[1], -REVIVER_AT[0]);
    ring(g, rx, ry, pxr, (s.slot + 1) % 4, false, tMs);
    const hp = planFor("pistol", "hold", "A");
    drawSurvivor(g, rx, ry, tf, s.take === "Now" || !hp ? null : poseAt(hp, 0), { pxr, li: (s.li + 1) % 4, weapon: "pistol", take: s.take === "Now" ? "Now" : "A", t });
  }
  if (down) {
    const rev = p?.action === "revive";
    reviveZone(g, x, y, pxr, t, rev, rev ? Math.min(1, t / REVIVE_S) : 0);
  }
  const standUp = down && p?.action === "revive" && t >= REVIVE_S;
  ring(g, x, y, pxr, s.slot, down && !standUp, tMs);
  const o: Opts = { pxr, li: s.li, weapon: s.weapon, take: s.take, t, feet: s.feet, downV: s.downV, status: down && !standUp ? "downed" : "alive", sawRunning: p?.running && p.action === "fire" };
  if (s.take === "Now") {
    drawSurvivor(g, x, y, face, null, o);
  } else if (down && !standUp && p) {
    const pose = poseAt(p, t);
    if (p.action === "downedLate") pose.hd -= 0.1 * Math.min(1, t / 3);
    if (p.action === "revive") pose.hd += reviverTurn(face);
    drawSurvivor(g, x, y, face, pose, o);
  } else if (standUp) {
    const hp = planFor(s.weapon, "hold", s.take === "B" ? "B" : "A");
    if (hp) drawSurvivor(g, x, y, face, poseAt(hp, 0), { ...o, take: s.take });
  } else if (p) {
    const pose = poseAt(p, t);
    drawSurvivor(g, x, y, face, pose, o);
  }
  if (p && !down) fxSketch(g, p, t, s.take === "Now" ? null : poseAt(p, t), x, y, face, pxr);
}
function renderStage(s: Stage): void {
  const g = s.cv.getContext("2d")!;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const pxm = s.pxr / R_M;
  g.drawImage(street(s.cv.width, s.cv.height, pxm * DPR), 0, 0, s.w, s.h);
  const t = s.frozen ?? s.t;
  const down = s.plan?.fam === "down";
  const rev = s.plan?.action === "revive";
  drawOne(g, s.w * (down ? (rev ? 0.3 : 0.5) : 0.36), s.h * (rev ? 0.45 : 0.52), s.pxr, 0, s, t);
  if (s.inset) {
    // the same, at game size, in the corner
    const iw = 96;
    const ih = 72;
    // the revive demo has the reviver bottom right: its inset goes top right
    const iy = rev ? 6 : s.h - ih - 6;
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(s.w - iw - 6, iy, iw, ih);
    g.save();
    g.beginPath();
    g.rect(s.w - iw - 6, iy, iw, ih);
    g.clip();
    drawOne(g, s.w - iw / 2 - (rev ? 26 : 12), iy + ih / 2 - (rev ? 4 : 0), GAME_PXR, 0, s, t);
    g.restore();
    g.fillStyle = "rgba(220,225,230,0.6)";
    g.font = "10px Inter, sans-serif";
    g.fillText("game size", s.w - iw - 2, iy + 12);
  }
  if (s.label) {
    g.fillStyle = "rgba(230,232,234,0.85)";
    g.font = "600 11px Oswald, sans-serif";
    g.fillText(s.label, 8, 16);
  }
}
let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const s of stages) {
    if (!s.visible) continue;
    if (playing && s.frozen === undefined) {
      s.t += dt * speed;
      const D = (s.plan?.durS ?? 3) + 0.6;
      if (s.t > D) s.t = 0;
    }
    renderStage(s);
  }
  requestAnimationFrame(loop);
}

/* ================================================================================================
 * Plan view: goal, timing, dope sheet
 * ================================================================================================ */
function dope(p: Plan): HTMLElement {
  const box = el("div", { class: "dope" });
  const D = p.durS;
  const pct = (t: number): string => `${Math.max(0, Math.min(100, (t / D) * 100)).toFixed(2)}%`;
  const ruler = el("div", { class: "ruler" }, "<span></span>");
  const rt = el("div", { class: "track" });
  const step = D > 4 ? 1 : D > 1.5 ? 0.5 : 0.25;
  for (let t = 0; t <= D + 1e-6; t += step) rt.append(el("i", { style: `left:${pct(t)}` }, `${Math.round(t * 100) / 100}s`));
  ruler.append(rt);
  box.append(ruler);
  for (const [lane, name] of LANES) {
    const row = el("div", { class: "lane" }, `<span>${name}</span>`);
    const tr = el("div", { class: "track" });
    if (lane === "arms") {
      for (const s of p.segs) {
        const b = el("div", { class: `bar${s.b ? " fade" : ""}`, style: `left:${pct(s.t0)};width:calc(${pct(s.t1 - s.t0)} - 2px)`, title: `${s.t0}–${s.t1} s: ${s.a}${s.b ? " → " + s.b : ""}` }, s.b ? `${s.a}→${s.b}` : s.a);
        tr.append(b);
      }
    } else if (lane === "fx") {
      tr.append(el("div", { class: "bar note", style: "left:0;width:calc(100% - 2px)" }, p.lanes.fx));
      for (const f of p.fx) tr.append(el("div", { class: "acc", style: `left:${pct(f.t)}`, title: `${f.kind} at ${f.t} s` }));
    } else {
      tr.append(el("div", { class: "bar note", style: "left:0;width:calc(100% - 2px)" }, p.lanes[lane]));
      if (lane === "weapon") for (const k of p.kicks) tr.append(el("div", { class: "acc", style: `left:${pct(k.t)}`, title: `kick ${k.amp} r at ${k.t} s` }));
    }
    row.append(tr);
    box.append(row);
  }
  return box;
}
function planBlock(p: Plan): HTMLElement {
  const b = el("div", { class: "plan" });
  b.append(el("p", { class: "goal" }, `<b>Goal.</b> ${p.goal}`));
  b.append(el("p", { class: "timing" }, `<b>Duration:</b> ${Math.round(p.durS * 1000) / 1000} s shown · ${p.durNote}`));
  b.append(dope(p));
  return b;
}

/* ================================================================================================
 * Family cards
 * ================================================================================================ */
interface CardDef {
  readonly fam: Family;
  readonly title: string;
  readonly weapons: readonly string[];
  readonly hasB: boolean;
  readonly note: string;
}
const CARDS: readonly CardDef[] = [
  { fam: "pistol", title: "1 · Pistol", weapons: ["pistol"], hasB: true, note: "PS-A two hands, arms out (the TV stance a civilian copies) · PS-B one hand, the free hand up at the chest." },
  { fam: "rifle", title: "2 · Two-handed gun: Assault Rifle, Shotgun, Hunting Rifle", weapons: ["assault_rifle", "shotgun", "hunting_rifle"], hasB: true, note: "LG-A shouldered: bladed torso, cheek on the stock · LG-B pulled in, square to the threat (low ready). The three weapons share one set of arms pictures; the pump and the lever are their own keys." },
  { fam: "smg", title: "2 · Two-handed gun: SMG", weapons: ["smg"], hasB: true, note: "The SMG is short: its support hand sits 0.3 r further back, so it has its own set (LG-A / LG-B as above)." },
  { fam: "machete", title: "3 · Melee: Machete", weapons: ["machete"], hasB: false, note: "One-handed: forehand then backhand (chained swings alternate: no recovery between them). The free hand stays up, fending." },
  { fam: "axe", title: "3 · Melee: Fire Axe", weapons: ["fire_axe"], hasB: false, note: "Two hands on the haft. The sim hits on the first tick, so the guard is the windup." },
  { fam: "chainsaw", title: "4 · Chainsaw", weapons: ["chainsaw"], hasB: false, note: "Leans into the cut with the running-chain picture and today's shake." },
  { fam: "flame_ft", title: "5 · Flamethrower", weapons: ["flamethrower"], hasB: false, note: "The face turns from the heat; the reload cranks the valve on the back tanks (the tanks become their own picture)." },
  { fam: "flame_gt", title: "5 · Gas torch", weapons: ["gas_torch"], hasB: false, note: "The reload unscrews the canister, drops it, screws a new one on." },
  { fam: "launcher", title: "6 · Grenade Launcher", weapons: ["grenade_launcher"], hasB: false, note: "The heaviest kick; the reload loads four rounds one by one into the drum." },
];
function lookButtons(onPick: (i: number) => void, cur: () => number): HTMLElement {
  const box = el("div", { class: "looks", role: "group", "aria-label": "Look" });
  LOOKS.forEach((L, i) => {
    const b = el("button", { type: "button", title: L.why, "aria-pressed": String(i === cur()) }, `${L.id} ${L.name}`);
    b.onclick = (): void => {
      onPick(i);
      for (const x of Array.from(box.children)) x.setAttribute("aria-pressed", String(x === b));
    };
    box.append(b);
  });
  return box;
}
function seg<T extends string>(label: string, opts: readonly (readonly [T, string])[], cur: T, on: (v: T) => void): HTMLElement {
  const box = el("div", { class: "seg", role: "group", "aria-label": label });
  box.append(el("span", {}, label));
  for (const [v, name] of opts) {
    const b = el("button", { type: "button", "aria-pressed": String(v === cur) }, name);
    b.onclick = (): void => {
      on(v);
      for (const x of Array.from(box.querySelectorAll("button"))) x.setAttribute("aria-pressed", String(x === b));
    };
    box.append(b);
  }
  return box;
}
function momentsRow(p: Plan, li: number, take: "A" | "B", downV?: "A" | "B"): HTMLElement {
  const row = el("div", { class: "moments" });
  for (const [t, what] of p.moments) {
    const f = el("figure");
    const s = newStage(150, 120, { pxr: 30, take, li, weapon: p.weapon || "pistol", plan: p, frozen: Math.max(0, t), downV });
    f.append(s.cv, el("figcaption", {}, `${Math.max(0, Math.round(t * 1000) / 1000)} s · ${what}`));
    row.append(f);
  }
  return row;
}
function familyCard(d: CardDef): HTMLElement {
  const card = el("section", { class: "card fam", id: `fam-${d.fam}` });
  card.append(el("h3", {}, `${d.title} <small>${STORY_FAMILY[d.fam]}</small>`));
  card.append(el("p", {}, d.note));
  const st = { weapon: d.weapons[0] as string, action: "reload" as ActionId, li: 0 };
  if (!BAL[st.weapon]?.reloadS) st.action = "fire";
  const ctrl = el("div", { class: "ctrl" });
  card.append(ctrl);
  const sides = el("div", { class: "sides" });
  card.append(sides);
  const planBox = el("div");
  card.append(planBox);
  const momBox = el("div");
  card.append(momBox);
  const takes: ("Now" | "A" | "B")[] = d.hasB ? ["Now", "A", "B"] : ["Now", "A"];
  const ss = takes.map((tk) => {
    const f = el("figure", { class: tk === "Now" ? "now" : "" });
    const s = newStage(320, 220, { take: tk, li: 0, weapon: st.weapon, inset: true, pxr: 56 });
    f.append(s.cv, el("figcaption", {}, tk === "Now" ? "Now (the game today)" : `Take ${tk}`));
    sides.append(f);
    return s;
  });
  const refresh = (): void => {
    for (const s of ss) {
      s.weapon = st.weapon;
      s.li = st.li;
      s.plan = planFor(st.weapon, st.action, s.take === "B" ? "B" : "A");
      s.t = 0;
      s.feet = st.action === "walk" || st.action === "strafe";
    }
    planBox.replaceChildren();
    momBox.replaceChildren();
    const p = planFor(st.weapon, st.action, "A");
    if (p) {
      planBox.append(el("h4", {}, `Action plan · ${WEAPON_NAME[st.weapon as keyof typeof WEAPON_NAME]} · ${ACTION_NAME[st.action]}`), planBlock(p));
      momBox.append(el("h4", {}, "Composed key moments (take A, every element as planned at that moment)"), momentsRow(p, st.li, "A"));
    }
  };
  if (d.weapons.length > 1) ctrl.append(seg("Weapon", d.weapons.map((w) => [w, WEAPON_NAME[w as keyof typeof WEAPON_NAME]] as const), st.weapon, (v) => { st.weapon = v; if (st.action === "reload" && !BAL[v]?.reloadS) st.action = "fire"; refresh(); }));
  const acts: ActionId[] = ["hold", "walk", "strafe", "fire", "reload", "swap"].filter((a) => a !== "reload" || d.weapons.some((w) => BAL[w]?.reloadS)) as ActionId[];
  ctrl.append(seg("Action", acts.map((a) => [a, ACTION_NAME[a]] as const), st.action, (v) => { st.action = v; refresh(); }));
  ctrl.append(lookButtons((i) => { st.li = i; refresh(); }, () => st.li));
  refresh();
  return card;
}
function downedCard(): HTMLElement {
  const card = el("section", { class: "card fam", id: "fam-down" });
  card.append(el("h3", {}, "Downed <small>replaces today's dark tint; the ring and revive zone stay</small>"));
  card.append(el("p", {}, "DN-A sits slumped, knees up, a hand on the wound, the other arm waving on the ring's beat (one wave per two 0.8 s pulses) · DN-B lies on the back, an arm up. Both at game size, at night, next to the pulsing ring and the revive zone. The weapon lies at the right hand."));
  const st = { action: "downed" as "downed" | "downedLate" | "revive", li: 0, weapon: "assault_rifle" };
  const ctrl = el("div", { class: "ctrl" });
  card.append(ctrl);
  const sides = el("div", { class: "sides" });
  card.append(sides);
  const planBox = el("div");
  card.append(planBox);
  const defs: [("Now" | "A"), "A" | "B", string][] = [["Now", "A", "Now (dark tint)"], ["A", "A", "DN-A sit and wave"], ["A", "B", "DN-B lie, arm up"]];
  const ss = defs.map(([tk, v, name]) => {
    const f = el("figure", { class: tk === "Now" ? "now" : "" });
    const s = newStage(320, 220, { take: tk, li: 0, weapon: st.weapon, inset: true, pxr: 52, downV: v });
    f.append(s.cv, el("figcaption", {}, name));
    sides.append(f);
    return s;
  });
  const refresh = (): void => {
    for (const s of ss) {
      s.li = st.li;
      s.weapon = st.weapon;
      s.plan = downPlan(st.action, s.downV ?? "A");
      s.t = 0;
    }
    planBox.replaceChildren(el("h4", {}, `Action plan · ${ACTION_NAME[st.action]}`), planBlock(downPlan(st.action, "A")), el("h4", {}, "Composed key moments (DN-A)"), momentsRow(downPlan(st.action, "A"), st.li, "A", "A"));
  };
  ctrl.append(seg("State", [["downed", "Downed"], ["downedLate", "Last 5 s"], ["revive", "Being revived → up"]] as const, st.action, (v) => { st.action = v; refresh(); }));
  ctrl.append(lookButtons((i) => { st.li = i; refresh(); }, () => st.li));
  refresh();
  return card;
}

/* ================================================================================================
 * Action player
 * ================================================================================================ */
function player(): HTMLElement {
  const box = el("section", { class: "card", id: "player" });
  box.append(el("h3", {}, "Action player <small>real time, exactly as planned</small>"));
  box.append(el("p", {}, "Pick a weapon, an action and a size. The three columns run the same plan: today's game, take A, take B (where a B exists). The bottom row shows the four looks at game size (36 px per metre)."));
  const st = { weapon: "assault_rifle", action: "reload" as ActionId | "downed" | "downedLate" | "revive", zoom: 2.4, li: 0 };
  const ctrl = el("div", { class: "ctrl" });
  box.append(ctrl);
  const big = el("div", { class: "sides" });
  box.append(big);
  const row = el("div", { class: "sides four" });
  box.append(row);
  const scrub = el("input", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Time" }) as HTMLInputElement;
  const tlab = el("span", { class: "tlab" }, "");
  const mk = (tk: "Now" | "A" | "B", cap: string): Stage => {
    const f = el("figure", { class: tk === "Now" ? "now" : "" });
    const s = newStage(320, 240, { take: tk, pxr: GAME_PXR * st.zoom });
    f.append(s.cv, el("figcaption", {}, cap));
    big.append(f);
    return s;
  };
  const S = [mk("Now", "Now"), mk("A", "Take A"), mk("B", "Take B (A where no B)")];
  const R4 = LOOKS.map((L, i) => {
    const f = el("figure");
    const s = newStage(160, 110, { take: "A", li: i, pxr: GAME_PXR, slot: i });
    f.append(s.cv, el("figcaption", {}, `${L.id} ${L.name} · game size`));
    row.append(f);
    return s;
  });
  const isDown = (a: string): a is "downed" | "downedLate" | "revive" => a === "downed" || a === "downedLate" || a === "revive";
  const refresh = (): void => {
    for (const s of [...S, ...R4]) {
      s.weapon = st.weapon;
      if (S.includes(s)) {
        s.li = st.li;
        s.pxr = GAME_PXR * st.zoom;
      }
      const take = s.take === "B" ? "B" : "A";
      s.downV = take;
      s.plan = isDown(st.action) ? downPlan(st.action, take) : planFor(st.weapon, st.action, take) ?? planFor(st.weapon, "fire", take);
      s.t = 0;
      s.feet = st.action === "walk" || st.action === "strafe";
    }
  };
  const ws = el("select", { "aria-label": "Weapon" }) as HTMLSelectElement;
  for (const w of WEAPONS) ws.append(el("option", { value: w }, WEAPON_NAME[w]));
  ws.value = st.weapon;
  ws.onchange = (): void => {
    st.weapon = ws.value;
    refresh();
  };
  const as = el("select", { "aria-label": "Action" }) as HTMLSelectElement;
  for (const a of ["hold", "walk", "strafe", "fire", "reload", "swap", "downed", "downedLate", "revive"] as const) as.append(el("option", { value: a }, ACTION_NAME[a]));
  as.value = st.action;
  as.onchange = (): void => {
    st.action = as.value as ActionId;
    refresh();
  };
  ctrl.append(el("label", {}, "Weapon "), ws, el("label", {}, "Action "), as);
  ctrl.append(seg("Speed", [["1", "1×"], ["0.5", "½×"], ["0.25", "¼×"]] as const, "1", (v) => (speed = Number(v))));
  ctrl.append(seg("Size", [["1", "game 36 px/m"], ["2.4", "zoom 2.4×"], ["4", "zoom 4×"]] as const, "2.4", (v) => { st.zoom = Number(v); refresh(); }));
  ctrl.append(seg("Flash at", [["game", "game point (today)"], ["drawn", "drawn muzzle (MF-A)"]] as const, "game", (v) => (muzzleAt = v)));
  ctrl.append(lookButtons((i) => { st.li = i; refresh(); }, () => st.li));
  const pb = el("button", { type: "button", class: "play" }, playing ? "Pause" : "Play");
  pb.onclick = (): void => {
    playing = !playing;
    pb.textContent = playing ? "Pause" : "Play";
  };
  const tl = el("div", { class: "ctrl" });
  tl.append(pb, scrub, tlab);
  box.append(tl);
  scrub.oninput = (): void => {
    playing = false;
    pb.textContent = "Play";
    for (const s of [...S, ...R4]) s.t = ((s.plan?.durS ?? 1) * Number(scrub.value)) / 1000;
  };
  setInterval(() => {
    const s = S[1] as Stage;
    if (s.plan) tlab.textContent = `${s.t.toFixed(2)} / ${s.plan.durS.toFixed(2)} s`;
  }, 100);
  refresh();
  return box;
}

/* ================================================================================================
 * Night street stills: 4 survivors, 4 looks, stage 3 rain and stage 5 dark
 * ================================================================================================ */
function nightStill(stage: 3 | 5, take: "Now" | "A", scale: number): HTMLCanvasElement {
  const W = 420;
  const H = 260;
  const cv = make(W * DPR * scale, H * DPR * scale);
  cv.style.aspectRatio = `${W} / ${H}`;
  const g = cv.getContext("2d")!;
  g.scale(DPR * scale, DPR * scale);
  const pxr = GAME_PXR;
  g.drawImage(street(cv.width, cv.height, (pxr / R_M) * DPR * scale, stage), 0, 0, W, H);
  if (stage === 3) rain(g, W, H, 0.37, pxr / R_M);
  const who: { li: number; w: string; a: ActionId | "downed"; t: number; x: number; y: number; face: number }[] = [
    { li: 0, w: "assault_rifle", a: "reload", t: 0.62, x: 140, y: 120, face: -0.3 },
    { li: 1, w: "shotgun", a: "fire", t: 0.035, x: 240, y: 90, face: 0.2 },
    { li: 2, w: "fire_axe", a: "fire", t: 0.02, x: 300, y: 170, face: 0.6 },
    { li: 3, w: "pistol", a: "downed", t: 0.4, x: 170, y: 190, face: 2.6 },
  ];
  for (const s of who) {
    const plan = s.a === "downed" ? downPlan("downed", "A") : planFor(s.w, s.a as ActionId, "A");
    const stg: Stage = { cv, w: W, h: H, pxr, take, li: s.li, weapon: s.w, plan, slot: s.li, t: s.t, visible: true, downV: "A" };
    void stg;
    const down = s.a === "downed";
    if (down) reviveZone(g, s.x, s.y, pxr, s.t, false, 0);
    ring(g, s.x, s.y, pxr, s.li, down, s.t * 1000);
    const o: Opts = { pxr, li: s.li, weapon: s.w, take, t: s.t, stage, status: down ? "downed" : "alive", downV: "A" };
    if (take === "Now" || !plan) drawSurvivor(g, s.x, s.y, s.face, null, o);
    else drawSurvivor(g, s.x, s.y, s.face, poseAt(plan, s.t), o);
    if (plan && !down) fxSketch(g, plan, s.t, take === "Now" ? null : poseAt(plan, s.t), s.x, s.y, s.face, pxr);
    // the name in the slot colour (the game's name tag, roughly)
    const col = SLOT_COLORS[s.li] ?? SLOT_COLORS[0];
    g.fillStyle = `#${(col as number).toString(16).padStart(6, "0")}`;
    g.font = "600 9px Inter, sans-serif";
    g.textAlign = "center";
    g.fillText(["Ana", "Bo", "Cy", "Dee"][s.li] as string, s.x, s.y - pxr * 2.1);
    g.textAlign = "start";
  }
  return cv;
}

/* ================================================================================================
 * Decomposition drawer
 * ================================================================================================ */
const WHEN: Readonly<Record<string, string>> = {
  hold: "idle, walk, fire (with the kick), and the frame a reload / swap / revive ends",
  chest: "Pistol reload 0–0.88 s (and a swap's 0.3 s)",
  belt: "reload: while the support hand fetches a mag / shell / round / canister",
  rack: "Pistol reload 0.7–0.82 s",
  cant: "reload start and between loads; a swap's 0.3 s",
  charge: "AR / SMG reload end",
  pump: "Shotgun: 0.26–0.40 s after every shot; reload end",
  lever: "Hunting Rifle: 0.26–0.40 s after every shot; reload end",
  guard: "idle, walk, and 0.24 s after a swing until the next",
  mid: "the first 0.03 s (machete) / 0.05 s (axe) of a swing: the hit frame; the backhand's first 0.03 s",
  end: "the follow-through, until the recovery or the backhand",
  cut: "while the chainsaw runs",
  valveA: "Flamethrower reload (alternating with valveB every 0.38 s)",
  valveB: "Flamethrower reload",
  twistA: "Gas torch reload (unscrew / screw, alternating with twistB)",
  twistB: "Gas torch reload",
  open: "Grenade Launcher reload: between rounds",
  waveA: "downed (alternating with waveB, one wave per 2 ring pulses)",
  waveB: "downed",
  slump: "the last 5 s downed",
  reach: "while someone revives",
};
function diffCanvas(a: HTMLCanvasElement, b: HTMLCanvasElement): { cv: HTMLCanvasElement; changed: number } {
  const w = a.width;
  const h = a.height;
  const da = a.getContext("2d")!.getImageData(0, 0, w, h).data;
  const db = b.getContext("2d")!.getImageData(0, 0, w, h).data;
  const cv = make(w, h);
  const g = cv.getContext("2d")!;
  const out = g.createImageData(w, h);
  let changed = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.abs((da[i] as number) - (db[i] as number)) + Math.abs((da[i + 1] as number) - (db[i + 1] as number)) + Math.abs((da[i + 2] as number) - (db[i + 2] as number)) + Math.abs((da[i + 3] as number) - (db[i + 3] as number));
    const lum = ((da[i] as number) + (da[i + 1] as number) + (da[i + 2] as number)) / 3;
    if (d > 24) {
      changed++;
      out.data.set([255, 0, 255, 255], i);
    } else out.data.set([lum * 0.5, lum * 0.5, lum * 0.5, (da[i + 3] as number) * 0.8], i);
  }
  g.putImageData(out, 0, 0);
  return { cv, changed };
}
/** One composed still of a key (plain, zoomed), for the drawer. */
function keyStill(fam: Family | "down", key: Key, li: number, take: "A" | "B", hl: Elem | null, weapon: string, plain = true): HTMLCanvasElement {
  const W = 300;
  const H = 220;
  const cv = make(W * DPR, H * DPR);
  cv.style.aspectRatio = `${W} / ${H}`;
  const g = cv.getContext("2d")!;
  g.scale(DPR, DPR);
  g.fillStyle = "#1a1f24";
  g.fillRect(0, 0, W, H);
  const pose: PoseNow = { a: key, b: null, mix: 0, tw: key.tw, lean: key.lean, hd: key.hd, hx: key.hx, w: key.w, kick: 0, item: null, noCan: key.noCan === true, running: false, walkM: null, walkDir: 0 };
  drawSurvivor(g, fam === "down" ? W * 0.5 : W * 0.37, H / 2, 0, pose, { pxr: 60, li, weapon, take, t: 0, plain, hl, status: fam === "down" ? "downed" : "alive", downV: take });
  return cv;
}
function drawer(): HTMLElement {
  const box = el("details", { class: "card", id: "drawer" });
  box.append(el("summary", {}, "<b>Decomposition drawer</b>: every baked picture, when it shows, consecutive-frame diffs, element inspector"));
  const st = { fam: "rifle" as Family | "down", li: 0, take: "A" as "A" | "B", hl: null as Elem | null };
  const ctrl = el("div", { class: "ctrl" });
  const body = el("div");
  box.append(ctrl, body);
  const famSel = el("select", { "aria-label": "Pose set" }) as HTMLSelectElement;
  for (const c of CARDS) famSel.append(el("option", { value: c.fam }, c.title));
  famSel.append(el("option", { value: "down" }, "Downed"));
  famSel.value = st.fam;
  const draw = (): void => {
    body.replaceChildren();
    const fam = st.fam;
    const weapon = fam === "down" ? "assault_rifle" : ((CARDS.find((c) => c.fam === fam)?.weapons[0] as string) ?? "pistol");
    const keys = fam === "down" ? (st.take === "B" ? DOWN_KEYS_B : DOWN_KEYS) : familyKeys(fam, st.take);
    body.append(el("h4", {}, "The frames and when each shows (game: one arms picture per key per look; everything else is shared or turned)"));
    const tb = el("table", { class: "tbl" });
    tb.append(el("tr", {}, "<th>Key</th><th>What it is</th><th>When it shows</th><th>Picture (plain, zoomed)</th><th>Relit (game density)</th>"));
    for (const k of keys) {
      const tr = el("tr");
      tr.append(el("td", {}, `<b>${k.id}</b>`), el("td", {}, k.note), el("td", {}, WHEN[k.id] ?? ""));
      const a = el("td");
      const c1 = keyStill(fam, k, st.li, st.take, st.hl, weapon);
      c1.className = "still";
      a.append(c1);
      const b2 = el("td");
      const c2 = keyStill(fam, k, st.li, st.take, null, weapon, false);
      c2.className = "still";
      b2.append(c2);
      tr.append(a, b2);
      tb.append(tr);
    }
    body.append(tb);
    body.append(el("h4", {}, "Consecutive frames, diffed (magenta = changed pixels; only the moving arm and what it carries may change)"));
    const dr = el("div", { class: "moments" });
    for (let i = 0; i + 1 < keys.length; i++) {
      const ka = keys[i] as Key;
      const kb = keys[i + 1] as Key;
      // arms pictures alone (what the game bakes), diffed
      const pa = fam === "down" ? keyStill(fam, ka, st.li, st.take, null, weapon) : armsAlone(st.li, ka);
      const pb = fam === "down" ? keyStill(fam, kb, st.li, st.take, null, weapon) : armsAlone(st.li, kb);
      const d = diffCanvas(pa, pb);
      const f = el("figure");
      d.cv.className = "still";
      f.append(d.cv, el("figcaption", {}, `${ka.id} → ${kb.id}: ${d.changed} px changed${d.changed === 0 ? " · IDENTICAL (bug)" : ""}`));
      dr.append(f);
    }
    body.append(dr);
    body.append(el("p", {}, "Pick an element: it shows in flat cyan in every key above, the rest greyed (check it sits where the brief says, moves with its part, never floats)."));
  };
  const armsAlone = (li: number, k: Key): HTMLCanvasElement => {
    const cv = make(N * 2, N * 2);
    const g = cv.getContext("2d")!;
    g.translate(N * 0.75, N);
    drawArms(g, PXR * 2, lookOf(li), k);
    return cv;
  };
  famSel.onchange = (): void => {
    st.fam = famSel.value as Family | "down";
    draw();
  };
  ctrl.append(famSel);
  ctrl.append(seg("Take", [["A", "A"], ["B", "B"]] as const, "A", (v) => { st.take = v; draw(); }));
  ctrl.append(lookButtons((i) => { st.li = i; draw(); }, () => st.li));
  ctrl.append(seg("Inspect", [["none", "none"], ...ELEMS.map((e) => [e, e] as const)] as const, "none", (v) => { st.hl = v === "none" ? null : (v as Elem); draw(); }));
  let built = false;
  box.addEventListener("toggle", () => {
    if (box.open && !built) {
      built = true;
      draw();
    }
  });
  return box;
}


/* ================================================================================================
 * Layer order (z): the table, per pose, Now, and zoomed contact pairs with cyan on the upper element
 * ================================================================================================ */
const ZWORD: Readonly<Record<string, string>> = { under: "under the weapon", over: "over the weapon", top: "over the torso" };
function layerSection(): HTMLElement {
  const box = el("section", { class: "card", id: "layers" });
  box.append(el("h3", {}, "Layer order <small>bottom → top, seen from straight above</small>"));
  const t1 = el("div", { class: "tblw" });
  t1.innerHTML = `<table class="tbl"><tr><th>#</th><th>Layer</th><th>Place</th><th>Why (what physically lies on what)</th></tr>${LAYER_TABLE.map((r, i) => `<tr><td>${i + 1}</td><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</table>`;
  box.append(t1);
  box.append(el("h4", {}, "Per family and pose key (take A; B keys share their family's rule)"));
  const rows: string[] = [];
  const fams: (Family | "down")[] = ["pistol", "smg", "rifle", "machete", "axe", "chainsaw", "flame_ft", "flame_gt", "launcher", "down"];
  for (const f of fams) {
    const keys = f === "down" ? DOWN_KEYS : KEYS[f];
    const cells = keys.map((k) => `<b>${k.id}</b>: weapon ${weaponZ(f, k) === "over" ? "over" : "under"} the torso · L ${ZWORD[zOf(f, k, "L")]} · R ${ZWORD[zOf(f, k, "R")]}`).join("<br>");
    rows.push(`<tr><td><b>${f === "down" ? "Downed" : CARDS.find((c) => c.fam === f)?.title ?? f}</b></td><td>${cells}</td><td>${Z_WHY[f]}</td></tr>`);
  }
  const t2 = el("div", { class: "tblw" });
  t2.innerHTML = `<table class="tbl"><tr><th>Pose set</th><th>Order per key</th><th>Reason</th></tr>${rows.join("")}</table>`;
  box.append(t2);
  box.append(el("p", {}, "<b>Build effect:</b> a key whose two arms sit on different sides of the weapon bakes two arms pictures (under / over); the view draws torso → arms under → weapon → arms over → arms over the torso → head (shoulder weapons), or arms under → weapon → arms over → torso → … (hip weapons). The weapon picture stays one shared sprite between them."));
  return box;
}
/** One zoomed crop around a body point (r), from a composed still with the inspector on `hl`. */
function pairCrop(fam: Family | "down", key: Key, li: number, weapon: string, hl: Elem, at: readonly [number, number], label: string, upper: string): HTMLElement {
  const PX = 90;
  const W = 120;
  const big = make(PX * 6 * DPR, PX * 6 * DPR);
  const g = big.getContext("2d")!;
  g.scale(DPR, DPR);
  g.fillStyle = "#1a1f24";
  g.fillRect(0, 0, PX * 6, PX * 6);
  const pose: PoseNow = { a: key, b: null, mix: 0, tw: key.tw, lean: key.lean, hd: key.hd, hx: key.hx, w: key.w, kick: 0, item: null, noCan: key.noCan === true, running: false, walkM: null, walkDir: 0 };
  const cx = PX * 3;
  const cy = PX * 3;
  drawSurvivor(g, cx, cy, 0, pose, { pxr: PX, li, weapon, take: "A", t: 0, plain: true, hl, status: fam === "down" ? "downed" : "alive", downV: "A" });
  const cv = make(W * DPR, W * DPR);
  cv.style.width = `${W}px`;
  const cg = cv.getContext("2d")!;
  const sx = (cx + at[0] * PX - W / 2) * DPR;
  const sy = (cy + at[1] * PX - W / 2) * DPR;
  cg.drawImage(big, sx, sy, W * DPR, W * DPR, 0, 0, W * DPR, W * DPR);
  const f = el("figure", { class: "pair" });
  f.append(cv, el("figcaption", {}, `${label}<br><span>cyan = ${upper} (upper)</span>`));
  return f;
}
function pairsDrawer(): HTMLElement {
  const box = el("details", { class: "card", id: "pairs" });
  box.append(el("summary", {}, "<b>Contact pairs, zoomed</b>: hand / weapon, weapon / torso, arm / torso, raised arm / head for every pose key; the upper element in cyan"));
  const st = { fam: "rifle" as Family | "down", li: 0 };
  const ctrl = el("div", { class: "ctrl" });
  const body = el("div");
  box.append(ctrl, body);
  const famSel = el("select", { "aria-label": "Pose set" }) as HTMLSelectElement;
  for (const c of CARDS) famSel.append(el("option", { value: c.fam }, c.title));
  famSel.append(el("option", { value: "down" }, "Downed"));
  famSel.value = st.fam;
  const draw = (): void => {
    body.replaceChildren();
    const fam = st.fam;
    const weapon = fam === "down" ? "assault_rifle" : ((CARDS.find((c) => c.fam === fam)?.weapons[0] as string) ?? "pistol");
    const keys = fam === "down" ? DOWN_KEYS : KEYS[fam];
    for (const k of keys) {
      const row = el("div", { class: "pairs" });
      row.append(el("div", { class: "pk" }, `<b>${k.id}</b><br>${k.note}`));
      if (fam === "down") {
        const hL = handAt(k, k.L);
        const hR = handAt(k, k.R);
        row.append(pairCrop(fam, k, st.li, weapon, "handL", [hL[0] - 0.28, hL[1]], "wound hand / body", "hand"));
        row.append(pairCrop(fam, k, st.li, weapon, "handR", [hR[0] - 0.28, hR[1]], "raised hand / body", "hand"));
        row.append(pairCrop(fam, k, st.li, weapon, "head", [-0.5, 0], "head / body", "head"));
        row.append(pairCrop(fam, k, st.li, weapon, "torso", [-0.2, 0.95], "body / weapon on the ground", "body"));
      } else {
        const wOver = weaponZ(fam, k) === "over";
        for (const side of ["R", "L"] as const) {
          const h = handAt(k, side === "L" ? k.L : k.R);
          const z = zOf(fam, k, side);
          const upHand = z !== "under";
          row.append(pairCrop(fam, k, st.li, weapon, upHand ? (side === "L" ? "handL" : "handR") : "weapon", h, `${side === "L" ? "support" : "trigger / firing"} hand / weapon: ${ZWORD[z]}`, upHand ? "hand" : "weapon"));
        }
        row.append(pairCrop(fam, k, st.li, weapon, wOver ? "weapon" : "torso", [0.62 + k.lean, 0.1], `weapon / torso: weapon ${wOver ? "over" : "under"}`, wOver ? "weapon" : "torso"));
        const sR: [number, number] = [-0.02 * Math.cos(k.tw) - 0.58 * Math.sin(k.tw) + k.lean, -0.02 * Math.sin(k.tw) + 0.58 * Math.cos(k.tw)];
        row.append(pairCrop(fam, k, st.li, weapon, "torso", sR, "arm / torso at the shoulder: under the jacket", "torso"));
        row.append(pairCrop(fam, k, st.li, weapon, "head", [0.12 + k.lean + k.hx, 0], "head / weapon and arms", "head"));
      }
      body.append(row);
    }
  };
  famSel.onchange = (): void => {
    st.fam = famSel.value as Family | "down";
    draw();
  };
  ctrl.append(famSel, lookButtons((i) => { st.li = i; draw(); }, () => st.li));
  let built = false;
  box.addEventListener("toggle", () => {
    if (box.open && !built) {
      built = true;
      draw();
    }
  });
  return box;
}

/* ================================================================================================
 * Numbers
 * ================================================================================================ */
function numbers(): HTMLElement {
  const box = el("section", { class: "card", id: "numbers" });
  box.append(el("h3", {}, "Numbers <small>frames, bake cost, sheets, memory</small>"));
  const out = el("div");
  const btn = el("button", { type: "button", class: "play" }, "Measure (bakes every picture of look L1, ≈ 5–10 s)");
  box.append(el("p", {}, "Counts come from the plan. Bake times are measured here with the game's own relight (`relightCharSteps`, ss 2, 34 px per radius, as 9.13) on this machine's main thread; sheet sizes are each picture's real drawn bounding box, shelf-packed. The game's budget: a landing (main-thread long task) ≤ 6 ms at 1×; a group's bake ≤ 15 s at 4×."), btn, out);
  btn.onclick = async (): Promise<void> => {
    btn.setAttribute("disabled", "");
    out.textContent = "baking…";
    await new Promise((r) => setTimeout(r, 30));
    const rows: string[] = [];
    let perLookFrames = 0;
    let perLookArea = 0;
    const famStats: { fam: string; frames: number; ms: number; area: number }[] = [];
    const t0 = timing.ms;
    for (const c of CARDS) {
      const before = timing.ms;
      const ps = lookPictures(0, c.fam, "A");
      const arms = ps.slice(3);
      const ms = arms.reduce((s, p) => s + p.ms, 0);
      const area = arms.reduce((s, p) => s + (p.bbox.w + 4) * (p.bbox.h + 4), 0);
      famStats.push({ fam: c.title, frames: arms.length, ms, area });
      perLookFrames += arms.length;
      perLookArea += area;
      void before;
      await new Promise((r) => setTimeout(r, 0));
    }
    const dp = downPictures(0, "A");
    const dms = dp.reduce((s, p) => s + p.ms, 0);
    const darea = dp.reduce((s, p) => s + (p.bbox.w + 4) * (p.bbox.h + 4), 0);
    const body = [torsoPic(0, true), torsoPic(0, false), headPic(0)];
    const bms = body.reduce((s, p) => s + p.ms, 0);
    const barea = body.reduce((s, p) => s + (p.bbox.w + 4) * (p.bbox.h + 4), 0);
    const shared = [...WEAPONS.map((w) => weaponPic(w)), weaponPic("chainsaw", { running: true }), weaponPic("gas_torch", { noCan: true }), backPic("flamethrower"), ...(["pmag", "rmag", "shell", "round", "grenade", "canister"] as const).map((i) => itemPic(i)), shoePic()];
    const sms = shared.reduce((s, p) => s + p.ms, 0);
    const all = [...famStats.map((f) => f.ms), dms, bms].reduce((a, b) => a + b, 0);
    const lookFrames = perLookFrames + dp.length + body.length;
    const lookArea = perLookArea + darea + barea;
    const side = Math.ceil(Math.sqrt(lookArea * 1.15) / 64) * 64;
    const sheetW = Math.min(2048, 2 ** Math.ceil(Math.log2(side)));
    const sheetH = Math.min(2048, 2 ** Math.ceil(Math.log2(Math.max(64, (lookArea * 1.15) / sheetW))));
    const allTimes = [...timing.byKind.entries()].map(([k, v]) => `${k}: ${v.length} × ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)} ms (max ${Math.max(...v).toFixed(1)})`);
    rows.push(`<table class="tbl"><tr><th>Pose set</th><th>Arms pictures per look</th><th>Relight, measured (ms, total)</th><th>Packed area (px²)</th></tr>`);
    for (const f of famStats) rows.push(`<tr><td>${f.fam}</td><td>${f.frames}</td><td>${f.ms.toFixed(0)}</td><td>${f.area.toLocaleString()}</td></tr>`);
    rows.push(`<tr><td>Downed (body + 4 arms)</td><td>${dp.length}</td><td>${dms.toFixed(0)}</td><td>${darea.toLocaleString()}</td></tr>`);
    rows.push(`<tr><td>Body: torso with / without pack, head</td><td>3 (today: 2)</td><td>${bms.toFixed(0)}</td><td>${barea.toLocaleString()}</td></tr>`);
    rows.push(`<tr><td><b>Per look, every family</b></td><td><b>${lookFrames}</b></td><td><b>${all.toFixed(0)}</b></td><td><b>${lookArea.toLocaleString()}</b> → one sheet ≈ ${sheetW} × ${sheetH}</td></tr>`);
    rows.push(`<tr><td>Shared (once): ${shared.length} pictures (11 weapons + running saw + torch without canister + tanks + 6 items + shoe)</td><td>—</td><td>${sms.toFixed(0)}</td><td>—</td></tr></table>`);
    const mb = (sheetW * sheetH * 4) / 1048576;
    rows.push(`<ul class="finds">
<li><b>Per look:</b> ${lookFrames} pictures if every family were baked; <b>${body.length + (famStats[0]?.frames ?? 0) + dp.length}</b> at the start (body, the pistol's ${famStats[0]?.frames ?? 0} arms pictures, the downed set); a buy adds its family (2–6 keys). Relight measured here: <b>${(all / lookFrames).toFixed(1)} ms</b> per picture on average (main thread, 1×); in the game this runs in the worker, so it costs no frame time.</li>
<li><b>Landing</b> (the main-thread part, 9.13's B18 path): one picture's pixels into the player's sheet + one texture upload of that sheet. A ${sheetW} × ${sheetH} sheet is ${mb.toFixed(1)} MB per upload; measured below. One picture per frame, as 7.9 / 9.13.</li>
<li><b>Memory, 4 players:</b> ${(4 * mb).toFixed(1)} MB of sheets (RGBA) if all families were baked for all 4; realistic (pistol + 1 bought family + downed): ≈ ${((4 * mb * (body.length + (famStats[0]?.frames ?? 0) + dp.length + (famStats[1]?.frames ?? 0))) / lookFrames).toFixed(1)} MB. Today's two body frames: 4 × 2 × 184² × 4 = ${((4 * 2 * 184 * 184 * 4) / 1048576).toFixed(1)} MB.</li>
<li><b>Full bake of the group:</b> 4 players × the start set ≈ ${((4 * (body.length + (famStats[0]?.frames ?? 0) + dp.length) * all) / lookFrames / 1000).toFixed(1)} s at 1× in the worker (× ≈ 2–3 at 4×), on top of 9.13's 13.7 s at 4×: the bodies already jump the queue; poses land after them.</li>
<li><b>Relight times by kind</b> (this machine): ${allTimes.join(" · ")}.</li></ul>`);
    // landing proxy: putImageData of one arms picture into a sheet + a WebGL upload of the sheet
    const sheet = make(sheetW, sheetH);
    const sg = sheet.getContext("2d")!;
    const one = (armsPics(0, "rifle", "A", KEYS.rifle[0] as Key)[0] as { base: HTMLCanvasElement }).base;
    const px = one.getContext("2d")!.getImageData(0, 0, one.width, one.height);
    const glc = make(4, 4).getContext("webgl");
    const lands: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = performance.now();
      sg.putImageData(px, (i * 97) % (sheetW - one.width), 0);
      if (glc) {
        const tex = glc.createTexture();
        glc.bindTexture(glc.TEXTURE_2D, tex);
        glc.texImage2D(glc.TEXTURE_2D, 0, glc.RGBA, glc.RGBA, glc.UNSIGNED_BYTE, sheet);
        glc.finish();
        glc.deleteTexture(tex);
      }
      lands.push(performance.now() - a);
    }
    lands.sort((a, b) => a - b);
    rows.push(`<p><b>Landing measured here</b> (put one picture + upload the ${sheetW} × ${sheetH} sheet${glc ? " through WebGL" : " (no WebGL here: put only)"}): median <b>${(lands[6] as number).toFixed(2)} ms</b>, max ${(lands[11] as number).toFixed(2)} ms over 12 landings (budget ≤ 6 ms at 1×). Measured in headless / desktop Chromium; a phone is slower (the 4× column of 9.13 was ≈ 3× the 1× time).</p>`);
    out.innerHTML = rows.join("");
    void t0;
    btn.removeAttribute("disabled");
    btn.textContent = "Measure again";
  };
  return box;
}

/* ================================================================================================
 * Boot
 * ================================================================================================ */
function boot(): void {
  const famBox = $("families");
  for (const c of CARDS) famBox.append(familyCard(c));
  famBox.append(downedCard());
  $("player-slot").append(player());
  const nb = $("night");
  for (const stage of [3, 5] as const) {
    for (const take of ["Now", "A"] as const) {
      const f = el("figure", { class: take === "Now" ? "now" : "" });
      f.append(nightStill(stage, take, 1), el("figcaption", {}, `Stage ${stage} ${stage === 3 ? "rain" : "dark"} · ${take === "Now" ? "Now" : "Take A"} · game size`));
      nb.append(f);
    }
  }
  const nz = $("night-zoom");
  for (const take of ["Now", "A"] as const) {
    const f = el("figure", { class: take === "Now" ? "now" : "" });
    f.append(nightStill(3, take, 2), el("figcaption", {}, `Stage 3 · ${take === "Now" ? "Now" : "Take A"} · 2× (game size × 2)`));
    nz.append(f);
  }
  $("layers-slot").append(layerSection(), pairsDrawer());
  $("drawer-slot").append(drawer());
  $("numbers-slot").append(numbers());
  const pp = $("pause");
  pp.textContent = playing ? "Pause all" : "Play all";
  pp.onclick = (): void => {
    playing = !playing;
    pp.textContent = playing ? "Pause all" : "Play all";
  };
  $("loading").remove();
  requestAnimationFrame(loop);
}
// the "Now" bake (the game's own, ≈ 2–3 s) first, after the first paint
setTimeout(() => {
  bootNow();
  boot();
}, 30);
void SWAP_S;
void DOWNED_S;
void PULSE_S;
void KEYS_B;
