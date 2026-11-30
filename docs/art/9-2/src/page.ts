/**
 * Story 9.2 proposal page: Downtown in five decay states + the extraction helicopter and its crew (X9).
 * Sections are rendered lazily (when scrolled into view); `window.__renderAll()` renders everything (page checks).
 */
import { loadStreetAtlas, renderNow, drawCollision, make, WHOLE, type Region } from "./render";
import { renderTake, DEFAULT_OPTS, ELEMENTS, GLASS_BREAK, profileTake, lastStats, type TakeOpts } from "./takeA";
import { shot, loadFire, GAME_PPM, SCREEN, ZOOM_OUT, type Shot } from "./scene";
import { STAGE_NAMES, STAGE_LIGHT, SEED, stageWorld, view } from "./world";
import { allTiles } from "./mat";
import { heliSection } from "./heli";
import { pipelineSection } from "./pipeline";

const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
function h(tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}
const opts: TakeOpts = { ...DEFAULT_OPTS };
let showCollision = false;

/* ---------------------------------------------------------------- lazy panels */
interface Panel {
  el: HTMLElement;
  draw: () => void;
  done: boolean;
}
const panels: Panel[] = [];
const io = new IntersectionObserver(
  (es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const p = panels.find((q) => q.el === e.target);
      if (p && !p.done) {
        p.done = true;
        p.draw();
      }
    }
  },
  { rootMargin: "400px" },
);
function lazy(el: HTMLElement, draw: () => void): HTMLElement {
  const p = { el, draw, done: false };
  panels.push(p);
  io.observe(el);
  return el;
}
function redrawAll(filter?: (p: Panel) => boolean): void {
  for (const p of panels) {
    if (filter && !filter(p)) continue;
    p.done = false;
    io.unobserve(p.el);
    io.observe(p.el);
  }
}
(window as unknown as { __prof: (s: number) => unknown }).__prof = (s: number) => {
  profileTake(true);
  renderTake(s, WHOLE, 42, DEFAULT_OPTS);
  profileTake(false);
  return { ...lastStats };
};
(window as unknown as { __renderAll: () => Promise<number> }).__renderAll = async (): Promise<number> => {
  let n = 0;
  for (const p of panels) {
    if (p.done) continue;
    p.done = true;
    p.draw();
    n++;
    await new Promise((r) => setTimeout(r, 0));
  }
  return n;
};
function fit(c: HTMLCanvasElement, cls = "fit"): HTMLCanvasElement {
  c.className = cls;
  return c;
}

/* ---------------------------------------------------------------- shots per stage */
export const SHOTS: Shot[] = [
  {
    cx: 10,
    cy: 15.2,
    actors: [
      { kind: "survivor", x: 9.6, y: 15.9, a: Math.PI },
      { kind: "survivor", x: 11.8, y: 17.0, a: Math.PI * 0.9 },
      { kind: "walker", x: 4.2, y: 16.6, a: 0.1 },
      { kind: "walker", x: 3.0, y: 18.9, a: -0.2, v: 1 },
    ],
  },
  {
    cx: 21,
    cy: 12.6,
    actors: [
      { kind: "survivor", x: 21.5, y: 13.4, a: -Math.PI / 2 },
      { kind: "survivor", x: 19.4, y: 15.8, a: Math.PI },
      { kind: "runner", x: 24.6, y: 7.6, a: Math.PI / 2 },
      { kind: "walker", x: 14.2, y: 13.6, a: 0, v: 2 },
      { kind: "walker", x: 26.8, y: 9.4, a: Math.PI * 0.75, v: 3 },
    ],
  },
  {
    cx: 8.6,
    cy: 17.4,
    actors: [
      { kind: "survivor", x: 9.8, y: 18.6, a: Math.PI * 1.1 },
      { kind: "survivor", x: 12.0, y: 16.4, a: Math.PI },
      { kind: "walker", x: 3.5, y: 21.0, a: -0.4 },
      { kind: "crawler", x: 2.2, y: 17.6, a: 0 },
      { kind: "walker", x: 1.2, y: 15.6, a: 0.2, v: 1 },
    ],
  },
  {
    cx: 34,
    cy: 22.6,
    actors: [
      { kind: "survivor", x: 33.4, y: 19.6, a: Math.PI / 2 },
      { kind: "survivor", x: 36.2, y: 19.2, a: Math.PI * 0.4 },
      { kind: "walker", x: 34.0, y: 21.0, a: -Math.PI / 2, v: 2 },
      { kind: "walker", x: 28.6, y: 28.0, a: -1.2 },
      { kind: "runner", x: 29.0, y: 25.6, a: -1.4, v: 1 },
    ],
    lampsOut: [8],
  },
  {
    cx: 21,
    cy: 13.6,
    actors: [
      { kind: "survivor", x: 22.6, y: 14.6, a: -2.4 },
      { kind: "survivor", x: 24.2, y: 15.6, a: -0.4 },
      { kind: "walker", x: 17.0, y: 10.8, a: 0.4 },
      { kind: "walker", x: 27.6, y: 11.0, a: Math.PI * 0.8, v: 3 },
      { kind: "walker", x: 30.4, y: 15.2, a: Math.PI, v: 1 },
      { kind: "runner", x: 15.4, y: 17.8, a: -0.1 },
    ],
  },
];

