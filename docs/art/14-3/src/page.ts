/** Stories 14.3 / 14.4: the action plan page. Pictures and check results are baked in (`window.DATA`, build.mjs). */
import { drawRiot, drawScreamer, withMode, type G, type RiotKey, type ScreamKey } from "./models";
import { ACTIONS, LOOKS, PICS, REF_R, SHOTS, NUM, WALK_N, WALK_MOVERS, orderOf, picOf, planAt, type ActionId, type TypeId } from "./plan";
import { AGREED, FAULTS, LAYERS, ORDER_NOTES, POSE_NAMES, PROPOSALS, TEXT } from "./words";

interface Check {
  type: TypeId;
  look: number;
  code: string;
  poses: { key: string; orderOk: boolean; order: string[]; cut: number; hidden: { el: string; seen: number }[] }[];
  steps: { from: number; to: number; moved: string[]; bad: string[]; px: number }[];
  strip: string[];
  facing: { name: string; runs: { t0: number; t1: number; d: number }[] }[];
}
const DATA = (window as unknown as { DATA: { pics: Record<string, Record<string, string>>; picked: Record<string, string>; walkers: string[][]; ground: string; checks: Check[]; glows: string[] } }).DATA;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector(s) as T;
const TYPES: readonly TypeId[] = ["screamer", "riot"];
const TNAME = { screamer: "Screamer", riot: "Riot zombie" } as const;
const codeOf = (t: TypeId, l: number): string => LOOKS[t][l]!.code;
const RED = "224,64,46";

const img = (u: string): Promise<HTMLImageElement> => {
  const i = new Image();
  i.src = u;
  return i.decode().then(() => i);
};
const IM: Record<string, Record<string, HTMLImageElement>> = {};
let WALK: HTMLImageElement[][] = [];
let GROUND: HTMLImageElement;

/* ---------------------------------------------------------------- the scene: one moment of the plan */

interface View {
  w: number;
  h: number;
  /** css px per metre. */
  pxm: number;
  /** Where the zombie stands (fraction of the height). */
  cy: number;
  others: boolean;
}
const tmp = document.createElement("canvas");
/** Distance walked at time t (the plan's speed is constant inside a walking action). */
const travelled = (type: TypeId, look: number, a: ActionId, t: number): number => planAt(type, look, a, t).speed * t;

