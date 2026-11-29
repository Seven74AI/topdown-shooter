/**
 * Story 9.7 UI art, page 2: build mode, in the picked H1 language (Lumen field plates, designer 2026-11-29).
 *
 * The frames are the real game (Practice solo, build phase of wave 1): placing a Wood barricade, the undo button right
 * after closing placement, and a placed barricade selected (action bar). "Now" = the game's screenshot; each take = the
 * same frame with the HUD hidden and redrawn in code. Positions and sizes are the game's (measured on its screenshots).
 *
 * All three takes are H1 (plates, discs, Oswald, one light from the upper left). They differ only in how an action
 * says what it does (the open question of this page):
 *  B1 Meaning edge: every button is a neutral plate; its meaning colour is a thin band at its foot and tints its icon
 *     (Place / Move green-teal like today, Take back and Upgrade amber = money, Repair steel-green). ✕ is steel, not red
 *     (in play red = danger).
 *  B2 One accent: every button neutral and white; only the main action (Place, and Move in the action bar) carries the
 *     amber accent line, as Ready does. Money shows as amber text (+$40). Calmest, most like page 1.
 *  B3 Commit disc: Place is a filled muted-green disc (the one "do it" button, biggest and clearly different); the action
 *     bar becomes ONE segmented plate (dividers between actions) with icon over label; meaning colours only on icons.
 * Shared by all three: the info lines sit on one H1 plate right-aligned above the bar, in Oswald, so at 568 × 320 they
 * fit in two lines (today they break as "… · HP" / "200/200"); the undo button keeps its amber time ring.
 */
import { G, IMG, loadImg, F, text, measure, rr, H1, h1Plate, h1Disc, drawH1, layout, makeTextures, STATES, iconImg, buildIcon, drawIconFit, swapGlyph, type State } from "./hud";
import { weaponIconUrl } from "../../../../apps/client/src/render/city/weaponArt";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import place800 from "./bg/place-800.jpg";
import place568 from "./bg/place-568.jpg";
import undo800 from "./bg/undo-800.jpg";
import undo568 from "./bg/undo-568.jpg";
import select800 from "./bg/select-800.jpg";
import select568 from "./bg/select-568.jpg";
import nowPlace800 from "./bg/now-place-800.jpg";
import nowPlace568 from "./bg/now-place-568.jpg";
import nowUndo800 from "./bg/now-undo-800.jpg";
import nowUndo568 from "./bg/now-undo-568.jpg";
import nowSelect800 from "./bg/now-select-800.jpg";
import nowSelect568 from "./bg/now-select-568.jpg";

type Take = "now" | "B1" | "B2" | "B3";
type Shot = "place" | "undo" | "select";
type Act = "move" | "upgrade" | "repair" | "sell" | "takeback" | "close";

// ---------------------------------------------------------------------------------------------- the game's positions
interface BL {
  place: { x: number; y: number; r: number }; rot: { x: number; y: number; r: number }; close: { x: number; y: number; r: number };
  titleR: number; titleY: number; chip: { right: number; cy: number }; undo: { x: number; y: number; r: number }; swap: { x: number; y: number };
  bar: { y: number; xs: number[]; w: number; h: number }; infoR: number;
}
const BLS: Record<number, BL> = {
  800: { place: { x: 707, y: 268, r: 38 }, rot: { x: 610, y: 280, r: 30 }, close: { x: 719, y: 164, r: 24 }, titleR: 781, titleY: 80, chip: { right: 784, cy: 115 }, undo: { x: 636, y: 213, r: 22 }, swap: { x: 651, y: 147 }, bar: { y: 220, xs: [448, 534, 620, 706], w: 78, h: 56 }, infoR: 781 },
  568: { place: { x: 476, y: 228, r: 38 }, rot: { x: 378, y: 240, r: 30 }, close: { x: 488, y: 124, r: 24 }, titleR: 549, titleY: 81, chip: { right: 451, cy: 124 }, undo: { x: 404, y: 173, r: 22 }, swap: { x: 520, y: 106 }, bar: { y: 180, xs: [302, 388, 474], w: 78, h: 56 }, infoR: 549 },
};
const BUILD: State = { ...(STATES.build as State), money: 2960, count: "1/6" };