/* ---------------------------------------------------------------- whole-map compare (wipe) */
function wipe(stage: number): HTMLElement {
  const wrap = h("div", { class: "wipe" });
  const cvs = make(1536, 1024);
  cvs.className = "fit";
  const bar = h("div", { class: "seg" });
  let mode: "split" | "now" | "A" = "split";
  let split = 0.5;
  let now: HTMLCanvasElement | null = null;
  let a: HTMLCanvasElement | null = null;
  const paint = (): void => {
    if (!now || !a) return;
    const g = cvs.getContext("2d")!;
    g.clearRect(0, 0, cvs.width, cvs.height);
    if (mode === "now") g.drawImage(now, 0, 0);
    else if (mode === "A") g.drawImage(a, 0, 0);
    else {
      const x = Math.round(cvs.width * split);
      g.drawImage(now, 0, 0, x, cvs.height, 0, 0, x, cvs.height);
      g.drawImage(a, x, 0, cvs.width - x, cvs.height, x, 0, cvs.width - x, cvs.height);
      g.fillStyle = "#ffb648";
      g.fillRect(x - 1, 0, 2, cvs.height);
      g.font = "600 22px Oswald, system-ui";
      g.fillStyle = "rgba(0,0,0,0.6)";
      g.fillRect(x - 86, 10, 76, 30);
      g.fillRect(x + 10, 10, 120, 30);
      g.fillStyle = "#fff";
      g.fillText("NOW", x - 76, 33);
      g.fillText(opts.bd === "B" ? "TAKE A·B" : "TAKE A", x + 20, 33);
    }
    if (showCollision) drawCollision(g, stage, WHOLE, 32);
  };
  for (const m of ["split", "now", "A"] as const) {
    const b = h("button", { class: m === mode ? "on" : "" }, m === "split" ? "Split" : m === "now" ? "Now" : "Take A");
    b.onclick = (): void => {
      mode = m;
      bar.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      paint();
    };
    bar.append(b);
  }
  const move = (ev: PointerEvent): void => {
    const rc = cvs.getBoundingClientRect();
    split = Math.min(0.98, Math.max(0.02, (ev.clientX - rc.left) / rc.width));
    if (mode === "split") paint();
  };
  cvs.addEventListener("pointermove", (ev) => {
    if (ev.buttons || ev.pointerType === "mouse") move(ev);
  });
  cvs.addEventListener("pointerdown", move);
  wrap.append(bar, cvs, h("div", { class: "cap" }, "Whole map, 48 × 32 m at 32 px/m. Move over the picture (or drag) to slide the split; Now on the left, take A on the right. The game's own night of this stage is on both."));
  return lazy(wrap, () => {
    now = renderNow(stage, WHOLE, 32);
    a = renderTake(stage, WHOLE, 32, opts);
    paint();
  });
}

