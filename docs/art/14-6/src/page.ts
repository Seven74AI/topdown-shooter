/** Story 14.6: the turrets' action plan page. Lit pictures and measurements are baked in (`window.DATA`, build.mjs). */
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { buildingIconUrl } from "../../../../apps/client/src/render/city/buildIcons";
import { at, type Group } from "../../14-5/src/kit";
import type { Hurt } from "./basic";
import type { Rect, Sheet } from "./bake";
import { arrows, basicIcon, smartIcon, upgradeIcon } from "./icons";
import { ACTIONS, AT, BITES, DIE_AT, LEN, NUM, PLACE_AT, TARGET, UP_AT, brassAt, c01, looksOf, piecesAt, planAt, shotsOf, type ActionId, type LookId, type Part, type PartId, type PlanState } from "./plan";
import { LOOK, MOUNT, PART, STACK, turn, turret } from "./smart";
import { AGREED, FAULTS, GOAL, LAYERS, MOMENTS, PROPOSALS, TIMING, lanes, type Lane } from "./words";

interface Cover { worst: number; mean: number; front: number; headWorst: number; headMean: number; reach: number }
const DATA = (window as unknown as { DATA: { sheets: Record<string, Sheet>; light: Record<string, number[]>; cover: { out: Record<string, Cover>; bad: number; bar: { now: number; edge: number; new: number } }; close: { m: number; out: Record<string, string> }; glow: { url: string; m: number }[]; people: { survivors: string[] }; foes: { walker: string[]; biter: string[]; calm: string; warn: string }; ground: string; flash: string[] } }).DATA;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector(s) as T;
const D = Math.PI / 180, TAU = Math.PI * 2, STEP = TAU / NUM.angles;
const CYAN = "111,227,255";
const DPR = (): number => Math.min(2, window.devicePixelRatio || 1);
const img = async (u: string): Promise<HTMLImageElement> => { const i = new Image(); i.src = u; await i.decode(); return i; };
type Lit = { im: HTMLImageElement; rects: readonly Rect[]; rm: number };
const S: Record<string, Lit> = {};
const I = {} as { glow: HTMLImageElement[]; surv: HTMLImageElement; walker: HTMLImageElement[]; biter: HTMLImageElement[]; calm: HTMLImageElement; warn: HTMLImageElement; ground: HTMLImageElement; flash: HTMLImageElement[]; close: Record<string, HTMLImageElement> };

/* ---------------------------------------------------------------- one turret, from the baked pictures */

/** Picture nearest to angle `a`, round (x, y); the last few degrees turn the picture itself. */
function put(g: G, key: string, a: number, x = 0, y = 0): void {
  const s = S[key]!;
  const n = s.rects.length;
  const i = n === 1 ? 0 : ((Math.round(a / STEP) % n) + n) % n;
  const [sx, sy, w, h, ox, oy] = s.rects[i]!;
  g.save();
  g.translate(x, y);
  if (n > 1) g.rotate(a - Math.round(a / STEP) * STEP);
  g.drawImage(s.im, sx, sy, w, h, ox, oy, w / s.rm, h / s.rm);
  g.restore();
}
function shine(g: G, i: number, x: number, y: number, a: number, k: number): void {
  if (k <= 0) return;
  const m = DATA.glow[i]!.m;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.globalAlpha *= k;
  g.translate(x, y);
  g.rotate(a);
  g.drawImage(I.glow[i]!, -m / 2, -m / 2, m, m);
  g.restore();
}
function machine(g: G, look: LookId, part: Part, s: PlanState): void {
  const h = s.hurt;
  if (s.broken >= 0) { wreck(g, look, part, s); return; }
  const [px, py] = s.pin;
  const [bx, by] = turn(s.gun, -0.08, -0.08); // where the bracket is bolted
  for (const l of STACK[look]) {
    if (l === "base") put(g, `${look}base${h}`, 0);
    else if (l === "mount") put(g, `${look}mount${h}`, s.gun);
    else if (l === "gun") put(g, `${look}gun0`, s.gun, -Math.cos(s.gun) * s.kick, -Math.sin(s.gun) * s.kick);
    else if (part === -1) continue;
    else if (l === "cable") { if (s.plugged) put(g, `${look}cable0`, s.gun); }
    else if (s.arm > 0) { const k = 1 - s.arm; g.save(); g.globalAlpha *= c01(s.arm * 3); put(g, `${look}arm0`, s.gun, (bx - px) * k, (by - py) * k); g.restore(); }
  }
  if (part === -1 || s.partLift < 0) return;
  put(g, `part${part}/${h}`, s.brain, px, py - s.partLift);
  shine(g, part * 2 + (h === 2 ? 1 : 0), px, py, s.brain, s.light);
}
/** Base in two halves, gun and cover off the pivot, part off its bracket. */
function wreck(g: G, look: LookId, part: Part, s: PlanState): void {
  const p = piecesAt(s.gun, s.broken);
  g.save();
  g.globalAlpha *= s.wreck;
  for (const q of [-1, 1]) {
    g.save();
    g.translate(p.gap * q, p.gap * q * 0.35);
    g.rotate(q * p.gap * 0.9);
    g.beginPath(); // a jagged break
    const jag = [[0.03, -1.2], [0.03, -0.32], [-0.05, -0.2], [0.05, -0.06], [-0.04, 0.1], [0.04, 0.24], [-0.02, 0.36], [-0.02, 1.2]];
    g.moveTo(q * 1.2, -1.2);
    for (const [x, y] of jag) g.lineTo(x!, y!);
    g.lineTo(q * 1.2, 1.2);
    g.clip();
    put(g, `${look}base2`, 0);
    g.restore();
  }
  const [gx, gy, ga] = p.gun;
  for (const l of STACK[look]) if (l === "mount") put(g, `${look}mount2`, ga, gx, gy); else if (l === "gun") put(g, `${look}gun0`, ga, gx, gy); else if (l === "arm" && part !== -1) put(g, `${look}arm0`, ga, gx, gy);
  if (part !== -1) put(g, `part${part}/2`, p.part[2], p.part[0], p.part[1]);
  g.restore();
}
/** The first proposal: the part on the gun's axis. */
function old(g: G, look: LookId, part: PartId, gun: number, brain: number): void {
  for (const l of STACK[look]) if (l !== "arm" && l !== "cable") put(g, `${look}${l}0`, l === "base" ? 0 : gun);
  put(g, `old${part}`, brain);
  shine(g, 4 + part, 0, 0, brain, 1);
}
const still = (gun: number, brain: number, o: Partial<PlanState> = {}): PlanState => ({ ...planAt(0, 0, "idle", 0), gun, brain, pin: turn(gun, ...MOUNT), light: 1, ...o });

