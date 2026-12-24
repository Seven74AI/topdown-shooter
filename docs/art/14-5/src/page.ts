/** Story 14.5: the side objectives' action plan page. Lit parts and check results are baked in (`window.DATA`, build.mjs). */
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { LAMPW, halo } from "./kit";
import { drawGlow, drawParts, drawPin, drawPool, drawRing, opsOf, type Lib, type Op, type Pic } from "./models";
import { ACTIONS, CODES, CRATE_AT, FRAME, HELD_U, LOOKS, MOVERS, NUM, ORDER, OVER_PEOPLE, PIN_Y, PROPS, SOLID, lenOf, partsAt, planAt, propOf, type ActionId, type Code, type PlanState, type PropId } from "./plan";
import { AGREED, FAULTS, GOAL, IDEA, LAYERS, PNAME, PROPOSALS, STATE_NAMES, lanes, moments, timing } from "./words";

interface Check { code: Code; same: number[]; order: string[]; states: { key: string; seen: { el: string; seen: number }[] }[]; px: number[]; moved: string[]; wrong: string[]; strip: string[]; light: { pic: string; ratio: number; shade: number }[]; pics: number }
type Baked = readonly [string, Pic["at"], string, Pic["shadeAt"]];
const DATA = (window as unknown as { DATA: { parts: Record<Code, Record<string, Baked>>; people: { survivors: string[]; walkers: string[] }; ground: string; checks: Check[] } }).DATA;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector(s) as T;
const TAU = Math.PI * 2;
const DPR = (): number => Math.min(2, window.devicePixelRatio || 1);
const img = (u: string): Promise<HTMLImageElement> => {
  const i = new Image();
  i.src = u;
  return i.decode().then(() => i);
};
const LIB = {} as Record<Code, Lib>;
let GROUND: HTMLImageElement;
let SURV: HTMLImageElement[] = [];
let WALK: HTMLImageElement[] = [];
const lookIdx = (c: Code): number => LOOKS[propOf(c)].findIndex((l) => l.code === c);

/* ---------------------------------------------------------------- the scene: one moment of the plan */