/* ---------------------------------------------------------------- material close-ups (2×) */
interface Close {
  id: string;
  title: string;
  stage: number;
  r: Region;
  note: string;
}
const CLOSE: Close[] = [
  { id: "shop-lit", title: "Shop front, lit (stage 1)", stage: 1, r: { x0: 0.6, y0: 8.4, w: 7.4, h: 4.2 }, note: "Corner shop: the sign band along the roof's street edge with its lightbox, mullions every 1.5 m, the window light on the strip (the game's spill). Roof: tar and gravel, parapet coping lit top-left." },
  { id: "shop-broken", title: "Shop front, broken (stage 2)", stage: 2, r: { x0: 0.6, y0: 8.4, w: 7.4, h: 4.2 }, note: "Its window spawn opened at stage 2: the bay at x 4 m is dark, the lightbox hangs, the glass lies outside on the sidewalk (big shards against the wall, fines further out)." },
  { id: "roof-wet", title: "Roof, ponding in the rain (stage 3)", stage: 3, r: { x0: 11, y0: 0, w: 7, h: 4.2 }, note: "Apartments: rolled roofing in 1 m courses, the water tank, HVAC; the tide lines round the drain hold water in the rain." },
  { id: "asphalt-wet", title: "Asphalt, wet, pothole full (stage 3)", stage: 3, r: { x0: 14.2, y0: 17.4, w: 6.0, h: 3.4 }, note: "Wheel-path polish, sealed cracks glossy when wet, the gutter running, a pothole full of water; the curb and the sidewalk slabs." },
  { id: "cracks-open", title: "Cracks opened, star cracks (stage 4)", stage: 4, r: { x0: 8.2, y0: 11.0, w: 6.4, h: 3.6 }, note: "The sealant torn off, edges spalled, gravel in the cracks; the street pile's impact cracked the asphalt, mud from the masonry dust." },
  { id: "soot", title: "Burnt car, soot washed to the gutter (stage 4)", stage: 4, r: { x0: 2.6, y0: 11.0, w: 7.4, h: 4.6 }, note: "The car that burned at Breakdown stays burnt with its soot (today it is a clean car again at stage 4); the rain carries the soot toward the gutter." },
  { id: "breach", title: "Breach and debris (stage 4)", stage: 4, r: { x0: 25.6, y0: 26.6, w: 6.4, h: 4.2 }, note: "Offices' west wall: the hole blown in at the breach spawn, masonry spilled out, its dust turned to mud by the rain." },
  { id: "caved", title: "Caved roof corner (stage 4)", stage: 4, r: { x0: 1.6, y0: 21.0, w: 6.0, h: 6.0 }, note: "Diner: joists across the hole at 0.4 m centres, deck boards fallen in, rain pooling inside, the sag round the hole." },
  { id: "litter", title: "Litter where people ran (stage 3)", stage: 3, r: { x0: 13.6, y0: 12.8, w: 4.6, h: 2.8 }, note: "The stage-3 debris spot (`debris_mid`): bags, papers, a shoe, cardboard; dark and wet in the rain." },
  { id: "weeds", title: "Weeds and moss (stage 5)", stage: 5, r: { x0: 9.6, y0: 21.6, w: 6.4, h: 3.8 }, note: "Lot edge, the parking wall and the gutter: the plants in the cracks and joints (VG-A or VG-B, see the switch at the top)." },
];
function closeCard(c: Close): HTMLElement {
  const ppm = 70;
  const wrap = h("div", { class: "card" }, h("h4", {}, c.title));
  const row = h("div", { class: "pair" });
  const lightSel = h("div", { class: "seg small" });
  let lit = false;
  let A: HTMLCanvasElement | null = null;
  let N: HTMLCanvasElement | null = null;
  const holderN = h("div", { class: "cell" }, h("div", { class: "tag" }, "Now"));
  const holderA = h("div", { class: "cell" }, h("div", { class: "tag" }, "Take A"));
  row.append(holderN, holderA);
  const draw = (): void => {
    N?.remove();
    A?.remove();
    N = fit(renderNow(c.stage, c.r, ppm));
    A = fit(renderTake(c.stage, c.r, ppm, opts, lit));
    if (!lit) N = fit(nowUnlit(c.stage, c.r, ppm));
    holderN.append(N);
    holderA.append(A);
  };
  for (const [k, label] of [
    [false, "Material only (no night)"],
    [true, "Night of the stage"],
  ] as const) {
    const b = h("button", { class: k === lit ? "on" : "" }, label);
    b.onclick = (): void => {
      lit = k;
      lightSel.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      draw();
    };
    lightSel.append(b);
  }
  wrap.append(lightSel, row, h("p", { class: "cap" }, `2× game size (70 px/m), ${c.r.w} × ${c.r.h} m. ${c.note}`));
  return lazy(wrap, draw);
}
import { drawBase, drawOverlay } from "../../../../apps/client/src/render/city/drawCity";
import { streetAtlas } from "./render";
import { cityScene } from "./world";
function nowUnlit(stage: number, r: Region, ppm: number): HTMLCanvasElement {
  const cs = cityScene(stage, streetAtlas());
  const cv = make(r.w * ppm, r.h * ppm);
  const g = cv.getContext("2d")!;
  const s = ppm / 32;
  g.setTransform(s, 0, 0, s, -r.x0 * ppm, -r.y0 * ppm);
  const bd = { x0: r.x0 * 32 - 96, y0: r.y0 * 32 - 96, x1: (r.x0 + r.w) * 32 + 96, y1: (r.y0 + r.h) * 32 + 96 };
  drawBase(g, s, cs, bd);
  drawOverlay(g, s, cs, bd);
  return cv;
}