function scene(cv: HTMLCanvasElement, V: View, type: TypeId, look: number, a: ActionId, t: number): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(V.w * dpr);
  const ph = Math.round(V.h * dpr);
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
  }
  const g = cv.getContext("2d") as G;
  const s = planAt(type, look, a, t);
  const m = V.pxm * dpr;
  const cx = pw / 2;
  const cy = ph * V.cy;
  // ground: 5 m tile, scrolled by the distance walked (the camera follows him down the page)
  const tile = 5 * m;
  const off = (((-travelled(type, look, a, t) * m) % tile) + tile) % tile;
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = off - tile; y < ph; y += tile) for (let x = (cx % tile) - tile; x < pw; x += tile) g.drawImage(GROUND, x, y, tile + 1, tile + 1);
  g.setTransform(m, 0, 0, m, cx, cy); // metres, +y = where he is heading
  if (s.pool > 0) {
    const r = 0.5 * s.pool;
    const y = type === "riot" ? 0.15 : -0.2;
    const q = g.createRadialGradient(0, y, 0, 0, y, r);
    q.addColorStop(0, "rgba(58,10,8,0.85)");
    q.addColorStop(0.75, "rgba(46,8,7,0.7)");
    q.addColorStop(1, "rgba(40,6,6,0)");
    g.fillStyle = q;
    g.fillRect(-1, -1, 2, 2);
  }
  if (s.ringA > 0) ring(g, s.ringR, s.ringA, 0.05 + 0.03 * s.ringA);
  if (s.waveA > 0.01) {
    ring(g, s.waveR, s.waveA, 0.14);
    ring(g, s.waveR * 0.86, s.waveA * 0.4, 0.07);
  }
  if (V.others && (a === "scream" || a === "cancel")) others(g, t, s.haste);
  body(g, m, type, look, s, dpr);
  if (type === "riot" && s.dust > 0) for (const k of [-1, 1]) blob(g, k * (0.45 + 0.25 * (1 - s.dust)), 0.45, 0.32, `rgba(140,132,118,${0.3 * s.dust})`);
  shots(g, type, a, t, s.spark);
}
function ring(g: G, r: number, al: number, w: number): void {
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.lineWidth = w;
  g.strokeStyle = `rgba(${RED},${al})`;
  g.stroke();
}
function blob(g: G, x: number, y: number, r: number, col: string): void {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, col);
  q.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
  g.fillStyle = q;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function body(g: G, m: number, type: TypeId, look: number, s: ReturnType<typeof planAt>, dpr: number): void {
  const pics = IM[codeOf(type, look)]!;
  const n = Math.ceil(3.2 * m);
  if (tmp.width !== n) tmp.width = tmp.height = n;
  const q = tmp.getContext("2d") as G;
  q.setTransform(1, 0, 0, 1, 0, 0);
  q.globalCompositeOperation = "source-over";
  q.clearRect(0, 0, n, n);
  const put = (k: string, al: number): void => {
    const d = 2 * picOf(type, k).ext * REF_R[type] * m;
    q.globalAlpha = al;
    q.drawImage(pics[k]!, (n - d) / 2, (n - d) / 2, d, d);
  };
  put(s.a, 1);
  if (s.b) put(s.b, s.w);
  q.globalAlpha = 1;
  q.globalCompositeOperation = "source-atop";
  if (s.dark > 0 || s.flash > 0) {
    q.fillStyle = s.flash > 0 ? "rgba(255,255,255,0.85)" : `rgba(0,0,0,${s.dark})`;
    q.fillRect(0, 0, n, n);
  }
  g.save();
  g.translate(s.side, s.fwd);
  g.rotate(s.turn);
  g.scale(1 + (s.scale - 1) * 0.6, s.scale);
  g.globalAlpha = s.alpha;
  // soft shadow, down and to the right
  g.save();
  g.shadowColor = "rgba(0,0,0,0.55)";
  g.shadowBlur = 5 * dpr * (m / dpr / 60);
  g.shadowOffsetX = 0.05 * m;
  g.shadowOffsetY = 0.07 * m;
  g.drawImage(tmp, -n / 2 / m, -n / 2 / m, n / m, n / m);
  g.restore();
  g.restore();
}
/** Three Walkers passing: 1.2 m/s, and running once the scream lands. */
function others(g: G, t: number, haste: boolean): void {
  const W = NUM.screamer.warnS;
  const run = haste ? Math.max(0, t - W - 0.08) : 0;
  const d = 1.2 * (t - run) + NUM.screamer.hasteSpeed * run;
  for (const [i, [x, y0]] of ([[-2.5, -3.6], [2.3, -4.4], [3.6, -2.4]] as const).entries()) {
    const y = y0 + d;
    const f = Math.floor((((d / 1.92 + i * 0.37) % 1) + 1) * WALK_N) % WALK_N;
    const r = 1.55 * 0.35;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.5)";
    g.shadowBlur = 4;
    g.shadowOffsetX = 2;
    g.shadowOffsetY = 3;
    g.drawImage(WALK[i % 2]![f]!, x - r, y - r, 2 * r, 2 * r);
    g.restore();
  }
}
/** Rough tracers and sparks, to show where the shots come from. */
function shots(g: G, type: TypeId, a: ActionId, t: number, spark: number): void {
  const line = (at: number, x0: number, y0: number, x1: number, y1: number): void => {
    const u = (t - at + 0.07) / 0.07;
    if (u < 0 || u > 1) return;
    g.strokeStyle = "rgba(255,240,205,0.9)";
    g.lineWidth = 0.035;
    g.beginPath();
    const v = Math.max(0, u - 0.35);
    g.moveTo(x0 + (x1 - x0) * v, y0 + (y1 - y0) * v);
    g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
    g.stroke();
  };
  if (a === "block") {
    const xs = [-0.12, 0.17, 0.02];
    SHOTS.forEach((at, i) => line(at, xs[i]!, 4, xs[i]!, 0.47));
    if (spark > 0) {
      const i = SHOTS.findIndex((at) => t >= at && t <= at + 0.12);
      const x = xs[i] ?? 0;
      blob(g, x, 0.48, 0.2, `rgba(255,248,230,${0.8 * spark})`);
      g.strokeStyle = `rgba(255,250,236,${spark})`;
      g.lineWidth = 0.018;
      for (let k = 0; k < 5; k++) {
        const an = 0.35 + k * 0.6;
        const r0 = 0.05 + 0.16 * (1 - spark);
        g.beginPath();
        g.moveTo(x + Math.cos(an) * r0, 0.49 + Math.sin(an) * r0);
        g.lineTo(x + Math.cos(an) * (r0 + 0.09 * spark), 0.49 + Math.sin(an) * (r0 + 0.09 * spark));
        g.stroke();
      }
    }
  }
  if (a === "flinch") line(0.2, 4, -0.7, 0.25, -0.08);
  if (a === "cancel") line(1.0, 0.4, 4, 0.03, 0.1);
  if (a === "death") line(0.02, 0.3, type === "riot" ? -4 : 4, 0.03, 0);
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
      b.onclick = () => {
        set(v);
        paint();
      };
      host.append(b);
    }
  };
  paint();
  return paint;
}

