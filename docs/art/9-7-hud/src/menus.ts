/**
 * Story 9.7 UI art, page 5 of the UI groups: the MENU screens (Start, Lobby SC3 + DP2 line, Evac vote, Survivor editor
 * ED1 + LK2 + LS1, Progress hub PH1 with the Unlocks and Training TR1 tabs).
 *
 * "Now" is the game's own screenshot (src/shoot-menus.mjs: the client's Vite dev server on a free port, the screens set
 * through the game's own stores, Chromium at 2×; the vote over the wave street of page 1). The takes redraw each screen
 * in Canvas 2D at today's DOM geometry (src/bg/menus-geo.json, measured in the same run), keeping the designer-picked
 * layouts, ids and positions; only the Start screen (never part of a layout pick) is tightened so it fits 568 × 320
 * (F1). Pictures: the lobby survivors are the game's own survivor painter (`drawSurvivor`, the 7.9 portrait pose)
 * relit with the game's static relight; the unlock icons are page 4's S1 objects (relit weapons, gear, consumables)
 * and the game's build icons; the editor's previews, tiles and colour picker are crops of the game's own canvases (they
 * are already relit by 7.10's worker).
 *
 * Design briefs (dead-city-model §1: one driving idea, every element derived from it):
 *  P1 Field plates: "the menus are the same kit as the HUD and the shop". Every panel, card, tab and button is the H1
 *     plate (matte charcoal glass ~0.88, gunmetal bevel #6b727b → #262a2f lit from the upper left, two corner ticks).
 *     Meaning is a band at a button's foot (B1): amber = the one main action of the screen (a filled amber plate),
 *     red = leave / lose (menus may use red), the slot colour = a player. Pictures lie in a dark asphalt well cut into
 *     the plate (a crop of the real street, key light upper left), as S1's objects lie on the shop card.
 *  P2 Street glass: "the run never stops: every menu is glass over the night street". The menus float over the game's
 *     own street, blurred and dimmed; panels are frosted glass (0.58) with a thin white rim and no bevel or ticks;
 *     survivors stand on the street itself. The lightest and most "in the world", but text sits on a moving-looking
 *     ground and the frosted look is H3's (the take not picked on page 1).
 *  P3 Ops board: "the survivors' briefing board in a back room". The menus are a painted steel board; the plates are
 *     bolted on (four screws instead of ticks); every label is a strip of masking tape written in marker (S1's tape,
 *     page 4); the lobby cards are ID photos taped on. The most character, the busiest at 568.
 */
import { H1, h1Plate, el, loadImg, IMG, makeTextures, GRAIN, TAPE, BRUSHED, texFill, rr, F, SYS, text, measure, buildIcon, rng } from "./hud";
import { weaponObj, itemObj, mk } from "./shopObjects";
import { drawSurvivor } from "../../../../apps/client/src/render/city/spriteArt";
import { resolveLook } from "../../../../apps/client/src/render/city/survivorLook";
import { relight } from "../../../../apps/client/src/render/city/relight";
import { STARTER_PARTS, COSMETIC_SLOTS } from "@topdown/shared";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import GEO_JSON from "./bg/menus-geo.json";
import wave800 from "./bg/wave-800.jpg";
import wave568 from "./bg/wave-568.jpg";
import nStart800 from "./bg/now-menu-start-800.jpg";
import nStart568 from "./bg/now-menu-start-568.jpg";
import nStartS800 from "./bg/now-menu-start-saved-800.jpg";
import nStartS568 from "./bg/now-menu-start-saved-568.jpg";
import nLobby800 from "./bg/now-menu-lobby-800.jpg";
import nLobby568 from "./bg/now-menu-lobby-568.jpg";
import nLobbyG800 from "./bg/now-menu-lobby-guest-800.jpg";
import nLobbyG568 from "./bg/now-menu-lobby-guest-568.jpg";
import nVote800 from "./bg/now-menu-vote-800.jpg";
import nVote568 from "./bg/now-menu-vote-568.jpg";
import nVoteR800 from "./bg/now-menu-vote-result-800.jpg";
import nVoteR568 from "./bg/now-menu-vote-result-568.jpg";
import nUnl800 from "./bg/now-menu-unlocks-800.jpg";
import nUnl568 from "./bg/now-menu-unlocks-568.jpg";
import nTr800 from "./bg/now-menu-training-800.jpg";
import nTr568 from "./bg/now-menu-training-568.jpg";
import nEd800 from "./bg/now-menu-editor-800.jpg";
import nEd568 from "./bg/now-menu-editor-568.jpg";
import nEdL800 from "./bg/now-menu-editor-locked-800.jpg";
import nEdL568 from "./bg/now-menu-editor-locked-568.jpg";

type G = CanvasRenderingContext2D;
type Take = "now" | "P1" | "P2" | "P3";
type Screen = "start" | "start-saved" | "lobby" | "lobby-guest" | "vote" | "vote-result" | "unlocks" | "training" | "editor" | "editor-locked";
interface R { x: number; y: number; w: number; h: number }
interface Box extends R { c: string; t: string; fs: number }
const GEO = GEO_JSON as unknown as Record<string, { boxes: Box[]; small: string[]; buttons: string[] }>;
const NOW: Record<string, string> = {
  "start-800": nStart800, "start-568": nStart568, "start-saved-800": nStartS800, "start-saved-568": nStartS568, "lobby-800": nLobby800, "lobby-568": nLobby568,
  "lobby-guest-800": nLobbyG800, "lobby-guest-568": nLobbyG568, "vote-800": nVote800, "vote-568": nVote568, "vote-result-800": nVoteR800, "vote-result-568": nVoteR568,
  "unlocks-800": nUnl800, "unlocks-568": nUnl568, "training-800": nTr800, "training-568": nTr568, "editor-800": nEd800, "editor-568": nEd568,
  "editor-locked-800": nEdL800, "editor-locked-568": nEdL568,
};
const H = (w: number): number => (w === 800 ? 360 : 320);
const SLOT = ["#3d8bff", "#ff8a1f", "#34c759", "#b05cff"];
const AMBER = H1.amber, WHITE = H1.white, STEEL = H1.label, RED = "#e0483e", GREEN = "#43a35a";

// ---------------------------------------------------------------------------------------------- geometry helpers
const has = (b: Box, cls: string): boolean => b.c.split(" ").includes(cls);
function boxes(scr: string, w: number, cls: string, pred: (b: Box) => boolean = () => true): Box[] { return (GEO[`${scr}-${w}`]?.boxes ?? []).filter((b) => has(b, cls) && pred(b)); }
function box(scr: string, w: number, cls: string, i = 0, pred?: (b: Box) => boolean): Box { const b = boxes(scr, w, cls, pred)[i]; if (!b) throw new Error(`no ${cls}#${i} in ${scr}-${w}`); return b; }
const inset = (r: R, d: number): R => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d });

// ---------------------------------------------------------------------------------------------- text helpers (everything ≥ 14 px; overflow is ellipsised and listed)
const clipped = new Set<string>();
const small = new Set<string>();
function fit(g: G, s: string, maxW: number, font: string, sp = 0): string {
  if (measure(g, s, font, sp) <= maxW) return s;
  let t = s; while (t.length > 1 && measure(g, t + "…", font, sp) > maxW) t = t.slice(0, -1);
  clipped.add(s); return t + "…";
}
function line(g: G, s: string, x: number, y: number, maxW: number, font: string, color: string, align: CanvasTextAlign = "left", sp = 0): number {
  const px = parseFloat(/(\d+(\.\d+)?)px/.exec(font)?.[1] ?? "16"); if (px < 14) small.add(`${s} @${px}px`);
  return text(g, fit(g, s, maxW, font, sp), x, y, font, color, align, sp);
}
const CAPS = (px = 14): string => F(px, 600);
const BODY = (px = 15, wt = 400): string => SYS(px, wt);