/* ---------------------------------------------------------------- layer order checks */
const LAYER_CASES: { title: string; stage: number; r: Region; note: string }[] = [
  { title: "Weeds and a car at the curb", stage: 5, r: { x0: 41.2, y0: 17.2, w: 5.6, h: 3.2 }, note: "Weeds grow on the ground: under the car and under its shadow. (Take A's first build drew them over both: fixed.)" },
  { title: "Litter in a car's shadow", stage: 3, r: { x0: 13.6, y0: 13.0, w: 5.4, h: 3.8 }, note: "Litter lies on the asphalt: the car's shadow falls over it (take A: decay props before the props' shadows). Now: the stage debris is drawn after the shadows, so it stays unshaded inside the car's shadow." },
  { title: "Shop glass, fascia, curb", stage: 2, r: { x0: 1.6, y0: 9.4, w: 4.6, h: 2.8 }, note: "The sign band is part of the roof's edge (inside the footprint); the glass lies on the slabs below it, outside; the curb's lip over the gutter." },
  { title: "Soot, car, shadow (burnt car)", stage: 4, r: { x0: 3.4, y0: 12.4, w: 6.2, h: 3.6 }, note: "Order from above: asphalt → soot stain → the car's shadow → the car. The game's overlay draws the soot after the car's shadow (soot over shadow, a dark-on-dark miss); take A keeps the game's overlay for the approved props, so this is listed for the build story." },
  { title: "Rubble box over its impact cracks", stage: 4, r: { x0: 9.2, y0: 11.2, w: 4.4, h: 3.2 }, note: "The cracks and the mud are in the asphalt, under the 9.14 rubble box and its shadow (take A: impacts before the game's overlay)." },
  { title: "Gutter water over the paint", stage: 3, r: { x0: 17.2, y0: 18.4, w: 3.4, h: 2.4 }, note: "The wet film in the gutter lies over the stop bar and the cracks, under the potholes' own water. (Take A's first build drew it under the paint: fixed.)" },
];