// ---------------------------------------------------------------------------------------------- glyphs (white, 1 light)
function glyph(g: G, kind: Act | "rotate" | "undo" | "check", cx: number, cy: number, c: string, s = 1): void {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round";
  const arrowHead = (x: number, y: number, a: number): void => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.lineTo(-5, -3.5); g.lineTo(-5, 3.5); g.closePath(); g.fill(); g.restore(); };
  switch (kind) {
    case "move": for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 7, Math.sin(a) * 7); g.stroke(); arrowHead(Math.cos(a) * 10, Math.sin(a) * 10, a); } break;
    case "upgrade": for (const dy of [3, -3]) { g.beginPath(); g.moveTo(-7, dy + 3); g.lineTo(0, dy - 4); g.lineTo(7, dy + 3); g.stroke(); } break;
    case "repair": {
      // a spanner: thick handle, open jaw facing up-right
      g.lineWidth = 3.2; g.beginPath(); g.moveTo(-7, 7); g.lineTo(1.5, -1.5); g.stroke();
      g.lineWidth = 2.6; g.beginPath(); g.arc(4.2, -4.2, 4.6, -Math.PI / 4 + 0.75, -Math.PI / 4 - 0.75 + Math.PI * 2); g.stroke();
      break;
    }
    case "sell": case "takeback": g.beginPath(); g.arc(1, 1, 6.5, -Math.PI * 0.9, Math.PI * 0.6); g.stroke(); arrowHead(-5.5, -2.5, -Math.PI * 0.55); break;
    case "close": g.lineWidth = 2.6; g.beginPath(); g.moveTo(-6, -6); g.lineTo(6, 6); g.moveTo(6, -6); g.lineTo(-6, 6); g.stroke(); break;
    case "rotate": g.beginPath(); g.arc(0, 0, 8, -Math.PI * 0.35, Math.PI * 1.35); g.stroke(); arrowHead(4.8, -6.6, Math.PI * 0.12); break;
    case "undo": g.beginPath(); g.arc(1, 2, 6.5, -Math.PI * 1.0, Math.PI * 0.55); g.stroke(); arrowHead(-5.5, 0.5, Math.PI * 0.5); break;
    case "check": g.lineWidth = 2.8; g.beginPath(); g.moveTo(-7, 0); g.lineTo(-2, 5); g.lineTo(7, -5); g.stroke(); break;
  }
  g.restore();
}

// ---------------------------------------------------------------------------------------------- shared H1 pieces
const MEANING: Record<Act | "place", string> = { place: "#6fbf73", move: "#4fc3b4", upgrade: "#f0a640", repair: "#8fc9a0", sell: "#f0a640", takeback: "#f0a640", close: "#aeb6bf" };
interface Btn { act: Act; label: string; sub?: string; money?: string; disabled?: boolean }
const BAR_TODAY: Btn[] = [{ act: "move", label: "Move" }, { act: "repair", label: "Repair", sub: "full HP", disabled: true }, { act: "takeback", label: "Take back", money: "+$40" }, { act: "close", label: "" }];
/** The info lines on one plate, right-aligned (wraps in Oswald 14 / 16 px within `maxW`). */
function infoPlate(g: G, right: number, bottom: number, lines: [string, string, string][], maxW: number): void {
  const widths = lines.map(([t, , f]) => measure(g, t, f));
  const w = Math.min(maxW, Math.max(...widths) + 22), lh = 20, h = lines.length * lh + 12;
  g.save(); g.globalAlpha = 0.78; h1Plate(g, right - w, bottom - h, w, h); g.restore();
  lines.forEach(([t, c, f], i) => text(g, t, right - 11, bottom - h + 6 + lh * i + lh / 2, f, c, "right"));
}
function chip(g: G, right: number, cy: number, t: string, edge: string): void {
  const w = measure(g, t, F(14, 500)) + 18;
  h1Plate(g, right - w, cy - 13, w, 26, 3, false);
  rr(g, right - w + 0.5, cy - 12.5, w - 1, 25, 3); g.strokeStyle = edge; g.lineWidth = 1.2; g.stroke();
  text(g, t, right - w / 2, cy + 0.5, F(14, 500), H1.white, "center");
}