interface View {
  w: number;
  h: number;
  /** css px per metre, and which point of the world (m from the prop) is in the middle. */
  pxm: number;
  cx: number;
  cy: number;
  ring?: boolean;
  people?: boolean;
  walkers?: boolean;
  pin?: boolean;
  solid?: boolean;
  /** Extra drawing on the street, in metres, under the prop. */
  under?: (g: G) => void;
  after?: (g: G) => void;
}
const layer = (): { c: HTMLCanvasElement; get: (w: number, h: number) => G } => {
  const c = document.createElement("canvas");
  return { c, get: (w, h) => {
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext("2d") as G;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    return g;
  } };
};
const BUF = layer();
/** Draws `f` on an empty layer, then puts the layer down: adding light, or fading the prop as one thing. */
function through(g: G, alpha: number, add: boolean, f: (q: G) => void): void {
  if (alpha <= 0) return;
  const q = BUF.get(g.canvas.width, g.canvas.height);
  q.setTransform(g.getTransform());
  q.imageSmoothingQuality = "high";
  if (add) q.globalCompositeOperation = "lighter";
  f(q);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  if (add) g.globalCompositeOperation = "lighter";
  g.drawImage(BUF.c, 0, 0);
  g.restore();
}
function sprite(g: G, i: HTMLImageElement, x: number, y: number, half: number): void {
  const m = g.getTransform().a;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.55)";
  g.shadowBlur = 0.07 * m;
  g.shadowOffsetX = 0.07 * m;
  g.shadowOffsetY = 0.1 * m;
  g.drawImage(i, x - half, y - half, 2 * half, 2 * half);
  g.restore();
}
const HOME: Readonly<Record<PropId, readonly (readonly [number, number, number])[]>> = {
  generator: [[2.4, 2.2, 0], [-2.2, -2.5, 2]],
  truck: [[1.6, 2.6, 0], [-2.2, -2.5, 2]],
  radio: [[2.2, 1.9, 0], [-2.4, -1.6, 2]],
};
/** Where the survivors are: in the ring while it is held, walking out and back in the pause. */
function crowd(p: PropId, a: ActionId, t: number): [number, number, number][] {
  return HOME[p].slice(0, a === "wait" || a === "leave" ? 1 : 2).map(([x, y, i]) => {
    const r0 = Math.hypot(x, y);
    let r = r0;
    if (a === "wait" || a === "leave") r = 5;
    else if (a === "pause") r = Math.min(5, Math.max(r0, t < 4 ? 4 + 4 * (t - 2) : 4 - 4 * (t - 6)));
    const back = a === "pause" && t > 4 && r > r0; // they face the way they walk
    return [(x / r0) * r, (y / r0) * r, back ? (i === 0 ? 3 : 4) : i];
  });
}
function street(g: G, V: View): void {
  const t = 5;
  const x0 = V.cx - V.w / V.pxm / 2;
  const y0 = V.cy - V.h / V.pxm / 2;
  for (let y = Math.floor(y0 / t) * t; y < y0 + V.h / V.pxm; y += t) for (let x = Math.floor(x0 / t) * t; x < x0 + V.w / V.pxm; x += t) g.drawImage(GROUND, x, y, t + 0.02, t + 0.02);
}
function size(cv: HTMLCanvasElement, V: View): G {
  const d = DPR();
  const pw = Math.round(V.w * d);
  const ph = Math.round(V.h * d);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  const g = cv.getContext("2d") as G;
  g.imageSmoothingQuality = "high";
  const m = V.pxm * d;
  g.setTransform(m, 0, 0, m, pw / 2 - V.cx * m, ph / 2 - V.cy * m);
  return g;
}
const pinState = (s: PlanState): Parameters<typeof drawPin>[2] => ({ a: s.pinA, arc: s.arc, white: s.pinWhite, pulse: s.pulse, dim: s.held || s.v > 0 ? 1 : s.next });
/** The marker's place: over the prop, kept inside the view; at the edge with an arrow when the prop itself is off screen. */
function placePin(g: G, V: View, c: Code, s: PlanState): void {
  const hw = V.w / V.pxm / 2 - 0.65;
  const hh = V.h / V.pxm / 2 - 0.65;
  const off = Math.abs(V.cx) > hw + 0.65 || Math.abs(V.cy) > hh + 0.65;
  g.save();
  if (off) {
    const k = Math.min(hw / Math.max(0.001, Math.abs(V.cx)), hh / Math.max(0.001, Math.abs(V.cy)));
    const e = 0.82; // room for the arrow
    g.translate(V.cx - V.cx * k * (1 - (e - 0.65) / hw), V.cy - V.cy * k * (1 - (e - 0.65) / hh));
    drawPin(g, c, pinState(s), Math.atan2(-V.cy, -V.cx));
  } else {
    const y = Math.max(PIN_Y[c], V.cy - hh + 0.75);
    g.translate(Math.max(V.cx - hw, Math.min(V.cx + hw, 0)), Math.min(y, V.cy + hh));
    drawPin(g, c, pinState(s));
  }
  g.restore();
}
function scene(cv: HTMLCanvasElement, V: View, c: Code, a: ActionId, t: number): void {
  const p = propOf(c);
  const s = planAt(p, lookIdx(c), a, t);
  const g = size(cv, V);
  street(g, V);
  V.under?.(g);
  prop(g, V, c, s, () => {
    if (V.walkers) for (const [i, [x0, y]] of ([[-3, -4.45], [-8, -4.2], [-6, 4.5]] as const).entries()) {
      const x = ((((x0 + 1.2 * t + 9) % 18) + 18) % 18) - 9;
      sprite(g, WALK[Math.floor(((t / 1.6 + i * 0.37) % 1) * 10)]!, x, y, 1.55 * 0.35);
    }
    if (V.people) for (const [x, y, i] of crowd(p, a, t)) {
      sprite(g, SURV[i]!, x, y, 2.4 * 0.4);
      if (s.gift > 0) through(g, s.gift, true, (q) => halo(q, x + (i === 0 ? 0.35 : 0.15), y + (i === 0 ? 0.2 : -0.4), 0.9, LAMPW, 0.95));
    }
  });
  if (V.solid && s.solid) solids(g, c, s.u > 0);
  if (V.pin) placePin(g, V, c, s);
  V.after?.(g);
}
/** Ground light, ring, the prop, its lamps, then people, then what hangs above them. */
function prop(g: G, V: View, c: Code, s: PlanState, people?: () => void, ops?: Op[]): void {
  const P = partsAt(c, s.u, s.v);
  const L = { beacon: s.beacon, work: s.work, white: s.white };
  const o = ops ?? opsOf(c, s.u, P, s.white);
  through(g, 0.8 * s.alpha, true, (q) => drawPool(q, c, s.u, L));
  if (V.ring) drawRing(g, NUM.holdS[propOf(c)], { u: s.u, a: s.ringA, on: s.ringOn, flash: s.flash, next: s.next });
  const parts = (over: boolean): void => {
    if (over && !OVER_PEOPLE[c]) return;
    if (s.alpha >= 1) drawParts(g, c, LIB[c], o, { kind: "show" }, over);
    else through(g, s.alpha, false, (q) => drawParts(q, c, LIB[c], o, { kind: "show" }, over));
    through(g, s.alpha, true, (q) => drawGlow(q, c, s.u, P, L, over));
  };
  parts(false);
  people?.();
  parts(true);
}
function solids(g: G, c: Code, started: boolean): void {
  g.save();
  g.lineWidth = 0.05;
  for (const k of SOLID[c]) {
    if (k.late && !started) continue;
    const [x0, y0, x1, y1] = k.box;
    g.fillStyle = "rgba(90,170,255,0.16)";
    g.strokeStyle = "rgba(120,190,255,0.95)";
    g.setLineDash(k.late ? [0.16, 0.12] : []);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }
  g.restore();
}