/* ---------------------------------------------------------------- element inspector */
function inspector(): HTMLElement {
  const wrap = h("div", { class: "card" });
  const sel = h("select") as HTMLSelectElement;
  for (const e of ELEMENTS) sel.append(h("option", { value: e }, e));
  const st = h("select") as HTMLSelectElement;
  for (let s = 1; s <= 5; s++) st.append(h("option", { value: String(s) }, `Stage ${s} ${STAGE_NAMES[s - 1]}`));
  st.value = "4";
  const holder = h("div", {});
  const draw = (): void => {
    holder.innerHTML = "";
    holder.append(fit(renderTake(+st.value, WHOLE, 28, { ...opts, hi: sel.value }, false)));
  };
  sel.onchange = draw;
  st.onchange = draw;
  wrap.append(h("div", { class: "row" }, "Element ", sel, " at ", st), holder, h("p", { class: "cap" }, "Take A's drawing with only the chosen element at full strength, everything else at 25 %, no night (so each element can be checked alone: where it sits, what it touches, that it never floats). 'approved props' = the 9.14 cars, bus, sandbags, concrete barrier, pumps and the Ruins rubble boxes, drawn by the game's own overlay code, unchanged."));
  return lazy(wrap, draw);
}

/* ---------------------------------------------------------------- build */
async function main(): Promise<void> {
  await Promise.all([loadStreetAtlas(), loadFire()]);
  const app = $("#app");
  // controls
  const ctl = $("#controls");
  const mkSel = (label: string, values: [string, string][], get: () => string, set: (v: string) => void): HTMLElement => {
    const s = h("select") as HTMLSelectElement;
    for (const [v, t] of values) s.append(h("option", { value: v }, t));
    s.value = get();
    s.onchange = (): void => {
      set(s.value);
      redrawAll();
    };
    return h("label", {}, label + " ", s);
  };
  ctl.append(
    mkSel("BD", [["A", "BD-A top-down"], ["B", "BD-B raised face"]], () => opts.bd, (v) => (opts.bd = v as "A" | "B")),
    mkSel("VG", [["A", "VG-A always there"], ["B", "VG-B time-lapse"]], () => opts.vg, (v) => (opts.vg = v as "A" | "B")),
    mkSel("Ruins", [["0", "RU1 concrete"], ["1", "RU2 brick"], ["2", "RU3 slab"], ["3", "RU4 gutted (endless)"]], () => String(view.ruinsLook), (v) => (view.ruinsLook = +v)),
    mkSel("Collapse", [["0", "CO1 haze"], ["1", "CO2 fog bank"], ["2", "CO3 ash"], ["3", "CO4 flood"]], () => String(view.collapseStyle), (v) => (view.collapseStyle = +v)),
  );
  const cb = h("input", { type: "checkbox" }) as HTMLInputElement;
  cb.onchange = (): void => {
    showCollision = cb.checked;
    redrawAll();
  };
  ctl.append(h("label", {}, cb, " collision / cover / spawns"));

  // stages
  const stages = $("#stages");
  for (let s = 1; s <= 5; s++) {
    const sw = stageWorld(s);
    const card = h("section", { class: "stage", id: `stage${s}` });
    card.append(h("h3", {}, `Stage ${s} · ${STAGE_NAMES[s - 1]}`, h("span", { class: "sub" }, ` ${STAGE_LIGHT[s - 1]}`)));
    card.append(h("p", { class: "what" }, STAGE_WHAT[s - 1]!));
    card.append(wipe(s));
    // gameplay camera
    const cam = h("div", { class: "pair cams" });
    const cN = h("div", { class: "cell" }, h("div", { class: "tag" }, "Now · game camera 844 × 390, 35.2 px/m"));
    const cA = h("div", { class: "cell" }, h("div", { class: "tag" }, "Take A · game camera"));
    cam.append(cN, cA);
    card.append(
      lazy(cam, () => {
        cN.append(fit(shot(s, "now", SHOTS[s - 1]!, opts, GAME_PPM, true, showCollision), "game"));
        cA.append(fit(shot(s, "A", SHOTS[s - 1]!, opts, GAME_PPM, true, showCollision), "game"));
      }),
    );
    const zo = h("div", { class: "pair cams" });
    const zN = h("div", { class: "cell" }, h("div", { class: "tag" }, "Now · 0.6× zoom-out (12.3), 40 × 18.5 m"));
    const zA = h("div", { class: "cell" }, h("div", { class: "tag" }, "Take A · 0.6× zoom-out"));
    zo.append(zN, zA);
    const zshot: Shot = { cx: 24, cy: 15.9, actors: [{ kind: "survivor", x: 23, y: 18.2, a: -1.4 }, { kind: "survivor", x: 25.4, y: 18.8, a: -1.8 }, { kind: "walker", x: 13, y: 16, a: 0 }, { kind: "walker", x: 35, y: 12.5, a: Math.PI }], t: 0.2 };
    card.append(
      lazy(zo, () => {
        zN.append(fit(shot(s, "now", zshot, opts, GAME_PPM * ZOOM_OUT, true, showCollision), "game"));
        zA.append(fit(shot(s, "A", zshot, opts, GAME_PPM * ZOOM_OUT, true, showCollision), "game"));
      }),
    );
    const burnt = sw.burnt.length ? ` Burnt this run: ${sw.burnt.join(", ")}.` : "";
    card.append(h("p", { class: "cap" }, `Run seed ${SEED} (its decay draw).${burnt} Over the bake (approximations of the game's views): standing police lines, survivors and zombies for scale (the relit 9.13 pictures), FI-R car fire, rain${s === 4 ? ", one lamp dropped out" : ""}${s === 5 ? ", the blackout (BL1, 10 % light: wave 9) with the fog ring 9 → 10 m round the first survivor and the beams cut out" : ""}, the edge vignette.`));
    stages.append(card);
  }
  // materials
  const mats = $("#materials");
  for (const c of CLOSE) mats.append(closeCard(c));
  $("#inspect").append(inspector());
  // layer order: the city's touching pairs, zoomed, material only (so the order is what you see)
  const lc = $("#layers");
  for (const c of LAYER_CASES) {
    const wrap = h("div", { class: "pose" }, h("div", { class: "tag" }, `${c.title} · stage ${c.stage} · 100 px/m, no night`));
    const row = h("div", { class: "pair tight" });
    wrap.append(row, h("div", { class: "cap" }, c.note));
    lc.append(
      lazy(wrap, () => {
        row.innerHTML = "";
        row.append(fit(nowUnlit(c.stage, c.r, 100)), fit(renderTake(c.stage, c.r, 100, opts, false)));
      }),
    );
  }
  // helicopter + crew
  heliSection($("#heli"));
  pipelineSection($("#pipeline"));
  void app;
  void allTiles;
  void GLASS_BREAK;
  void SCREEN;
  (window as unknown as { __ready: boolean }).__ready = true;
}