/* ---------------------------------------------------------------- the scene: one moment of the plan */

interface View { w: number; h: number; pxm: number; cx?: number; cy?: number; others?: boolean }
function size(cv: HTMLCanvasElement, V: View): G {
  const d = DPR();
  const pw = Math.round(V.w * d), ph = Math.round(V.h * d);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const g = cv.getContext("2d") as G;
  g.imageSmoothingQuality = "high";
  const m = V.pxm * d;
  g.setTransform(m, 0, 0, m, pw / 2 - (V.cx ?? 0) * m, ph / 2 - (V.cy ?? 0) * m);
  return g;
}
function street(g: G, V: View): void {
  const t = 5, cx = V.cx ?? 0, cy = V.cy ?? 0;
  const x0 = cx - V.w / V.pxm / 2, y0 = cy - V.h / V.pxm / 2;
  for (let y = Math.floor(y0 / t) * t; y < y0 + V.h / V.pxm; y += t) for (let x = Math.floor(x0 / t) * t; x < x0 + V.w / V.pxm; x += t) g.drawImage(I.ground, x, y, t + 0.02, t + 0.02);
}
function sprite(g: G, i: HTMLImageElement, x: number, y: number, half: number): void {
  const m = g.getTransform().a;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 0.07 * m; g.shadowOffsetX = 0.07 * m; g.shadowOffsetY = 0.1 * m;
  g.drawImage(i, x - half, y - half, 2 * half, 2 * half);
  g.restore();
}
function bar(g: G, hp: number, y: number): void {
  const { w, h } = NUM.bar;
  g.fillStyle = "rgba(26,26,26,0.85)";
  g.fillRect(-w / 2, y - h / 2, w, h);
  g.fillStyle = hp > 0.6 ? "#7cc544" : hp > 0.3 ? "#e0b030" : "#d84a32";
  g.fillRect(-w / 2 + 0.02, y - h / 2 + 0.02, (w - 0.04) * hp, h - 0.04);
}
const spray = (i: number, n: number): number => { const v = Math.sin(i * 91.7 + n * 47.3) * 43758.5; return v - Math.floor(v); };
function chips(g: G, x: number, s: number, n: number, seed: number, r: number): void {
  if (x < 0 || x > s + 0.5) return;
  const k = 1 - (1 - c01(x / s)) ** 2;
  g.save();
  g.globalAlpha *= 1 - c01((x - s) / 0.5);
  for (let i = 0; i < n; i++) {
    const a = spray(i, seed) * TAU, d = 0.28 + (0.2 + r * spray(i, seed + 1)) * k;
    g.save();
    g.translate(Math.cos(a) * d, Math.sin(a) * d - 0.5 * k * (1 - k));
    g.rotate(spray(i, seed + 2) * 6 + k * 7);
    g.fillStyle = i % 3 ? "#4d3a28" : "#69737b";
    g.fillRect(-0.045, -0.013, 0.05 + 0.05 * spray(i, seed + 3), 0.026);
    g.restore();
  }
  g.restore();
}
function dust(g: G, x: number, s: number, n: number, reach: number, a0: number): void {
  if (x < 0 || x > s) return;
  const k = x / s;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.7 * spray(i, 3)) / n) * TAU, d = 0.42 + reach * (0.6 + 0.6 * spray(i, 4)) * (1 - (1 - k) ** 2);
    const px = Math.cos(a) * d, py = Math.sin(a) * d, r = (0.24 + 0.3 * k) * (0.75 + 0.5 * spray(i, 5));
    const q = g.createRadialGradient(px, py, 0, px, py, r);
    q.addColorStop(0, `rgba(118,112,104,${a0 * (1 - k)})`);
    q.addColorStop(1, "rgba(150,140,126,0)");
    g.fillStyle = q;
    g.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
}
function scene(cv: HTMLCanvasElement, V: View, look: LookId, part0: Part, a: ActionId, t: number): void {
  const part: Part = a === "upgrade" && part0 === -1 ? 0 : part0;
  const s = planAt(look, part, a, t);
  const g = size(cv, V);
  const shots = shotsOf(a);
  street(g, V);
  const cases = shots.map((q, i) => brassAt(q, i, t));
  const brass = (air: boolean): void => {
    for (const b of cases) if (b && b.k < 1 === air) {
      g.save();
      g.globalAlpha = b.a;
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(-0.03, -0.005, 0.068, 0.028);
      g.fillStyle = "#c79a3f"; g.fillRect(-0.034, -0.012, 0.068, 0.024);
      g.fillStyle = "#f0d08a"; g.fillRect(-0.03, -0.01, 0.05, 0.008);
      g.restore();
    }
  };
  brass(false);
  // dust comes out from under the turret
  if (a === "place") dust(g, s.landed, 0.4, 12, 0.55, 0.5);
  if (s.broken >= 0) dust(g, s.broken, 0.6, 14, 0.65, 0.55);
  if (s.there) {
    g.save();
    g.translate(s.jolt[0], s.jolt[1] - s.lift);
    machine(g, look, part, s);
    g.restore();
  } else { // today's coloured square
    g.fillStyle = "rgba(124,197,68,0.28)"; g.strokeStyle = "rgba(124,197,68,0.95)"; g.lineWidth = 0.04;
    g.fillRect(-0.5, -0.5, 1, 1); g.strokeRect(-0.5, -0.5, 1, 1);
  }
  if (a === "upgrade" && s.upgraded >= 0 && s.upgraded < NUM.upgrade.bandS) { // today's band and glint
    const x = s.upgraded, k = 1.3 - 0.3 * c01(x / 0.15);
    g.save();
    g.globalAlpha = x < 0.2 ? 1 : 1 - (x - 0.2) / 0.25;
    g.strokeStyle = "#8fb4d0"; g.lineWidth = 0.07;
    g.strokeRect(-0.54 * k, -0.54 * k, 1.08 * k, 1.08 * k);
    g.restore();
  }
  if (a === "damage" && s.step >= 0) chips(g, s.step, NUM.hurt.chipsS, 9, t >= 3.4 ? 5 : 2, 0.45);
  if (s.broken >= 0) { g.save(); g.globalAlpha = s.wreck; chips(g, Math.min(s.broken, NUM.destroy.chipsS), NUM.destroy.chipsS, 16, 9, 0.75); g.restore(); }
  brass(true);
  if (V.others) {
    if (a === "target" || a === "fire") sprite(g, I.walker[0]!, ...AT.walker, 1.55 * 0.35);
    if (a === "target") sprite(g, t > TARGET.chosen1 - 0.05 && t < TARGET.back ? I.warn : I.calm, ...AT.screamer, 1.7 * 0.35);
    if (a === "damage" || a === "destroy") {
      const b = BITES.filter((q) => q[0] <= t + 0.12).pop();
      const x = a === "destroy" || !b ? 9 : Math.abs(t - b[0]);
      const k = 0.09 * Math.max(0, 1 - x / 0.14);
      sprite(g, I.biter[Math.floor(((t / 1.6) % 1) * 10)]!, AT.biter[0] + k, AT.biter[1] - k * 0.43, 1.55 * 0.35);
    }
    sprite(g, I.surv, -2.6, 1.9, 2.4 * 0.4);
  }
  for (const q of shots) { // bullets, then the flash
    const x = t - q.t;
    if (x < 0 || x > 0.25) continue;
    const c = Math.cos(q.a), n = Math.sin(q.a);
    const far = 0.75 + x * 40;
    const end = Math.max(0.9, q.dist - 0.25);
    if (far - 0.7 < end) {
      const r1 = Math.min(end, far), r0 = Math.max(0.75, Math.min(end, far - 0.7));
      g.strokeStyle = `rgba(${CYAN},0.95)`; g.lineWidth = 0.05; g.lineCap = "round";
      g.beginPath(); g.moveTo(c * r0, n * r0); g.lineTo(c * r1, n * r1); g.stroke();
    }
    g.save();
    g.globalCompositeOperation = "lighter";
    const [mx, my] = [c * 0.72, n * 0.72]; // on the bullet's line, as in the game
    if (x < NUM.poolS) { const p = g.createRadialGradient(mx, my, 0, mx, my, 0.9); p.addColorStop(0, `rgba(${CYAN},${0.38 * (1 - x / NUM.poolS)})`); p.addColorStop(1, `rgba(${CYAN},0)`); g.fillStyle = p; g.fillRect(mx - 0.9, my - 0.9, 1.8, 1.8); }
    if (x < NUM.flashS) { g.translate(mx, my); g.rotate(q.a); g.drawImage(I.flash[Math.min(2, Math.floor(x / (NUM.flashS / 3)))]!, -0.6, -0.3, 1.2, 0.6); }
    g.restore();
  }
  if (s.hp < 1) bar(g, s.hp, NUM.bar.y);
}