// ---------------------------------------------------------------------------------------------- shared pictures
/** A crop of the real street (the page-1 wave frame) for picture wells: asphalt under the key light. */
function asphalt(g: G, r: R, seed: number, dim = 0.35): void {
  // night asphalt drawn in code: aggregate (grain), soft wear patches, one oil stain, one hairline crack; key light
  // from the upper left (a lighter pool top-left, darker bottom-right). Soft marks only (dead-city-model §4).
  const rnd = rng(seed * 7919 + 13);
  g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
  g.beginPath(); g.rect(r.x, r.y, r.w, r.h); texFill(g, "#2b3035", GRAIN, 0.22, 0.35);
  for (let i = 0; i < 7; i++) { const x = r.x + rnd() * r.w, y = r.y + rnd() * r.h, rad = 10 + rnd() * r.w * 0.3, l = rnd() < 0.5; const gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, l ? "rgba(120,128,136,0.10)" : "rgba(0,0,0,0.16)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h); }
  { const x = r.x + r.w * (0.25 + rnd() * 0.5), y = r.y + r.h * (0.55 + rnd() * 0.3); g.save(); g.translate(x, y); g.scale(1, 0.6); const gr = g.createRadialGradient(0, 0, 2, 0, 0, r.w * 0.22); gr.addColorStop(0, "rgba(10,12,16,0.32)"); gr.addColorStop(0.7, "rgba(40,48,62,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r.w * 0.22, 0, 7); g.fill(); g.restore(); }
  { let x = r.x + rnd() * r.w, y = r.y; g.beginPath(); g.moveTo(x, y); while (y < r.y + r.h) { x += (rnd() - 0.5) * 14; y += 6 + rnd() * 10; g.lineTo(x, y); } g.strokeStyle = "rgba(8,9,11,0.35)"; g.lineWidth = 0.8; g.stroke(); }
  const v = g.createRadialGradient(r.x + r.w * 0.3, r.y + r.h * 0.25, 2, r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 0.8);
  v.addColorStop(0, "rgba(190,205,220,0.07)"); v.addColorStop(1, `rgba(0,0,0,${dim + 0.2})`);
  g.fillStyle = v; g.fillRect(r.x, r.y, r.w, r.h); g.restore();
}
/** The 7.9 lobby portrait (gun up and to the left), drawn by the game's survivor painter at 2 × 512 px and relit. */
const portraits = new Map<number, HTMLCanvasElement>();
const LOOK_COLOURS = [["#3b5b7a", "#2a2018", "#c9a24f"], ["#6b4a2f", "#d8c48a", "#3d8bff"], ["#3f5a3a", "#111111", "#e0e0e0"], ["#5a2f3f", "#7a3b1f", "#9aa0a8"]];
function portrait(i: number): HTMLCanvasElement {
  const hit = portraits.get(i); if (hit) return hit;
  const P = 256, SS = 2, src = mk(P * SS, P * SS), g = src.getContext("2d") as G, R0 = (P * SS) / 4.6;
  const look: Record<string, unknown> = {};
  for (const s of COSMETIC_SLOTS) { const list = STARTER_PARTS[s]; look[s] = list[(i * 2 + (s === "head" ? 1 : 0)) % list.length]; }
  const c = LOOK_COLOURS[i % 4] as string[];
  look.colours = { top: c[0], hair: c[1], accent: c[2] };
  g.translate(P, P); g.rotate(-Math.PI / 2 - 0.42); g.translate(-R0 * 0.5, 0);
  drawSurvivor(g, R0, undefined, undefined, resolveLook(look as never, 1), true);
  const r = relight(src, P, P, SS, { dir: "y", glints: 1, seed: 31 + i }, mk);
  portraits.set(i, r.base); return r.base;
}
/** A crop of today's game canvas (editor previews, tiles), from the 2× Now screenshot. */
function nowCrop(g: G, scr: string, w: number, s: R, d: R = s, alpha = 1, key = false): void {
  const img = IMG[`now-${scr}-${w}`] as HTMLImageElement;
  if (!key) { g.save(); g.globalAlpha = alpha; g.drawImage(img, s.x * 2, s.y * 2, s.w * 2, s.h * 2, d.x, d.y, d.w, d.h); g.restore(); return; }
  // today's dark panel behind the drawing is keyed out (pixels near the crop's corner colour fade to clear), so the
  // game's drawing lies on the take's own ground
  const c = mk(Math.round(s.w * 2), Math.round(s.h * 2)), x = c.getContext("2d", { willReadFrequently: true }) as G;
  x.drawImage(img, s.x * 2, s.y * 2, s.w * 2, s.h * 2, 0, 0, c.width, c.height);
  const id = x.getImageData(0, 0, c.width, c.height), dd = id.data;
  const k0 = [dd[8] as number, dd[9] as number, dd[10] as number];
  for (let i = 0; i < dd.length; i += 4) { const dv = Math.abs((dd[i] as number) - k0[0]!) + Math.abs((dd[i + 1] as number) - k0[1]!) + Math.abs((dd[i + 2] as number) - k0[2]!); dd[i + 3] = Math.round(255 * Math.min(1, Math.max(0, (dv - 10) / 26))); }
  x.putImageData(id, 0, 0);
  g.save(); g.globalAlpha = alpha; g.drawImage(c, d.x, d.y, d.w, d.h); g.restore();
}
/** Average colour at a point of today's screenshot (the swatches' real colours). */
const sampleCache = new Map<string, CanvasRenderingContext2D>();
function sample(scr: string, w: number, x: number, y: number): string {
  let s = sampleCache.get(`${scr}-${w}`);
  if (!s) { const img = IMG[`now-${scr}-${w}`] as HTMLImageElement; const c = mk(img.naturalWidth, img.naturalHeight); s = c.getContext("2d", { willReadFrequently: true }) as G; s.drawImage(img, 0, 0); sampleCache.set(`${scr}-${w}`, s); }
  const d = s.getImageData(Math.round(x * 2) - 2, Math.round(y * 2) - 2, 4, 4).data; let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i] as number; gg += d[i + 1] as number; b += d[i + 2] as number; }
  return `rgb(${Math.round(r / 16)},${Math.round(gg / 16)},${Math.round(b / 16)})`;
}
function trimmed(img: HTMLCanvasElement): HTMLCanvasElement {
  const d = (img.getContext("2d") as G).getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if ((d[(y * img.width + x) * 4 + 3] as number) > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const c = mk(Math.max(1, x1 - x0 + 3), Math.max(1, y1 - y0 + 3)); const g = c.getContext("2d") as G; g.filter = "brightness(1.45) contrast(1.05)"; g.drawImage(img, x0 - 1, y0 - 1, c.width, c.height, 0, 0, c.width, c.height); return c;
}
const ICON_OF: Record<string, [string, string]> = {
  "Assault Rifle": ["w", "assault_rifle"], Chainsaw: ["w", "chainsaw"], "Gas torch": ["w", "gas_torch"], Flamethrower: ["w", "flamethrower"], "Grenade Launcher": ["w", "grenade_launcher"],
  Pistol: ["w", "pistol"], Machete: ["w", "machete"], "Fire Axe": ["w", "fire_axe"], Shotgun: ["w", "shotgun"], SMG: ["w", "smg"], "Hunting Rifle": ["w", "hunting_rifle"],
  "Bear trap": ["b", "bear_trap"], Mine: ["b", "mine"], Floodlight: ["b", "floodlight"], "Barricade upgrades": ["b", "wood_barricade"], "Med station": ["b", "med_station"],
  "Spike trap": ["b", "spike_trap"], "Wood barricade": ["b", "wood_barricade"], "Auto-turret": ["b", "auto_turret"],
  "Tactical flashlight": ["i", "tactical_flashlight"], "Body armor II": ["i", "body_armor_2"], "Body armor I": ["i", "body_armor_1"], "Running shoes": ["i", "running_shoes"], "Revive kit": ["i", "revive_kit"],
  Molotovs: ["i", "molotovs"], Medkit: ["i", "medkit"], Grenades: ["i", "grenades"],
};
const iconCache = new Map<string, HTMLCanvasElement | null>();
function unlockIcon(name: string): HTMLCanvasElement | null {
  if (iconCache.has(name)) return iconCache.get(name) ?? null;
  const k = ICON_OF[name]; let c: HTMLCanvasElement | null = null;
  if (k?.[0] === "w") c = trimmed(weaponObj(k[1], 1)); else if (k?.[0] === "i") c = trimmed(itemObj(k[1])); else if (k?.[0] === "b") { const b = buildIcon(k[1]); c = b ? trimmed(b) : null; }
  iconCache.set(name, c); return c;
}
function fitImg(g: G, img: CanvasImageSource & { width: number; height: number }, r: R, pad = 3): void {
  const s = Math.min((r.w - pad * 2) / img.width, (r.h - pad * 2) / img.height); const w = img.width * s, h = img.height * s;
  g.save(); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowOffsetX = 1.2; g.shadowOffsetY = 1.6; g.shadowBlur = 2.5;
  g.drawImage(img, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h); g.restore();
}

// ---------------------------------------------------------------------------------------------- the three kits
type BtnKind = "primary" | "secondary" | "leave" | "go" | "stop" | "disabled";
interface Kit {
  backdrop(g: G, w: number, h: number): void;
  panel(g: G, r: R, opts?: { face?: number }): void;
  well(g: G, r: R, seed: number, noTape?: boolean): void; // a picture well (asphalt)
  btn(g: G, r: R, label: string, kind: BtnKind, opts?: { on?: boolean; sub?: string; px?: number }): void;
  tab(g: G, r: R, label: string, on: boolean): void;
  kicker(g: G, s: string, x: number, y: number, maxW: number, color?: string): number; // small label; returns width
  tag(g: G, s: string, x: number, y: number, kind: "host" | "you" | "chip"): number;
  title(g: G, s: string, x: number, y: number, px: number, align?: CanvasTextAlign): void;
  ink: string; dim: string; frameText: string;
}

/** P1 face: the H1 plate, more opaque for full-screen menus. */
function plateP1(g: G, r: R, face = 0.88, rad = 3, ticks = true): void {
  const old = H1.face; (H1 as { face: string }).face = `rgba(17,19,22,${face})`; h1Plate(g, r.x, r.y, r.w, r.h, rad, ticks); (H1 as { face: string }).face = old;
}
function band(g: G, r: R, color: string, hgt = 3): void { g.save(); rr(g, r.x, r.y, r.w, r.h, 3); g.clip(); g.fillStyle = color; g.fillRect(r.x + 1, r.y + r.h - hgt - 1, r.w - 2, hgt); g.restore(); }
function amberFace(g: G, r: R, rad = 3): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2;
  rr(g, r.x, r.y, r.w, r.h, rad); const gr = g.createLinearGradient(r.x, r.y, r.x, r.y + r.h); gr.addColorStop(0, "#f6b450"); gr.addColorStop(1, "#d8892c"); g.fillStyle = gr; g.fill(); g.restore();
  g.save(); rr(g, r.x, r.y, r.w, r.h, rad); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.07, 0.5); g.restore();
  const fr = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h); fr.addColorStop(0, "#ffd79a"); fr.addColorStop(1, "#7a4a12");
  rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad); g.strokeStyle = fr; g.lineWidth = 1.4; g.stroke();
}
function chevron(g: G, cx: number, cy: number, s: number, color: string, dir: "l" | "r" | "d"): void {
  g.save(); g.strokeStyle = color; g.lineWidth = 2.2; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
  if (dir === "l") { g.moveTo(cx + s * 0.4, cy - s); g.lineTo(cx - s * 0.5, cy); g.lineTo(cx + s * 0.4, cy + s); }
  else if (dir === "r") { g.moveTo(cx - s * 0.4, cy - s); g.lineTo(cx + s * 0.5, cy); g.lineTo(cx - s * 0.4, cy + s); }
  else { g.moveTo(cx - s, cy - s * 0.4); g.lineTo(cx, cy + s * 0.5); g.lineTo(cx + s, cy - s * 0.4); }
  g.stroke(); g.restore();
}
function btnLabel(g: G, r: R, label0: string, color: string, px: number, sub?: string, subColor = STEEL): void {
  const label = label0.toUpperCase();
  if (sub) { line(g, label, r.x + r.w / 2, r.y + r.h / 2 - 8, r.w - 12, CAPS(px), color, "center", 1.4); line(g, sub, r.x + r.w / 2, r.y + r.h / 2 + 11, r.w - 10, CAPS(14), subColor, "center", 0.6); }
  else line(g, label, r.x + r.w / 2, r.y + r.h / 2 + 0.5, r.w - 12, CAPS(px), color, "center", 1.4);
}