/* ---------------------------------------------------------------- the player */

const P = { type: "screamer" as TypeId, look: 0, action: "scream" as ActionId, speed: 1, t: 0, play: true };
function player(): void {
  const game = $<HTMLCanvasElement>("#game");
  const zoom = $<HTMLCanvasElement>("#zoom");
  const scrub = $<HTMLInputElement>("#scrub");
  const actionBar = $("#p-action");
  const lookBar = $("#p-look");
  const len = (): number => ACTIONS[P.type].find((x) => x.id === P.action)!.len;
  const restart = (): void => {
    P.t = 0;
    scrub.max = String(len());
    dirty = true;
  };
  let dirty = true;
  const bars = (): void => {
    seg(lookBar, LOOKS[P.type].map((l, i) => [i, `${l.code} ${l.name}`] as const), () => P.look, (v) => { P.look = v; dirty = true; });
    seg(actionBar, ACTIONS[P.type].map((x) => [x.id, x.name] as const), () => P.action, (v) => { P.action = v; restart(); });
  };
  seg($("#p-type"), TYPES.map((x) => [x, TNAME[x]] as const), () => P.type, (v) => {
    P.type = v;
    P.action = v === "screamer" ? "scream" : "shove";
    bars();
    restart();
  });
  bars();
  seg($("#p-speed"), [[1, "1x"], [0.5, "1/2x"], [0.25, "1/4x"]] as const, () => P.speed, (v) => { P.speed = v; });
  const pb = $<HTMLButtonElement>("#p-play");
  const label = (): void => {
    pb.textContent = P.play ? "Pause" : "Play";
  };
  pb.onclick = () => {
    P.play = !P.play;
    if (P.play && P.t >= len()) P.t = 0;
    label();
  };
  scrub.oninput = () => {
    P.play = false;
    label();
    P.t = Number(scrub.value);
    dirty = true;
  };
  const paint = (): void => {
    const w = Math.floor(game.parentElement!.clientWidth);
    const tt = Math.min(P.t, len() - 1e-4);
    scene(game, { w, h: 260, pxm: 36, cy: 0.5, others: true }, P.type, P.look, P.action, tt);
    const zw = Math.floor(zoom.parentElement!.clientWidth);
    scene(zoom, { w: zw, h: 340, pxm: 116, cy: 0.42, others: false }, P.type, P.look, P.action, tt);
    scrub.value = String(tt);
    const T = TEXT[P.type][P.action]!;
    $("#p-time").textContent = `${tt.toFixed(2)} s of ${len().toFixed(1)} s`;
    $("#p-goal").textContent = T.goal;
    const now = T.lanes.flatMap((l) => l.bars.filter((b) => b[2] && tt >= b[0] && tt < b[1]).map((b) => `${l.part}: ${b[2]}`));
    $("#p-now").textContent = now.join(" · ") || "Nothing moves.";
  };
  let last = performance.now();
  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (P.play) {
      P.t += dt * P.speed;
      if (P.t > len() + (P.action === "walk" ? 0 : 0.5)) P.t = 0;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      paint();
    }
    requestAnimationFrame(tick);
  };
  restart();
  requestAnimationFrame(tick);
  addEventListener("resize", () => { dirty = true; });
  (window as unknown as Record<string, unknown>).__plan = { set: (o: Partial<typeof P>) => { Object.assign(P, o); P.play = false; label(); bars(); scrub.max = String(len()); paint(); }, planAt };
}