/* ---------------------------------------------------------------- widgets */

function seg<T extends string | number>(host: HTMLElement, items: readonly (readonly [T, string])[], get: () => T, set: (v: T) => void): () => void {
  const paint = (): void => {
    host.innerHTML = "";
    for (const [v, l] of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = l;
      b.setAttribute("aria-pressed", String(get() === v));
      b.onclick = () => { set(v); paint(); };
      host.append(b);
    }
  };
  paint();
  return paint;
}
const codeItems = CODES.map((c) => [c, `${c} ${LOOKS[propOf(c)][lookIdx(c)]!.name}`] as const);
function figure(w: number, h: number, caption: string, draw: (c: HTMLCanvasElement) => void): HTMLElement {
  const f = document.createElement("figure");
  const c = document.createElement("canvas");
  draw(c);
  c.style.aspectRatio = `${w}/${h}`;
  f.append(c);
  f.insertAdjacentHTML("beforeend", `<figcaption>${caption}</figcaption>`);
  return f;
}
const FIG: Readonly<Record<PropId, readonly [string, number]>> = { generator: ["gen", 200], truck: ["wide", 250], radio: ["rad", 180] };
function close(c: Code, w: number, extra: Partial<View> = {}): View {
  const [fw, fh, cx, cy] = FRAME[c];
  const pxm = w / fw;
  return { w, h: Math.round(fh * pxm), pxm, cx, cy, ...extra };
}

/* ---------------------------------------------------------------- the player */