/* ---------------------------------------------------------------- widgets */

function seg<T extends string | number>(host: HTMLElement, items: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void): () => void {
  const paint = (): void => {
    for (const b of host.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset["v"] === String(get())));
  };
  host.innerHTML = "";
  for (const [v, l] of items) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = l;
    b.dataset["v"] = String(v);
    b.onclick = () => { set(v); paint(); };
    host.append(b);
  }
  paint();
  return paint;
}
const LOOKS = LOOK.map((l, i) => [i as LookId, `${l.code} ${l.name}`] as const);
const PARTS = PART.map((l, i) => [i as PartId, `${l.code} ${l.name}`] as const);
const combo = (l: LookId, p: PartId): string => `${LOOK[l].code} ${LOOK[l].name} + ${PART[p].code} ${PART[p].name}`;
function figure(w: number, h: number, caption: string, draw: (c: HTMLCanvasElement) => void, natural = false): HTMLElement {
  const f = document.createElement("figure");
  const c = document.createElement("canvas");
  draw(c);
  c.style.aspectRatio = `${w}/${h}`;
  if (natural) { c.style.width = `${w}px`; c.style.height = `${h}px`; }
  f.append(c);
  f.insertAdjacentHTML("beforeend", `<figcaption>${caption}</figcaption>`);
  return f;
}
const pc = (x: number): string => (x < 0.0005 ? "0\u00a0%" : x < 0.01 ? "under 1\u00a0%" : `${Math.round(x * 100)}\u00a0%`);