const STAGE_WHAT = [
  "Dusk. An old, patched, crowned street: wet gutters (rain 0.5), sealed cracks, polished wheel paths, worn crosswalk paint where tyres run; shop fronts lit; roofs with tide-line stains round their drains.",
  "Panic. Skid marks from each car that slewed off its curb to where it stopped; the lot car's reverse arcs; litter where people ran; the corner shop, diner and offices windows smashed where their window spawns open, glass outside on the sidewalk, their sign bands dark.",
  "Breakdown, heavy rain. Everything wet: gutters running, potholes full, roof ponds shining, drains backed up with trash; the apartments, warehouse and kiosk windows go (their spawns open); two cars burn (FI-R).",
  "Ruins. The fires are out but the cars stay burnt, their soot washing to the gutter; the sealed cracks tear open; masonry from the rubble piles star-cracked the asphalt and its dust turned to mud; the breaches blown in; the diner's roof corner caved.",
  "Collapse. Power out, blackout and fog; the second roof corner caves (apartments), the fallen streetlight across the crosswalk; weeds and moss in the open cracks, joints and roof ponds; flood water (CO4) or ash (CO3) by the run's style.",
];

main().catch((e) => {
  console.error(e);
  document.body.prepend(h("pre", { class: "err" }, String(e?.stack ?? e)));
});