const P = { prop: "generator" as PropId, look: 0, action: "hold" as ActionId, speed: 8, t: 0, play: true, solid: false };
const codeOf = (): Code => LOOKS[P.prop][P.look]!.code;
function player(): void {
  const game = $<HTMLCanvasElement>("#game");
  const zoom = $<HTMLCanvasElement>("#zoom");
  const scrub = $<HTMLInputElement>("#scrub");
  const len = (): number => lenOf(P.prop, P.action);
  let dirty = true;
  const speeds = seg($("#p-speed"), [[1, "1x"], [0.5, "1/2x"], [0.25, "1/4x"], [8, "8x preview"]] as const, () => P.speed, (v) => { P.speed = v; });
  const restart = (): void => {
    P.t = 0;
    P.speed = P.action === "hold" ? 8 : P.speed === 8 ? 1 : P.speed;
    speeds();
    scrub.max = String(len());
    dirty = true;
  };
  const bars = (): void => {
    seg($("#p-look"), LOOKS[P.prop].map((l, i) => [i, `${l.code} ${l.name}`] as const), () => P.look, (v) => { P.look = v; dirty = true; });
    seg($("#p-action"), ACTIONS.map((x) => [x.id, x.name] as const), () => P.action, (v) => { P.action = v; restart(); });
  };
  const props = seg($("#p-prop"), PROPS.map((x) => [x, PNAME[x]] as const), () => P.prop, (v) => { P.prop = v; P.look = 0; bars(); restart(); });
  bars();
  const pb = $<HTMLButtonElement>("#p-play");
  const label = (): void => { pb.textContent = P.play ? "Pause" : "Play"; };
  pb.onclick = () => {
    P.play = !P.play;
    if (P.play && P.t >= len()) P.t = 0;
    label();
  };
  scrub.oninput = () => { P.play = false; label(); P.t = Number(scrub.value); dirty = true; };
  const box = $<HTMLInputElement>("#p-solid");
  box.onchange = () => { P.solid = box.checked; dirty = true; };
  const paint = (): void => {
    const c = codeOf();
    const tt = Math.min(P.t, len() - 1e-4);
    const w = Math.floor(game.clientWidth);
    const h = Math.floor(game.clientHeight);
    scene(game, { w, h, pxm: 36, cx: 0, cy: 0, ring: true, people: true, walkers: true, pin: true, solid: P.solid }, c, P.action, tt);
    const zw = Math.floor(zoom.clientWidth);
    const zh = Math.floor(zoom.clientHeight);
    const [fw, fh, cx, cy] = FRAME[c];
    scene(zoom, { w: zw, h: zh, pxm: Math.min(zw / fw, zh / fh, 120), cx, cy, ring: true, people: true, solid: P.solid }, c, P.action, tt);
    scrub.value = String(tt);
    const s = planAt(P.prop, P.look, P.action, tt);
    $("#p-time").textContent = `${tt.toFixed(1)} s of ${len().toFixed(len() % 1 ? 1 : 0)} s${P.action === "hold" ? ` · ${Math.round(s.u * 100)} % done` : ""}`;
    $("#p-goal").textContent = GOAL[P.prop][P.action];
    const now = lanes(c, P.action).flatMap((l) => l.bars.filter((b) => b[2] && tt >= b[0] && tt < b[1]).map((b) => `${l.part}: ${b[2]}`));
    $("#p-now").textContent = now.join(" · ") || "Nothing moves.";
  };
  let last = performance.now();
  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (P.play) {
      P.t += dt * P.speed;
      if (P.t > len() + 0.6 * P.speed) P.t = 0;
      dirty = true;
    }
    const r = $("#p-stage").getBoundingClientRect();
    if (dirty && r.bottom > 0 && r.top < innerHeight) { // off screen: nothing to draw
      dirty = false;
      paint();
    }
    requestAnimationFrame(tick);
  };
  restart();
  requestAnimationFrame(tick);
  addEventListener("resize", () => { dirty = true; });
  (window as unknown as Record<string, unknown>).__plan = { set: (o: Partial<typeof P>) => { Object.assign(P, o); P.play = false; box.checked = P.solid; label(); props(); bars(); speeds(); scrub.max = String(len()); paint(); }, planAt, partsAt, state: P };
}

/* ---------------------------------------------------------------- the plan: goal, parts, timeline, key moments */

function dope(c: Code, a: ActionId): string {
  const L = lenOf(propOf(c), a);
  const pct = (t: number): string => `${((t / L) * 100).toFixed(2)}%`;
  const step = L >= 20 ? 5 : L > 5 ? 1 : 0.5;
  const ticks: number[] = [];
  for (let t = 0; t <= L + 1e-6; t += step) ticks.push(t);
  return `<div class="dope"><div class="ruler">${ticks.map((t, i) => `<i class="${i === 0 ? "first" : t > L - step * 0.4 ? "last" : ""}" style="left:${pct(t)}">${Number(t.toFixed(2))}${i % 2 && ticks.length > 7 ? "" : " s"}</i>`).join("")}</div>
    ${lanes(c, a).map((l) => `<div class="lane"><p><b>${l.part}</b> ${l.job}</p><div class="track">${ticks.map((t) => `<u style="left:${pct(t)}"></u>`).join("")}${l.bars.map((b) => `<span class="${b[3] ? "key" : ""}" style="left:${pct(b[0])};width:${pct(Math.min(b[1], L) - b[0])}">${b[2] && (b[1] - b[0]) / L > 0.013 * b[2].length + 0.03 ? b[2] : ""}</span>`).join("")}${l.bars.length ? "" : `<em>${l.job.startsWith("Gone") ? "gone" : "still"}</em>`}</div></div>`).join("")}</div>`;
}
function planSection(p: PropId): void {
  const host = $(`#plan-${p}`);
  host.insertAdjacentHTML("beforeend", `<p><b>The idea:</b> ${IDEA[p]} Yellow bars are the moments to notice.</p>`);
  const [cls, fw] = FIG[p];
  for (const a of ACTIONS) {
    const d = document.createElement("article");
    d.className = "card";
    d.innerHTML = `<h3>${a.name}</h3><p class="goal">${GOAL[p][a.id]}</p><p class="small">${timing(p, a.id)}</p>`;
    const both = a.id === "hold" || a.id === "finish";
    const looks = LOOKS[p];
    for (const [i, l] of looks.entries()) {
      if (both && looks.length > 1) d.insertAdjacentHTML("beforeend", `<h4>${l.code} ${l.name}</h4>`);
      if (both || i === 0) d.insertAdjacentHTML("beforeend", dope(l.code, a.id).replace(/Two cab lamps|Lamp on the dish/, (m) => (both || looks.length < 2 ? m : "Amber lamp")).replace("<b>Tail lamps</b>", both ? "<b>Tail lamps</b>" : "<b>Work lamps</b>").replace("<b>Radio's window and lantern</b>", "<b>Work lamps</b>").replace(/<b>(Tarp and truck|Dish, radio, cloth)<\/b>/, "<b>Everything else</b>").replace(/>(shut|radio dark, cloth rolled up)</, ">as it was left<"));
      const row = document.createElement("div");
      row.className = "mrow";
      if (!both && looks.length > 1) row.innerHTML = `<p class="small"><b>${l.code}</b> ${l.name}</p>`;
      const strip = document.createElement("div");
      strip.className = `strip ${cls}`;
      for (const [t, note] of moments(l.code, a.id)) {
        const V = close(l.code, fw, { people: a.id === "finish" && p === "truck" });
        strip.append(figure(V.w, V.h, `<b>${t.toFixed(a.id === "hold" ? 0 : 1)} s</b> ${note}`, (c) => scene(c, V, l.code, a.id, t)));
      }
      row.append(strip);
      d.append(row);
    }
    host.append(d);
  }
}