const P1: Kit = {
  ink: WHITE, dim: STEEL, frameText: WHITE,
  backdrop(g, w, h) {
    g.fillStyle = "#0e1113"; g.fillRect(0, 0, w, h);
    g.save(); g.beginPath(); g.rect(0, 0, w, h); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.05, 0.5); g.restore();
    const v = g.createRadialGradient(w * 0.35, h * 0.25, 10, w / 2, h / 2, w * 0.7); v.addColorStop(0, "rgba(60,68,76,0.18)"); v.addColorStop(1, "rgba(0,0,0,0.35)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
  },
  panel(g, r, o) { plateP1(g, r, o?.face ?? 0.88); },
  well(g, r, seed) {
    g.save(); rr(g, r.x, r.y, r.w, r.h, 2); g.clip(); asphalt(g, r, seed); g.restore();
    // the well is cut INTO the plate: dark rim top-left, light edge bottom-right (key light upper left)
    rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 2); const e = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h); e.addColorStop(0, "rgba(0,0,0,0.85)"); e.addColorStop(1, "rgba(140,148,156,0.45)"); g.strokeStyle = e; g.lineWidth = 1.2; g.stroke();
  },
  btn(g, r, label, kind, o) {
    const px = o?.px ?? 17;
    if (kind === "primary") { amberFace(g, r); btnLabel(g, r, label, "#1d1407", px, o?.sub, "#3b2a10"); return; }
    plateP1(g, r, kind === "disabled" ? 0.7 : 0.9);
    if (kind === "leave") band(g, r, RED); else if (kind === "go") band(g, r, GREEN, 4); else if (kind === "stop") band(g, r, RED, 4);
    if (o?.on) { rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3); g.strokeStyle = AMBER; g.lineWidth = 1.6; g.stroke(); }
    btnLabel(g, r, label, kind === "disabled" ? "#6f777f" : WHITE, px, o?.sub);
  },
  tab(g, r, label, on) {
    plateP1(g, r, on ? 0.92 : 0.8, 3, on);
    if (on) band(g, r, AMBER, 3);
    line(g, label.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2, r.w - 8, CAPS(15), on ? WHITE : STEEL, "center", 1.6);
  },
  kicker(g, s, x, y, maxW, color = STEEL) { return line(g, s.toUpperCase(), x, y, maxW, CAPS(14), color, "left", 1.2); },
  tag(g, s, x, y, kind) {
    const t = s.toUpperCase(), w = measure(g, t, CAPS(14), 1) + 12, h = 20;
    if (kind === "you") { rr(g, x, y, w, h, 2); g.fillStyle = WHITE; g.fill(); text(g, t, x + w / 2, y + h / 2 + 0.5, CAPS(14), "#111417", "center", 1); }
    else { plateP1(g, { x, y, w, h }, 0.9, 2, false); text(g, t, x + w / 2, y + h / 2 + 0.5, CAPS(14), WHITE, "center", 1); }
    return w;
  },
  title(g, s, x, y, px, align = "left") { text(g, s.toUpperCase(), x, y, F(px, 600), WHITE, align, px / 8); },
};

// P2 ---------------------------------------------------------------------------------------------
const blurred = new Map<number, HTMLCanvasElement>();
function streetBlur(w: number): HTMLCanvasElement {
  const hit = blurred.get(w); if (hit) return hit;
  const c = mk(w * 2, H(w) * 2), g = c.getContext("2d") as G; g.filter = "blur(10px) saturate(0.8) brightness(0.62)"; g.drawImage(IMG[`wave-${w}`] as HTMLImageElement, -20, -20, c.width + 40, c.height + 40);
  blurred.set(w, c); return c;
}
let curW = 800;
function glass(g: G, r: R, a = 0.58, rad = 9): void {
  g.save(); g.shadowColor = "rgba(0,0,0,0.45)"; g.shadowBlur = 10; g.shadowOffsetY = 2; rr(g, r.x, r.y, r.w, r.h, rad); g.fillStyle = `rgba(16,20,24,${a})`; g.fill(); g.restore();
  g.save(); rr(g, r.x, r.y, r.w, r.h, rad); g.clip(); const sh = g.createLinearGradient(r.x, r.y, r.x, r.y + Math.min(30, r.h)); sh.addColorStop(0, "rgba(255,255,255,0.09)"); sh.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = sh; g.fillRect(r.x, r.y, r.w, r.h); g.restore();
  rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad); g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1; g.stroke();
}
const P2: Kit = {
  ink: WHITE, dim: "#b4bcc4", frameText: WHITE,
  backdrop(g, w, h) { g.drawImage(streetBlur(w), 0, 0, w, h); g.fillStyle = "rgba(6,8,10,0.28)"; g.fillRect(0, 0, w, h); },
  panel(g, r, o) { glass(g, r, o?.face ? o.face * 0.66 : 0.58); },
  well(g, r) { void r; void g; /* survivors stand on the street itself: no well */ },
  btn(g, r, label, kind, o) {
    const px = o?.px ?? 17;
    if (kind === "primary") { g.save(); rr(g, r.x, r.y, r.w, r.h, 9); g.fillStyle = "rgba(240,166,64,0.92)"; g.shadowColor = "rgba(240,166,64,0.35)"; g.shadowBlur = 12; g.fill(); g.restore(); btnLabel(g, r, label, "#1d1407", px, o?.sub, "#4a3410"); return; }
    glass(g, r, kind === "disabled" ? 0.4 : 0.6);
    const ring = kind === "leave" || kind === "stop" ? RED : kind === "go" ? GREEN : o?.on ? AMBER : null;
    if (ring) { rr(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 8); g.strokeStyle = ring; g.lineWidth = kind === "go" || kind === "stop" ? 2.5 : 1.6; g.stroke(); }
    btnLabel(g, r, label, kind === "disabled" ? "#7d868f" : WHITE, px, o?.sub, "#b4bcc4");
  },
  tab(g, r, label, on) {
    if (on) glass(g, r, 0.62); else { rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 9); g.strokeStyle = "rgba(255,255,255,0.1)"; g.lineWidth = 1; g.stroke(); }
    if (on) { g.fillStyle = AMBER; g.fillRect(r.x + r.w / 2 - 14, r.y + r.h - 6, 28, 2.5); }
    line(g, label.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 - 1, r.w - 8, CAPS(15), on ? WHITE : "#b4bcc4", "center", 1.6);
  },
  kicker(g, s, x, y, maxW, color = "#b4bcc4") { return line(g, s.toUpperCase(), x, y, maxW, CAPS(14), color, "left", 1.2); },
  tag(g, s, x, y, kind) {
    const t = s.toUpperCase(), w = measure(g, t, CAPS(14), 1) + 14, h = 20;
    rr(g, x, y, w, h, 10); g.fillStyle = kind === "you" ? WHITE : "rgba(16,20,24,0.7)"; g.fill();
    if (kind !== "you") { g.strokeStyle = "rgba(255,255,255,0.2)"; g.lineWidth = 1; g.stroke(); }
    text(g, t, x + w / 2, y + h / 2 + 0.5, CAPS(14), kind === "you" ? "#111417" : WHITE, "center", 1); return w;
  },
  title(g, s, x, y, px, align = "left") { g.save(); g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 8; text(g, s.toUpperCase(), x, y, F(px, 600), WHITE, align, px / 8); g.restore(); },
};

