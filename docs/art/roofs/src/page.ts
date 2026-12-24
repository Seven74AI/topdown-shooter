/** Living rooftops: the proposal page (see roofs.ts for the brief). Every canvas is the game's own street and roofs. */
import { drawBlackout, drawPolice, drawRain, make, type Region } from "../../9-2/src/render";
import { relitSurvivor, relitZombie } from "../../photoreal-5/src/relit";
import { bake, loadCity, roofParts } from "./city";
import { RECO, ROOFS_M, STACKS, WX, WY, count, drawFan, drawSmoke, drawStack, drawSteam, fanAngle, fanTurns, fansOf, smokeReach, smokeSize, stackLit, ventSteams, ventsOf, type Fan, type Picks, type Vent } from "./roofs";

type G = CanvasRenderingContext2D;
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const STAGES = ["Evening", "Panic", "Breakdown", "Ruins", "Collapse"];
const GAME_PPM = 844 / 24;
let fans: Fan[] = [];
let vents: Vent[] = [];
let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let clock = 12;

/* ---------------------------------------------------------------- places */
interface Actor { s?: 1; z?: "walker" | "runner"; x: number; y: number; a: number }
const PLACES: Record<string, { label: string; r: Region; actors: Actor[] }> = {
  apartments: { label: "Apartments", r: { x0: 1.5, y0: 0.3, w: 24, h: 390 / GAME_PPM }, actors: [{ s: 1, x: 15.2, y: 11, a: 2.9 }, { s: 1, x: 17.4, y: 10.8, a: -0.4 }, { z: "walker", x: 9.4, y: 10.9, a: 0 }, { z: "walker", x: 9.7, y: 7.2, a: 1.5 }, { z: "runner", x: 21.6, y: 9.4, a: 2.8 }] },
  diner: { label: "Diner", r: { x0: 0, y0: 32 - 390 / GAME_PPM, w: 24, h: 390 / GAME_PPM }, actors: [{ s: 1, x: 9, y: 23.4, a: 0.2 }, { s: 1, x: 8.6, y: 27.5, a: 0.5 }, { z: "walker", x: 15.5, y: 23.6, a: 3.1 }, { z: "runner", x: 21.4, y: 25.2, a: 3.3 }, { z: "walker", x: 14, y: 31, a: 3.8 }] },
  offices: { label: "Offices and warehouse", r: { x0: 24, y0: 32 - 390 / GAME_PPM, w: 24, h: 390 / GAME_PPM }, actors: [{ s: 1, x: 29, y: 21.5, a: 2.6 }, { z: "walker", x: 25.4, y: 23.5, a: -0.6 }, { z: "walker", x: 24.9, y: 27.6, a: -1 }] },
};
function drawActors(g: G, list: readonly Actor[]): void {
  for (const a of list) {
    const pic = a.s ? relitSurvivor("plain") : relitZombie(a.z!, 0, 3);
    const rad = a.s ? 0.4 : 0.35;
    const m = (pic.width / 34) * rad;
    g.save();
    g.translate(a.x, a.y);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(0.12, 0.16, rad, rad * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.rotate(a.a);
    g.drawImage(pic, -m / 2, -m / 2, m, m);
    g.restore();
  }
}

/* ---------------------------------------------------------------- one view */
interface View {
  cv: HTMLCanvasElement;
  r: Region;
  stage: number;
  picks: Picks;
  now: boolean;
  /** Draws the street's people, rain and blackout (the hero); a close-up leaves them out. */
  full?: string;
  bakePpm: number;
}
const bakes = new Map<string, HTMLCanvasElement>();
function street(v: View): HTMLCanvasElement {
  const k = [v.r.x0, v.r.y0, v.r.w, v.r.h, v.stage, v.now ? "now" : v.picks.ch, v.bakePpm].join();
  let c = bakes.get(k);
  if (!c) {
    c = bake(v.stage, v.r, v.bakePpm, v.now ? undefined : (g) => STACKS.forEach((_, i) => drawStack(g, i, v.picks.ch)));
    bakes.set(k, c);
    if (bakes.size > 40) bakes.delete(bakes.keys().next().value!);
  }
  return c;
}
const darks = new Map<string, HTMLCanvasElement>();
const inView = (r: Region, x: number, y: number, m: number): boolean => x > r.x0 - m && x < r.x0 + r.w + m && y > r.y0 - m && y < r.y0 + r.h + m;
/** The moving roof parts, bottom to top: fan blades (under their grilles), steam, chimney smoke. */
function drawRoofs(g: G, v: View, t: number, only?: string): void {
  if (!only || only === "fans") for (const f of fans) if (inView(v.r, f.x, f.y, 1)) {
    drawFan(g, f, fanAngle(f, v.stage, v.picks.fn, t), v.stage);
    count.sprites++;
  }
  if (!only || only === "steam") for (const s of vents) if (inView(v.r, s.x, s.y, 1)) drawSteam(g, s, t, v.stage, v.picks.st);
  if (!only || only === "smoke") STACKS.forEach((s, i) => inView(v.r, s.x, s.y, 5) && drawSmoke(g, i, t, v.stage, v.picks));
}
function paint(v: View, t: number): void {
  const g = v.cv.getContext("2d")!;
  const k = v.cv.width / v.r.w;
  const world = (): void => g.setTransform(k, 0, 0, k, -v.r.x0 * k, -v.r.y0 * k);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingQuality = "high";
  g.drawImage(street(v), 0, 0, v.cv.width, v.cv.height);
  if (v.full) {
    drawPolice(g, v.stage, v.r, k);
    world();
    drawActors(g, PLACES[v.full]!.actors);
  }
  world();
  count.sprites = 0;
  if (!v.now) drawRoofs(g, v, t);
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (v.full) {
    drawRain(g, v.stage, v.r, k, t);
    if (v.stage === 5) {
      const id = `${v.full}/${v.cv.width}`;
      let d = darks.get(id);
      if (!d) {
        d = make(v.cv.width, v.cv.height);
        const s = PLACES[v.full]!.actors.filter((a) => a.s);
        drawBlackout(d.getContext("2d")!, v.r, k, s.flatMap((a) => [{ x: a.x, y: a.y, r: 1.6 }, { x: a.x, y: a.y, r: 12, cone: { a: a.a, deg: 80 } }]), s[0]!, 0.9);
        darks.set(id, d);
      }
      g.drawImage(d, 0, 0);
    }
  }
}

/* ---------------------------------------------------------------- live canvases */
const live = new Map<HTMLCanvasElement, { v: View; on: boolean; after?: () => void }>();
const io = new IntersectionObserver((es) => es.forEach((e) => {
  const l = live.get(e.target as HTMLCanvasElement);
  if (l) l.on = e.isIntersecting;
}), { rootMargin: "80px" });
function addLive(v: View, after?: () => void): void {
  live.set(v.cv, { v, on: true, after });
  io.observe(v.cv);
  paint(v, clock);
  after?.();
}
let last = 0;
let slow = 0;
function frame(ms: number): void {
  const dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  slow = slow * 0.95 + dt * 0.05;
  if (playing) {
    clock += dt;
    for (const l of live.values()) if (l.on) {
      paint(l.v, clock);
      l.after?.();
    }
  }
  requestAnimationFrame(frame);
}
const repaint = (): void => live.forEach((l) => {
  paint(l.v, clock);
  l.after?.();
});

/* ---------------------------------------------------------------- hero */
const hero: View = { cv: $("hero"), r: PLACES.apartments!.r, stage: 1, picks: { ...RECO }, now: false, full: "apartments", bakePpm: 42 };
function seg(id: string, opts: readonly (readonly [string, string])[], get: () => string, set: (v: string) => void): void {
  const box = $(id);
  const draw = (): void => box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === get())));
  for (const [v, label] of opts) {
    const b = document.createElement("button");
    b.dataset.v = v;
    b.textContent = label;
    b.onclick = () => {
      set(v);
      draw();
      paint(hero, clock);
      heroInfo();
    };
    box.append(b);
  }
  draw();
}
function heroInfo(): void {
  const on = fans.filter((f) => inView(hero.r, f.x, f.y, 0));
  const turning = on.filter((f) => fanTurns(f, hero.stage, hero.picks.fn)).length;
  const lit = STACKS.map((s, i) => (inView(hero.r, s.x, s.y, 0) ? (stackLit(i, hero.stage) ? "chimney smoking" : "chimney cold") : "")).filter(Boolean).join(", ");
  $("info").textContent = hero.now ? "Today: nothing on the roofs moves." : `${turning} of ${on.length} fans turning${lit ? `, ${lit}` : ""}. ${count.sprites} moving pictures in this view.`;
}

