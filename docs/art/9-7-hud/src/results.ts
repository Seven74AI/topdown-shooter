/**
 * Story 9.7 UI art, page 6: the Results screen, in the picked H1 language (page 1), M1 (page 3) and S1 (page 4).
 *
 * "Now" = the game's own ResultsScreen + overlay.css, rendered with the busiest data we could give it (extract after
 * wave 10, 4 players, rookie bonus, a 7-digit total, 2 new items, a found item with a long name, a weapon unlock hint,
 * a district unlock, the Save my progress nudge) and the plainest (practice solo, wipe in wave 2). Screenshots in
 * src/bg/now-results-*.jpg (Playwright, Chromium, dpr 2).
 *
 * Every take shows the Story 9.7 FIXED ORDER: outcome and wave → Run rewards → new items and unlocks → per-player
 * kills and money → seed / city code → Report a problem. The Back to lobby / Restart button is not content: it is
 * pinned (always on screen). Design briefs (dead-city-model §1: one driving idea, every element derived from it):
 *
 *  RS1 Debrief sheet: "one report you read top to bottom". One H1 plate, the outcome pinned on top, Back to lobby and
 *      Report a problem pinned at the foot, everything else in one scrolling column in the fixed order.
 *  RS2 Two plates, read left then right (keeps RW1): "the run on the left, the team on the right". The designer's RW1
 *      two cards stay, but their contents swap places so the fixed order reads left column then right column: the left
 *      plate holds outcome, Run rewards, items and unlocks (scrolls inside); the right plate holds the team table, seed /
 *      city code, then Report a problem and Back to lobby pinned at its foot. At 568 × 320 the outcome, the Supplies,
 *      the team and the button are all visible at once.
 *  RS3 Scoreboard band: "the headline numbers stay on top, the details scroll under them". A pinned band (outcome, wave,
 *      Supplies earned, Back to lobby), then one scroll: the breakdown, the new items as S1 field-plate cards (whole
 *      card, Wear it on its foot), unlocks, the team, seed / code, Report a problem.
 *
 * Shared fixes (every take): text ≥ 14 px at dpr 1, buttons ≥ 44 px; the Rookie bonus is its own breakdown line
 * ("Rookie bonus ×2 +2,000", so the lines add up to the headline) and never shares the TOTAL row; the crate sits left
 * of the TOTAL label, never on the number; an item's name is never clamped (the row grows); a visible scroll cue.
 * The page runs a small layout test on every frame (the build story's test, in miniature): no overlap, inside the safe
 * area, text ≥ 14 px, buttons ≥ 44 px, and the fixed order.
 */
import { G, IMG, loadImg, F, text, measure, rr, H1, h1Plate, makeTextures, tapeStrip, TAPE, el } from "./hud";
import { SLOT_COLOR_CSS } from "../../../../apps/client/src/render/playerColors";
import { trainingCell } from "../../../../apps/client/src/ui/rewardsModel";
import { itemPortraitUrl } from "../../../../apps/client/src/render/city/survivorPortrait";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import wave800 from "./bg/wave-800.jpg";
import wave568 from "./bg/wave-568.jpg";
import nb568 from "./bg/now-results-busy-568.jpg";
import nb568e from "./bg/now-results-busy-568-end.jpg";
import nb800 from "./bg/now-results-busy-800.jpg";
import nb800e from "./bg/now-results-busy-800-end.jpg";
import ns568 from "./bg/now-results-short-568.jpg";
import ns800 from "./bg/now-results-short-800.jpg";

type Take = "RS1" | "RS2" | "RS3";
const TAKES: Take[] = ["RS1", "RS2", "RS3"];
const NAMES: Record<Take, string> = { RS1: "RS1 · Debrief sheet", RS2: "RS2 · Two plates, left then right", RS3: "RS3 · Scoreboard band" };

// ---------------------------------------------------------------------------------------------- the two cases
interface Player { slot: number; name: string; me: boolean; kills: number; earned: number; train: ReturnType<typeof trainingCell> }
interface Item { kicker: string; kickerColor: string; name: string; sub: string; key: string | null; wear: boolean; tape: "milestone" | "loot" }
interface Rewards { headline: string; lines: { label: string; amount: string; frac: number }[]; rookie: string | null; total: string }
interface Case {
  kicker: string; title: string; red: boolean; wave: number; showWave: boolean; rewards: Rewards | null; status: string;
  items: Item[]; unlocks: { text: string; sub: string }[]; nudge: boolean; players: Player[]; seed: number; city: string | null; primary: string;
}
const tr = (a: number, b: number, c: number, d: number) => trainingCell({ maxHp: a, damage: b, startMoney: c, reload: d });
const CASES: Record<"busy" | "short", Case> = {
  busy: {
    kicker: "RUN COMPLETE · DOWNTOWN", title: "EXTRACTED", red: false, wave: 10, showWave: true,
    rewards: {
      headline: "+4,000",
      lines: [{ label: "Waves 10 × 10", amount: "+1,000", frac: 1 }, { label: "Behemoth", amount: "+400", frac: 0.4 }, { label: "Extract", amount: "+600", frac: 0.6 }],
      rookie: "+2,000", total: "1,234,567",
    },
    status: "",
    items: [
      { kicker: "NEW ITEM", kickerColor: H1.label, name: "Riot helmet", sub: "first extraction", key: "head:riot", wear: true, tape: "milestone" },
      { kicker: "NEW ITEM", kickerColor: H1.label, name: "Firefighter helmet", sub: "survived wave 5", key: "head:fire", wear: true, tape: "milestone" },
      { kicker: "FOUND IN WAVE 9", kickerColor: H1.amber, name: "Cat in the backpack", sub: "", key: "pack:cat", wear: true, tape: "loot" },
    ],
    unlocks: [{ text: "You used the Grenade Launcher: unlock it for 500", sub: "" }, { text: "Unlocked: District 2", sub: "coming soon" }],
    nudge: true,
    players: [
      { slot: 0, name: "Maximilian_Rex", me: true, kills: 412, earned: 18450, train: tr(3, 2, 5, 0) },
      { slot: 1, name: "Ana", me: false, kills: 288, earned: 12300, train: tr(10, 10, 10, 10) },
      { slot: 2, name: "Mo", me: false, kills: 97, earned: 6150, train: tr(0, 0, 0, 0) },
      { slot: 3, name: "Kowalski_Jr_1990", me: false, kills: 1203, earned: 104200, train: tr(7, 4, 2, 9) },
    ],
    seed: 2846193571, city: "K7QX", primary: "Back to lobby",
  },
  short: {
    kicker: "RUN OVER · DOWNTOWN", title: "WAVE REACHED 2", red: true, wave: 2, showWave: false, rewards: null, status: "Practice runs don't earn rewards",
    items: [], unlocks: [], nudge: false, players: [{ slot: 0, name: "You", me: true, kills: 14, earned: 120, train: tr(0, 0, 0, 0) }],
    seed: 91827, city: null, primary: "Restart",
  },
};
const money = (n: number): string => `$${n.toLocaleString("en-US")}`;