// ---------------------------------------------------------------------------------------------- the takes
function actionButton(g: G, take: Take, x: number, y: number, w: number, h: number, b: Btn, main: boolean): void {
  const col = MEANING[b.act];
  g.save(); if (b.disabled) g.globalAlpha = 0.5;
  if (take !== "B3") h1Plate(g, x, y, w, h, 3, b.act !== "close");
  const label = b.label.toUpperCase();
  const iconC = take === "B1" || take === "B3" ? col : H1.white;
  if (b.act === "close") glyph(g, "close", x + w / 2, y + h / 2, take === "B1" ? H1.white : H1.white);
  else {
    glyph(g, b.act, x + w / 2, y + 15, iconC, 0.95);
    const line2 = b.money ?? b.sub;
    text(g, label, x + w / 2, y + (line2 ? 32 : 38), F(14, 600), H1.white, "center", 0.8);
    if (line2) text(g, line2, x + w / 2, y + 47, F(14, 500), b.money ? H1.amber : H1.label, "center");
  }
  if (take === "B1" && b.act !== "close") { g.fillStyle = col; g.fillRect(x + 10, y + h - 4, w - 20, 2.5); }
  if (take === "B2" && main) { g.fillStyle = H1.amber; g.fillRect(x + 12, y + h - 4, w - 24, 2.5); }
  g.restore();
}
function drawBar(g: G, take: Take, L: BL, w: number, h: number): void {
  const btns = BAR_TODAY.slice(0, L.bar.xs.length);
  if (take === "B3") {
    // one segmented plate over the whole row
    const x0 = L.bar.xs[0] as number, x1 = (L.bar.xs[L.bar.xs.length - 1] as number) + L.bar.w;
    h1Plate(g, x0, L.bar.y, x1 - x0, L.bar.h, 4);
    g.fillStyle = "rgba(255,255,255,0.10)";
    for (let i = 1; i < L.bar.xs.length; i++) g.fillRect((L.bar.xs[i] as number) - 4.5, L.bar.y + 10, 1, L.bar.h - 20);
  }
  btns.forEach((b, i) => actionButton(g, take, L.bar.xs[i] as number, L.bar.y, L.bar.w, L.bar.h, b, b.act === "move"));
  const narrow = w < 700;
  infoPlate(g, L.infoR, L.bar.y - 8, [
    [`Wood barricade · Yours · HP 200/200`, H1.white, F(15, 600)],
    [`→ Reinforced barricade · 350 HP`, H1.label, F(14, 500)],
  ], narrow ? 250 : 340);
  void h;
}
function drawPlace(g: G, take: Take, L: BL, w: number): void {
  // title + count chip (the game's two info lines), ✕, rotate, Place
  const tt = "WOOD BARRICADE", tw = measure(g, tt, F(16, 600), 1), pr = "$40", pw = measure(g, pr, F(16, 600));
  const pwid = tw + pw + 34;
  h1Plate(g, L.titleR - pwid, L.titleY - 15, pwid, 30);
  text(g, tt, L.titleR - pwid + 11, L.titleY, F(16, 600), H1.white, "left", 1);
  text(g, pr, L.titleR - 11, L.titleY, F(16, 600), H1.amber, "right");
  chip(g, L.chip.right, w < 700 ? L.chip.cy : L.chip.cy + 6, w < 700 ? "×6 LEFT" : "×6 LEFT · TURN WITH ⟳", "rgba(167,174,182,0.6)");
  // ✕ (steel in every take: red is danger in play)
  h1Disc(g, L.close.x, L.close.y, L.close.r); glyph(g, "close", L.close.x, L.close.y, H1.white);
  h1Disc(g, L.rot.x, L.rot.y, L.rot.r); glyph(g, "rotate", L.rot.x, L.rot.y, H1.white, 1.1);
  const P = L.place;
  if (take === "B3") {
    g.save(); g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 7; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2.5;
    g.beginPath(); g.arc(P.x, P.y, P.r, 0, 7); const fg = g.createLinearGradient(P.x - P.r, P.y - P.r, P.x + P.r, P.y + P.r); fg.addColorStop(0, "#5f9a5e"); fg.addColorStop(1, "#2f5a33"); g.fillStyle = fg; g.fill(); g.restore();
    const sh = g.createRadialGradient(P.x - 12, P.y - 14, 2, P.x, P.y, P.r); sh.addColorStop(0, "rgba(255,255,255,0.22)"); sh.addColorStop(0.7, "rgba(255,255,255,0)");
    g.beginPath(); g.arc(P.x, P.y, P.r, 0, 7); g.fillStyle = sh; g.fill();
    const fr = g.createLinearGradient(P.x - P.r, P.y - P.r, P.x + P.r, P.y + P.r); fr.addColorStop(0, "#9aa1a9"); fr.addColorStop(1, "#30353a");
    g.beginPath(); g.arc(P.x, P.y, P.r - 1, 0, 7); g.strokeStyle = fr; g.lineWidth = 2; g.stroke();
    glyph(g, "check", P.x, P.y - 9, "#ffffff");
    text(g, "PLACE", P.x, P.y + 12, F(16, 600), "#ffffff", "center", 1.5);
  } else {
    h1Disc(g, P.x, P.y, P.r, take === "B1" ? MEANING.place : undefined);
    glyph(g, "check", P.x, P.y - 9, take === "B1" ? MEANING.place : H1.white);
    text(g, "PLACE", P.x, P.y + 12, F(16, 600), H1.white, "center", 1.5);
    if (take === "B2") { g.fillStyle = H1.amber; g.fillRect(P.x - 18, P.y + 24, 36, 2.5); }
  }
}
function drawUndo(g: G, take: Take, L: BL): void {
  const U = L.undo;
  h1Disc(g, U.x, U.y, U.r);
  // the game's undo time ring (amber = time left to take it back), kept in every take
  g.beginPath(); g.arc(U.x, U.y, U.r + 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.72); g.strokeStyle = H1.amber; g.lineWidth = 3; g.lineCap = "round"; g.stroke();
  glyph(g, "undo", U.x, U.y, take === "B1" ? H1.amber : H1.white);
}
function drawTake(g: G, take: Exclude<Take, "now">, shot: Shot, w: number, h: number): void {
  const L = BLS[w] as BL;
  const base = layout(w, h, "build");
  if (shot === "undo") {
    const Lb = { ...base, swap: { ...base.swap, x: L.swap.x, y: L.swap.y } };
    drawH1(g, Lb, BUILD, "all");
    drawUndo(g, take, L);
  } else {
    drawH1(g, base, BUILD, "top");
    if (shot === "place") drawPlace(g, take, L, w);
    else drawBar(g, take, L, w, h);
  }
}