/* ---------------------------------------------------------------- ring and marker */

function ringSection(): void {
  const strip = $("#r-strip");
  strip.className = "strip gen";
  const list: readonly (readonly [Code, ActionId, number, string])[] = [
    ["GN-E", "wait", 1.4, "<b>Waiting</b> every dash faint"],
    ["GN-E", "hold", 7.4, "<b>Filling</b> one dash a second, a soft glow inside"],
    ["GN-E", "pause", 2.4, "<b>Paused</b> dimmer, the next dash blinks"],
    ["GN-E", "finish", 1.2, "<b>Done</b> all white, 0.4 s, then gone"],
    ["AT-A", "hold", 18.5, "<b>Ammo truck</b> 30 dashes"],
  ];
  for (const [c, a, t, note] of list) strip.append(figure(200, 200, note, (cv) => scene(cv, { w: 200, h: 200, pxm: 200 / 9, cx: 0, cy: 0, ring: true, people: true }, c, a, t)));
  const cases = [
    ["The whole ring is on screen: the marker stands over the prop.", 1.2, 1.35],
    ["You stand low in the ring: its top is cut off. The marker stays at the top of the screen and its arc shows how far you are.", 0.8, 3.6],
    ["The prop is off screen: the marker goes to the edge, with an arrow. It still shows how far the others are.", 17.5, 4.2],
  ] as const;
  const M = { i: 1 };
  const phone = $<HTMLCanvasElement>("#phone");
  const paint = (): void => {
    const [note, cx, cy] = cases[M.i]!;
    const V: View = { w: 844, h: 390, pxm: 844 / 24, cx, cy, ring: true, pin: true, after: (g) => sprite(g, SURV[0]!, cx, cy, 2.4 * 0.4), walkers: true };
    scene(phone, V, "GN-E", "hold", 12.4);
    $("#m-note").textContent = note;
  };
  seg($("#m-case"), [[0, "Whole ring"], [1, "Ring's top off screen"], [2, "Prop off screen"]] as const, () => M.i, (v) => { M.i = v; paint(); });
  paint();
  (window as unknown as Record<string, unknown>).__case = (i: number) => { M.i = i; paint(); };
  const ms = $("#m-strip");
  const pins: readonly (readonly [Code, ActionId, number, string])[] = [["GN-E", "wait", 1.4, "Generator, waiting"], ["AT-A", "hold", 11, "Ammo truck, filling"], ["RD-A", "pause", 2.4, "Radio, paused"], ["RD-A", "finish", 1.3, "Radio, done"]];
  ms.className = "strip";
  for (const [c, a, t, note] of pins) ms.append(figure(120, 120, note, (cv) => {
    const V: View = { w: 120, h: 120, pxm: 78, cx: 0, cy: -0.72 };
    const g = size(cv, V);
    street(g, V);
    drawPin(g, c, pinState(planAt(propOf(c), 0, a, t)));
  }));
}

/* ---------------------------------------------------------------- the street */