// P3 ---------------------------------------------------------------------------------------------
function screwP3(g: G, x: number, y: number): void {
  const gr = g.createRadialGradient(x - 0.6, y - 0.6, 0.2, x, y, 2.4); gr.addColorStop(0, "#c9ced4"); gr.addColorStop(1, "#4a4f55");
  g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fillStyle = gr; g.fill(); g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 0.6; g.stroke();
  g.beginPath(); g.moveTo(x - 1.4, y + 0.6); g.lineTo(x + 1.4, y - 0.6); g.strokeStyle = "rgba(30,30,30,0.8)"; g.lineWidth = 0.7; g.stroke();
}
function bolted(g: G, r: R, face = 0.9): void {
  plateP1(g, r, face, 2, false);
  if (r.w > 30 && r.h > 26) { const d = 5; screwP3(g, r.x + d, r.y + d); screwP3(g, r.x + r.w - d, r.y + d); screwP3(g, r.x + d, r.y + r.h - d); screwP3(g, r.x + r.w - d, r.y + r.h - d); }
}
function tape(g: G, r: R, seed: number, color = "#cdbf9c", tilt = 0): void {
  g.save(); g.translate(r.x + r.w / 2, r.y + r.h / 2); g.rotate(tilt);
  g.shadowColor = "rgba(0,0,0,0.45)"; g.shadowBlur = 2; g.shadowOffsetY = 1;
  g.beginPath(); const x = -r.w / 2, y = -r.h / 2, rnd = (k: number): number => ((Math.sin(seed * 9.1 + k * 3.7) + 1) / 2) * 1.6;
  g.moveTo(x, y); g.lineTo(x + r.w, y); g.lineTo(x + r.w - rnd(1), y + r.h * 0.33); g.lineTo(x + r.w, y + r.h * 0.66); g.lineTo(x + r.w - rnd(2), y + r.h); g.lineTo(x, y + r.h); g.lineTo(x + rnd(3), y + r.h * 0.5); g.closePath();
  texFill(g, color, TAPE, 0.35, 0.4); g.restore();
}
const MARKER = "#26221d";
const P3: Kit = {
  ink: WHITE, dim: STEEL, frameText: MARKER,
  backdrop(g, w, h) {
    g.beginPath(); g.rect(0, 0, w, h); texFill(g, "#23272b", BRUSHED, 0.22, 0.6);
    g.save(); g.beginPath(); g.rect(0, 0, w, h); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.06, 0.5); g.restore();
    const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, "rgba(255,255,255,0.05)"); v.addColorStop(1, "rgba(0,0,0,0.35)"); g.fillStyle = v; g.fillRect(0, 0, w, h);
    for (let x = 14; x < w; x += 92) { screwP3(g, x, 3.5); screwP3(g, x, h - 3.5); }
  },
  panel(g, r, o) { bolted(g, r, o?.face ?? 0.9); },
  well(g, r, seed, noTape) {
    // an ID photo: the asphalt picture in an off-white print border, taped at the top
    g.save(); g.shadowColor = "rgba(0,0,0,0.6)"; g.shadowBlur = 3; g.shadowOffsetX = 1; g.shadowOffsetY = 1.5; g.fillStyle = "#d9d4c7"; g.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6); g.restore();
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); asphalt(g, r, seed, 0.25); g.restore();
    if (!noTape) tape(g, { x: r.x + r.w / 2 - 22, y: r.y - 8, w: 44, h: 13 }, seed, "#cdbf9c", (seed % 3 - 1) * 0.04);
  },
  btn(g, r, label, kind, o) {
    const px = o?.px ?? 17;
    if (kind === "primary") { amberFace(g, r, 2); if (r.w > 60) { screwP3(g, r.x + 6, r.y + r.h / 2); screwP3(g, r.x + r.w - 6, r.y + r.h / 2); } btnLabel(g, r, label, "#1d1407", px, o?.sub, "#3b2a10"); return; }
    bolted(g, r, kind === "disabled" ? 0.7 : 0.9);
    if (kind === "leave" || kind === "stop") band(g, r, RED, kind === "stop" ? 5 : 3); else if (kind === "go") band(g, r, GREEN, 5);
    if (o?.on) { rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 2); g.strokeStyle = AMBER; g.lineWidth = 1.6; g.stroke(); }
    btnLabel(g, r, label, kind === "disabled" ? "#6f777f" : WHITE, px, o?.sub);
  },
  tab(g, r, label, on) {
    bolted(g, r, on ? 0.92 : 0.78);
    if (on) { tape(g, { x: r.x + 10, y: r.y + r.h / 2 - 11, w: r.w - 20, h: 22 }, r.x, "#cdbf9c", -0.012); line(g, label.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2 + 0.5, r.w - 26, CAPS(15), MARKER, "center", 1.4); }
    else line(g, label.toUpperCase(), r.x + r.w / 2, r.y + r.h / 2, r.w - 16, CAPS(15), STEEL, "center", 1.4);
  },
  kicker(g, s, x, y, maxW, color) {
    const t = s.toUpperCase(), w = Math.min(maxW, measure(g, t, CAPS(14), 1) + 12);
    tape(g, { x: x - 4, y: y - 9.5, w: w, h: 19 }, Math.round(x + y), color === AMBER ? "#e3b45d" : "#cdbf9c", ((Math.round(x) % 5) - 2) * 0.006);
    line(g, t, x + 2, y + 0.5, w - 10, CAPS(14), MARKER, "left", 1); return w;
  },
  tag(g, s, x, y, kind) {
    const t = s.toUpperCase(), w = measure(g, t, CAPS(14), 1) + 12;
    tape(g, { x, y, w, h: 20 }, Math.round(x), kind === "you" ? "#f2efe6" : "#cdbf9c", kind === "you" ? 0.02 : -0.02);
    text(g, t, x + w / 2, y + 10.5, CAPS(14), MARKER, "center", 1); return w;
  },
  title(g, s, x, y, px, align = "left") {
    // spray stencil on the board: the letters, a soft overspray, the stencil bridges
    g.save(); g.shadowColor = "rgba(230,226,214,0.25)"; g.shadowBlur = 3; text(g, s.toUpperCase(), x, y, F(px, 600), "#e6e2d6", align, px / 7); g.restore();
  },
};
const KITS: Record<Exclude<Take, "now">, Kit> = { P1, P2, P3 };

// ---------------------------------------------------------------------------------------------- screens
/** Fade + "▾ N more" where a list scrolls (F5 / F6). */
function moreFade(g: G, k: Kit, r: R, n: number, take: Take): void {
  const fh = 26, gr = g.createLinearGradient(0, r.y + r.h - fh, 0, r.y + r.h);
  gr.addColorStop(0, "rgba(14,17,19,0)"); gr.addColorStop(1, take === "P2" ? "rgba(14,17,19,0.75)" : "rgba(14,17,19,0.95)");
  g.fillStyle = gr; g.fillRect(r.x, r.y + r.h - fh, r.w, fh);
  if (n <= 0) return;
  const t = `▾ ${n} MORE`, w = measure(g, t, CAPS(14), 1) + 16, x = r.x + r.w * 0.62 - w / 2, y = r.y + r.h - 12;
  if (take === "P3") k.tag(g, `▾ ${n} more`, x, y, "chip"); else { k.tag(g, `▾ ${n} more`, x, y, "host"); }
}
interface Player { slot: number; name: string; ready: boolean; host?: boolean; you?: boolean }
const LOBBY_P: Record<string, Player[]> = {
  lobby: [{ slot: 0, name: "Mo", ready: true, host: true, you: true }, { slot: 1, name: "Lea", ready: true }, { slot: 2, name: "Sam", ready: false }],
  "lobby-guest": [{ slot: 0, name: "Mo", ready: true, host: true }, { slot: 1, name: "Lea", ready: false, you: true }],
};

function drawLobby(g: G, k: Kit, take: Take, scr: Screen, w: number): void {
  const code = box(scr, w, "lobby__code-panel"); k.panel(g, code);
  k.kicker(g, "Game code", code.x + 11, code.y + 13, code.w - 20);
  text(g, "KX4P", code.x + 11, code.y + 34, F(24, 600), WHITE, "left", 2.5);
  const dist = box(scr, w, "lobby__district"); k.panel(g, dist);
  const th = box(scr, w, "lobby__district-thumb");
  g.save(); rr(g, th.x, th.y, th.w, th.h, 2); g.clip(); g.filter = "brightness(1.7) saturate(0.9)"; g.drawImage(IMG["wave-800"] as HTMLImageElement, 420, 60, 360, 252, th.x, th.y, th.w, th.h); g.filter = "none"; g.restore();
  rr(g, th.x + 0.5, th.y + 0.5, th.w - 1, th.h - 1, 2); g.strokeStyle = "rgba(0,0,0,0.7)"; g.lineWidth = 1; g.stroke();
  const tx = th.x + th.w + 9;
  k.kicker(g, "District", tx, dist.y + 13, dist.w - (tx - dist.x) - 26, AMBER);
  line(g, "Downtown", tx, dist.y + 34, dist.w - (tx - dist.x) - 26, F(19, 600), WHITE);
  chevron(g, dist.x + dist.w - 14, dist.y + dist.h / 2, 5, STEEL, "r");
  const lv = boxes(scr, w, "lobby__leave");
  k.btn(g, lv[0] as R, "Progress", "secondary", { px: 16 });
  k.btn(g, lv[1] as R, "Leave", "leave", { px: 16 });
  const cards = boxes(scr, w, "lobby-card", (b) => b.c.split(" ")[0] === "lobby-card");
  const rings = boxes(scr, w, "lobby-card__ring"), bars = boxes(scr, w, "lobby-card__bar"), whos = boxes(scr, w, "lobby-card__who"), surv = boxes(scr, w, "lobby-card__survivor");
  const players = LOBBY_P[scr] as Player[];
  cards.forEach((c, i) => {
    const p = players[i];
    if (!p) { // open seat
      if (take === "P2") { rr(g, c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1, 9); g.setLineDash([5, 5]); g.strokeStyle = "rgba(255,255,255,0.28)"; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); }
      else { k.panel(g, c, { face: 0.55 }); g.save(); rr(g, c.x + 5.5, c.y + 5.5, c.w - 11, c.h - 11, 2); g.setLineDash([4, 4]); g.strokeStyle = "rgba(155,164,174,0.35)"; g.lineWidth = 1; g.stroke(); g.restore(); }
      const cy = c.y + c.h * 0.4, r0 = Math.min(30, c.w * 0.22);
      g.beginPath(); g.arc(c.x + c.w / 2, cy, r0, 0, 7); g.strokeStyle = "rgba(155,164,174,0.4)"; g.lineWidth = 1.5; g.stroke();
      g.strokeStyle = STEEL; g.lineWidth = 2; g.beginPath(); g.moveTo(c.x + c.w / 2 - 7, cy); g.lineTo(c.x + c.w / 2 + 7, cy); g.moveTo(c.x + c.w / 2, cy - 7); g.lineTo(c.x + c.w / 2, cy + 7); g.stroke();
      text(g, "OPEN", c.x + c.w / 2, c.y + c.h - 38, F(18, 600), STEEL, "center", 3);
      line(g, "Share the code", c.x + c.w / 2, c.y + c.h - 17, c.w - 12, BODY(14), "#8b949d", "center");
      return;
    }
    const col = SLOT[p.slot] as string;
    const ri = rings[i] as Box, bar = bars[i] as Box, who = whos[i] as Box, sv = surv[i] as Box;
    if (take !== "P2") k.panel(g, c);
    else glass(g, c, 0.32);
    const well: R = { x: c.x + 6, y: c.y + 6, w: c.w - 12, h: bar.y - c.y - 7 };
    if (take === "P3") k.well(g, inset(well, 3), 3 + i * 5, true); else k.well(g, well, 3 + i * 5);
    // the slot ring (today's CSS ring), painted on the ground, and the survivor standing in it
    g.save(); rr(g, well.x, well.y, well.w, well.h, 2); g.clip();
    g.beginPath(); g.ellipse(ri.x + ri.w / 2, ri.y + ri.h / 2, ri.w / 2 - 2, ri.h / 2 - 2, 0, 0, 7); g.strokeStyle = col; g.globalAlpha = take === "P2" ? 0.95 : 0.85; g.lineWidth = take === "P2" ? 3.5 : 3; g.stroke(); g.globalAlpha = 1;
    const pic = portrait(i);
    g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetX = 3; g.shadowOffsetY = 4;
    g.drawImage(pic, sv.x, sv.y, sv.w, sv.h); g.restore();
    // tags
    let tx2 = c.x + 9; const ty = c.y + 9;
    if (p.host) tx2 += k.tag(g, "Host", tx2, ty, "host") + 4;
    if (p.you) k.tag(g, "You", tx2, ty, "you");
    if (i > 0 && scr === "lobby") { const rm = boxes(scr, w, "lobby-card__remove")[i - 1] as Box; const b2 = { x: rm.x + 4, y: rm.y + 4, w: 36, h: 36 }; if (take === "P2") glass(g, b2, 0.7, 18); else plateP1(g, b2, 0.92, 3, false); g.strokeStyle = "#d0d5da"; g.lineWidth = 2; g.lineCap = "round"; g.beginPath(); g.moveTo(b2.x + 13, b2.y + 13); g.lineTo(b2.x + 23, b2.y + 23); g.moveTo(b2.x + 23, b2.y + 13); g.lineTo(b2.x + 13, b2.y + 23); g.stroke(); g.lineCap = "butt"; }
    // slot colour band, then chip + name + ready
    g.fillStyle = col; g.fillRect(bar.x, bar.y, bar.w, 3);
    const chip = { x: who.x, y: who.y - 0.5, w: 20, h: 20 };
    rr(g, chip.x, chip.y, chip.w, chip.h, 2); g.fillStyle = col; g.fill(); text(g, String(p.slot + 1), chip.x + 10, chip.y + 10.5, F(14, 600), "#0e1113", "center");
    line(g, p.name, who.x + 27, who.y + 10, who.w - 27, F(18, 600), WHITE);
    const ry = who.y + 30;
    if (p.ready) { g.strokeStyle = "#9fdcae"; g.lineWidth = 2; g.lineCap = "round"; g.beginPath(); g.moveTo(who.x + 1, ry); g.lineTo(who.x + 4.5, ry + 3.5); g.lineTo(who.x + 11, ry - 3.5); g.stroke(); g.lineCap = "butt"; line(g, "READY", who.x + 16, ry, who.w - 16, CAPS(14), "#9fdcae", "left", 1.4); }
    else line(g, "NOT READY", who.x, ry, who.w, CAPS(14), STEEL, "left", 1.4);
    if (p.you) { rr(g, c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1, take === "P2" ? 9 : 3); g.strokeStyle = "rgba(242,244,246,0.9)"; g.lineWidth = 1.5; g.stroke(); }
  });
  const bt = boxes(scr, w, "lobby__btn");
  k.btn(g, bt[0] as R, "Copy", "secondary", { px: 16 }); k.btn(g, bt[1] as R, "Share", "secondary", { px: 16 });
  if (scr === "lobby") { k.btn(g, bt[2] as R, "Not ready", "secondary", { px: 16 }); k.btn(g, bt[3] as R, "Start", "disabled", { sub: "Waiting for Ready", px: 17 }); }
  else {
    k.btn(g, bt[2] as R, "Ready", "primary", { px: 17 });
    const hint = box(scr, w, "lobby__hint");
    const lines = w === 568 ? ["The host starts", "the game"] : ["The host starts the game"];
    lines.forEach((s, j) => line(g, s, hint.x + hint.w / 2, hint.y + hint.h / 2 + (j - (lines.length - 1) / 2) * 18, hint.w - 4, BODY(14), k.dim, "center"));
  }
}

