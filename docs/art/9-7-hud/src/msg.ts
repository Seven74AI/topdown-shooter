/**
 * Story 9.7 UI art, page 3: messages and warnings, in the picked H1 language (page 1) with B1 (page 2).
 *
 * Real game frames (Practice solo, wave 1): the decay-stage banner ("Panic", forced to stage 2 with the dev cheat), the
 * car-alarm event banner, and the Behemoth's arrival (its banner and DANGER marker = the P1 warning look, "just perfect",
 * designer 2026-11-24: kept exactly; the takes reuse the game's own pixels, cropped from the Now frame).
 *
 * The takes differ in how a centre message looks:
 *  M1 Plate banner: an H1 plate with a small kicker ("STAGE 2 OF 5" / "EVENT"), the title (white; amber for an event you
 *     can use) and one line of what it means. Never wraps badly; the same plate family as the HUD.
 *  M2 Title card: no plate; big tracked letters with a dark halo between two thin rules, like a chapter title. Most
 *     cinematic, least boxed.
 *  M3 Top ribbon: the message moves up to a slim band under the wave line, so the middle of the screen (survivor and
 *     horde) stays clear. Smallest, but the least "event-like".
 * Shared layout rules (all takes), each a fix for an overlap found in the game:
 *  R1 The DANGER edge marker steps inward past ☰, ping, swap and medkit buttons at the same height (today at 568 × 320 it
 *     sits on the swap button; deferred-work also logs it touching ☰).
 *  R2 While a centre banner shows, the loot line ("Bag found!") moves just under it (deferred-work: drawn over the boss
 *     banner).
 *  R3 Notices (e.g. "Lowered quality · Settings") use one lane at the bottom centre, never the banner zone (seen in the
 *     game: drawn over the Behemoth banner at 800 × 360).
 */
import { G, IMG, loadImg, F, text, measure, rr, H1, h1Plate, drawH1, layout, makeTextures, STATES, type State } from "./hud";
import { SLOT_COLOR_CSS } from "../../../../apps/client/src/render/playerColors";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import decay800 from "./bg/decay-800.jpg";
import decay568 from "./bg/decay-568.jpg";
import event800 from "./bg/event-800.jpg";
import event568 from "./bg/event-568.jpg";
import boss800 from "./bg/boss-800.jpg";
import boss568 from "./bg/boss-568.jpg";
import nowDecay800 from "./bg/now-decay-800.jpg";
import nowDecay568 from "./bg/now-decay-568.jpg";
import nowEvent800 from "./bg/now-event-800.jpg";
import nowEvent568 from "./bg/now-event-568.jpg";
import nowBoss800 from "./bg/now-boss-800.jpg";
import nowBoss568 from "./bg/now-boss-568.jpg";

type Take = "now" | "M1" | "M2" | "M3";
type Shot = "decay" | "event" | "boss";
interface Msg { kicker: string; title: string; sub: string; amber: boolean }
const MSG: Record<"decay" | "event", Msg> = {
  decay: { kicker: "STAGE 2 OF 5", title: "PANIC", sub: "Cars pull into the road · police lines", amber: false },
  event: { kicker: "EVENT", title: "CAR ALARM", sub: "Shoot it to set it off", amber: true },
};
const LOOT = { who: "Mo", slot: 1 };