function streetSection(): void {
  const S = { c: "AT-A" as Code };
  const cv = $<HTMLCanvasElement>("#street");
  const paint = (): void => {
    const c = S.c;
    const tag = (g: G, s: string, x: number, y: number, col = "#e4e6e8", px = 0.42): void => {
      g.font = `600 ${px}px system-ui, sans-serif`;
      g.fillStyle = "rgba(10,12,14,0.75)";
      const w = g.measureText(s).width;
      g.fillRect(x - 0.12, y - px, w + 0.24, px * 1.35);
      g.fillStyle = col;
      g.fillText(s, x, y);
    };
    const narrow = cv.clientWidth < 500;
    const px = narrow ? 0.62 : 0.42;
    const half = Math.max(...SOLID[c].map((s) => s.box[3]));
    scene(cv, {
      w: 860, h: 500, pxm: 36, cx: 1, cy: 2, ring: true, solid: true,
      under: (g) => {
        for (const [y0, y1, col] of [[-6, -4, "#3a332c"], [8, 10, "#3a332c"], [-4, -2, "rgba(120,126,132,0.28)"], [6, 8, "rgba(120,126,132,0.28)"]] as const) { g.fillStyle = col; g.fillRect(-13, y0, 28, y1 - y0); }
        g.fillStyle = "rgba(110,200,140,0.16)";
        g.fillRect(-13, half, 28, 6);
      },
      after: (g) => {
        g.save();
        g.strokeStyle = "rgba(228,230,232,0.9)";
        g.lineWidth = 0.05;
        g.setLineDash([0.2, 0.15]);
        g.beginPath(); g.arc(8.6, half + 3, 2, 0, TAU); g.stroke();
        g.setLineDash([]);
        const dim = (x: number, y0: number, y1: number): void => { g.beginPath(); g.moveTo(x - 0.15, y0); g.lineTo(x + 0.15, y0); g.moveTo(x, y0); g.lineTo(x, y1); g.moveTo(x - 0.15, y1); g.lineTo(x + 0.15, y1); g.stroke(); };
        dim(-5.6, -4, 0); dim(-5.6, half, half + 6); dim(11.6, -4, 8);
        g.restore();
        tag(g, "4 m to the wall", -5.3, -1.8, undefined, px); tag(g, "6 m free", -5.3, half + 3.6, undefined, px); tag(g, "12 m", 10.1, 2.2, undefined, px); tag(g, "building", -10.6, -4.2, "#a0a9b2", px);
        if (propOf(c) === "radio") { g.strokeStyle = "#fff0d6"; g.lineWidth = 0.05; g.strokeRect(CRATE_AT[0] - 0.55, CRATE_AT[1] - 0.5, 1.1, 1); tag(g, "crate lands here (R1)", CRATE_AT[0] + 0.8, CRATE_AT[1] + 0.4, "#fff0d6", px); }
      },
    }, c, propOf(c) === "radio" ? "done" : "hold", propOf(c) === "radio" ? 1 : HELD_U[c] * NUM.holdS[propOf(c)]);
  };
  seg($("#s-look"), codeItems, () => S.c, (v) => { S.c = v; paint(); });
  paint();
  (window as unknown as Record<string, unknown>).__street = (c: Code) => { S.c = c; paint(); };
}

/* ---------------------------------------------------------------- the checks */