function drawVote(g: G, k: Kit, take: Take, scr: Screen, w: number): void {
  const done = scr === "vote-result";
  const ex = box(scr, w, "evac__btn", 0), st = box(scr, w, "evac__btn", 1), head = box(scr, w, "evac__head");
  // banner (M1: kicker, title 26 px, one line; amber foot = an event you can use)
  const bw = 372, bx = w / 2 - bw / 2, by = head.y - 14, bh = 84;
  const title = done ? "EXTRACT · 3 – 1" : "EVAC IS HERE", sub = done ? "Get to the helicopter" : "Extract now, or stay and fight on (endless)?";
  if (take === "P2") {
    g.save(); const sg = g.createRadialGradient(w / 2, by + bh / 2, 10, w / 2, by + bh / 2, 230); sg.addColorStop(0, "rgba(0,0,0,0.55)"); sg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = sg; g.fillRect(w / 2 - 240, by - 30, 480, bh + 60); g.restore();
    text(g, done ? "VOTE CLOSED" : "EVACUATION · 9 S", w / 2, by + 14, CAPS(14), "#c9d0d6", "center", 1.6);
    k.title(g, title, w / 2, by + 41, 28, "center");
    g.save(); g.shadowColor = "rgba(0,0,0,0.9)"; g.shadowBlur = 5; line(g, sub, w / 2, by + 66, bw, BODY(15, 500), "#e8ebee", "center"); g.restore();
  } else {
    k.panel(g, { x: bx, y: by, w: bw, h: bh }, { face: 0.84 });
    if (take === "P3") k.kicker(g, done ? "Vote closed" : "Evacuation · 9 s", bx + 14, by + 16, 200);
    else line(g, done ? "VOTE CLOSED" : "EVACUATION · 9 S", bx + bw / 2, by + 15, bw - 20, CAPS(14), STEEL, "center", 1.6);
    text(g, title, bx + bw / 2, by + 41, F(26, 600), done ? AMBER : WHITE, "center", 2.5);
    line(g, sub, bx + bw / 2, by + 65, bw - 24, BODY(15), "#d7dce0", "center");
    g.fillStyle = AMBER; g.fillRect(bx + 2, by + bh - 4, bw - 4, 2.5);
  }
  // chips (slot colour edge, 14 px)
  const chipsIn = [{ slot: 0, t: "⬆ EXT", mine: true, vote: 1 }, { slot: 1, t: "✕ STAY", vote: 2 }, done ? { slot: 2, t: "⬆ EXT", vote: 1 } : { slot: 2, t: "…", vote: 0 }, done ? { slot: 3, t: "⬆ EXT", vote: 1 } : { slot: 3, t: "NOT VOTING", vote: 0, dim: true }] as { slot: number; t: string; mine?: boolean; vote: number; dim?: boolean }[];
  const ch = box(scr, w, "evac__chips"), cw = chipsIn.map((c) => measure(g, c.t, CAPS(14), 1) + 26), gap = 8, tot = cw.reduce((a, b) => a + b, 0) + gap * 3;
  let cx = w / 2 - tot / 2; const cy = ch.y - 2;
  chipsIn.forEach((c, i) => {
    const r = { x: cx, y: cy, w: cw[i] as number, h: 28 }, col = SLOT[c.slot] as string;
    g.save(); if (c.dim) g.globalAlpha = 0.55;
    if (take === "P2") { rr(g, r.x, r.y, r.w, r.h, 14); g.fillStyle = c.vote ? col : "rgba(16,20,24,0.7)"; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); text(g, c.t, r.x + r.w / 2, r.y + 14.5, CAPS(14), c.vote ? "#0e1113" : WHITE, "center", 1); }
    else {
      (take === "P3" ? bolted : plateP1)(g, r, 0.9); g.save(); rr(g, r.x, r.y, r.w, r.h, 3); g.clip(); g.fillStyle = col; g.fillRect(r.x, r.y, c.vote ? 7 : 4, r.h); g.restore();
      text(g, c.t, r.x + r.w / 2 + 3, r.y + 14.5, CAPS(14), c.vote ? WHITE : "#c3c9cf", "center", 1);
    }
    if (c.mine) { rr(g, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, take === "P2" ? 15 : 4); g.strokeStyle = WHITE; g.lineWidth = 1.3; g.stroke(); }
    g.restore(); cx += r.w + gap;
  });
  // stakes line: one plate, numbers amber (Supplies you can bank)
  const sk = box(scr, w, "evac__stakes"), parts: [string, string][] = [["Extract now: ", WHITE], ["+100", AMBER], [" · Stay: ", WHITE], ["+20", AMBER], [" a wave, lost if you wipe", WHITE]];
  const font = BODY(14, 500), tw = parts.reduce((a, p) => a + measure(g, p[0], font), 0), sr = { x: w / 2 - tw / 2 - 10, y: sk.y - 1, w: tw + 20, h: 24 };
  if (take === "P2") { rr(g, sr.x, sr.y, sr.w, sr.h, 12); g.fillStyle = "rgba(10,12,14,0.62)"; g.fill(); } else plateP1(g, sr, 0.82, 3, false);
  let x0 = sr.x + 10; for (const [s, c] of parts) x0 += text(g, s, x0, sr.y + 12.5, font, c);
  // buttons at today's rects (tested rects never move); my choice = white keyline + check; lost = dimmed
  for (const [r, lab, kind, on, lost] of [[ex, "EXTRACT", "go", true, false], [st, "STAY", "stop", false, done]] as [Box, string, "go" | "stop", boolean, boolean][]) {
    g.save(); if (lost) g.globalAlpha = 0.38;
    if (take === "P2") {
      rr(g, r.x, r.y, r.w, r.h, 12); g.fillStyle = kind === "go" ? "rgba(52,150,78,0.86)" : "rgba(186,44,36,0.86)"; g.fill(); g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 1; g.stroke();
      text(g, lab, r.x + r.w / 2, r.y + r.h / 2 + 1, F(22, 600), WHITE, "center", 2);
    } else {
      // a filled meaning plate: the colour IS the button here (EX1's green / red kept), H1 construction
      g.save(); g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2; rr(g, r.x, r.y, r.w, r.h, take === "P3" ? 2 : 3);
      const gr = g.createLinearGradient(r.x, r.y, r.x, r.y + r.h); if (kind === "go") { gr.addColorStop(0, "#3fa25a"); gr.addColorStop(1, "#2a7a40"); } else { gr.addColorStop(0, "#c8382e"); gr.addColorStop(1, "#8e2219"); }
      g.fillStyle = gr; g.fill(); g.restore();
      g.save(); rr(g, r.x, r.y, r.w, r.h, 3); texFill(g, "rgba(0,0,0,0)", take === "P3" ? BRUSHED : GRAIN, 0.1, 0.5); g.restore();
      const fr = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h); fr.addColorStop(0, H1.frameA); fr.addColorStop(1, H1.frameB);
      rr(g, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3); g.strokeStyle = fr; g.lineWidth = 1.6; g.stroke();
      if (take === "P3") { screwP3(g, r.x + 6, r.y + 6); screwP3(g, r.x + r.w - 6, r.y + 6); screwP3(g, r.x + 6, r.y + r.h - 6); screwP3(g, r.x + r.w - 6, r.y + r.h - 6); }
      else { g.strokeStyle = H1.tick; g.lineWidth = 1.5; g.beginPath(); g.moveTo(r.x + 1, r.y + 9); g.lineTo(r.x + 1, r.y + 1); g.lineTo(r.x + 9, r.y + 1); g.stroke(); }
      text(g, lab, r.x + r.w / 2, r.y + r.h / 2 + 1, F(22, 600), WHITE, "center", 2);
    }
    if (on) { rr(g, r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5, take === "P2" ? 14 : 5); g.strokeStyle = WHITE; g.lineWidth = 2; g.stroke(); }
    g.restore();
  }
  // the ring timer between them (H1 disc)
  const rc = { x: w / 2, y: ex.y + ex.h / 2 }, R0 = 24;
  if (take === "P2") { g.beginPath(); g.arc(rc.x, rc.y, R0, 0, 7); g.fillStyle = "rgba(10,12,14,0.65)"; g.fill(); }
  else { plateP1(g, { x: rc.x - R0, y: rc.y - R0, w: R0 * 2, h: R0 * 2 }, 0.88, R0, false); }
  const frac = done ? 0 : 0.6;
  g.beginPath(); g.arc(rc.x, rc.y, R0 - 5, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); g.strokeStyle = "#e8e4da"; g.lineWidth = 3.5; g.lineCap = "round"; g.stroke(); g.lineCap = "butt";
  text(g, done ? "✓" : "9", rc.x, rc.y + 1, F(20, 600), WHITE, "center");
}