/* ---------------------------------------------------------------- the plan: goal, parts, timeline, key moments */

function planSection(type: TypeId): void {
  const host = $(`#plan-${type}`);
  for (const a of ACTIONS[type]) {
    const T = TEXT[type][a.id]!;
    const pct = (t: number): string => `${((t / a.len) * 100).toFixed(2)}%`;
    const step = a.len > 2 ? 0.5 : a.len > 1.2 ? 0.25 : 0.2;
    const ticks: number[] = [];
    for (let t = 0; t <= a.len + 1e-6; t += step) ticks.push(t);
    const d = document.createElement("article");
    d.className = "card";
    d.innerHTML = `<h3>${a.name}</h3><p class="goal">${T.goal}</p><p class="small">${T.timing}</p>
      <div class="dope"><div class="ruler">${ticks.map((t, i) => `<i class="${i === 0 ? "first" : t > a.len - step * 0.4 ? "last" : ""}" style="left:${pct(t)}">${Number(t.toFixed(2))}${i % 2 && ticks.length > 6 ? "" : " s"}</i>`).join("")}</div>
      ${T.lanes.map((l) => `<div class="lane"><p><b>${l.part}</b> ${l.job}</p><div class="track">${ticks.map((t) => `<u style="left:${pct(t)}"></u>`).join("")}${l.bars.map((b) => `<span class="${b[3] ? "key" : ""}" style="left:${pct(b[0])};width:${pct(Math.min(b[1], a.len) - b[0])}">${b[2] && (b[1] - b[0]) / a.len > 0.012 * b[2].length + 0.05 ? b[2] : ""}</span>`).join("")}${l.bars.length ? "" : `<em>still</em>`}</div></div>`).join("")}</div>
      <h4>Key moments</h4><div class="moments"></div>`;
    host.append(d);
    const mo = d.querySelector(".moments") as HTMLElement;
    for (const look of [0, 1]) {
      const row = document.createElement("div");
      row.className = "mrow";
      row.innerHTML = `<p class="small"><b>${codeOf(type, look)}</b> ${LOOKS[type][look]!.name}</p>`;
      const strip = document.createElement("div");
      strip.className = "strip";
      for (const [t, note] of T.moments) {
        const f = document.createElement("figure");
        const c = document.createElement("canvas");
        const lying = type === "riot" && a.id === "death";
        scene(c, { w: 168, h: 168, pxm: lying ? 60 : a.id === "scream" || a.id === "cancel" ? 82 : 104, cy: lying ? 0.4 : 0.47, others: false }, type, look, a.id, t);
        c.style.width = c.style.height = "168px";
        const cap = document.createElement("figcaption");
        cap.innerHTML = `<b>${t.toFixed(2)} s</b> ${note}`;
        f.append(c, cap);
        strip.append(f);
      }
      row.append(strip);
      mo.append(row);
    }
  }
}

/* ---------------------------------------------------------------- the checks */