const uOf = (c: Code, k: string): readonly [number, number] => (k === "idle" ? [0, 0] : k === "early" ? [0.12, 0] : k === "held" ? [HELD_U[c], 0] : k === "late" ? [0.86, 0] : [1, 1]);
const Q = { m: 0, state: "held", el: "" };
function checks(): void {
  const paint = (): void => {
    const k = DATA.checks[Q.m]!;
    const c = k.code;
    const words = LAYERS[c];
    const name = (e: string): string => words[e]![0].toLowerCase();
    const st = k.states.find((s) => s.key === Q.state)!;
    const order = ORDER[c].filter((e) => st.seen.some((s) => s.el === e));
    if (!order.includes(Q.el)) Q.el = order[order.length - 1]!;
    const seen = (e: string): number => st.seen.find((s) => s.el === e)!.seen;
    const inspect = (w: number, key: string): ((cv: HTMLCanvasElement) => void) => (cv) => {
      const V = close(c, w);
      const g = size(cv, V);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#20252a"; g.fillRect(0, 0, cv.width, cv.height); g.restore();
      const [u, v] = uOf(c, key);
      drawParts(g, c, LIB[c], opsOf(c, u, partsAt(c, u, v), v), { kind: "inspect", el: Q.el });
    };
    const V = close(c, 230);
    const pics = $("#i-pics");
    pics.innerHTML = "";
    const [u, v] = uOf(c, Q.state);
    const s: PlanState = { ...planAt(propOf(c), 0, v ? "done" : "hold", 1), u, v, work: v ? 0 : u > 0 ? 1 : 0, beacon: v ? 0 : 1 };
    pics.append(
      figure(V.w, V.h, `<b>${c}</b> ${STATE_NAMES[Q.state]}`, (cv) => { const g = size(cv, V); street(g, V); prop(g, V, c, s); }),
      figure(V.w, V.h, `<b>${words[Q.el]![0]}</b> ${seen(Q.el)} % of it shows here`, inspect(230, Q.state)),
    );
    const all = $("#i-all");
    all.innerHTML = "";
    for (const x of k.states) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(x.key === Q.state));
      const cv = document.createElement("canvas");
      inspect(94, x.key)(cv);
      cv.style.aspectRatio = `${V.w}/${V.h}`;
      cv.style.width = "100%";
      b.append(cv);
      b.insertAdjacentHTML("beforeend", `<span>${STATE_NAMES[x.key]}</span>`);
      b.onclick = () => { Q.state = x.key; paint(); };
      all.append(b);
    }
    $("#i-note").textContent = k.order.length ? `FAULT: ${k.order.join(", ")}` : "The order is the same at every point of the job.";
    const tb = $("#i-table");
    tb.innerHTML = "";
    [...order].reverse().forEach((e, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(e === Q.el));
      b.innerHTML = `<i>${order.length - i}</i><span><b>${words[e]![0]}</b> ${words[e]![1]}</span><em>${seen(e)} %</em>`;
      b.onclick = () => { Q.el = e; paint(); };
      tb.append(b);
    });
    const still = ORDER[c].filter((e) => !MOVERS[c].includes(e) && !["lid"].includes(e));
    const min = Math.min(...k.px);
    $("#w-sum").innerHTML = `<b>${c}:</b> ${min > 0 ? "something visible changes in every twentieth of the job" : "FAULT: nothing changes at some point"}. ${k.wrong.length ? `FAULT: ${k.wrong.join(", ")} moves` : "Only the parts that should move do"}: ${[...MOVERS[c]].map(name).join(", ")}${c === "GN-E" ? ", and the coils' light" : ""}. Must stay the same, and do: ${still.map(name).join(", ")}. Against the three pictures you picked, ${Math.max(...k.same).toFixed(1)} % of the prop differs at most, by a small change of tone.`;
    $("#w-strip").innerHTML = k.strip.map((x, i) => `<figure><img src="${x}" alt="${i * 10} to ${(i + 1) * 10} %"><figcaption>${i * 10} to ${(i + 1) * 10} %</figcaption></figure>`).join("");
    const hollow = k.light.filter((l) => l.ratio < 1).map((l) => l.pic.replace(/\d+$/, ""));
    $("#l-sum").innerHTML = `<b>${c}:</b> ${k.pics} pictures, each part at each angle lit on its own from the upper left. In every one the side towards the light is the brighter one${hollow.length ? `, except the ${[...new Set(hollow)].join(", ")}: it is a bowl, so its far wall catches the light, as it should` : ""}. Every raised part throws its shadow down and to the right.`;
  };
  seg($("#i-model"), codeItems, () => DATA.checks[Q.m]!.code, (v) => { Q.m = DATA.checks.findIndex((c) => c.code === v); paint(); });
  paint();
  (window as unknown as Record<string, unknown>).__inspect = (o: Partial<typeof Q>) => { Object.assign(Q, o); paint(); };
}

/* ---------------------------------------------------------------- faults: before and after */