function drawStart(g: G, k: Kit, take: Take, scr: Screen, w: number): void {
  const h = H(w), saved = scr === "start-saved", colW = 448, x0 = w / 2 - colW / 2;
  const stack = 44 + 12 + 48 + 8 + 48 + (saved ? 10 + 56 : 0) + 18 + 48, top = Math.max(8, Math.round((h - stack) / 2));
  k.title(g, "Hordes", w / 2, top + 18, take === "P3" ? 36 : 34, "center");
  if (take === "P1") { g.fillStyle = AMBER; g.fillRect(w / 2 - 20, top + 40, 40, 2); }
  // name row: the field is a plate cut in (inset), its label inside (14 px kicker)
  const field = (r: R, label: string, value: string, placeholder: boolean): void => {
    if (take === "P2") { glass(g, r, 0.66); }
    else { (take === "P3" ? bolted : plateP1)(g, r, 0.94, 3, false); const ig = g.createLinearGradient(0, r.y, 0, r.y + 10); ig.addColorStop(0, "rgba(0,0,0,0.6)"); ig.addColorStop(1, "rgba(0,0,0,0)"); g.save(); rr(g, r.x, r.y, r.w, r.h, 3); g.clip(); g.fillStyle = ig; g.fillRect(r.x, r.y, r.w, 10); g.restore(); }
    line(g, label.toUpperCase(), r.x + 12, r.y + 14, r.w - 20, CAPS(14), k.dim, "left", 1.2);
    line(g, value, r.x + 12, r.y + 34, r.w - 20, placeholder ? F(18, 500) : F(19, 500), placeholder ? "#5f676f" : WHITE, "left", placeholder ? 4 : 0.5);
  };
  const y1 = top + 56, y2 = y1 + 56;
  field({ x: x0, y: y1, w: 270, h: 48 }, "Your name", "Mo", false);
  k.btn(g, { x: x0 + 278, y: y1, w: colW - 278, h: 48 }, "Create game", "primary", { px: 18 });
  field({ x: x0, y: y2, w: 270, h: 48 }, "Or join with a code", "CODE", true);
  k.btn(g, { x: x0 + 278, y: y2, w: colW - 278, h: 48 }, "Join", "disabled", { px: 18 });
  if (saved) {
    const r = { x: x0, y: y2 + 58, w: colW, h: 56 };
    k.panel(g, r); if (take === "P1") { g.fillStyle = AMBER; g.fillRect(r.x + 1, r.y + 6, 2.5, r.h - 12); }
    k.kicker(g, "Saved game", r.x + 14, r.y + 15, 150, take === "P3" ? undefined : AMBER);
    line(g, "Downtown · Wave 6", r.x + 14, r.y + 38, 230, F(18, 600), WHITE);
    line(g, "3 h ago", r.x + 14 + measure(g, "Downtown · Wave 6", F(18, 600)) + 10, r.y + 38.5, 90, BODY(14), k.dim);
    k.btn(g, { x: r.x + r.w - 132, y: r.y + 6, w: 124, h: 44 }, "Resume", "secondary", { px: 17, on: true });
  }
  const by = y2 + 48 + (saved ? 66 : 0) + 18, bw = (colW - 16) / 3;
  ["Practice solo", "Progress", "Settings"].forEach((s, i) => k.btn(g, { x: x0 + i * (bw + 8), y: by, w: bw, h: 48 }, s, "secondary", { px: 16 }));
}