const Q = { m: 0, pose: "w0", el: "" };
const drawModel = (g: G, r: number, type: TypeId, look: number, key: string): void => {
  const p = picOf(type, key);
  if (type === "screamer") drawScreamer(g, r, look, p.k as ScreamKey, p.ph);
  else drawRiot(g, r, look, p.k as RiotKey, p.ph);
};
function inspect(size: number, type: TypeId, look: number, key: string, el: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size * 2;
  const g = c.getContext("2d", { willReadFrequently: true }) as G;
  g.fillStyle = "#20252a";
  g.fillRect(0, 0, c.width, c.height);
  g.translate(size, size);
  g.rotate(Math.PI / 2);
  withMode({ kind: "inspect", el }, () => drawModel(g, size / picOf(type, key).ext, type, look, key));
  c.style.width = c.style.height = `${size}px`;
  return c;
}
const layerWords = (code: string): Readonly<Record<string, readonly [string, string]>> => LAYERS[code] ?? LAYERS.RZ!;
function checks(): void {
  const models = DATA.checks.map((c, i) => [i, c.code] as const);
  const paint = (): void => {
    const c = DATA.checks[Q.m]!;
    const { type, look, code } = c;
    const keys = PICS[type].map((p) => p.key).filter((k) => !/^w\d$/.test(k) || k === "w0" || k === "w2" || k === "w7");
    if (!keys.includes(Q.pose)) Q.pose = "w0";
    const k = picOf(type, Q.pose).k;
    const order = orderOf(type, look, k);
    if (!order.includes(Q.el)) Q.el = type === "riot" ? "shield" : order.includes("face") ? "face" : "head";
    const words = layerWords(code);
    const pose = c.poses.find((p) => p.key === Q.pose)!;
    const seen = (el: string): number => Math.round((pose.hidden.find((h) => h.el === el)?.seen ?? 0) * 100);
    // left: the picture and the inspector
    const pics = $("#i-pics");
    pics.innerHTML = "";
    const f1 = document.createElement("figure");
    const i1 = new Image();
    i1.src = DATA.pics[code]![Q.pose]!;
    i1.alt = `${code}, ${POSE_NAMES[Q.pose]}`;
    f1.append(i1);
    f1.insertAdjacentHTML("beforeend", `<figcaption><b>${code}</b> ${POSE_NAMES[Q.pose]}</figcaption>`);
    const f2 = document.createElement("figure");
    f2.append(inspect(170, type, look, Q.pose, Q.el));
    f2.insertAdjacentHTML("beforeend", `<figcaption><b>${words[Q.el]![0]}</b> ${seen(Q.el)} % of it shows here</figcaption>`);
    pics.append(f1, f2);
    const all = $("#i-all");
    all.innerHTML = "";
    for (const key of keys) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(key === Q.pose));
      b.append(inspect(74, type, look, key, Q.el));
      b.insertAdjacentHTML("beforeend", `<span>${POSE_NAMES[key]}</span>`);
      b.onclick = () => { Q.pose = key; paint(); };
      all.append(b);
    }
    const note = (ORDER_NOTES[code] ?? []).find((n) => n[0].includes(k));
    $("#i-note").innerHTML = note ? `<b>The order changes here.</b> ${note[1]}` : "The normal order.";
    const tb = $("#i-table");
    tb.innerHTML = "";
    [...order].reverse().forEach((e, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(e === Q.el));
      const why = note && k === "heap" && e === "chest" ? "Folded over: the back is now the highest thing." : note && (k === "heap" && (e === "head" || e === "armR" || e === "hair" || e === "megaphone" || e === "cap" || e === "jacket" || e === "fringe")) ? HEAP[e]! : note && e === "shield" ? "Flat on the ground: under everything." : note && e === "handL" ? "Still on the grip, which now faces up: over the shield." : note && k !== "heap" && e === "cap" ? "Head back: behind and below the face." : note && k === "inhale" && e === "head" ? "Half back: the crown is already behind the face." : words[e]![1];
      b.innerHTML = `<i>${order.length - i}</i><span><b>${words[e]![0]}</b> ${why}</span><em>${seen(e)} %</em>`;
      b.onclick = () => { Q.el = e; paint(); };
      tb.append(b);
    });
    // the walk, step by step
    const movers = WALK_MOVERS[code]!;
    const bad = c.steps.flatMap((s) => s.bad);
    const still = orderOf(type, look, "walk").filter((e) => !movers.includes(e));
    $("#w-sum").innerHTML = `<b>${code}:</b> ${bad.length ? `FAULT: ${[...new Set(bad)].join(", ")} moves` : "only the parts that should move do"}. Moves: ${movers.map((e) => words[e]![0].toLowerCase()).join(", ")}. Must not change at all, and does not: ${still.map((e) => words[e]![0].toLowerCase()).join(", ")}. No two pictures in a row are the same.`;
    $("#w-strip").innerHTML = c.steps.map((s, i) => `<figure><img src="${c.strip[i]}" alt="step ${s.from + 1} to ${s.to + 1}"><figcaption>${s.from + 1} to ${s.to + 1}</figcaption></figure>`).join("");
    $("#f-table").innerHTML = `<tr><th>Action</th><th>Moves</th></tr>` + c.facing.map((f) => `<tr><td>${f.name}</td><td>${f.runs.map((r) => `${r.d > 0 ? "forward" : "back"} ${r.t0.toFixed(2)} to ${r.t1.toFixed(2)} s`).join("; ") || "stands still"}</td></tr>`).join("");
  };
  seg($("#i-model"), models, () => Q.m, (v) => { Q.m = v; paint(); });
  paint();
  (window as unknown as Record<string, unknown>).__inspect = (o: Partial<typeof Q>) => { Object.assign(Q, o); paint(); };
}
const HEAP: Readonly<Record<string, string>> = {
  head: "Folded over: hangs below the shoulders.",
  armR: "On the ground; the taped hand lies on the megaphone.",
  hair: "Spilled on the ground.",
  fringe: "Spilled forward over the head.",
  megaphone: "Lying on the ground: under the hand.",
  cap: "Rolled off; it lies in front, touching nothing.",
  jacket: "Folded over: the back is now the highest thing.",
};