// ---------------------------------------------------------------------------------------------- centre message styles
/** Draws the message; returns its bottom y (CSS px) so the loot line can sit under it (R2). */
function message(g: G, take: Exclude<Take, "now">, w: number, m: Msg): number {
  const titleC = m.amber ? H1.amber : H1.white;
  if (take === "M1") {
    const tw = measure(g, m.title, F(26, 600), 3), sw = measure(g, m.sub, F(15, 400)), kw = measure(g, m.kicker, F(14, 500), 2);
    const pw = Math.min(w - 120, Math.max(tw, sw, kw) + 44), px = w / 2 - pw / 2, py = 66, ph = 82;
    h1Plate(g, px, py, pw, ph, 4);
    if (m.amber) { g.fillStyle = H1.amber; g.fillRect(px + 14, py + ph - 7, pw - 28, 2.5); }
    text(g, m.kicker, w / 2, py + 15, F(14, 500), H1.label, "center", 2);
    text(g, m.title, w / 2, py + 38, F(26, 600), titleC, "center", 3);
    text(g, m.sub, w / 2, py + 62, F(15, 400), "#d5dade", "center");
    return py + ph;
  }
  if (take === "M2") {
    const cy = 104;
    g.save(); g.translate(w / 2, cy); g.scale(220, 60);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, "rgba(6,8,10,0.55)"); gr.addColorStop(1, "rgba(6,8,10,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    g.save(); g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 8; g.shadowOffsetY = 1;
    const kw = measure(g, m.kicker, F(14, 500), 3);
    text(g, m.kicker, w / 2, cy - 30, F(14, 500), "rgba(225,230,235,0.85)", "center", 3);
    g.fillStyle = "rgba(225,230,235,0.55)"; g.fillRect(w / 2 - kw / 2 - 52, cy - 30, 40, 1); g.fillRect(w / 2 + kw / 2 + 12, cy - 30, 40, 1);
    text(g, m.title, w / 2, cy, F(34, 600), titleC, "center", 6);
    text(g, m.sub, w / 2, cy + 28, F(15, 400), "rgba(235,238,241,0.9)", "center", 0.5);
    g.restore();
    return cy + 40;
  }
  // M3: slim ribbon under the wave line
  const y = 46, h = 32, line = `${m.title} · ${m.sub}`;
  const tab = m.kicker, tabW = measure(g, tab, F(14, 600), 1.5) + 18;
  const lw = measure(g, m.title, F(16, 600), 1.5) + measure(g, ` · ${m.sub}`, F(14, 400));
  const bw = Math.min(w - 240, tabW + lw + 26), bx = w / 2 - bw / 2;
  h1Plate(g, bx, y, bw, h, 3, false);
  rr(g, bx + 3, y + 3, tabW, h - 6, 2); g.fillStyle = m.amber ? "rgba(240,166,64,0.9)" : "#3a4048"; g.fill();
  text(g, tab, bx + 3 + tabW / 2, y + h / 2, F(14, 600), m.amber ? "#1a1408" : H1.white, "center", 1.5);
  const tx = bx + tabW + 14;
  const t1 = text(g, m.title, tx, y + h / 2, F(16, 600), titleC, "left", 1.5);
  text(g, ` · ${m.sub}`, tx + t1, y + h / 2 + 0.5, F(14, 400), "#d5dade");
  void line;
  return y + h;
}
function lootLine(g: G, take: Exclude<Take, "now">, w: number, top: number): void {
  const slot = SLOT_COLOR_CSS[LOOT.slot] ?? "#ff9f43";
  const t1 = "BAG FOUND", t2 = ` · ${LOOT.who}`;
  const wTot = measure(g, t1, F(14, 600), 1.5) + measure(g, t2, F(14, 500)) + 34;
  const x = w / 2 - wTot / 2, y = top + 6;
  if (take === "M2") {
    g.save(); g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 6;
  } else h1Plate(g, x, y, wTot, 24, 3, false);
  g.beginPath(); g.arc(x + 13, y + 12, 4.5, 0, 7); g.fillStyle = slot; g.fill(); g.strokeStyle = "#111"; g.lineWidth = 1; g.stroke();
  const a = text(g, t1, x + 24, y + 12.5, F(14, 600), "#ffffff", "left", 1.5);
  text(g, t2, x + 24 + a, y + 12.5, F(14, 500), slot);
  if (take === "M2") g.restore();
}
function notice(g: G, take: Exclude<Take, "now">, w: number, h: number, t: string, link: string): void {
  const a = measure(g, t, F(14, 500)), b = measure(g, link, F(14, 600), 1);
  const bw = a + b + 40, x = w / 2 - bw / 2 - 40, y = h - 64;
  if (take === "M2") { g.save(); g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 6; } else h1Plate(g, x, y, bw, 28, 3, false);
  text(g, t, x + 12, y + 14, F(14, 500), "#d5dade");
  text(g, link, x + 12 + a + 14, y + 14, F(14, 600), H1.amber, "left", 1);
  if (take === "M2") g.restore();
}

// ---------------------------------------------------------------------------------------------- the P1 boss plates (game pixels)
/** CSS-px rects of the game's own P1 banner and DANGER marker in now-boss-568 (2× jpg). */
const P1 = { banner: { x: 181, y: 63, w: 206, h: 50 }, danger: { x: 426, y: 140, w: 128, h: 39 } };
function pasteP1(g: G, part: "banner" | "danger", dx: number, dy: number): void {
  const img = IMG["now-boss-568"]; const r = P1[part];
  if (!img?.naturalWidth) return;
  // the banner stays where the game drew it (same street under it); the moved marker is glow on dark glass, so it is
  // laid on with "lighten" to keep the street under its new place
  g.save(); if (part === "danger") g.globalCompositeOperation = "lighten";
  g.drawImage(img, r.x * 2, r.y * 2, r.w * 2, r.h * 2, dx, dy, r.w, r.h);
  g.restore();
}