/** The Progress hub (PH1) list rows, read from today's DOM (names, lines, buttons, prices, needs). */
interface Row { r: Box; kind: string; name: string; line: string; btn?: string; price?: string; need?: string; owned?: boolean; starter?: boolean; pick?: boolean; head?: string; pipsOn?: number; next?: string }
function rows(scr: string, w: number): Row[] {
  const out: Row[] = []; let cur: Row | null = null; let head = "";
  for (const b of GEO[`${scr}-${w}`]?.boxes ?? []) {
    if (has(b, "ph-sec__head")) head = b.t;
    if (has(b, "ph-row")) { cur = { r: b, kind: b.c, name: "", line: "", head }; head = ""; out.push(cur); continue; }
    if (!cur) continue;
    if (has(b, "ph-name__text")) cur.name = b.t;
    else if (has(b, "tr-now")) cur.line = b.t;
    else if (has(b, "tr-next")) cur.next = b.t;
    else if (has(b, "ph-line")) cur.line = b.t;
    else if (has(b, "ph-btn")) cur.btn = b.t;
    else if (has(b, "ph-price")) cur.price = b.t;
    else if (has(b, "ph-need")) cur.need = b.t;
    else if (has(b, "ph-owned__chip")) cur.owned = true;
    else if (has(b, "ph-owned__starter")) cur.starter = true;
    else if (has(b, "ph-pick")) cur.pick = true;
    else if (has(b, "tr-pip--on")) cur.pipsOn = (cur.pipsOn ?? 0) + 1;
    else if (has(b, "tr-pips")) cur.pipsOn = cur.pipsOn ?? 0;
  }
  return out;
}
function crate(g: G, x: number, y: number, s = 1): void {
  g.save(); g.translate(x, y); g.scale(s, s); rr(g, 0, 0, 14, 11, 1.5); const gr = g.createLinearGradient(0, 0, 14, 11); gr.addColorStop(0, "#d9a54e"); gr.addColorStop(1, "#8a5f22"); g.fillStyle = gr; g.fill();
  g.strokeStyle = "rgba(40,25,8,0.8)"; g.lineWidth = 0.8; g.strokeRect(0.4, 0.4, 13.2, 10.2); g.beginPath(); g.moveTo(0, 4); g.lineTo(14, 4); g.stroke(); g.restore();
}
function drawProgress(g: G, k: Kit, take: Take, scr: Screen, w: number): void {
  const fr = box(scr, w, "ph-frame");
  if (take === "P3") { /* the board itself is the frame */ } else if (take === "P2") { /* glass per block */ } else { k.panel(g, fr, { face: 0.6 }); }
  const head = box(scr, w, "ph-head"), back = box(scr, w, "ph-back");
  k.panel(g, head);
  if (take === "P2") glass(g, back, 0.7); else plateP1(g, back, 0.95, 3, false);
  chevron(g, back.x + back.w / 2, back.y + back.h / 2, 7, AMBER, "l");
  const t = box(scr, w, "ph-title"); k.title(g, "Progress", t.x, head.y + head.h / 2 + 1, 26);
  const sp = box(scr, w, "ph-supplies"), lw = k.kicker(g, "Supplies", sp.x + (take === "P3" ? 4 : 0), head.y + head.h / 2, 120);
  crate(g, sp.x + lw + 10, head.y + head.h / 2 - 5.5); text(g, "340", sp.x + lw + 30, head.y + head.h / 2 + 1, F(21, 600), AMBER);
  // rule lines (14 px; the Offline note in red: menus may use red)
  const ru = box(scr, w, "ph-rule"), di = box(scr, w, "ph-districts");
  const rule = "Unlocks add cards to your shop, not power";
  const rw2 = line(g, rule, ru.x + 4, ru.y + 8, ru.w - 8, BODY(14), take === "P2" ? "#e2e6ea" : "#c9cfd5");
  if (scr === "unlocks") line(g, " · Offline · can't unlock now", ru.x + 4 + rw2, ru.y + 8, ru.w - rw2 - 8, BODY(14, 600), "#ff7a6e");
  line(g, "District 2: extract from Downtown to unlock", di.x + 4, di.y + 9, di.w - 8, BODY(14), take === "P2" ? "#c4cad0" : "#9ba4ae");
  boxes(scr, w, "ph-tab").forEach((b) => k.tab(g, b, b.t, has(b, "ph-tab--on")));
  const list = box(scr, w, "ph-list"); k.panel(g, list, { face: 0.82 });
  g.save(); rr(g, list.x + 1, list.y + 1, list.w - 2, list.h - 2, 3); g.clip();
  const all = rows(scr, w); let below = 0; const bottom = list.y + list.h;
  if (scr === "training") line(g, "Small boosts, capped. They always apply in full.", list.x + 10, list.y + 18, list.w - 20, BODY(14), "#c9cfd5");
  for (const rw of all) {
    const r = rw.r;
    if (r.y + r.h > bottom + 1) below++;
    if (r.y > bottom - 18) continue;
    if (rw.head) { const hy = r.y - 11; if (take === "P3") k.kicker(g, rw.head, r.x + 4, hy, 160); else { line(g, rw.head.toUpperCase(), r.x, hy, 200, CAPS(14), AMBER, "left", 1.4); g.fillStyle = "rgba(240,166,64,0.35)"; g.fillRect(r.x + measure(g, rw.head.toUpperCase(), CAPS(14), 1.4) + 8, hy, r.w - measure(g, rw.head.toUpperCase(), CAPS(14), 1.4) - 8, 1); } }
    g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(r.x, r.y + r.h - 1, r.w, 1);
    const icon: R = { x: r.x, y: r.y + r.h / 2 - 19, w: 58, h: 38 };
    if (scr === "training") {
      const on = rw.pipsOn ?? 0;
      for (let p = 0; p < 5; p++) { const pr = { x: icon.x + p * 11.5, y: icon.y + 13, w: 9.5, h: 12 }; rr(g, pr.x, pr.y, pr.w, pr.h, 1.5); g.fillStyle = p < on ? AMBER : "rgba(255,255,255,0.08)"; g.fill(); g.strokeStyle = p < on ? "#7a4a12" : "rgba(155,164,174,0.35)"; g.lineWidth = 1; g.stroke(); }
    } else {
      if (take === "P2") { rr(g, icon.x, icon.y, icon.w, icon.h, 6); g.fillStyle = "rgba(0,0,0,0.35)"; g.fill(); } else { g.save(); rr(g, icon.x, icon.y, icon.w, icon.h, 2); g.clip(); g.fillStyle = "#15181b"; g.fillRect(icon.x, icon.y, icon.w, icon.h); g.restore(); rr(g, icon.x + 0.5, icon.y + 0.5, icon.w - 1, icon.h - 1, 2); g.strokeStyle = "rgba(0,0,0,0.8)"; g.lineWidth = 1; g.stroke(); }
      const img = unlockIcon(rw.name); if (img) { g.save(); if (rw.owned) g.globalAlpha = 0.75; fitImg(g, img, icon, 4); g.restore(); }
    }
    const tx = r.x + 66, tw = (w === 800 ? 560 : 320) - 4;
    const nw = line(g, rw.name, tx, r.y + 15, tw, F(17, 600), rw.owned ? "#c3c9cf" : WHITE, "left", 0.3);
    if (rw.pick) { const pt = "GOOD NEXT PICK"; const pw = measure(g, pt, CAPS(14), 1) + 12; rr(g, tx + nw + 8, r.y + 5, pw, 20, 2); g.fillStyle = AMBER; g.fill(); text(g, pt, tx + nw + 8 + pw / 2, r.y + 15.5, CAPS(14), "#1d1407", "center", 1); }
    if (scr === "training") {
      line(g, rw.line, tx, r.y + 33, tw, BODY(14), "#c9cfd5");
      const nx = line(g, (rw.next ?? "").replace(/ ·$/, ""), tx, r.y + 50, tw - 60, BODY(14), "#9ba4ae");
      const price = { "Max HP": "150", Damage: "100", "Start money": "50", Reload: "100" }[rw.name] ?? "";
      text(g, " · ", tx + nx, r.y + 50, BODY(14), "#9ba4ae"); crate(g, tx + nx + 14, r.y + 44.5, 0.9); text(g, price, tx + nx + 31, r.y + 50, F(15, 600), AMBER);
    } else {
      line(g, rw.line, tx, r.y + 34, tw, BODY(14), rw.owned ? "#8f979f" : "#c9cfd5");
      if (rw.need) line(g, rw.need, tx, r.y + 51, tw, BODY(14, 600), "#ff8a7e");
    }
    // action column (144 px, as today)
    const act: R = { x: r.x + r.w - 144, y: r.y + r.h / 2 - 22, w: 144, h: 44 };
    if (rw.btn) {
      const price = rw.btn.replace(/^\D+/, "");
      if (scr === "training") k.btn(g, act, "TRAIN", "secondary", { px: 16, on: true });
      else { k.btn(g, act, "", "secondary", { on: true }); const lw2 = measure(g, "UNLOCK", CAPS(16), 1.4) + 8 + 15 + 4 + measure(g, price, F(16, 600)); let ax = act.x + act.w / 2 - lw2 / 2; ax += text(g, "UNLOCK", ax, act.y + 22.5, CAPS(16), WHITE, "left", 1.4) + 8; crate(g, ax, act.y + 17); text(g, price, ax + 19, act.y + 22.5, F(16, 600), AMBER); }
    } else if (rw.price) { const pw = measure(g, rw.price, F(17, 600)); crate(g, act.x + act.w - pw - 22, act.y + 16.5); text(g, rw.price, act.x + act.w - 2, act.y + 22, F(17, 600), "#c99a55", "right"); }
    else if (rw.owned) { const t2 = "UNLOCKED"; const cw2 = measure(g, t2, CAPS(14), 1) + 14; const cx2 = act.x + act.w - cw2; rr(g, cx2, act.y + 4, cw2, 20, 2); g.strokeStyle = "rgba(159,220,174,0.7)"; g.lineWidth = 1.2; g.stroke(); text(g, t2, cx2 + cw2 / 2, act.y + 14.5, CAPS(14), "#9fdcae", "center", 1); if (rw.starter) text(g, "STARTER", act.x + act.w, act.y + 36, CAPS(14), "#8b949d", "right", 1); }
  }
  g.restore();
  moreFade(g, k, list, below, take);
}