// ---------------------------------------------------------------------------------------------- recorder (the layout test)
type Kind = "text" | "button" | "pic";
interface LBox { x: number; y: number; w: number; h: number; kind: Kind; label: string; px: number; layer: string }
interface Scroller { id: string; x: number; y: number; w: number; h: number; contentH: number; col: number }
class Rec {
  boxes: LBox[] = [];
  scrollers: Scroller[] = [];
  order: { key: string; layer: string; col: number; y: number }[] = [];
  layer = "pinned";
  col = 0;
  add(x: number, y: number, w: number, h: number, kind: Kind, label: string, px = 0): void { this.boxes.push({ x, y, w, h, kind, label, px, layer: this.layer }); }
  mark(key: string, y: number): void { this.order.push({ key, layer: this.layer, col: this.col, y }); }
}
interface C { g: G; r: Rec }

const STEEL = H1.label, WHITE = H1.white, AMBER = H1.amber, RED = "#ef6a5f";

/** Text, top-aligned; records its box. Returns the width. */
function T(c: C, s: string, x: number, y: number, px: number, wt: number, col: string, align: CanvasTextAlign = "left", sp = 0): number {
  const w = text(c.g, s, x, y, F(px, wt), col, align, sp, "top");
  const x0 = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  // the ink box (what a reader sees touch), not the line box
  c.g.font = F(px, wt); c.g.textBaseline = "top"; const m = c.g.measureText(s);
  c.r.add(x0, y - m.actualBoundingBoxAscent, w, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, "text", s, px);
  return w;
}
/** Wrapped text (never clamped). Returns the height. */
function wrap(c: C, s: string, x: number, y: number, maxW: number, px: number, wt: number, col: string, lh = 1.3, sp = 0): number {
  const words = s.split(" "); let line = "", yy = y;
  for (const wd of words) {
    const t = line ? `${line} ${wd}` : wd;
    if (line && measure(c.g, t, F(px, wt), sp) > maxW) { T(c, line, x, yy, px, wt, col, "left", sp); yy += px * lh; line = wd; } else line = t;
  }
  if (line) { T(c, line, x, yy, px, wt, col, "left", sp); yy += px * lh; }
  return yy - y;
}
/** Fits one line: ellipsis if too long (only for player names, which the game already ellipsizes). */
function fit(c: C, s: string, x: number, y: number, maxW: number, px: number, wt: number, col: string): void {
  let t = s;
  while (t.length > 1 && measure(c.g, t, F(px, wt)) > maxW) t = t.slice(0, -2) + "…";
  T(c, t, x, y, px, wt, col);
}

function button(c: C, x: number, y: number, w: number, h: number, label: string, kind: "primary" | "plate" | "wear", icon?: "flag"): void {
  const g = c.g;
  if (kind === "primary") {
    g.save(); g.shadowColor = "rgba(0,0,0,0.5)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2;
    rr(g, x, y, w, h, 3); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "#ffb24a"); gr.addColorStop(1, "#ea8a1e"); g.fillStyle = gr; g.fill(); g.restore();
    rr(g, x + 0.5, y + 0.5, w - 1, h - 1, 3); g.strokeStyle = "rgba(255,230,190,0.55)"; g.lineWidth = 1; g.stroke();
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(x + 3, y + 2, w - 6, 1.5);
    text(g, label.toUpperCase(), x + w / 2, y + h / 2 + 1, F(16, 600), "#1a1206", "center", 1.5);
  } else {
    h1Plate(g, x, y, w, h, 3, kind === "plate");
    if (kind === "wear") { rr(g, x + 0.5, y + 0.5, w - 1, h - 1, 3); g.strokeStyle = AMBER; g.lineWidth = 1.4; g.stroke(); }
    let tx = x + w / 2;
    if (icon === "flag") {
      const lw = measure(g, label.toUpperCase(), F(14, 600), 1), ix = x + w / 2 - (lw + 18) / 2;
      g.strokeStyle = STEEL; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ix + 2, y + h / 2 + 8); g.lineTo(ix + 2, y + h / 2 - 8); g.stroke();
      g.fillStyle = STEEL; g.beginPath(); g.moveTo(ix + 3, y + h / 2 - 8); g.lineTo(ix + 13, y + h / 2 - 5); g.lineTo(ix + 3, y + h / 2 - 1); g.fill();
      tx = ix + 18 + lw / 2;
    }
    text(g, label.toUpperCase(), tx, y + h / 2 + 1, F(14, 600), kind === "wear" ? AMBER : "#d8dde2", "center", 1);
  }
  c.r.add(x, y, w, h, "button", label, kind === "primary" ? 16 : 14);
}