/* ---------------------------------------------------------------- the new place */

const GAMEM = 1.72;
/** Game size: basic, then the smart turret at four angles. */
function row(cv: HTMLCanvasElement, look: LookId, part: PartId, now: boolean): void {
  const V: View = { w: 5 * GAMEM * 36, h: 2 * 36, pxm: 36 };
  const g = size(cv, V);
  street(g, V);
  const A = [[-20, -70], [70, 20], [160, 215], [250, 300]] as const;
  for (let i = 0; i < 5; i++) {
    g.save();
    g.translate((i - 2) * GAMEM, 0);
    const [a, b] = i ? A[i - 1]! : [-20, 0];
    if (!i) machine(g, look, -1, still(a * D, 0));
    else if (now) machine(g, look, part, still(a * D, b * D));
    else old(g, look, part, a * D, b * D);
    g.restore();
  }
}
function newPlace(): void {
  const host = $("#new");
  const m = DATA.close.m;
  for (const l of [0, 1] as const) for (const p of [0, 1] as const) {
    const d = document.createElement("article");
    d.className = "card";
    d.innerHTML = `<h3>${combo(l, p)}</h3>`;
    const pair = document.createElement("div");
    pair.className = "pair";
    for (const now of [0, 1]) pair.append(figure(230, 230, now ? `<b>Now:</b> ${pc(DATA.cover.out[`${l}${p}1`]!.worst)} of the gun hidden at worst` : `First proposal: ${pc(DATA.cover.out[`${l}${p}0`]!.worst)} at worst`, (cv) => {
      const V: View = { w: 230, h: 230, pxm: 230 / m };
      const g = size(cv, V);
      street(g, V);
      g.drawImage(I.close[`${l}${p}${now}`]!, -m / 2, -m / 2, m, m);
      g.globalCompositeOperation = "lighter";
      g.drawImage(I.close[`${l}${p}${now}l`]!, -m / 2, -m / 2, m, m);
      g.globalCompositeOperation = "source-over";
    }));
    d.append(pair);
    for (const now of [false, true]) { const f = figure(5 * GAMEM * 36, 72, now ? "<b>Now, game size:</b> basic, then smart at four angles" : "First proposal, game size", (cv) => row(cv, l, p, now), true); f.style.marginTop = "8px"; d.append(f); }
    host.append(d);
  }
  const Q = { look: 0 as LookId, part: 0 as PartId };
  const sg = $<HTMLInputElement>("#t-gun"), sb = $<HTMLInputElement>("#t-brain");
  const paint = (): void => {
    const a = Number(sg.value) * D, b = Number(sb.value) * D;
    for (const now of [false, true]) {
      const V: View = { w: 320, h: 300, pxm: 175 };
      const g = size($<HTMLCanvasElement>(now ? "#t-now" : "#t-old"), V);
      street(g, V);
      if (now) machine(g, Q.look, Q.part, still(a, b)); else old(g, Q.look, Q.part, a, b);
    }
    $("#t-oldn").textContent = "First proposal";
    $("#t-nown").innerHTML = "<b>Now</b>";
  };
  seg($("#t-look"), LOOKS, () => Q.look, (v) => { Q.look = v; paint(); });
  seg($("#t-part"), PARTS, () => Q.part, (v) => { Q.part = v; paint(); });
  sg.oninput = sb.oninput = paint;
  paint();
  const C = DATA.cover.out;
  $("#t-table").innerHTML = `<table><tr><th></th><th>First, worst</th><th>First, average</th><th>Now, worst</th></tr>${([0, 1] as const).flatMap((l) => ([0, 1] as const).map((p) => `<tr><td>${LOOK[l].code} + ${PART[p].name}</td><td>${pc(C[`${l}${p}0`]!.worst)}</td><td>${pc(C[`${l}${p}0`]!.mean)}</td><td><b>${pc(C[`${l}${p}1`]!.worst)}</b></td></tr>`)).join("")}</table><p class="small" style="margin-top:8px">Camera and dish reach ${Math.round(Math.max(...["001", "011", "101", "111"].map((k) => C[k]!.reach)) * 100)} cm from the middle at most, so they stay inside the turret's square (50 cm). Counting the lid and the shield as well, they hide ${pc(Math.max(...["001", "011", "101", "111"].map((k) => C[k]!.headWorst)))} at worst; it was ${pc(Math.max(...["000", "010", "100", "110"].map((k) => C[k]!.headWorst)))}.</p>`;
}

/* ---------------------------------------------------------------- the player */