function faults(): void {
  $("#faults").innerHTML = FAULTS.map(([c, t]) => `<li><b>${c}</b> ${t}</li>`).join("");
  $("#versus").innerHTML = DATA.checks.map((c) => `<div class="vs"><p class="small"><b>${c.code}</b></p><div class="strip">${([["", "as you picked it"], ["n", "now"], ["x", "as you picked it"], ["nx", "now"]] as const).map(([k, l]) => `<figure><img src="${k[0] === "n" ? DATA.pics[c.code]![k === "n" ? "w0" : c.type === "screamer" ? "warn" : "shove"] : DATA.picked[c.code + k]}" alt="${c.code} ${l}"><figcaption>${l}</figcaption></figure>`).join("")}</div></div>`).join("");
}
function numbers(): void {
  $("#numbers").innerHTML = TYPES.map((t) => `<div class="card"><h3>${TNAME[t]}</h3><p class="small"><b>Already agreed:</b> ${AGREED[t].join("; ")}.</p><table>${PROPOSALS[t].map((p) => `<tr><th>${p[0]}</th><td><b>${p[1]}</b><br>${p[2]}</td></tr>`).join("")}</table></div>`).join("");
}

async function main(): Promise<void> {
  numbers();
  faults();
  GROUND = await img(DATA.ground);
  await Promise.all(Object.entries(DATA.pics).map(async ([code, pics]) => {
    IM[code] = Object.fromEntries(await Promise.all(Object.entries(pics).map(async ([k, u]) => [k, await img(u)] as const)));
  }));
  WALK = await Promise.all(DATA.walkers.map((w) => Promise.all(w.map(img))));
  player();
  TYPES.forEach(planSection);
  checks();
  document.body.dataset.ready = "1";
}
void main();