// ---------------------------------------------------------------------------------------------- page
const NAMES: Record<Take, string> = { now: "Now (the game today)", B1: "B1 · Meaning edge", B2: "B2 · One accent", B3: "B3 · Commit disc" };
function frame(take: Take, shot: Shot, w: number, h: number, scale = 2): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
  const g = c.getContext("2d") as G;
  const img = IMG[(take === "now" ? "now-" : "") + shot + "-" + w];
  if (img?.naturalWidth) g.drawImage(img, 0, 0, c.width, c.height);
  if (take !== "now") { g.save(); g.scale(scale, scale); drawTake(g, take, shot, w, h); g.restore(); }
  return c;
}
function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number, zoom: number, scale: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w * zoom * 2; c.height = h * zoom * 2;
  const g = c.getContext("2d") as G; g.imageSmoothingQuality = "high";
  g.drawImage(src, x * scale, y * scale, w * scale, h * scale, 0, 0, c.width, c.height);
  c.style.width = `${w * zoom}px`;
  return c;
}
function el(tag: string, cls?: string, html?: string): HTMLElement { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
function figure(c: HTMLCanvasElement, cap: string, cssW: number): HTMLElement { const f = el("figure"); c.style.width = `${cssW}px`; c.style.maxWidth = "100%"; f.append(c, el("figcaption", "", cap)); return f; }
function section(id: string, title: string, intro: string): HTMLElement { const s = el("section"); s.id = id; s.append(el("h2", "", title), el("p", "intro", intro)); document.getElementById("main")!.append(s); return s; }
/** Every action button and control alone, at 2×, per take (the ones the frames don't show: Upgrade, Sell, Repair ready). */
function pieces(take: Exclude<Take, "now">): HTMLCanvasElement {
  const W = 520, H = 150, s = 2;
  const c = document.createElement("canvas"); c.width = W * s * 2; c.height = H * s * 2;
  const g = c.getContext("2d") as G; g.scale(s * 2, s * 2);
  g.fillStyle = "#1c2024"; g.fillRect(0, 0, W, H);
  const img = IMG["select-800"]; if (img?.naturalWidth) { g.globalAlpha = 0.9; g.drawImage(img, 300 * 2, 40 * 2, W * 2, H * 2, 0, 0, W, H); g.globalAlpha = 1; }
  const all: Btn[] = [{ act: "move", label: "Move" }, { act: "upgrade", label: "Upgrade", money: "$90" }, { act: "repair", label: "Repair", money: "$12" }, { act: "repair", label: "Repair", sub: "full HP", disabled: true }, { act: "sell", label: "Sell", money: "+$20" }, { act: "close", label: "" }];
  if (take === "B3") { h1Plate(g, 8, 8, 6 * 84 - 2, 60, 4); g.fillStyle = "rgba(255,255,255,0.10)"; for (let i = 1; i < 6; i++) g.fillRect(8 + i * 84 - 4, 18, 1, 40); }
  all.forEach((b, i) => actionButton(g, take, 10 + i * 84, 10, 78, 56, b, b.act === "move"));
  const L = { ...(BLS[800] as BL), place: { x: 60, y: 108, r: 38 }, rot: { x: 150, y: 112, r: 30 }, close: { x: 216, y: 112, r: 24 }, undo: { x: 280, y: 112, r: 22 } };
  // place controls alone
  g.save(); drawPlaceControlsOnly(g, take, L); g.restore();
  drawUndo(g, take, L);
  text(g, "BUILDING TILE", 330, 96, F(14, 500), H1.label, "left", 1);
  h1Plate(g, 330, 106, 40, 40); drawIconFit(g, buildIcon("spike_trap"), 334, 108, 32, 26);
  void iconImg; void weaponIconUrl; void swapGlyph;
  return c;
}
function drawPlaceControlsOnly(g: G, take: Take, L: BL): void {
  h1Disc(g, L.close.x, L.close.y, L.close.r); glyph(g, "close", L.close.x, L.close.y, H1.white);
  h1Disc(g, L.rot.x, L.rot.y, L.rot.r); glyph(g, "rotate", L.rot.x, L.rot.y, H1.white, 1.1);
  const P = L.place;
  if (take === "B3") {
    g.save(); g.beginPath(); g.arc(P.x, P.y, P.r, 0, 7); const fg = g.createLinearGradient(P.x - P.r, P.y - P.r, P.x + P.r, P.y + P.r); fg.addColorStop(0, "#5f9a5e"); fg.addColorStop(1, "#2f5a33"); g.fillStyle = fg; g.fill(); g.restore();
    g.beginPath(); g.arc(P.x, P.y, P.r - 1, 0, 7); g.strokeStyle = "#7d858d"; g.lineWidth = 2; g.stroke();
    glyph(g, "check", P.x, P.y - 9, "#fff"); text(g, "PLACE", P.x, P.y + 12, F(16, 600), "#fff", "center", 1.5);
  } else {
    h1Disc(g, P.x, P.y, P.r, take === "B1" ? MEANING.place : undefined);
    glyph(g, "check", P.x, P.y - 9, take === "B1" ? MEANING.place : H1.white);
    text(g, "PLACE", P.x, P.y + 12, F(16, 600), H1.white, "center", 1.5);
    if (take === "B2") { g.fillStyle = H1.amber; g.fillRect(P.x - 18, P.y + 24, 36, 2.5); }
  }
}
async function main(): Promise<void> {
  for (const [wgt, src] of [["400", oswald400], ["500", oswald500], ["600", oswald600]] as const) { const f = new FontFace("Oswald", `url(${src})`, { weight: wgt }); await f.load(); document.fonts.add(f); }
  await Promise.all([
    loadImg("place-800", place800), loadImg("place-568", place568), loadImg("undo-800", undo800), loadImg("undo-568", undo568), loadImg("select-800", select800), loadImg("select-568", select568),
    loadImg("now-place-800", nowPlace800), loadImg("now-place-568", nowPlace568), loadImg("now-undo-800", nowUndo800), loadImg("now-undo-568", nowUndo568), loadImg("now-select-800", nowSelect800), loadImg("now-select-568", nowSelect568),
  ]);
  makeTextures();
  const TAKES: Take[] = ["now", "B1", "B2", "B3"];
  const rows: [Shot, string, string][] = [
    ["place", "Placing a building", "A Wood barricade picked from the build tiles: its name and price, how many are left, ✕, rotate and Place. The grid and the green ghost are the game's world drawing (unchanged)."],
    ["undo", "Right after placing", "Placement closed: the undo button (its amber ring = time left to take it back) next to the build tiles, the HUD in H1 as picked on page 1."],
    ["select", "A building selected", "Tap a placed barricade: its info lines and the action bar (Move, Repair, Take back, ✕; at 568 × 320 the game leaves ✕ out). Upgrade and Sell are in the pieces below."],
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
  const zs = section("zoom", "Zoomed: the same frame side by side", "568 × 320 at 2.5×: the placement controls, and the action bar with its info lines.");
  for (const [name, shot, x, y, w, h] of [["Placement controls", "place", 320, 60, 248, 220], ["Action bar and info", "select", 280, 96, 288, 150], ["Undo button", "undo", 360, 140, 80, 70]] as const) {
    zs.append(el("h3", "", name));
    const grid = el("div", "grid zoom");
    for (const t of TAKES) { const c = crop(frame(t, shot, 568, 320, 4), x, y, w, h, name === "Undo button" ? 3 : 2.2, 4); grid.append(figure(c, NAMES[t], parseFloat(c.style.width))); }
    zs.append(grid);
  }
  const ps = section("pieces", "Every control alone (2×)", "Move, Upgrade ($90), Repair ($12), Repair at full HP (dimmed, as today), Sell (+$20), ✕; then Place, rotate, ✕, undo and a build tile.");
  const pg = el("div", "grid");
  for (const t of ["B1", "B2", "B3"] as const) pg.append(figure(pieces(t), NAMES[t], 520));
  ps.append(pg);
  document.getElementById("loading")?.remove();
}
void main();