const P = { look: 0 as LookId, part: 0 as Part, action: "target" as ActionId, speed: 1, t: 0, play: true };
function player(): void {
  const game = $<HTMLCanvasElement>("#game"), zoom = $<HTMLCanvasElement>("#zoom"), scrub = $<HTMLInputElement>("#scrub"), pb = $<HTMLButtonElement>("#p-play");
  let dirty = true;
  const label = (): void => { pb.textContent = P.play ? "Pause" : "Play"; };
  const restart = (): void => { P.t = 0; scrub.max = String(LEN[P.action]); dirty = true; };
  const none = (): void => { const b = document.querySelector<HTMLButtonElement>('#p-part button[data-v="-1"]')!; b.disabled = P.action === "upgrade"; };
  const segs = [
    seg($("#p-look"), LOOKS, () => P.look, (v) => { P.look = v; dirty = true; }),
    seg<Part>($("#p-part"), [[-1, "basic"], ...PARTS], () => P.part, (v) => { P.part = v; dirty = true; }),
    seg($("#p-action"), ACTIONS.map((x) => [x.id, x.name] as const), () => P.action, (v) => { P.action = v; fix(); restart(); }),
    seg($("#p-speed"), [[1, "1x"], [0.5, "1/2x"], [0.25, "1/4x"]] as const, () => P.speed, (v) => { P.speed = v; }),
  ];
  function fix(): void { if (P.action === "upgrade" && P.part === -1) P.part = 0; none(); segs.forEach((f) => f()); }
  pb.onclick = () => { P.play = !P.play; if (P.play && P.t >= LEN[P.action]) P.t = 0; label(); };
  scrub.oninput = () => { P.play = false; label(); P.t = Number(scrub.value); dirty = true; };
  const paint = (): void => {
    const L = LEN[P.action], tt = Math.min(P.t, L - 1e-4);
    scene(game, { w: Math.floor(game.clientWidth), h: Math.floor(game.clientHeight), pxm: 36, cx: 0.4, cy: -0.6, others: true }, P.look, P.part, P.action, tt);
    const zw = Math.floor(zoom.clientWidth), zh = Math.floor(zoom.clientHeight);
    scene(zoom, { w: zw, h: zh, pxm: Math.min(zw, zh) / 2.3, cy: -0.05, others: true }, P.look, P.part, P.action, tt);
    scrub.value = String(tt);
    $("#p-time").textContent = `${tt.toFixed(2)} s of ${L} s`;
    $("#p-goal").textContent = GOAL[P.action];
    const now = lanes(P.action, P.part).flatMap((l) => l.bars.filter((b) => b[2] && tt >= b[0] && tt < b[1]).map((b) => `${l.part}: ${b[2]}`));
    $("#p-now").textContent = now.join(" · ") || "Nothing moves.";
  };
  let last = performance.now();
  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (P.play) { P.t += dt * P.speed; if (P.t > LEN[P.action] + 0.5 * P.speed) P.t = 0; dirty = true; }
    const r = $("#p-stage").getBoundingClientRect();
    if (dirty && r.bottom > 0 && r.top < innerHeight) { dirty = false; paint(); }
    requestAnimationFrame(tick);
  };
  fix();
  restart();
  requestAnimationFrame(tick);
  addEventListener("resize", () => { dirty = true; });
  (window as unknown as Record<string, unknown>)["__plan"] = { set: (o: Partial<typeof P>) => { Object.assign(P, o); P.play = false; label(); scrub.max = String(LEN[P.action]); fix(); paint(); }, planAt, looksOf, state: P };
}

/* ---------------------------------------------------------------- goal, parts, timeline, key moments */

function dope(a: ActionId): string {
  const L = LEN[a];
  const pct = (t: number): string => `${((t / L) * 100).toFixed(2)}%`;
  const step = L > 3 ? 1 : L > 1.8 ? 0.5 : 0.2;
  const ticks: number[] = [];
  for (let t = 0; t <= L + 1e-6; t += step) ticks.push(t);
  const G = lanes(a, 2);
  const list: Lane[] = a === "idle" ? [{ ...lanes(a, 0)[0]! }, { ...lanes(a, 1)[0]! }, ...G.slice(1)] : [...G];
  return `<div class="ruler">${ticks.map((t, i) => `<i class="${i === 0 ? "first" : t > L - step * 0.4 ? "last" : ""}" style="left:${pct(t)}">${Number(t.toFixed(2))}${i % 2 && ticks.length > 7 ? "" : " s"}</i>`).join("")}</div>${list.map((l) => `<div class="lane"><p><b>${l.part}</b> ${l.job}</p><div class="track">${ticks.map((t) => `<u style="left:${pct(t)}"></u>`).join("")}${l.bars.map((b) => `<span class="${b[3] ? "key" : ""}" style="left:${pct(b[0])};width:${pct(Math.min(b[1], L) - b[0])}">${b[2] && (b[1] - b[0]) / L > 0.022 * b[2].length + 0.03 ? b[2] : ""}</span>`).join("")}${l.bars.length ? "" : "<em>still</em>"}</div></div>`).join("")}`;
}
function planSection(): void {
  for (const a of ACTIONS) {
    const d = document.createElement("article");
    d.className = "card";
    d.innerHTML = `<h3>${a.name}</h3><p class="goal">${GOAL[a.id]}</p><p class="small">${TIMING[a.id]}</p>${dope(a.id)}`;
    for (const [l, p] of [[0, 0], [1, 1]] as const) {
      d.insertAdjacentHTML("beforeend", `<p class="small" style="margin:10px 0 0">${combo(l, p)}</p>`);
      const strip = document.createElement("div");
      strip.className = "strip";
      for (const [t, note] of MOMENTS[a.id]) strip.append(figure(190, 180, `<b>${t.toFixed(2)} s</b> ${note}`, (c) => scene(c, { w: 190, h: 180, pxm: 88, cy: -0.05, others: a.id === "damage" }, l, p, a.id, t)));
      d.append(strip);
    }
    $("#plan").append(d);
  }
}

/* ---------------------------------------------------------------- yes list, bar, icons, faults */