function crate(g: G, x: number, y: number, w = 20, h = 16): void {
  // a small wooden supply crate, lit from the upper left (the game's crate, simplified)
  rr(g, x, y, w, h, 1.5); const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, "#e2b468"); gr.addColorStop(1, "#9a6a2c"); g.fillStyle = gr; g.fill();
  g.strokeStyle = "#5e3f17"; g.lineWidth = 1.4; rr(g, x + 0.7, y + 0.7, w - 1.4, h - 1.4, 1.5); g.stroke();
  g.fillStyle = "rgba(94,63,23,0.75)"; g.fillRect(x + 1, y + h * 0.36, w - 2, 1.2);
  g.strokeStyle = "rgba(94,63,23,0.6)"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + w - 2, y + h - 2); g.stroke();
  g.fillStyle = "rgba(255,240,200,0.35)"; g.fillRect(x + 1.5, y + 1.5, w - 3, 1);
}

const portraits = new Map<string, HTMLImageElement>();
function pic(c: C, key: string | null, x: number, y: number, s: number): void {
  const g = c.g;
  rr(g, x, y, s, s, 2); g.fillStyle = "#0e1013"; g.fill();
  const img = key ? portraits.get(key) : undefined;
  if (img?.naturalWidth) { g.save(); rr(g, x, y, s, s, 2); g.clip(); const k = Math.max(s / img.naturalWidth, s / img.naturalHeight) * 1.6 /* close on the item */; g.drawImage(img, x + s / 2 - (img.naturalWidth * k) / 2, y + s / 2 - (img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k); g.restore(); }
  const fr = g.createLinearGradient(x, y, x + s, y + s); fr.addColorStop(0, H1.frameA); fr.addColorStop(1, H1.frameB);
  rr(g, x + 0.5, y + 0.5, s - 1, s - 1, 2); g.strokeStyle = fr; g.lineWidth = 1.2; g.stroke();
  c.r.add(x, y, s, s, "pic", key ?? "");
}

function rule(g: G, x: number, y: number, w: number, amber = false): void {
  g.fillStyle = amber ? "rgba(240,166,64,0.45)" : "rgba(255,255,255,0.08)"; g.fillRect(x, y, w, 1);
}
function sectionHead(c: C, label: string, x: number, y: number, crateIcon = false): number {
  let tx = x;
  if (crateIcon) { crate(c.g, x, y + 1, 18, 14); tx += 24; }
  T(c, label, tx, y, 14, 500, STEEL, "left", 1.5);
  return 22;
}

// ---------------------------------------------------------------------------------------------- content blocks (return height)
function outcome(c: C, k: Case, x: number, y: number, w: number): number {
  c.r.mark("outcome", y);
  T(c, k.kicker, x, y, 14, 500, AMBER, "left", 1.5);
  T(c, k.title, x, y + 18, 26, 600, k.red ? RED : WHITE, "left", 1.5);
  if (k.showWave) { T(c, "WAVE", x + w, y, 14, 500, STEEL, "right", 1.5); T(c, `${k.wave}`, x + w, y + 16, 30, 600, WHITE, "right"); }
  return 54;
}

/** Run rewards: headline, breakdown (with the Rookie line), TOTAL row. `twoCol` puts the headline beside the lines. */
function rewards(c: C, k: Case, x: number, y: number, w: number, opt: { head?: boolean; headline?: boolean; twoCol?: boolean } = {}): number {
  c.r.mark("rewards", y);
  let yy = y;
  if (opt.head !== false) yy += sectionHead(c, "RUN REWARDS", x, yy, true);
  const R = k.rewards;
  if (!R) { yy += wrap(c, k.status, x, yy, w, 16, 400, "#d5dade") + 6; return yy - y; }
  const two = opt.twoCol && w >= 480;
  const lx = two ? x + 196 : x, lw = two ? w - 196 : w;
  let hy = yy;
  if (opt.headline !== false) {
    const nw = T(c, R.headline, x, hy, 40, 600, WHITE);
    T(c, "SUPPLIES", x + nw + 8, hy + 23, 14, 600, AMBER, "left", 1.5);
    T(c, "EARNED", x + nw + 8, hy + 5, 14, 500, STEEL, "left", 1.5);
    hy += 50;
    if (!two) yy = hy;
  }
  // breakdown lines: label | bar | amount ; the rookie line puts its ×2 chip in the bar column
  const amtW = 58, barX = lx + Math.min(150, lw * 0.46), barW = lw - (barX - lx) - amtW - 8;
  const line = (label: string, amount: string, frac: number | null): void => {
    T(c, label, lx, yy + 2, 15, 400, "#e4e7ea");
    if (frac !== null) {
      rr(c.g, barX, yy + 9, barW, 6, 1); c.g.fillStyle = "#0b0d10"; c.g.fill(); c.g.strokeStyle = "rgba(255,255,255,0.10)"; c.g.lineWidth = 1; c.g.stroke();
      const gr = c.g.createLinearGradient(barX, 0, barX + barW, 0); gr.addColorStop(0, "#b8661a"); gr.addColorStop(1, AMBER);
      rr(c.g, barX, yy + 9, Math.max(3, barW * frac), 6, 1); c.g.fillStyle = gr; c.g.fill();
    } else {
      const cw = 36; rr(c.g, barX, yy + 1, cw, 22, 2); c.g.fillStyle = "rgba(240,166,64,0.16)"; c.g.fill(); c.g.strokeStyle = AMBER; c.g.lineWidth = 1.3; c.g.stroke();
      T(c, "×2", barX + cw / 2, yy + 3, 15, 600, AMBER, "center");
    }
    T(c, amount, lx + lw, yy + 2, 15, 600, "#ffc46b", "right");
    yy += 22;
  };
  const ly0 = yy;
  if (two) yy = y + (opt.head !== false ? 22 : 0);
  for (const l of R.lines) line(l.label, l.amount, l.frac);
  if (R.rookie) line("Rookie bonus", R.rookie, null);
  // TOTAL row: crate + label left, number right; the number gets the row's whole remaining width.
  // Two columns (RS1): the TOTAL sits under the headline in the left column.
  const tx = two ? x : lx, tw2 = two ? 180 : lw;
  let ty = two ? hy : yy;
  ty += 4; rule(c.g, tx, ty, tw2); ty += 6;
  crate(c.g, tx, ty + 6, 20, 16);
  T(c, "TOTAL", tx + 26, ty + 6, 14, 500, STEEL, "left", 1.5);
  T(c, R.total, tx + tw2, ty, 24, 600, AMBER, "right");
  ty += 34;
  yy = two ? Math.max(yy, ty, ly0) : ty;
  return yy - y;
}

/** One item row (RS1 / RS2). Picture, kicker, name (wraps, never clamped), sub; Wear it at the right. */
function itemRow(c: C, it: Item, x: number, y: number, w: number): number {
  const ps = 48, bw = 92, tx = x + ps + 10, tw = w - ps - 10 - (it.wear ? bw + 10 : 0);
  let yy = y + 2;
  yy += wrap(c, it.kicker, tx, yy, tw, 14, 500, it.kickerColor, 1.25, 1);
  yy += wrap(c, it.name, tx, yy, tw, 17, 500, WHITE, 1.2);
  if (it.sub) yy += wrap(c, it.sub, tx, yy, tw, 14, 400, STEEL, 1.25);
  const h = Math.max(ps, yy - y, it.wear ? 44 : 0) + 4;
  pic(c, it.key, x, y + (h - 4 - ps) / 2, ps);
  if (it.wear) button(c, x + w - bw, y + (h - 4 - 44) / 2, bw, 44, "Wear it", "wear");
  return h + 6;
}
function items(c: C, k: Case, x: number, y: number, w: number): number {
  if (!k.items.length && !k.unlocks.length) return 0;
  c.r.mark("items", y);
  let yy = y + 4; rule(c.g, x, yy - 4, w);
  yy += 4;
  for (const it of k.items) yy += itemRow(c, it, x, yy, w);
  yy += unlocks(c, k, x, yy, w);
  return yy - y;
}
function unlocks(c: C, k: Case, x: number, y: number, w: number): number {
  let yy = y;
  for (const u of k.unlocks) { yy += wrap(c, u.text, x, yy, w, 15, 500, AMBER, 1.3); if (u.sub) yy += wrap(c, u.sub, x, yy, w, 14, 400, STEEL); yy += 6; }
  return yy - y;
}
function nudge(c: C, k: Case, x: number, y: number, w: number): number {
  if (!k.nudge) return 0;
  let yy = y; rule(c.g, x, yy, w); yy += 8;
  const bw = 176;
  if (w >= 440) { const th = wrap(c, "Keep these Supplies on any phone", x, yy + 12, w - bw - 12, 15, 400, "#d5dade"); button(c, x + w - bw, yy, bw, 44, "Save my progress", "wear"); yy += Math.max(44, th + 12); }
  else { yy += wrap(c, "Keep these Supplies on any phone:", x, yy, w, 15, 400, "#d5dade") + 4; button(c, x, yy, bw, 44, "Save my progress", "wear"); yy += 44; }
  return yy + 8 - y;
}

/** The team table (TL3 one Train column kept). */
function team(c: C, k: Case, x: number, y: number, w: number, head = true): number {
  c.r.mark("team", y);
  let yy = y;
  if (head) yy += sectionHead(c, k.players.length > 1 ? `TEAM · ${k.players.length} PLAYERS` : "TEAM", x, yy);
  const trW = 46, erW = w < 300 ? 62 : 82, kiW = w < 300 ? 36 : 54, gap = 6;
  const xTr = x + w, xEr = xTr - trW - gap, xKi = xEr - erW - gap, nameX = x + 24, nameW = xKi - kiW - gap - nameX;
  T(c, "PLAYER", x, yy, 14, 500, STEEL, "left", 1); T(c, "KILLS", xKi, yy, 14, 500, STEEL, "right", 1); T(c, "EARNED", xEr, yy, 14, 500, STEEL, "right", 1); T(c, "TRAIN", xTr, yy, 14, 500, AMBER, "right", 1);
  yy += 22;
  for (const p of k.players) {
    const rh = p.me ? 42 : 34;
    if (p.me) { c.g.fillStyle = "rgba(255,255,255,0.07)"; c.g.fillRect(x - 4, yy, w + 8, rh); c.g.fillStyle = "#fff"; c.g.fillRect(x - 4, yy, 2.5, rh); }
    // slot chip (slot colour, dark keyline: never orange-on-orange)
    rr(c.g, x + 2, yy + rh / 2 - 9, 16, 18, 3); c.g.fillStyle = SLOT_COLOR_CSS[p.slot] as string; c.g.fill(); c.g.strokeStyle = "#0b0c0e"; c.g.lineWidth = 1; c.g.stroke();
    text(c.g, `${p.slot + 1}`, x + 10, yy + rh / 2 + 0.5, F(14, 600), "#fff", "center");
    c.r.add(x + 2, yy + rh / 2 - 9, 16, 18, "pic", `slot ${p.slot + 1}`);
    const ny = p.me ? yy + 2 : yy + 7;
    fit(c, p.name, nameX, ny, nameW, 16, 500, WHITE);
    if (p.me) T(c, "YOU", nameX, yy + 22, 14, 600, "#fff", "left", 1.5);
    const vy = yy + rh / 2 - 10;
    T(c, `${p.kills}`, xKi, vy, 16, 500, WHITE, "right");
    T(c, money(p.earned), xEr, vy, 16, 500, WHITE, "right");
    // TL3: "10/20" (or a MAX chip) over four small bars
    if (p.train.maxed) { const mw = 38; rr(c.g, xTr - mw, vy, mw, 18, 1.5); c.g.fillStyle = "#f2f2f2"; c.g.fill(); text(c.g, "MAX", xTr - mw / 2, vy + 9.5, F(14, 600), "#17191c", "center", 1); c.r.add(xTr - mw, vy, mw, 18, "text", "MAX", 14); }
    else T(c, p.train.text, xTr, vy - 1, 14, 500, WHITE, "right");
    for (let i = 0; i < 4; i++) { const bx = xTr - 4 * 10 + i * 10 + 2; c.g.fillStyle = "rgba(255,255,255,0.18)"; c.g.fillRect(bx, vy + 20, 8, 3); c.g.fillStyle = "#f59a23"; c.g.fillRect(bx, vy + 20, 8 * (p.train.bars[i] ?? 0), 3); }
    yy += rh; rule(c.g, x, yy, w);
  }
  return yy + 6 - y;
}
function seed(c: C, k: Case, x: number, y: number, w: number): number {
  c.r.mark("seed", y);
  let yy = y;
  const s = `RUN SEED ${k.seed}`;
  const sw = T(c, s, x, yy, 14, 500, STEEL, "left", 1);
  if (k.city) {
    const cs = `CITY ${k.city}`, cw = measure(c.g, cs, F(15, 600), 2) + 16;
    const cx = sw + 16 + cw <= w ? x + sw + 16 : x, cy = cx === x ? yy + 22 : yy - 3;
    rr(c.g, cx, cy, cw, 22, 2); c.g.fillStyle = "rgba(255,255,255,0.06)"; c.g.fill(); c.g.strokeStyle = "rgba(255,255,255,0.22)"; c.g.lineWidth = 1; c.g.stroke();
    T(c, cs, cx + 8, cy + 2, 15, 600, WHITE, "left", 2);
    if (cx === x) yy += 24;
  }
  return yy + 24 - y;
}
function report(c: C, x: number, y: number, w: number): number {
  c.r.mark("report", y);
  button(c, x, y, Math.min(w, 200), 44, "Report a problem", "plate", "flag");
  return 52;
}

// ---------------------------------------------------------------------------------------------- scroll areas
const scratch = document.createElement("canvas").getContext("2d") as G;
/** Measures a content function's height (dry run on a scratch canvas, nothing recorded). */
function heightOf(fn: (c: C) => number): number { return fn({ g: scratch, r: new Rec() }); }
/** Draws `fn` clipped to the box, scrolled by `scroll` ("end" = bottom). Records the scroller and its boxes in content coords. */
function scrollArea(c: C, id: string, x: number, y: number, w: number, h0: number, scroll: number | "end", fn: (c: C) => number): void {
  // when it scrolls, the bottom 24 px become the cue strip ("MORE"), so the cue never covers a row or a button
  const H = heightOf(fn), cue = H > h0 + 0.5 ? 24 : 0, h = h0 - cue, max = Math.max(0, H - h), s = scroll === "end" ? max : Math.min(scroll, max);
  c.r.scrollers.push({ id, x, y, w, h, contentH: H, col: c.r.col });
  const prev = c.r.layer; c.r.layer = id;
  const g = c.g; g.save(); g.beginPath(); g.rect(x - 6, y, w + 12, h); g.clip(); g.translate(0, -s);
  const sub = new Rec(); sub.layer = id; sub.col = c.r.col;
  fn({ g, r: sub });
  for (const b of sub.boxes) c.r.boxes.push({ ...b, y: b.y - y }); // content coords (0 = scroller top)
  for (const o of sub.order) c.r.order.push(o); // absolute (unscrolled) y: the reading position
  g.restore(); c.r.layer = prev;
  if (max > 0) {
    // scroll cue: a thin amber thumb at the right edge, and a fade + "MORE" chip while there is more below
    const th = Math.max(24, (h * h) / H), ty = y + ((h - th) * s) / max;
    g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(x + w + 3, y, 2, h); g.fillStyle = AMBER; g.fillRect(x + w + 3, ty, 2, th);
    const fd = g.createLinearGradient(0, y + h - 14, 0, y + h); fd.addColorStop(0, "rgba(17,19,22,0)"); fd.addColorStop(1, "rgba(17,19,22,0.85)");
    if (s < max - 1) { g.fillStyle = fd; g.fillRect(x - 6, y + h - 14, w + 12, 14); }
    g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(x, y + h + 1, w, 1);
    {
      const more = s < max - 1, label = more ? "MORE" : "END", mw = measure(g, label, F(14, 600), 1.5) + (more ? 26 : 16), cy = y + h + 3;
      rr(g, x + w - mw, cy, mw, 20, 10); g.fillStyle = "rgba(30,33,37,0.95)"; g.fill(); g.strokeStyle = more ? "rgba(240,166,64,0.7)" : "rgba(255,255,255,0.2)"; g.lineWidth = 1; g.stroke();
      text(g, label, x + w - mw + 9, cy + 10.5, F(14, 600), more ? AMBER : STEEL, "left", 1.5);
      if (more) { g.fillStyle = AMBER; g.beginPath(); const ax = x + w - 12, ay = cy + 8; g.moveTo(ax - 4, ay); g.lineTo(ax + 4, ay); g.lineTo(ax, ay + 5); g.fill(); }
      c.r.add(x + w - mw, cy, mw, 20, "text", label, 14);
    }
  }
}

// ---------------------------------------------------------------------------------------------- the takes
interface Inset { l: number; r: number; t: number; b: number }
function safe(w: number, h: number, i: Inset) { const l = Math.max(8, i.l), r = Math.max(8, i.r), t = Math.max(8, i.t), b = Math.max(8, i.b); return { l, r, t, b, x: l, y: t, w: w - l - r, h: h - t - b }; }

function rs1(c: C, k: Case, w: number, h: number, ins: Inset, scroll: number | "end"): void {
  const S = safe(w, h, ins), W = Math.min(720, S.w), X = S.x + (S.w - W) / 2, P = 14;
  h1Plate(c.g, X, S.y, W, S.h, 4);
  const ix = X + P, iw = W - 2 * P;
  outcome(c, k, ix, S.y + 10, iw);
  rule(c.g, ix, S.y + 64, iw, true);
  const footH = 60, fy = S.y + S.h - footH;
  rule(c.g, ix, fy, iw);
  // footer: Report a problem (last in the order) left, the primary right
  const pw = Math.min(200, iw * 0.45);
  button(c, ix + iw - pw, fy + 8, pw, 44, k.primary, "primary");
  scrollArea(c, "body", ix, S.y + 70, iw, fy - S.y - 74, scroll, (cc) => {
    let y = S.y + 70 + 4;
    y += rewards(cc, k, ix, y, iw, { twoCol: true }) + 4;
    y += items(cc, k, ix, y, iw);
    y += nudge(cc, k, ix, y, iw);
    rule(cc.g, ix, y, iw); y += 10;
    y += team(cc, k, ix, y, iw);
    y += seed(cc, k, ix, y + 4, iw) + 4;
    return y - (S.y + 70);
  });
  c.r.col = 1; report(c, ix, fy + 8, Math.min(200, iw - pw - 12)); c.r.col = 0;
}

function rs2(c: C, k: Case, w: number, h: number, ins: Inset, scroll: number | "end"): void {
  const S = safe(w, h, ins), AW = Math.min(760, S.w), X = S.x + (S.w - AW) / 2, CW = (AW - 8) / 2, P = 12;
  // left plate: the run
  h1Plate(c.g, X, S.y, CW, S.h, 4);
  const lx = X + P, lw = CW - 2 * P;
  outcome(c, k, lx, S.y + 10, lw);
  rule(c.g, lx, S.y + 64, lw, true);
  c.r.col = 0;
  scrollArea(c, "run", lx, S.y + 70, lw, S.h - 74, scroll, (cc) => {
    let y = S.y + 70 + 2;
    y += rewards(cc, k, lx, y, lw) + 4;
    y += items(cc, k, lx, y, lw);
    y += nudge(cc, k, lx, y, lw);
    return y - (S.y + 70);
  });
  // right plate: the team
  const RX = X + CW + 8;
  h1Plate(c.g, RX, S.y, CW, S.h, 4);
  const rx = RX + P, rw = CW - 2 * P;
  c.r.col = 1;
  const footY = S.y + S.h - 12 - 44;
  scrollArea(c, "team", rx, S.y + 10, rw, footY - S.y - 18, scroll === "end" ? "end" : 0, (cc) => {
    let y = S.y + 12;
    y += team(cc, k, rx, y, rw, false);
    y += 4; y += seed(cc, k, rx, y, rw);
    return y - (S.y + 10);
  });
  rule(c.g, rx, footY - 8, rw);
  const rpW = rw >= 330 ? 168 : 100;
  c.r.mark("report", footY);
  button(c, rx, footY, rpW, 44, rw >= 330 ? "Report a problem" : "Report", "plate", "flag");
  button(c, rx + rpW + 8, footY, rw - rpW - 8, 44, k.primary, "primary");
  c.r.col = 0;
}

function rs3(c: C, k: Case, w: number, h: number, ins: Inset, scroll: number | "end"): void {
  const S = safe(w, h, ins), W = Math.min(760, S.w), X = S.x + (S.w - W) / 2, P = 12, BH = 62;
  // the band: outcome · wave · Supplies earned · primary
  h1Plate(c.g, X, S.y, W, BH, 4);
  const bx = X + P, bw = W - 2 * P;
  c.r.mark("outcome", S.y);
  T(c, k.kicker, bx, S.y + 8, 14, 500, AMBER, "left", 1.2);
  const tw = T(c, k.title, bx, S.y + 25, 26, 600, k.red ? RED : WHITE, "left", 1.2);
  const pw = w < 700 ? 150 : 190;
  button(c, bx + bw - pw, S.y + (BH - 44) / 2, pw, 44, k.primary, "primary");
  let mx = bx + Math.max(tw, measure(c.g, k.kicker, F(14, 500), 1.2)) + 18;
  if (k.showWave) { c.g.fillStyle = "rgba(255,255,255,0.10)"; c.g.fillRect(mx - 9, S.y + 10, 1, BH - 20); T(c, "WAVE", mx, S.y + 8, 14, 500, STEEL, "left", 1.2); T(c, `${k.wave}`, mx, S.y + 24, 28, 600, WHITE); mx += 52; }
  c.g.fillStyle = "rgba(255,255,255,0.10)"; c.g.fillRect(mx - 9, S.y + 10, 1, BH - 20);
  c.r.mark("rewards", S.y + 1);
  if (k.rewards) { T(c, "SUPPLIES", mx, S.y + 8, 14, 500, AMBER, "left", 1.2); T(c, k.rewards.headline, mx, S.y + 24, 28, 600, WHITE); }
  else wrap(c, k.status, mx, S.y + 12, bx + bw - pw - 12 - mx, 15, 400, "#d5dade", 1.25);
  // the scroll
  const SY = S.y + BH + 8, SH = S.h - BH - 8;
  h1Plate(c.g, X, SY, W, SH, 4, false);
  const ix = X + P, iw = W - 2 * P;
  scrollArea(c, "body", ix, SY + 8, iw, SH - 16, scroll, (cc) => {
    let y = SY + 10;
    if (k.rewards) y += rewards(cc, k, ix, y, Math.min(iw, 420), { head: false, headline: false }) + 2;
    if (k.items.length) { cc.r.mark("items", y); rule(cc.g, ix, y, iw); y += 10; y += cards(cc, k, ix, y, iw); y += unlocks(cc, k, ix, y, iw); }
    y += nudge(cc, k, ix, y, iw);
    if (k.rewards || k.items.length) { rule(cc.g, ix, y, iw); y += 10; }
    y += team(cc, k, ix, y, iw);
    y += seed(cc, k, ix, y + 2, iw);
    y += report(cc, ix, y + 2, iw) + 2;
    return y - (SY + 8);
  });
}

/** RS3's item cards (S1 field plates): tape strip on top (white = milestone, amber = found), picture, name, Wear it foot. */
function cards(c: C, k: Case, x: number, y: number, w: number): number {
  const n = k.items.length, gap = 10, cw = Math.min(170, (w - gap * (n - 1)) / n);
  let hMax = 0;
  const hs = k.items.map((it) => heightOf((cc) => cardBody(cc, it, 0, 0, cw)));
  hMax = Math.max(...hs);
  k.items.forEach((it, i) => cardBody(c, it, x + i * (cw + gap), y, cw, hMax));
  return hMax + 10;
}
function cardBody(c: C, it: Item, x: number, y: number, w: number, hFix = 0): number {
  const inner = (cc: C): number => {
    let yy = y + 30;
    pic(cc, it.key, x + (w - 56) / 2, yy, 56); yy += 62;
    yy += wrap(cc, it.name, x + 10, yy, w - 20, 16, 500, WHITE, 1.2);
    if (it.sub) yy += wrap(cc, it.sub, x + 10, yy, w - 20, 14, 400, STEEL, 1.2);
    return yy - y + 6 + (it.wear ? 50 : 0);
  };
  const h = hFix || heightOf(inner);
  h1Plate(c.g, x, y, w, h, 3, false);
  tapeStrip(c.g, x + 6, y + 5, w - 12, 20, it.tape === "loot" ? "#c98a2c" : "#d9dcdf", TAPE, it.name.length * 7, -0.01);
  T(c, it.kicker, x + w / 2, y + 7, 14, 600, it.tape === "loot" ? "#1d1406" : "#1c1f22", "center", 1);
  inner(c);
  if (it.wear) button(c, x + 6, y + h - 50, w - 12, 44, "Wear it", "wear");
  return h;
}

const DRAW: Record<Take, typeof rs1> = { RS1: rs1, RS2: rs2, RS3: rs3 };

// ---------------------------------------------------------------------------------------------- frames + the layout test
const ORDER = ["outcome", "rewards", "items", "team", "seed", "report"];
interface Check { ok: boolean; notes: string[] }
function check(r: Rec, w: number, h: number, ins: Inset, k: Case): Check {
  const S = safe(w, h, ins), notes: string[] = [];
  const ov = (a: LBox, b: LBox): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.75 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.75;
  const leaves = r.boxes;
  for (const b of leaves) {
    if (b.kind === "text" && b.px < 14) notes.push(`text ${b.px}px: ${b.label}`);
    if (b.kind === "button" && (b.w < 44 || b.h < 44)) notes.push(`button ${Math.round(b.w)}×${Math.round(b.h)}: ${b.label}`);
    if (b.layer === "pinned" && (b.x < S.x - 0.5 || b.y < S.y - 0.5 || b.x + b.w > S.x + S.w + 0.5 || b.y + b.h > S.y + S.h + 0.5)) notes.push(`outside the safe area: ${b.label}`);
  }
  const byLayer = new Map<string, LBox[]>();
  for (const b of leaves) byLayer.set(b.layer, [...(byLayer.get(b.layer) ?? []), b]);
  for (const [, list] of byLayer) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (ov(list[i]!, list[j]!)) notes.push(`overlap: "${list[i]!.label}" × "${list[j]!.label}"`);
  for (const s of r.scrollers) {
    for (const b of byLayer.get("pinned") ?? []) if (ov(b, { ...s, kind: "pic", label: "", px: 0, layer: "" })) notes.push(`pinned "${b.label}" over the ${s.id} scroll`);
    for (const b of byLayer.get(s.id) ?? []) if (b.x < s.x - 6.5 || b.x + b.w > s.x + s.w + 6.5) notes.push(`wider than its scroll: ${b.label}`);
  }
  // fixed order: reading position = (column, y); only the sections this case has
  const seen = [...new Set([...r.order].sort((a, b) => a.col - b.col || a.y - b.y).map((o) => o.key))];
  const want = ORDER.filter((o) => seen.includes(o));
  if (seen.join() !== want.join()) notes.push(`order: ${seen.join(" → ")}`);
  if (!k.items.length && seen.includes("items")) notes.push("empty items group takes space");
  return { ok: notes.length === 0, notes };
}

function bgFor(w: number): HTMLImageElement | undefined { return IMG[`wave-${w <= 600 ? 568 : 800}`]; }
function frame(take: Take, kc: "busy" | "short", w: number, h: number, ins: Inset, scroll: number | "end", scale = 2, unroll = false): { cv: HTMLCanvasElement; chk: Check; extra: number } {
  const k = CASES[kc];
  // unrolled: grow the screen until no scroll is left (the scrolling part shown whole)
  let H = h, extra = 0;
  if (unroll) { for (let i = 0; i < 4; i++) { const r = new Rec(); const cc = { g: scratch, r }; DRAW[take](cc, k, w, H, ins, 0); const need = Math.max(0, ...r.scrollers.map((s) => s.contentH - s.h)); if (need <= 0.5) break; H += Math.ceil(need); } extra = H - h; }
  const cv = document.createElement("canvas"); cv.width = w * scale; cv.height = H * scale;
  const g = cv.getContext("2d") as G; g.scale(scale, scale);
  const img = bgFor(w);
  if (img?.naturalWidth) { const s = Math.max(w / img.naturalWidth, H / img.naturalHeight); g.drawImage(img, (w - img.naturalWidth * s) / 2, (H - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s); }
  // the game's backdrop: plain 0.72 black after a wipe, DW1 warm sunrise gradient after an extract (overlay.css)
  if (kc === "busy") { const gr = g.createLinearGradient(w, 0, 0, H); gr.addColorStop(0, "rgba(120,70,40,0.78)"); gr.addColorStop(0.7, "rgba(30,30,44,0.82)"); g.fillStyle = gr; } else g.fillStyle = "rgba(0,0,0,0.72)";
  g.fillRect(0, 0, w, H);
  if (ins.l > 8 || ins.r > 8 || ins.b > 8) { g.fillStyle = "rgba(255,255,255,0.05)"; if (ins.l > 8) g.fillRect(0, 0, ins.l, H); if (ins.r > 8) g.fillRect(w - ins.r, 0, ins.r, H); if (ins.b > 8) g.fillRect(0, H - ins.b, w, ins.b); }
  const r = new Rec();
  DRAW[take]({ g, r }, k, w, H, ins, scroll);
  return { cv, chk: check(r, w, H, ins, k), extra };
}

// ---------------------------------------------------------------------------------------------- page
function figure(c: HTMLCanvasElement | HTMLImageElement, cap: string, cssW: number, chk?: Check): HTMLElement {
  const f = el("figure"); c.style.width = `${cssW}px`; c.style.maxWidth = "100%"; f.append(c);
  const fc = el("figcaption", "", cap);
  if (chk) { const b = el("span", chk.ok ? "pass" : "fail", chk.ok ? " · layout test ✓" : ` · layout test ✗ ${chk.notes.slice(0, 3).join("; ")}`); fc.append(b); }
  f.append(fc); return f;
}
function nowImg(src: string): HTMLImageElement { const i = new Image(); i.src = src; return i; }
function section(id: string, title: string, intro: string): HTMLElement {
  const s = el("section"); s.id = id; s.append(el("h2", "", title), el("p", "intro", intro)); document.getElementById("main")!.append(s); return s;
}
const NOINS: Inset = { l: 0, r: 0, t: 0, b: 0 }, PHONE: Inset = { l: 44, r: 44, t: 0, b: 21 };
const results: { take: string; size: string; ok: boolean; notes: string[] }[] = [];

async function main(): Promise<void> {
  const fonts = [new FontFace("Oswald", `url(${oswald400})`, { weight: "400" }), new FontFace("Oswald", `url(${oswald500})`, { weight: "500" }), new FontFace("Oswald", `url(${oswald600})`, { weight: "600" })];
  for (const f of fonts) { await f.load(); document.fonts.add(f); }
  await Promise.all([loadImg("wave-800", wave800), loadImg("wave-568", wave568)]);
  makeTextures();
  for (const it of CASES.busy.items) if (it.key) { const u = itemPortraitUrl(it.key); if (u) { const i = new Image(); i.src = u; portraits.set(it.key, i); } }
  await Promise.all([...portraits.values()].map((i) => i.decode().catch(() => undefined)));

  const NOW: Record<string, string> = { "busy-568": nb568, "busy-568-end": nb568e, "busy-800": nb800, "busy-800-end": nb800e, "short-568": ns568, "short-800": ns800 };
  const rows: ["busy" | "short", string, string][] = [
    ["busy", "Busiest case: extract after wave 10, 4 players", "Rookie bonus ×2, a 7-digit total (1,234,567), two new items, a found item with a long name (Cat in the backpack), the Grenade Launcher unlock hint, District 2 unlocked, Save my progress, Training on every row, a Random-city code (Story 11.7, not built yet). First frame = the screen as it opens; second = scrolled to the end."],
    ["short", "Plain case: practice solo, wipe in wave 2", "One player, no rewards (practice), no items. Nothing should look empty or broken."],
  ];
  for (const [kc, title, intro] of rows) {
    const sec = section(kc, title, intro);
    for (const [w, h] of [[568, 320], [800, 360]] as const) {
      sec.append(el("h3", "", `${w} × ${h}`));
      const grid = el("div", "grid");
      grid.append(figure(nowImg(NOW[`${kc}-${w}`]!), "Now (the game today)", w));
      if (kc === "busy") grid.append(figure(nowImg(NOW[`${kc}-${w}-end`]!), "Now, rewards scrolled to the end", w));
      for (const t of TAKES) {
        const f0 = frame(t, kc, w, h, NOINS, 0); results.push({ take: t, size: `${kc} ${w}×${h}`, ...f0.chk });
        grid.append(figure(f0.cv, NAMES[t], w, f0.chk));
        if (kc === "busy") { const f1 = frame(t, kc, w, h, NOINS, "end"); results.push({ take: t, size: `${kc} ${w}×${h} end`, ...f1.chk }); grid.append(figure(f1.cv, `${t}, scrolled to the end`, w, f1.chk)); }
      }
      sec.append(grid);
    }
  }
  // phone with notch insets, and the unrolled view (everything in its order)
  const ps = section("insets", "Phone with insets: 844 × 390, sides 44, bottom 21", "The busiest case on an iPhone-size screen with the notch and home-bar insets (shaded). Only the takes: today's screen is the same as at 800.");
  const pg = el("div", "grid");
  for (const t of TAKES) { const f = frame(t, "busy", 844, 390, PHONE, 0); results.push({ take: t, size: "busy 844×390 insets", ...f.chk }); pg.append(figure(f.cv, NAMES[t], 844, f.chk)); }
  ps.append(pg);
  const us = section("unrolled", "The whole order, unrolled (568 wide)", "Each take at 568 wide with its scrolling part shown whole, so you can read the fixed order top to bottom (RS2: left plate, then right plate).");
  const ug = el("div", "grid");
  for (const t of TAKES) { const f = frame(t, "busy", 568, 320, NOINS, 0, 2, true); ug.append(figure(f.cv, `${NAMES[t]} (+${f.extra} px unrolled)`, 568)); }
  us.append(ug);
  // the layout test table
  const ts = section("test", "Layout test on every frame above", "What the build story's test will check, run here on each drawn frame: text ≥ 14 px, buttons ≥ 44 × 44 px, no two texts / buttons / pictures overlap, everything pinned inside the safe area, and the fixed order.");
  const tb = el("table"); tb.innerHTML = "<thead><tr><th>Take</th><th>Frame</th><th>Result</th></tr></thead>";
  const body = el("tbody");
  for (const x of results) body.append(el("tr", "", `<td>${x.take}</td><td>${x.size}</td><td class="${x.ok ? "pass" : "fail"}">${x.ok ? "pass" : x.notes.join("<br>")}</td>`));
  tb.append(body); const sc = el("div", "scroll"); sc.append(tb); ts.append(sc);
  (window as unknown as { __results: unknown }).__results = results;
  document.getElementById("loading")?.remove();
}
if (document.querySelector('[data-page="results"]')) void main();