function faults(): void {
  $("#faults").innerHTML = FAULTS.map((f) => `<li><b>${f.code}</b> ${f.text}</li>`).join("");
  const host = $("#versus");
  const at = (c: Code, u: number, ring = false): PlanState => ({ ...planAt(propOf(c), 0, "hold", 1), u, ringA: ring ? 1 : 0 });
  const crop = (cx: number, cy: number, m: number): View => ({ w: 260, h: 170, pxm: 260 / m, cx, cy });
  const pair = (title: string, V: View, c: Code, u: number, before: (o: Op[]) => Op[], notes: readonly [string, string], people?: readonly [number, number], split?: boolean, was?: Partial<PlanState>): void => {
    const d = document.createElement("div");
    d.className = "vs";
    d.innerHTML = `<p class="small"><b>${title}</b></p>`;
    const strip = document.createElement("div");
    strip.className = "strip";
    for (const now of [false, true]) strip.append(figure(V.w, V.h, notes[now ? 1 : 0], (cv) => {
      const g = size(cv, V);
      street(g, V);
      const s = { ...at(c, u), ...(now ? {} : was) };
      const o = opsOf(c, s.u, partsAt(c, s.u, 0), 0);
      const who = (): void => { if (people) sprite(g, SURV[1]!, people[0], people[1], 2.4 * 0.4); };
      if (split && !now) { prop(g, V, c, s, undefined, o); who(); } else prop(g, V, c, s, who, now ? o : before(o));
    }));
    d.append(strip);
    host.append(d);
  };
  const ringPair = (): void => {
    const d = document.createElement("div");
    d.className = "vs";
    d.innerHTML = '<p class="small"><b>Ring: everybody has left</b></p>';
    const strip = document.createElement("div");
    strip.className = "strip";
    const s = planAt("generator", 0, "pause", 2.4);
    for (const now of [false, true]) strip.append(figure(260, 170, now ? "Now: dimmer, the next dash blinks" : "Before: looks as if it still works", (cv) => {
      const V = { ...crop(1.6, 2.2, 7), ring: true };
      const g = size(cv, V);
      street(g, V);
      prop(g, V, "GN-E", now ? s : { ...s, beacon: 1, work: 1, ringOn: 1, next: 0 });
    }));
    d.append(strip);
    host.append(d);
  };
  const held = partsAt("AT-A", HELD_U["AT-A"], 0).mark;
  pair("AT-A: the ammo mark, a quarter of the way", crop(-1.2, 0.1, 4.6), "AT-A", 0.26, (o) => o.map((x) => (x.el === "mark" ? { ...x, x: held + 1.27 } : x)), ["Before: already jumped forward", "Now: rides along with the tarp"]);
  pair("AT-A: the tarp's shadow under the truck", crop(-1.2, 1.15, 3.2), "AT-A", 0.26, (o) => o.map((x) => { const { shadeFit, ...y } = x; return shadeFit ? y : x; }), ["Before: ends in a hard step", "Now: fades out like the others"]);
  pair("AT-B: a crate on its way out", crop(-2.2, 0, 3.4), "AT-B", 0.22, (o) => { const m = o.filter((x) => x.el === "carried"); const r = o.filter((x) => x.el !== "carried"); r.splice(r.findIndex((x) => x.el === "step"), 0, ...m); return r; }, ["Before: slides under the step", "Now: over the step, under the roof"]);
  pair("AT-B: room for the third crate", crop(-2.6, 0.2, 3.4), "AT-B", 0.9, (o) => o.map((x) => (x.pic === "crate0" ? { ...x, y: 0.28 } : x.pic === "crate1" ? { ...x, y: 0.3 } : x)), ["Before: two crates in one place", "Now: the first two have moved up"]);
  pair("RD-B: a survivor under the aerial", crop(0.9, -0.2, 3.4), "RD-B", 0.6, (o) => o, ["Before: standing on the aerial", "Now: under it"], [1.75, -0.75], true);
  pair("RD-A: a third of the way", crop(0.2, -0.15, 3.2), "RD-A", 0.35, (o) => o, ["Before: the same as at the start", "Now: dish turned, window half full"], undefined, undefined, { u: 0 });
  ringPair();
}
function numbers(): void {
  $("#agreed").innerHTML = `<b>Already agreed:</b> ${AGREED.join("; ")}.`;
  $("#numbers").innerHTML = PROPOSALS.map((g) => `<div class="card"><h3>${g.title}</h3><table>${g.list.map((p) => `<tr><th>${p[0]}</th><td><b>${p[1]}</b><br>${p[2]}</td></tr>`).join("")}</table></div>`).join("");
}

async function main(): Promise<void> {
  numbers();
  GROUND = await img(DATA.ground);
  SURV = await Promise.all(DATA.people.survivors.map(img));
  WALK = await Promise.all(DATA.people.walkers.map(img));
  await Promise.all(CODES.map(async (c) => {
    LIB[c] = Object.fromEntries(await Promise.all(Object.entries(DATA.parts[c]).map(async ([k, [u, at, s, shadeAt]]) => [k, { img: await img(u), at, shade: s ? await img(s) : null, shadeAt }] as const)));
  }));
  player();
  streetSection();
  PROPS.forEach(planSection);
  ringSection();
  checks();
  faults();
  document.body.dataset.ready = "1";
}
void main();