/* ---------------------------------------------------------------- option cards */
function card(root: string, code: string, title: string, note: string, r: Region, picks: Partial<Picks>, stage: number, reco: boolean): void {
  const a = document.createElement("article");
  const c = document.createElement("canvas");
  const px = 640;
  c.width = px;
  c.height = Math.round((px * r.h) / r.w);
  c.setAttribute("role", "img");
  c.setAttribute("aria-label", `${code}: ${title}`);
  const h = document.createElement("h3");
  h.textContent = `${code} · ${title}`;
  if (reco) {
    const m = document.createElement("mark");
    m.textContent = "recommended";
    h.append(" ", m);
  }
  const p = document.createElement("p");
  p.textContent = note;
  a.append(c, h, p);
  $(root).append(a);
  addLive({ cv: c, r, stage, picks: { ...RECO, ...picks }, now: false, bakePpm: Math.min(110, px / r.w) });
}
const near = (x: number, y: number, w: number, h = w * 0.62): Region => ({ x0: x, y0: y, w, h });

/* ---------------------------------------------------------------- checks */
function inspector(): void {
  const r = near(10.6, 0, 8, 10.2);
  for (const [id, label] of [["stack", "Chimney"], ["fans", "Fan blades"], ["steam", "Steam"], ["smoke", "Smoke"]] as const) {
    const v: View = { cv: make(320, 408), r, stage: 1, picks: { ...RECO, st: "B" }, now: false, bakePpm: 40 };
    const g = v.cv.getContext("2d")!;
    paint(v, 12);
    g.globalCompositeOperation = "saturation";
    g.fillStyle = "#808080";
    g.fillRect(0, 0, 320, 408);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "rgba(10,12,16,0.35)";
    g.fillRect(0, 0, 320, 408);
    const l = make(320, 408);
    const lg = l.getContext("2d")!;
    lg.setTransform(40, 0, 0, 40, -r.x0 * 40, -r.y0 * 40);
    if (id === "stack") drawStack(lg, 0, "M");
    else drawRoofs(lg, v, 12, id);
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = "source-in";
    lg.fillStyle = "#4fd8ff";
    lg.fillRect(0, 0, 320, 408);
    g.drawImage(l, 0, 0);
    if (id === "smoke") g.drawImage(l, 0, 0);
    const f = document.createElement("figure");
    const cap = document.createElement("figcaption");
    cap.textContent = label;
    f.append(v.cv, cap);
    $("inspect").append(f);
  }
}
/** Worst-case reach of the smoke, against the roof it stands on (m left before the roof edge). */
function smokeMargins(): string[] {
  return STACKS.map((s, i) => {
    const b = ROOFS_M[s.name]!;
    const d = smokeReach("A", 1);
    const half = smokeSize("A") * 1.15 * 0.5;
    const side = (0.16 + 0.15) * d * 0.75;
    const x = s.x + 0.27 + WX * d + WY * side + half;
    const y = s.y + WY * d + WX * side + half;
    return `${i ? "Diner" : "Apartments"}: ${Math.min(b[2] - x, b[3] - y).toFixed(1)} m`;
  });
}
function decayRows(): void {
  $("decay").innerHTML = STAGES.map((n, i) => {
    const s = i + 1;
    const f = fans.filter((q) => fanTurns(q, s, "A")).length;
    const v = vents.filter((q) => ventSteams(q, s, "A")).length;
    const c = STACKS.filter((_, k) => stackLit(k, s)).length;
    const bar = (a: number, b: number): string => `<i style="width:${(100 * a) / b}%"></i>`;
    return `<li><b>${s} ${n}</b><span class="bars"><span>Fans ${f} of ${fans.length}<em>${bar(f, fans.length)}</em></span><span>Steam ${v} of 6 roofs<em>${bar(v, 6)}</em></span><span>Chimneys ${c} of 2<em class="w">${bar(c, 2)}</em></span></span></li>`;
  }).join("");
}