// ---------------------------------------------------------------------------------------------- frames
const WAVE: State = { ...(STATES.wave as State), hp: 100 };
const BUILD: State = { ...(STATES.build as State) };
function drawTake(g: G, take: Exclude<Take, "now">, shot: Shot, w: number, h: number): void {
  const L = layout(w, h, shot === "decay" ? "build" : "wave");
  drawH1(g, L, shot === "decay" ? BUILD : WAVE, "all");
  if (shot !== "boss") { message(g, take, w, MSG[shot]); return; }
  // the P1 banner at its place, the DANGER marker per R1 (stepped inward past the swap button, same height)
  const bx = w / 2 - P1.banner.w / 2, by = 63;
  pasteP1(g, "banner", bx, by);
  const dy = Math.round(L.swap.y - P1.danger.h / 2);
  const right = L.swap.x - L.swap.r - 8;
  pasteP1(g, "danger", right - P1.danger.w, dy);
  lootLine(g, take, w, by + P1.banner.h);     // R2
  notice(g, take, w, h, "Lowered quality for a smoother game", "SETTINGS"); // R3
}
const NAMES: Record<Take, string> = { now: "Now (the game today)", M1: "M1 · Plate banner", M2: "M2 · Title card", M3: "M3 · Top ribbon" };
function frame(take: Take, shot: Shot, w: number, h: number, scale = 2): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
  const g = c.getContext("2d") as G;
  const img = IMG[(take === "now" ? "now-" : "") + shot + "-" + w];
  if (img?.naturalWidth) g.drawImage(img, 0, 0, c.width, c.height);
  if (take !== "now") { g.save(); g.scale(scale, scale); drawTake(g, take, shot, w, h); g.restore(); }
  return c;
}
function el(tag: string, cls?: string, html?: string): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
function figure(c: HTMLCanvasElement, cap: string, cssW: number): HTMLElement { const f = el("figure"); c.style.width = `${cssW}px`; c.style.maxWidth = "100%"; f.append(c, el("figcaption", "", cap)); return f; }
function section(id: string, title: string, intro: string): HTMLElement { const s = el("section"); s.id = id; s.append(el("h2", "", title), el("p", "intro", intro)); document.getElementById("main")!.append(s); return s; }
function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, zoom: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w * zoom * 2; c.height = h * zoom * 2;
  const g = c.getContext("2d") as G; g.imageSmoothingQuality = "high";
  g.drawImage(src, x * 4, y * 4, w * 4, h * 4, 0, 0, c.width, c.height);
  c.style.width = `${w * zoom}px`;
  return c;
}
async function main(): Promise<void> {
  for (const [wgt, src] of [["400", oswald400], ["500", oswald500], ["600", oswald600]] as const) { const f = new FontFace("Oswald", `url(${src})`, { weight: wgt }); await f.load(); document.fonts.add(f); }
  await Promise.all([
    loadImg("decay-800", decay800), loadImg("decay-568", decay568), loadImg("event-800", event800), loadImg("event-568", event568), loadImg("boss-800", boss800), loadImg("boss-568", boss568),
    loadImg("now-decay-800", nowDecay800), loadImg("now-decay-568", nowDecay568), loadImg("now-event-800", nowEvent800), loadImg("now-event-568", nowEvent568), loadImg("now-boss-800", nowBoss800), loadImg("now-boss-568", nowBoss568),
  ]);
  makeTextures();
  const TAKES: Take[] = ["now", "M1", "M2", "M3"];
  const rows: [Shot, string, string][] = [
    ["decay", "A new decay stage", "The build phase where the city turns to stage 2. Today: \"Panic\" in plain letters over the street."],
    ["event", "An event you can use", "The car alarm at the start of a wave. Today: one amber line that breaks onto two lines at 568 × 320 and is hard to read over the street."],
    ["boss", "The Behemoth arrives (layout rules R1–R3)", "The banner and DANGER marker are the P1 look (kept, the game's own pixels). Same rules in every take: DANGER steps inward past the swap button (R1); the loot line sits under the banner (R2); a notice uses the bottom lane (R3). Takes differ only in the loot line and notice style. The Now frame at 800 × 360 caught the marks mid-flicker."],
  ];
  for (const [shot, title, intro] of rows) {
    const sec = section(shot, title, intro);
    for (const [w, h] of [[800, 360], [568, 320]] as const) {
      sec.append(el("h3", "", `${w} × ${h}`));
      const grid = el("div", "grid");
      for (const t of TAKES) grid.append(figure(frame(t, shot, w, h), NAMES[t], w));
      sec.append(grid);
    }
  }
  const zs = section("zoom", "Zoomed: the same frame side by side (2×)", "568 × 320: the event message, and the top-right corner of the Behemoth frame (DANGER vs the swap button).");
  for (const [name, shot, x, y, w, h] of [["Event message", "event", 84, 30, 400, 150], ["DANGER marker and swap button", "boss", 300, 40, 268, 180]] as const) {
    zs.append(el("h3", "", name));
    const grid = el("div", "grid zoom");
    for (const t of TAKES) { const c = crop(frame(t, shot, 568, 320, 4), x, y, w, h, 2); grid.append(figure(c, NAMES[t], parseFloat(c.style.width))); }
    zs.append(grid);
  }
  document.getElementById("loading")?.remove();
}
void main();