function lists(): void {
  $("#agreed").innerHTML = `<b>Already agreed, unchanged:</b> ${AGREED.join("; ")}.`;
  $("#numbers").innerHTML = PROPOSALS.map((q) => `<div class="card"><h3>${q.title}</h3><table>${q.list.map(([c, t, x]) => `<tr><th>${c}</th><td><b>${t}:</b> ${x}.</td></tr>`).join("")}</table></div>`).join("");
  $("#faults").innerHTML = FAULTS.map((f) => `<li><b>${f.code}:</b> ${f.text}</li>`).join("");
  const B = DATA.cover.bar;
  const list: readonly (readonly [string, number, number, LookId, PartId, number])[] = [
    [`Today, across the middle: hides ${pc(B.now)} of the gun at worst`, 0, 0, 1, 1, 100],
    [`On the lower edge: ${pc(B.edge)} at worst`, 0.43, 90, 0, 0, 100],
    [`<b>Proposed, above:</b> ${pc(B.new)}, even with the gun pointing up`, NUM.bar.y, -90, 1, 1, 100],
    ["<b>Proposed</b>", NUM.bar.y, 150, 0, 0, 100],
    ["<b>Proposed, game size</b>", NUM.bar.y, 20, 0, 1, 36],
  ];
  for (const [cap, y, a, l, p, k] of list) $("#b-strip").append(figure(200, 210, cap, (cv) => { const V: View = { w: 200, h: 210, pxm: k, cy: -0.05 }; const g = size(cv, V); street(g, V); machine(g, l, p, still(a * D, (a - 60) * D, { hurt: 1 })); bar(g, 0.5, y); }));
}
function icons(): void {
  const host = $("#icons");
  const pair = (cap: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): void => {
    const f = document.createElement("figure");
    const r = document.createElement("div");
    r.className = "row";
    f.style.maxWidth = "none";
    for (const k of [1, 3]) {
      const c = document.createElement("canvas");
      c.width = w * k * 2; c.height = h * k * 2;
      c.style.cssText = `width:${w * k}px;height:${h * k}px;background:#2a3036`;
      const g = c.getContext("2d")!;
      g.scale(k * 2, k * 2);
      draw(g);
      r.append(c);
    }
    f.append(r);
    f.insertAdjacentHTML("beforeend", `<figcaption>${cap}</figcaption>`);
    host.append(f);
  };
  pair("Build bar, today", 44, 30, (g) => { if (I_TODAY) g.drawImage(I_TODAY, 0, 0, 44, 30); });
  pair("<b>I1</b> Build bar, basic turret", 44, 30, (g) => basicIcon(g, 44, 30));
  pair("<b>I3</b> Smart turret", 44, 30, (g) => smartIcon(g, 44, 30));
  pair("Upgrade button, today", 28, 28, (g) => arrows(g, 28));
  pair("<b>I2</b> Upgrade button, turret", 28, 28, (g) => upgradeIcon(g, 28));
}
let I_TODAY: HTMLImageElement | null = null;

/* ---------------------------------------------------------------- the checks */