/* ---------------------------------------------------------------- start */
async function start(): Promise<void> {
  await loadCity();
  const parts = roofParts();
  fans = fansOf(parts);
  vents = ventsOf(parts);
  seg("place", Object.entries(PLACES).map(([k, p]) => [k, p.label] as const), () => hero.full!, (v) => {
    hero.full = v;
    hero.r = PLACES[v]!.r;
  });
  seg("stage", STAGES.map((n, i) => [String(i + 1), `${i + 1} ${n}`] as const), () => String(hero.stage), (v) => (hero.stage = +v));
  seg("mode", [["now", "Today"], ["new", "Proposed"]], () => (hero.now ? "now" : "new"), (v) => (hero.now = v === "now"));
  seg("p-ch", [["A", "CH-A"], ["B", "CH-B"], ["C", "CH-C"], ["M", "CH-M"]], () => hero.picks.ch, (v) => (hero.picks.ch = v as Picks["ch"]));
  seg("p-sm", [["A", "SM-A"], ["B", "SM-B"]], () => hero.picks.sm, (v) => (hero.picks.sm = v as "A"));
  seg("p-fn", [["A", "FN-A"], ["B", "FN-B"]], () => hero.picks.fn, (v) => (hero.picks.fn = v as "A"));
  seg("p-st", [["A", "ST-A"], ["B", "ST-B"]], () => hero.picks.st, (v) => (hero.picks.st = v as "A"));
  const play = $("play");
  const label = (): void => void (play.textContent = playing ? "Pause" : "Play");
  play.onclick = () => {
    playing = !playing;
    label();
  };
  label();
  addLive(hero, heroInfo);
  $("load").remove();
  await new Promise((r) => setTimeout(r, 0));

  const ap = near(11.1, 1.1, 5.2);
  const di = near(0.1, 22.6, 5.2);
  card("chimneys", "CH-A", "Old brick stack", "1.2 × 0.8 m, two clay pots, one in use and sooty. Fits the old apartments.", ap, { ch: "A" }, 1, false);
  card("chimneys", "CH-B", "Steel stove pipe", "0.6 m round, rain cap, three wires, a tar patch. Looks added by hand, or a kitchen flue.", di, { ch: "B" }, 1, false);
  card("chimneys", "CH-C", "Long brick stack", "1.9 × 0.8 m, four pots, one broken. Heavier, and it crowds the diner's roof.", ap, { ch: "C" }, 1, false);
  card("smokes", "SM-A", "Thin stove smoke", `Pale grey, drifts about ${smokeReach("A", 1)} m, then gone. A small fire that somebody is feeding.`, near(11, 0.3, 7), { sm: "A" }, 2, true);
  card("smokes", "SM-B", "Heavy smoke", `Darker and denser, about ${smokeReach("B", 1)} m. Easier to notice, but it starts to look like a building on fire.`, near(11, 0.3, 7), { sm: "B" }, 2, false);
  const fz = near(30.9, 24.6, 3.6);
  card("fans", "FN-A", "They die with the power", "Shown at Breakdown: half have stopped, the others slow down and catch. All dead at Collapse.", fz, { fn: "A" }, 3, true);
  card("fans", "FN-B", "All turn until the blackout", "Shown at Breakdown: every fan still turns at full speed. All stop together at Collapse.", fz, { fn: "B" }, 3, false);
  const vz = near(41.1, 0.4, 6.8);
  card("steams", "ST-A", "One vent per roof", "A thin puff that comes and goes, 0.9 m long.", vz, { st: "A" }, 1, true);
  card("steams", "ST-B", "Every vent", "All 24 vents steam. Busier, and four times the drawing cost.", vz, { st: "B" }, 1, false);
  inspector();
  decayRows();
  $("margin").textContent = smokeMargins().join(", ");
  requestAnimationFrame(frame);
  addEventListener("resize", repaint);
  (window as unknown as Record<string, unknown>).__roofs = { ready: true, set: (o: Partial<View> & { place?: string }, t: number) => {
    playing = false;
    if (o.place) {
      hero.full = o.place;
      hero.r = PLACES[o.place]!.r;
    }
    Object.assign(hero, { stage: o.stage ?? hero.stage, now: o.now ?? hero.now, picks: o.picks ?? hero.picks });
    clock = t;
    repaint();
  }, dt: () => slow, fans: fans.length, vents: vents.length };
}
start().catch((e: unknown) => {
  $("load").textContent = "The page could not draw the roofs: " + String(e);
});