function drawEditor(g: G, k: Kit, take: Take, scr: Screen, w: number): void {
  const left = box(scr, w, "se-left"), right = box(scr, w, "se-right");
  if (take !== "P2") { k.panel(g, left, { face: 0.8 }); } else glass(g, left, 0.4);
  const back = box(scr, w, "se-back"); if (take === "P2") glass(g, back, 0.7); else plateP1(g, back, 0.95, 3, false); chevron(g, back.x + back.w / 2, back.y + back.h / 2, 7, AMBER, "l");
  const sws = boxes(scr, w, "se-sw"), chips = boxes(scr, w, "se-sw__chip");
  sws.forEach((s, i) => {
    const lab = i === 0 ? "Chosen" : "In game"; line(g, lab, s.x + s.w / 2, s.y + 7, 60, CAPS(14), k.dim, "center", 0.8);
    const c = chips[i] as Box; const col = sample(scr, w, c.x + c.w / 2, c.y + c.h / 2);
    rr(g, c.x, c.y, c.w, c.h, 2); g.fillStyle = col; g.fill(); g.strokeStyle = "rgba(230,234,238,0.75)"; g.lineWidth = 1.2; g.stroke();
  });
  const big = box(scr, w, "se-big"), game = box(scr, w, "se-game");
  for (const [r, seed] of [[big, 11], [game, 17]] as [Box, number][]) {
    if (take === "P2") { g.save(); rr(g, r.x, r.y, r.w, r.h, 8); g.fillStyle = "rgba(0,0,0,0.28)"; g.fill(); g.restore(); }
    else { k.well(g, inset(r, take === "P3" ? 4 : 1), seed); }
    // today's preview drawing (crop, already relit by the game), centred in the well
    g.save(); rr(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 2); g.clip(); nowCrop(g, scr, w, inset(r, 2), inset(r, 2), 1, true); g.restore();
  }
  if (take !== "P2") k.panel(g, right, { face: 0.8 }); else glass(g, right, 0.4);
  boxes(scr, w, "se-tab").forEach((b) => k.tab(g, b, b.t, has(b, "se-tab--on")));
  const tilesBox = box(scr, w, "se-tiles"), tiles = boxes(scr, w, "se-tile");
  g.save(); g.beginPath(); g.rect(tilesBox.x - 3, tilesBox.y - 3, tilesBox.w + 6, tilesBox.h + 3); g.clip();
  let hidden = 0;
  for (const t of tiles) {
    if (t.y + t.h > tilesBox.y + tilesBox.h + 1) { hidden++; if (t.y > tilesBox.y + tilesBox.h) continue; }
    const worn = has(t, "se-tile--worn"), tapped = has(t, "se-tile--tapped");
    if (take === "P2") { rr(g, t.x, t.y, t.w, t.h, 7); g.fillStyle = "rgba(0,0,0,0.3)"; g.fill(); }
    else { g.save(); rr(g, t.x, t.y, t.w, t.h, 2); g.clip(); g.fillStyle = "#16191c"; g.fillRect(t.x, t.y, t.w, t.h); g.restore(); }
    g.save(); rr(g, t.x + 2, t.y + 2, t.w - 4, t.h - 4, 2); g.clip(); nowCrop(g, scr, w, inset(t, 3), inset(t, 3), 1, true); g.restore();
    rr(g, t.x + 0.5, t.y + 0.5, t.w - 1, t.h - 1, take === "P2" ? 7 : 2);
    g.strokeStyle = worn ? AMBER : tapped ? WHITE : take === "P2" ? "rgba(255,255,255,0.14)" : "rgba(107,114,123,0.7)"; g.lineWidth = worn || tapped ? 2 : 1; g.stroke();
  }
  g.restore();
  const tilesClip = { x: tilesBox.x - 2, y: tilesBox.y, w: tilesBox.w + 4, h: tilesBox.h };
  if (hidden) moreFade(g, k, tilesClip, 0, take);
  // info line (LK2: the lock + the milestone line)
  const info = box(scr, w, "se-info"), locked = scr === "editor-locked";
  const infoText = locked ? "Firefighter helmet: Survive wave 5" : "Jacket";
  let ix = info.x;
  if (locked) { g.fillStyle = AMBER; rr(g, ix + 1, info.y + 9, 11, 9, 1.5); g.fill(); g.strokeStyle = AMBER; g.lineWidth = 1.8; g.beginPath(); g.arc(ix + 6.5, info.y + 9, 3.6, Math.PI, 0); g.stroke(); ix += 17; }
  line(g, infoText, ix, info.y + 11, info.w - 20, F(16, 600), locked ? AMBER : WHITE, "left", 0.3);
  // colour row: label, picker (today's), swatches clipped to the panel with a fade + chevron (F5)
  const cl = box(scr, w, "se-colours"), lab = box(scr, w, "se-colours__label"), pick = box(scr, w, "se-picker"), swb = boxes(scr, w, "se-swatch");
  const labels = (locked ? "Hat & bag colour" : "Top colour").split(" ");
  if (locked) { line(g, "Hat & bag", lab.x, cl.y + 14, pick.x - lab.x - 4, CAPS(14), k.dim, "left", 0.6); line(g, "colour", lab.x, cl.y + 31, pick.x - lab.x - 4, CAPS(14), k.dim, "left", 0.6); }
  else line(g, labels.join(" "), lab.x, cl.y + 22, pick.x - lab.x - 4, CAPS(14), k.dim, "left", 0.6);
  g.save(); g.beginPath(); g.arc(pick.x + 22, pick.y + 22, 19, 0, 7); g.clip(); nowCrop(g, scr, w, pick); g.restore();
  const swClip = { x: pick.x + pick.w + 4, y: cl.y - 2, w: right.x + right.w - 10 - (pick.x + pick.w + 4), h: 48 };
  g.save(); g.beginPath(); g.rect(swClip.x, swClip.y, swClip.w, swClip.h); g.clip();
  for (const s of swb) {
    const col = sample(scr, w, s.x + s.w / 2, s.y + s.h / 2 + 6), on = has(s, "se-swatch--on"), cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    if (s.x > swClip.x + swClip.w) break;
    g.beginPath(); g.arc(cx, cy, 17, 0, 7); const gr = g.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 18); gr.addColorStop(0, "rgba(255,255,255,0.18)"); gr.addColorStop(1, "rgba(0,0,0,0.25)"); g.fillStyle = col; g.fill(); g.fillStyle = gr; g.fill();
    g.strokeStyle = on ? AMBER : "rgba(107,114,123,0.9)"; g.lineWidth = on ? 3 : 1.2; g.beginPath(); g.arc(cx, cy, on ? 19.5 : 17, 0, 7); g.stroke();
  }
  g.restore();
  const fx = swClip.x + swClip.w, fg = g.createLinearGradient(fx - 40, 0, fx, 0); fg.addColorStop(0, "rgba(20,23,26,0)"); fg.addColorStop(1, take === "P2" ? "rgba(20,23,26,0.8)" : "rgba(20,23,26,0.97)");
  g.fillStyle = fg; g.fillRect(fx - 40, swClip.y, 40, swClip.h); chevron(g, fx - 9, cl.y + 22, 6, WHITE, "r");
  const r1 = box(scr, w, "se-random"), r2 = box(scr, w, "se-done");
  k.btn(g, r1, "Random", "secondary", { px: 17 }); k.btn(g, r2, "Done", "primary", { px: 18 });
}

const DRAW: Record<string, (g: G, k: Kit, take: Take, scr: Screen, w: number) => void> = {
  start: drawStart, "start-saved": drawStart, lobby: drawLobby, "lobby-guest": drawLobby, vote: drawVote, "vote-result": drawVote, unlocks: drawProgress, training: drawProgress, editor: drawEditor, "editor-locked": drawEditor,
};
function render(take: Take, scr: Screen, w: number, scale = 2): HTMLCanvasElement {
  const h = H(w), c = mk(w * scale, h * scale), g = c.getContext("2d") as G;
  if (take === "now") { g.drawImage(IMG[`now-${scr}-${w}`] as HTMLImageElement, 0, 0, c.width, c.height); return c; }
  g.scale(scale, scale); curW = w; const k = KITS[take];
  if (scr.startsWith("vote")) g.drawImage(IMG[`wave-${w}`] as HTMLImageElement, 0, 0, w, h); else k.backdrop(g, w, h);
  DRAW[scr]?.(g, k, take, scr, w);
  return c;
}
void curW;

// ---------------------------------------------------------------------------------------------- page
const NAMES: Record<Take, string> = { now: "Now (the game today)", P1: "P1 · Field plates", P2: "P2 · Street glass", P3: "P3 · Ops board" };
async function toImg(c: HTMLCanvasElement, cssW: number, cap: string): Promise<HTMLElement> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
  const img = new Image(); img.src = blob ? URL.createObjectURL(blob) : c.toDataURL(); img.width = cssW; img.alt = cap; img.style.width = `${cssW}px`; img.style.maxWidth = "100%"; img.style.height = "auto";
  c.width = c.height = 0;
  const f = el("figure"); f.append(img, el("figcaption", "", cap)); return f;
}
interface ScreenDef { id: string; title: string; intro: string; shots: Screen[]; rec: string; notes: Record<"P1" | "P2" | "P3", string[]> }
async function main(): Promise<void> {
  const fonts = [new FontFace("Oswald", `url(${oswald400})`, { weight: "400" }), new FontFace("Oswald", `url(${oswald500})`, { weight: "500" }), new FontFace("Oswald", `url(${oswald600})`, { weight: "600" })];
  for (const f of fonts) { await f.load(); document.fonts.add(f); }
  await Promise.all([loadImg("wave-800", wave800), loadImg("wave-568", wave568), ...Object.entries(NOW).map(([k2, v]) => loadImg(`now-${k2}`, v))]);
  makeTextures();
  const defs = (window as unknown as { MENU_SCREENS: ScreenDef[] }).MENU_SCREENS;
  const host = document.getElementById("draw") as HTMLElement;
  for (const d of defs) {
    const sec = el("section"); sec.id = d.id;
    sec.append(el("h2", "", d.title), el("p", "intro", d.intro));
    const tk = el("div", "notes");
    for (const t of ["P1", "P2", "P3"] as const) { const n = el("div", "note" + (d.rec.startsWith(t) ? " rec" : "")); n.append(el("h4", "", NAMES[t] + (d.rec.startsWith(t) ? ' <span class="tag">RECOMMENDED</span>' : ""))); const ul = el("ul"); for (const li of d.notes[t]) ul.append(el("li", "", li)); n.append(ul); tk.append(n); }
    sec.append(tk, el("p", "recline", `<b>Recommendation:</b> ${d.rec}`));
    host.append(sec);
    for (const scr of d.shots) {
      const sizes: [number, number][] = d.shots.indexOf(scr) === 0 ? [[800, 360], [568, 320]] : [[568, 320]];
      for (const [w, h] of sizes) {
        sec.append(el("h3", "", `${d.shots.length > 1 ? (SHOT_NAME[scr] ?? scr) + " · " : ""}${w} × ${h}`));
        const grid = el("div", "grid");
        for (const t of ["now", "P1", "P2", "P3"] as Take[]) grid.append(await toImg(render(t, scr, w), w, NAMES[t]));
        sec.append(grid);
        void h;
      }
    }
  }
  // zoomed crops at 568 × 320, 2×
  const zs = el("section"); zs.id = "zoom"; zs.append(el("h2", "", "Zoomed at 568 × 320 (2×)"), el("p", "intro", "The same frames, side by side: a lobby card, a Progress row, the vote's buttons and an editor tile row."));
  host.append(zs);
  const crops: [string, Screen, R][] = [["Lobby card (you, host)", "lobby", { x: 0, y: 56, w: 290, h: 264 }], ["Progress rows", "unlocks", { x: 0, y: 140, w: 568, h: 180 }], ["Vote buttons", "vote", { x: 80, y: 176, w: 408, h: 140 }], ["Editor tiles (Head tab, locked tile tapped)", "editor-locked", { x: 196, y: 0, w: 372, h: 320 }]];
  for (const [name, scr, r] of crops) {
    zs.append(el("h3", "", name)); const grid = el("div", "grid");
    for (const t of ["now", "P1", "P2", "P3"] as Take[]) {
      const f = render(t, scr, 568, 4), c = mk(r.w * 4, r.h * 4); (c.getContext("2d") as G).drawImage(f, r.x * 4, r.y * 4, r.w * 4, r.h * 4, 0, 0, c.width, c.height);
      f.width = 0; grid.append(await toImg(c, r.w * 2 > 560 ? 560 : r.w * 2, NAMES[t]));
    }
    zs.append(grid);
  }
  const cl = document.getElementById("clipped"); if (cl) cl.textContent = clipped.size ? [...clipped].map((s) => `"${s}"`).join(", ") : "none";
  const sm = document.getElementById("small-take"); if (sm) sm.textContent = small.size ? [...small].join(", ") : "none";
  document.getElementById("loading")?.remove();
  document.body.dataset.ready = "1";
}
const SHOT_NAME: Record<string, string> = { start: "Start", "start-saved": "With a saved game", lobby: "Host, 3 players", "lobby-guest": "Guest, 2 players", vote: "Voting", "vote-result": "Result beat", unlocks: "Unlocks tab", training: "Training tab", editor: "Top tab", "editor-locked": "Head tab, locked tile tapped" };
if (document.querySelector('[data-page="menus"]')) void main();