const box = (w: number, h: number): G => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }) as G; };
const shapes = (g: G, d: Group): void => { for (const p of d.parts) p.shape(g); };
/** How much of each group shows, in %. */
function seen(list: readonly Group[]): number[] {
  const n = 200, k = 95;
  const mask = (d: Group): Uint8ClampedArray => { const g = box(n, n); g.setTransform(k, 0, 0, k, n / 2, n / 2); g.fillStyle = g.strokeStyle = "#000"; shapes(g, d); return g.getImageData(0, 0, n, n).data; };
  const over = new Uint8Array(n * n);
  const o: number[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const m = mask(list[i]!);
    let all = 0, vis = 0;
    for (let j = 0; j < over.length; j++) if (m[j * 4 + 3]! > 127) { all++; if (!over[j]) vis++; over[j] = 1; }
    o[i] = Math.round((vis / Math.max(1, all)) * 100);
  }
  return o;
}
const Q = { look: 0 as LookId, part: 0 as Part, hurt: 0 as Hurt, el: "camera" };
function inspector(): void {
  const gun = $<HTMLInputElement>("#i-gun");
  const paint = (): void => {
    const a = Number(gun.value) * D, b = a - 50 * D;
    const list = turret(Q.look, Q.part === -1 ? undefined : Q.part, a, b, Q.hurt);
    if (!list.some((d) => d.name === Q.el)) Q.el = list[list.length - 1]!.name;
    const vis = seen(list);
    const V: View = { w: 230, h: 230, pxm: 125 };
    const words = LAYERS[Q.look];
    const pics = $("#i-pics");
    pics.innerHTML = "";
    pics.append(
      figure(230, 230, "In the game", (cv) => { const g = size(cv, V); street(g, V); machine(g, Q.look, Q.part, still(a, b, { hurt: Q.hurt, light: Q.hurt === 2 ? NUM.light.bad : 1 })); }),
      figure(230, 230, `<b>${words[Q.el]![0]}</b> in cyan`, (cv) => {
        const g = size(cv, V);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#20252a"; g.fillRect(0, 0, cv.width, cv.height); g.restore();
        list.forEach((d, i) => {
          const on = d.name === Q.el;
          g.save(); g.shadowColor = "#0c0e10"; g.shadowBlur = 5;
          const c = on ? "#39d5ee" : `rgb(${[78, 84, 90].map((v) => v + (i % 4) * 14).join(",")})`;
          g.fillStyle = g.strokeStyle = c;
          shapes(g, d);
          g.restore();
        });
      }),
    );
    const tb = $("#i-table");
    tb.innerHTML = "";
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i]!.name;
      const x = document.createElement("button");
      x.type = "button";
      x.setAttribute("aria-pressed", String(n === Q.el));
      x.innerHTML = `<i>${i + 1}</i><span><b>${words[n]![0]}</b> ${words[n]![1]}</span><em>${vis[i]} %</em>`;
      x.onclick = () => { Q.el = n; paint(); };
      tb.append(x);
    }
  };
  const segs = [seg($("#i-look"), LOOKS, () => Q.look, (v) => { Q.look = v; paint(); }),
  seg<Part>($("#i-part"), [[-1, "basic"], ...PARTS], () => Q.part, (v) => { Q.part = v; paint(); }),
  seg<Hurt>($("#i-hurt"), [[0, "whole"], [1, "light damage"], [2, "bad damage"]], () => Q.hurt, (v) => { Q.hurt = v; paint(); })];
  gun.oninput = paint;
  paint();
  (window as unknown as Record<string, unknown>)["__inspect"] = (o: Partial<typeof Q>) => { Object.assign(Q, o); segs.forEach((f) => f()); paint(); };
}
function lightCheck(): string[] {
  const all = Object.entries(DATA.light);
  const wrong = all.filter(([, l]) => Math.min(...l) < 1).map(([k]) => k);
  $("#l-sum").textContent = `${all.reduce((n, [, l]) => n + l.length, 0)} pictures of single parts, each lit from the upper left at its own angle (${NUM.angles} per full turn). ${wrong.length ? `FAULT: ${wrong.join(", ")}` : "In every one, the side towards the light is the brighter one."} Shadows always fall down and to the right.`;
  for (const [l, p] of [[0, 1], [1, 0]] as const) {
    const s = document.createElement("div");
    s.className = "angles";
    for (let i = 0; i < 8; i++) s.append(figure(120, 120, `${i * 45} degrees`, (cv) => { const V: View = { w: 120, h: 120, pxm: 72 }; const g = size(cv, V); street(g, V); machine(g, l, p, still(i * 45 * D, (i * 45 + 60) * D)); }));
    $("#l-strip").append(s);
  }
  return wrong;
}
type Kind = "gun" | "part" | "hurt" | "up";
const KINDS: readonly (readonly [Kind, string])[] = [["part", "Camera or dish turns"], ["gun", "Gun turns"], ["hurt", "Damage"], ["up", "Upgrade"]];
const flat = (look: LookId, part: Part, s: PlanState): ImageData => { const g = box(300, 300); g.fillStyle = "#30353a"; g.fillRect(0, 0, 300, 300); g.setTransform(140, 0, 0, 140, 150, 150); g.imageSmoothingQuality = "high"; machine(g, look, part, s); return g.getImageData(0, 0, 300, 300); };
function frames(kind: Kind, look: LookId, part: PartId): { s: PlanState; part: Part; cap: string }[] {
  const g0 = -20 * D;
  if (kind === "part") return [0, 1, 2, 3, 4].map((i) => ({ part, s: still(g0, -70 * D + i * STEP), cap: `${i * 15} degrees` }));
  if (kind === "gun") return [0, 1, 2, 3, 4].map((i) => ({ part, s: still(g0 + i * STEP, 40 * D), cap: `${i * 15} degrees` }));
  if (kind === "hurt") return ([0, 1, 2] as const).map((h) => ({ part, s: still(g0, -70 * D, { hurt: h, light: h === 2 ? NUM.light.bad : 1 }), cap: ["whole", "light damage", "bad damage"][h]! }));
  return [0, 0.5, 0.75, 0.9, 1.7].map((t) => ({ part, s: planAt(look, part, "upgrade", t), cap: t ? `${(t - UP_AT).toFixed(2)} s after` : "basic" }));
}
/** What changed: share of the turret's pixels, and how far the farthest change is from the pin (m). */
function changes(kind: Kind, look: LookId, part: PartId): { pics: { im: ImageData; cap: string; share: number }[]; far: number } {
  const f = frames(kind, look, part);
  const [px, py] = f[0]!.s.pin;
  let last: ImageData | null = null, far = 0;
  const pics = f.map((x) => {
    const im = flat(look, x.part, x.s);
    const o = new ImageData(new Uint8ClampedArray(im.data), 300, 300);
    let n = 0, body = 0;
    for (let i = 0; i < 90000; i++) {
      const j = i * 4;
      if (Math.abs(im.data[j]! - 48) + Math.abs(im.data[j + 1]! - 53) + Math.abs(im.data[j + 2]! - 58) > 12) body++;
      if (!last) continue;
      const q = Math.abs(im.data[j]! - last.data[j]!) + Math.abs(im.data[j + 1]! - last.data[j + 1]!) + Math.abs(im.data[j + 2]! - last.data[j + 2]!);
      if (q > 60) { n++; far = Math.max(far, Math.hypot(((i % 300) - 150) / 140 - px, (Math.floor(i / 300) - 150) / 140 - py)); o.data[j] = 57; o.data[j + 1] = 213; o.data[j + 2] = 238; }
      else for (let c = 0; c < 3; c++) o.data[j + c] = im.data[j + c]! * 0.6;
    }
    const share = last ? n / body : 0;
    last = im;
    return { im: o, cap: x.cap, share };
  });
  return { pics, far };
}
const SAY: Readonly<Record<Kind, string>> = {
  part: "Only the camera or dish, its light and its shadow change. Gun, cover and foot stay the same, pixel for pixel.",
  gun: "Everything on the turning part goes round together. The foot stays the same.",
  hurt: "The outline breaks at each step, not only the colour. The gun stays the same.",
  up: "Only the new parts and their light appear. The turret under them stays the same.",
};
function changeCheck(): void {
  const C = { kind: "part" as Kind };
  const paint = (): void => {
    const host = $("#c-strip");
    host.innerHTML = "";
    for (const [l, p] of [[0, 0], [1, 1]] as const) { const row = document.createElement("div"); row.className = "strip five"; host.append(row); for (const x of changes(C.kind, l, p).pics) row.append(figure(150, 150, `${x.cap}${x.share ? `, ${Math.round(x.share * 100)} % changed` : ""}`, (cv) => { cv.width = cv.height = 300; cv.getContext("2d")!.putImageData(x.im, 0, 0); })); }
    $("#c-sum").textContent = SAY[C.kind];
  };
  const again = seg($("#c-kind"), KINDS, () => C.kind, (v) => { C.kind = v; paint(); });
  paint();
  (window as unknown as Record<string, unknown>)["__change"] = (k: Kind) => { C.kind = k; again(); paint(); };
}
/** Everything the page claims, checked on the plan itself. */
(window as unknown as Record<string, unknown>)["__checks"] = () => {
  const faults: string[] = [];
  const off = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) / D;
  const info: Record<string, unknown> = {};
  for (const { id } of ACTIONS) for (const part of [-1, 0, 1] as const) {
    let p = planAt(0, part, id, 0), big = 0;
    for (let t = 0.002; t < LEN[id]; t += 0.002) {
      const s = planAt(0, part, id, t);
      big = Math.max(big, shotsOf(id).some((q) => q.t > t - 0.0021 && q.t <= t + 1e-6) ? 0 : off(s.gun, p.gun), off(s.brain, p.brain));
      if (s.pin.some((v, i) => Math.abs(v - turn(s.gun, ...MOUNT)[i]!) > 1e-9)) faults.push(`${id}: part off its bracket`);
      if ([s.kick, s.light, s.hp, s.wreck].some((v) => !(v >= 0 && v <= 1))) faults.push(`${id} ${t}: out of range`);
      p = s;
    }
    if (big > 8) faults.push(`${id}/${part}: jumps ${big.toFixed(1)} degrees in 2 ms`);
    const most = Math.max(...Array.from({ length: 60 }, (_, i) => shotsOf(id).filter((q, j) => brassAt(q, j, (i / 60) * LEN[id])).length));
    if (most > NUM.brass.max) faults.push(`${id}: ${most} cases`);
  }
  if (off(planAt(0, 0, "idle", 0).brain, planAt(0, 0, "idle", 5.999).brain) > 1 || off(planAt(0, 1, "idle", 0).brain, planAt(0, 1, "idle", 5.999).brain) > 2) faults.push("idle does not loop");
  const e = (part: Part, t: number): number => { const s = planAt(0, part, "target", t); return off(s.gun, shotsOf("target").find((q) => q.t >= t - 1e-6)!.a); };
  for (const { id } of ACTIONS) for (const part of [-1, 0, 1] as const) for (const q of shotsOf(id)) if (off(planAt(0, part, id, q.t).gun, q.a) > 0.01) faults.push(`${id}: the shot at ${q.t.toFixed(1)} s does not leave along the barrel`);
  info["jump left for the first shot, with a smart part (degrees)"] = Math.round(e(0, TARGET.shot1 - 0.001) * 10) / 10;
  if (off(planAt(0, 0, "target", TARGET.chosen1 + NUM.part.turnS).brain, planAt(0, 0, "target", 1.5).brain) > 1) faults.push("part not there first");
  if (MOMENTS.place.some((m) => m[0] < PLACE_AT) || MOMENTS.destroy.some((m) => m[0] < DIE_AT)) faults.push("moment before its start");
  let n = [0, 0];
  for (let i = 1; i <= 4000; i++) { const l = looksOf(i); n = [n[0]! + l.look, n[1]! + l.part]; }
  info["share of BT-B / of the dish in 4000 turrets"] = n.map((v) => (v / 4000).toFixed(2));
  let run = 0, most = 0, was = -1;
  for (let i = 1; i <= 400; i++) { const l = looksOf(i); const k = l.look * 2 + l.part; run = k === was ? run + 1 : 1; was = k; most = Math.max(most, run); }
  info["longest run of the same turret"] = most;
  for (const v of n) if (Math.abs(v / 4000 - 0.5) > 0.05) faults.push("not half and half");
  const reach: Record<string, number> = {};
  for (const [l, p] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) for (const k of ["part", "up"] as const) { const f = changes(k, l, p).far; reach[`${k} ${l}${p}`] = Math.round(f * 100) / 100; }
  info["farthest change from the pin (m)"] = reach;
  if (Object.values(reach).some((v) => v > 0.75)) faults.push("something else changed");
  for (const l of [0, 1] as const) for (const p of [undefined, 0, 1] as const) for (const h of [0, 1, 2] as const) for (const d of turret(l, p, 0, 0, h)) if (!LAYERS[l][d.name]) faults.push(`no reason for ${d.name}`);
  faults.push(...lightFaults);
  if (document.documentElement.scrollWidth > innerWidth) faults.push("sideways scroll");
  return { faults, info };
};
let lightFaults: string[] = [];
void at;

/* ---------------------------------------------------------------- start */

async function main(): Promise<void> {
  const [keys, ck] = [Object.keys(DATA.sheets), Object.keys(DATA.close.out)];
  const one = (l: readonly string[]): Promise<HTMLImageElement[]> => Promise.all(l.map(img));
  const today = buildingIconUrl("auto_turret");
  const [sheets, close, glow, walker, biter, flash, rest] = await Promise.all([one(keys.map((k) => DATA.sheets[k]!.url)), one(ck.map((k) => DATA.close.out[k]!)), one(DATA.glow.map((q) => q.url)), one(DATA.foes.walker.slice(0, 1)), one(DATA.foes.biter), one(DATA.flash), one([DATA.people.survivors[0]!, DATA.foes.calm, DATA.foes.warn, DATA.ground, ...(today ? [today] : [])])]);
  keys.forEach((k, i) => { S[k] = { im: sheets[i]!, rects: DATA.sheets[k]!.rects, rm: DATA.sheets[k]!.rm }; });
  Object.assign(I, { glow, walker, biter, flash, surv: rest[0], calm: rest[1], warn: rest[2], ground: rest[3], close: Object.fromEntries(ck.map((k, i) => [k, close[i]!])) });
  I_TODAY = rest[4] ?? null;
  newPlace();
  player();
  planSection();
  lists();
  icons();
  inspector();
  lightFaults = lightCheck();
  changeCheck();
  document.body.dataset["ready"] = "1";
}
void main();
