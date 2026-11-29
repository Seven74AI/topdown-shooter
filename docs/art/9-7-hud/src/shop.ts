/**
 * Story 9.7 UI art, page 4 of the UI groups: the shop cards (C3), the gear icons (GR6) and the consumable icons (CI4).
 *
 * Every shop frame is the real game: "Now" is the game's own screenshot (Practice solo, `?loadout=smg:2,shotgun`,
 * shop opened from the build phase's cart disc; src/bg/now-shop-*.jpg: a = wallet $3000, b = wallet $330 after buying
 * Body armor I and selecting the Machete, c = b with card #05 borrowed from Mo, set in the DOM with the game's own BT1
 * classes since BT1 only shows online). The takes redraw the shop in Canvas 2D over the HUD-less street of page 1 with
 * the chosen H1 HUD under the shop's dim, at today's DOM geometry (measured in Chromium: panel, head, 3 × 2 card grid,
 * the always-available column and its scroll clip), with today's texts, prices, rarity tapes, upgrade marks, BT1 tag and
 * states. The objects (weapons, gear, consumables) are the same in all takes: `shopObjects.ts` (one world, one light).
 *
 * Design briefs (dead-city-model §1: one driving idea, every element derived from it):
 *  S1 Field plates: "a card is an H1 plate with the thing lying on it". The card is the HUD's plate (charcoal glass,
 *     gunmetal bevel lit from the upper left, two corner ticks), so the shop is the same kit as the HUD and the Lumen
 *     menus. The C3 evidence tag survives as what it was really about: a strip of rarity tape stuck across the top
 *     (common pale tape, rare blue, epic red with amber hazard stripes), now ≥ 14 px. The object lies on the glass and
 *     casts its soft shadow down-right onto it. White names, amber prices (money you can spend, as on the HUD), steel
 *     stat lines. Selected = the plate's bevel turns amber and the price row becomes the amber "BUY" line.
 *  S2 Evidence tag: "every item was bagged and tagged by the survivors". C3 taken literally: the card is a printed
 *     evidence tag (card stock with fibre, the cut corner a real dog-ear), the rarity band printed in ink, the object in
 *     a clear evidence bag (its sheen and crimped seam). Ink colours stay C3's (black, the dark red price). The tag lies
 *     on the H1 panel. At HUD size the white tag would read as a pick-up (white = pick-ups in play), so the HUD icons
 *     sit on a small kraft (brown) tag instead.
 *  S3 Kit case: "the shop is the survivors' hard case: every item sits in its own cut-out in grey foam". A card is a
 *     cell of the case's foam with the item pressed into a hole cut to its shape (the hole's lower-right wall catches
 *     the light); the rarity is a Dymo label (embossed letters) stuck on the foam. A sold card is an empty hole. The
 *     panel is the case: brushed aluminium rim, darker lid foam. HUD icons sit in small foam insets.
 */
import { H1, h1Plate, h1Disc, drawH1, layout, STATES, IMG, loadImg, iconImg, makeTextures, GRAIN, TAPE, PAPER, BRUSHED, texFill, rr, F, text, measure, el, rng, badge } from "./hud";
import { weaponObj, itemObj, mk, OBJ_K } from "./shopObjects";
void itemObj;
import { weaponIconUrl, tierMarkUrl, tierPlateWidth, TIER_PLATE_H } from "../../../../apps/client/src/render/city/weaponArt";
import { gearIconUrl } from "../../../../apps/client/src/render/city/gearIcons";
import { consumableIconUrl } from "../../../../apps/client/src/render/city/consumableIcons";
import overlayCss from "../../../../apps/client/src/ui/overlay.css";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald400 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-400-normal.woff2";
import build800 from "./bg/build-800.jpg";
import build568 from "./bg/build-568.jpg";
import nowA800 from "./bg/now-shop-a-800.jpg";
import nowA568 from "./bg/now-shop-a-568.jpg";
import nowB800 from "./bg/now-shop-b-800.jpg";
import nowB568 from "./bg/now-shop-b-568.jpg";
import nowC800 from "./bg/now-shop-c-800.jpg";
import nowC568 from "./bg/now-shop-c-568.jpg";

type G = CanvasRenderingContext2D;
type Take = "S1" | "S2" | "S3";
type State = "ok" | "selected" | "short" | "sold" | "owned" | "empty";
interface Card { id: string; kind: "weapon" | "gear"; name: string; price: number; rarity: "common" | "rare" | "epic"; stat: string; no: number; state: State; from?: { slot: number; name: string } }

// ---------------------------------------------------------------------------------------------- data (balance, 2026-11-29)
/** The card catalog with base prices and stat lines (cardCatalog + cardStatLines, read from balance at page-build time). */
const CAT: Record<string, Omit<Card, "no" | "state">> = {};
for (const [id, kind, name, price, rarity, stat] of [
  ["smg", "weapon", "SMG", 200, "common", "4 dmg · 12/s"], ["hunting_rifle", "weapon", "Hunting Rifle", 350, "rare", "35 dmg · 1.2/s"],
  ["machete", "weapon", "Machete", 150, "common", "12 dmg melee"], ["shotgun", "weapon", "Shotgun", 250, "common", "8 × 5 dmg · 5 m"],
  ["assault_rifle", "weapon", "Assault Rifle", 450, "rare", "10 dmg · 6/s"], ["fire_axe", "weapon", "Fire Axe", 300, "rare", "30 dmg melee"],
  ["chainsaw", "weapon", "Chainsaw", 600, "epic", "6 dmg melee"], ["grenade_launcher", "weapon", "Grenade Launcher", 700, "epic", "40 blast · 2.5 m"],
  ["flamethrower", "weapon", "Flamethrower", 700, "epic", "6 m flame"], ["gas_torch", "weapon", "Gas torch", 550, "epic", "3 m flame"],
  ["body_armor_1", "gear", "Body armor I", 150, "common", "+25 max HP"], ["body_armor_2", "gear", "Body armor II", 300, "rare", "+50 max HP"],
  ["running_shoes", "gear", "Running shoes", 150, "common", "+10 % speed"], ["revive_kit", "gear", "Revive kit", 150, "common", "Revive in 1.5 s"],
  ["tactical_flashlight", "gear", "Tactical flashlight", 120, "common", ""],
] as const) CAT[id] = { id, kind, name, price, rarity, stat };
const WEAPONS = ["pistol", "smg", "hunting_rifle", "machete", "shotgun", "assault_rifle", "fire_axe", "chainsaw", "grenade_launcher", "flamethrower", "gas_torch"];
const WNAME: Record<string, string> = { pistol: "Pistol" };
const UPG: Record<string, number> = { pistol: 100, smg: 120, hunting_rifle: 210, machete: 90, shotgun: 150, assault_rifle: 270, fire_axe: 180, chainsaw: 360, grenade_launcher: 420, flamethrower: 420, gas_torch: 330 };
const GEAR = ["body_armor_1", "body_armor_2", "running_shoes", "revive_kit", "tactical_flashlight"];
const CONS: [string, string, number, number][] = [["medkit", "Medkit", 1, 60], ["grenades", "Grenades", 3, 80], ["molotovs", "Molotovs", 2, 100]];
const card = (id: string, no: number, state: State = "ok", from?: Card["from"]): Card => ({ ...(CAT[id] as Omit<Card, "no" | "state">), no, state, from });
/** The states frame: the same six cards and states as the Now screenshot c (wallet $180). */
const FRAME_CARDS: Card[] = [card("hunting_rifle", 0, "short"), card("machete", 1, "selected"), card("fire_axe", 2, "short"), card("body_armor_1", 3, "sold"), card("running_shoes", 4, "ok", { slot: 0, name: "Mo" }), card("revive_kit", 5)];
const SLOT = ["#3d8bff", "#ff8a1f", "#34c759", "#b05cff"];

// ---------------------------------------------------------------------------------------------- today's geometry (CSS px, measured in Chromium)
interface Geo { w: number; h: number; panel: [number, number, number, number]; wallet: number; reroll: [number, number, number, number]; close: [number, number, number, number]; cards: [number, number][]; cw: number; ch: number; col: [number, number, number, number]; sec: number[]; rows: number[] }
const GEO: Record<number, Geo> = {
  800: { w: 800, h: 360, panel: [8, -1, 784, 362], wallet: 69.4, reroll: [564.1, 3, 122.6, 44], close: [694.8, 3, 89.2, 44], cards: [[16, 51], [165.7, 51], [315.3, 51], [16, 207], [165.7, 207], [315.3, 207]], cw: 141.7, ch: 148, col: [469, 51, 315, 304], sec: [79, 231.6], rows: [103.2, 166.4, 255.8, 318.9] },
  568: { w: 568, h: 320, panel: [8, -1, 552, 322], wallet: 69.4, reroll: [332.1, 3, 122.6, 44], close: [462.8, 3, 89.2, 44], cards: [[16, 51], [120.5, 51], [225.1, 51], [16, 187], [120.5, 187], [225.1, 187]], cw: 96.5, ch: 128, col: [333.7, 51, 218.3, 264], sec: [79, 231.6], rows: [103.2, 166.4, 255.8, 318.9] },
};

// ---------------------------------------------------------------------------------------------- shared text helpers
function wrap2(g: G, s: string, maxW: number, font: string): string[] {
  g.font = font;
  if (g.measureText(s).width <= maxW) return [s];
  const words = s.split(" "); let a = "";
  for (let i = 0; i < words.length; i++) {
    const t = a ? `${a} ${words[i]}` : (words[i] as string);
    if (g.measureText(t).width > maxW && a) return [a, ellipsis(g, words.slice(i).join(" "), maxW, font)];
    a = t;
  }
  return [ellipsis(g, a, maxW, font)];
}
function ellipsis(g: G, s: string, maxW: number, font: string): string {
  g.font = font; if (g.measureText(s).width <= maxW) return s;
  let t = s; while (t.length > 1 && g.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
/** Text that does not fit is ELLIPSISED, as today, and the page lists where (finding: today's 568 stat lines). */
const clipped: Set<string> = new Set();
function line(g: G, s: string, x: number, y: number, maxW: number, font: string, color: string, align: CanvasTextAlign = "left", spacing = 0): void {
  const t = ellipsis(g, s, maxW, font);
  if (t !== s) clipped.add(s);
  text(g, t, x, y, font, color, align, spacing);
}
const objShadow = (g: G, a = 0.6, dx = 1.5, dy = 2, blur = 3): void => { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowOffsetX = dx; g.shadowOffsetY = dy; g.shadowBlur = blur; };
/** Draws an object picture (OBJ_K px per CSS px) fitted into a box, centred. */
function drawObj(g: G, img: HTMLCanvasElement, x: number, y: number, w: number, h: number): [number, number, number, number] {
  const iw = img.width / OBJ_K, ih = img.height / OBJ_K, s = Math.min(w / iw, h / ih);
  const r: [number, number, number, number] = [x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s];
  g.drawImage(img, ...r);
  return r;
}
/**
 * The object cropped to its own pixels (the painters leave room in their boxes) and exposed for a lit card: × 1.18
 * brightness, the one "photographed under the key light" lift, the same in every take and at every size.
 */
const trimCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function trim(img: HTMLCanvasElement): HTMLCanvasElement {
  const hit = trimCache.get(img); if (hit) return hit;
  const d = (img.getContext("2d") as G).getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if ((d[(y * img.width + x) * 4 + 3] as number) > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const p = 2, w = Math.max(1, x1 - x0 + 1 + p * 2), h = Math.max(1, y1 - y0 + 1 + p * 2);
  const c = mk(w, h), g = c.getContext("2d") as G; g.filter = "brightness(1.18) saturate(1.05)"; g.drawImage(img, x0 - p, y0 - p, w, h, 0, 0, w, h);
  trimCache.set(img, c); return c;
}
const wObj = (id: string, level: number): HTMLCanvasElement => trim(weaponObj(id, level));
const iObj = (id: string): HTMLCanvasElement => trim(itemObj(id));
const objOf = (c: { id: string; kind: string }, level = 1): HTMLCanvasElement => (c.kind === "weapon" ? wObj(c.id, level) : iObj(c.id));
/** Art box of a card (relative): today's 28 px art row, the object allowed 2 px more each way (today's icon is 26 px). */
const ART = (w: number): [number, number, number, number] => [7, 21, w - 14, 29];

// ---------------------------------------------------------------------------------------------- the upgrade mark (U1 plate, enlarged so its numeral is 14 px)
function tierPlate(g: G, x: number, cy: number, level: number): number {
  const t = ["", "I", "II", "III", "IV"][level] ?? "";
  const w = measure(g, t, F(14, 600)) + 12, h = 18, y = cy - h / 2;
  g.save(); objShadow(g, 0.5, 0.8, 1, 1.5);
  rr(g, x, y, w, h, 2.5); const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h); gr.addColorStop(0, "#9aa0a8"); gr.addColorStop(1, "#555a61"); g.fillStyle = gr; g.fill(); g.restore();
  g.save(); rr(g, x, y, w, h, 2.5); texFill(g, "rgba(0,0,0,0)", BRUSHED, 0.35, 0.3); g.restore();
  rr(g, x + 0.5, y + 0.5, w - 1, h - 1, 2); g.strokeStyle = "rgba(255,255,255,0.28)"; g.lineWidth = 0.8; g.stroke();
  rr(g, x, y, w, h, 2.5); g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 0.8; g.stroke();
  for (const rx of [x + 3, x + w - 3]) { g.beginPath(); g.arc(rx, cy, 1.1, 0, 7); g.fillStyle = "rgba(20,22,25,0.6)"; g.fill(); }
  text(g, t, x + w / 2 + 0.5, cy + 1.6, F(14, 600), "rgba(255,255,255,0.35)", "center");
  text(g, t, x + w / 2, cy + 0.8, F(14, 600), "#16181b", "center");
  return w;
}

// ---------------------------------------------------------------------------------------------- S1 Field plates
const TAPE_COL = { common: ["#d8d4c8", "#17191c"], rare: ["#2f6fd0", "#ffffff"], epic: ["#b8321f", "#fff3d6"] } as const;
function tapeStrip(g: G, x: number, y: number, w: number, h: number, c: Card, glossy: boolean): void {
  const [base, ink] = c.from ? ["#f59a23", "#17191c"] : TAPE_COL[c.rarity];
  rr(g, x, y, w, h, 1); g.fillStyle = base; g.fill();
  g.save(); rr(g, x, y, w, h, 1); g.clip();
  if (c.rarity === "epic" && !c.from) { g.fillStyle = "rgba(240,150,40,0.55)"; for (let k = -h; k < w + h; k += 13) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.lineTo(x + k + h + 5, y); g.lineTo(x + k + 5, y + h); g.closePath(); g.fill(); } }
  texFill(g, "rgba(0,0,0,0)", glossy ? TAPE : PAPER, glossy ? 0.35 : 0.5, 0.4);
  const sh = g.createLinearGradient(0, y, 0, y + h);
  if (glossy) { sh.addColorStop(0, "rgba(255,255,255,0.25)"); sh.addColorStop(0.35, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(0,0,0,0.18)"); }
  else { sh.addColorStop(0, "rgba(255,255,255,0.05)"); sh.addColorStop(1, "rgba(0,0,0,0.08)"); }
  g.fillStyle = sh; g.fillRect(x, y, w, h); g.restore();
  g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(x, y + h, w, 1);
  const ty = y + h / 2 + 0.5;
  if (c.from) {
    const s = 14, cx = x + 4;
    rr(g, cx, ty - s / 2, s, s, 2); g.fillStyle = SLOT[c.from.slot] ?? "#888"; g.fill(); g.strokeStyle = "#17191c"; g.lineWidth = 2; g.stroke();
    text(g, `${c.from.slot + 1}`, cx + s / 2, ty + 0.5, F(14, 600), "#fff", "center");
    line(g, `FROM ${c.from.name.toUpperCase()}`, cx + s + 5, ty, w - s - 14, F(14, 600), ink, "left", 1);
  } else {
    const shade = c.rarity === "epic" ? "rgba(0,0,0,0.55)" : "transparent";
    g.save(); if (c.rarity === "epic") { g.shadowColor = shade; g.shadowBlur = 2; }
    text(g, `#${String(c.no + 1).padStart(2, "0")}`, x + 5, ty, F(14, 600), ink, "left", 1);
    text(g, c.kind === "weapon" ? "WPN" : "GEAR", x + w - 5, ty, F(14, 600), ink, "right", 1);
    g.restore();
  }
}
/** The text block every take shares (positions = today's DOM rows); colours per take. */
function cardText(g: G, c: Card, w: number, ink: { name: string; price: string; dim: string; stat: string; warn: string; buyBg: string; buyInk: string; accent?: string }): void {
  const lines = wrap2(g, c.name, w - 12, F(16, 500));
  lines.forEach((l, i) => text(g, l, 6, 59 + i * 17, F(16, 500), ink.name));
  if (lines.join(" ").length < c.name.length) clipped.add(c.name);
  const py = 94;
  if (c.state === "selected") {
    g.fillStyle = ink.buyBg; g.fillRect(0, py - 10, w, 20);
    if (ink.accent) { g.fillStyle = ink.accent; g.fillRect(0, py + 9, w, 1.5); }
    text(g, `BUY $${c.price}`, 6, py, F(17, 600), ink.buyInk, "left", 0.5);
  } else if (c.state === "sold" || c.state === "owned") text(g, c.state.toUpperCase(), 6, py, F(17, 600), ink.name, "left", 2);
  else text(g, `$${c.price}`, 6, py, F(17, 600), c.state === "short" ? ink.dim : ink.price);
  const st = c.state === "short" ? "Too dear" : c.stat;
  line(g, st, 6, 113, w - 12, F(14, 400), c.state === "short" ? ink.warn : ink.stat, "left", 0.2);
}
function cardS1(g: G, c: Card, w: number, h: number): void {
  const sel = c.state === "selected";
  // the plate (opaque glass so the dim street does not show through the text)
  g.save(); objShadow(g, sel ? 0.7 : 0.55, 1.5, sel ? 5 : 2, sel ? 9 : 6); rr(g, 0, 0, w, h, 3); g.fillStyle = "rgba(22,25,29,0.96)"; g.fill(); g.restore();
  g.save(); rr(g, 0, 0, w, h, 3); texFill(g, "rgba(0,0,0,0)", GRAIN, 0.06, 0.5); g.clip();
  const sh = g.createLinearGradient(0, 0, w * 0.7, h); sh.addColorStop(0, "rgba(255,255,255,0.07)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); g.fillStyle = sh; g.fillRect(0, 0, w, h); g.restore();
  tapeStrip(g, 1.5, 1.5, w - 3, 16, c, true);
  const [ax, ay, aw, ah] = ART(w);
  // the key light falling on the glass where the object lies (upper left of centre): a soft pool, so dark objects read
  g.save(); rr(g, 0, 18, w, h - 18, 3); g.clip(); const pool = g.createRadialGradient(w * 0.42, ay + ah * 0.35, 2, w * 0.5, ay + ah * 0.5, w * 0.62);
  pool.addColorStop(0, "rgba(190,205,225,0.26)"); pool.addColorStop(1, "rgba(190,205,225,0)"); g.fillStyle = pool; g.fillRect(0, 18, w, h - 18); g.restore();
  g.save(); objShadow(g, 0.65, 1.8, 2.4, 3.5); drawObj(g, objOf(c), ax, ay, aw, ah); g.restore();
  cardText(g, c, w, { name: H1.white, price: H1.amber, dim: "#6b727b", stat: H1.label, warn: "#ff8a80", buyBg: "rgba(0,0,0,0.55)", buyInk: H1.amber, accent: H1.amber });
  // bevel: gunmetal lit upper-left; amber when selected or borrowed (BT1's accent outline)
  const amber = sel || !!c.from;
  const fr = g.createLinearGradient(0, 0, w, h); fr.addColorStop(0, amber ? "#ffc56a" : H1.frameA); fr.addColorStop(1, amber ? "#c77a1a" : H1.frameB);
  rr(g, 0.75, 0.75, w - 1.5, h - 1.5, 3); g.strokeStyle = fr; g.lineWidth = amber ? (sel ? 2.5 : 2) : 1.4; g.stroke();
  g.strokeStyle = H1.tick; g.lineWidth = 1.5; g.lineCap = "square";
  g.beginPath(); g.moveTo(w - 1, h - 8); g.lineTo(w - 1, h - 1); g.lineTo(w - 8, h - 1); g.stroke();
}

// ---------------------------------------------------------------------------------------------- S2 Evidence tag
function tagShape(g: G, w: number, h: number): void { g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(0, 0, 2, 0); g.lineTo(w - 2, 0); g.quadraticCurveTo(w, 0, w, 2); g.lineTo(w, h - 14); g.lineTo(w - 14, h); g.lineTo(2, h); g.quadraticCurveTo(0, h, 0, h - 2); g.closePath(); }
function cardS2(g: G, c: Card, w: number, h: number): void {
  const sel = c.state === "selected";
  g.save(); objShadow(g, sel ? 0.65 : 0.5, 1.5, sel ? 5 : 2, sel ? 8 : 4); tagShape(g, w, h); g.fillStyle = "#e7dfc6"; g.fill(); g.restore();
  g.save(); tagShape(g, w, h); texFill(g, "rgba(0,0,0,0)", PAPER, 0.55, 0.45); g.clip();
  const r = rng(c.no + 5); for (let i = 0; i < 8; i++) { const x = r() * w, y = r() * h, rad = 10 + r() * 18; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, "rgba(120,96,60,0.07)"); gr.addColorStop(1, "rgba(120,96,60,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  const sh = g.createLinearGradient(0, 0, w, h); sh.addColorStop(0, "rgba(255,255,255,0.12)"); sh.addColorStop(0.5, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(60,40,10,0.12)"); g.fillStyle = sh; g.fillRect(0, 0, w, h);
  g.restore();
  // the dog-ear: the cut corner folded back, its underside darker, shading the tag under it
  g.save(); g.beginPath(); g.moveTo(w, h - 14); g.lineTo(w - 14, h); g.lineTo(w - 12, h - 12); g.closePath(); objShadow(g, 0.35, 0.8, 0.8, 1.5); const dg = g.createLinearGradient(w - 14, h - 14, w, h); dg.addColorStop(0, "#c4b892"); dg.addColorStop(1, "#a99d78"); g.fillStyle = dg; g.fill(); g.restore();
  // printed rarity band (ink on card: matte, mottled)
  g.save(); tagShape(g, w, h); g.clip(); tapeStrip(g, 0, 0, w, 17, c, false); g.restore();
  // the evidence bag: clear plastic over the object, crimped seam at its top, red seal tab
  const [ax, ay, aw, ah] = ART(w);
  const bx = ax + 4, by = ay - 1, bw = aw - 8, bh = ah + 2;
  g.save(); objShadow(g, 0.45, 1, 1.4, 1.5); drawObj(g, objOf(c), ax + 2, ay + 1, aw - 4, ah - 2); g.restore();
  g.save(); rr(g, bx, by, bw, bh, 2); g.clip();
  const pg = g.createLinearGradient(bx, by, bx + bw, by + bh); pg.addColorStop(0, "rgba(255,255,255,0.0)"); pg.addColorStop(0.32, "rgba(255,255,255,0.16)"); pg.addColorStop(0.42, "rgba(255,255,255,0.03)"); pg.addColorStop(0.7, "rgba(255,255,255,0.0)"); pg.addColorStop(0.82, "rgba(255,255,255,0.09)"); pg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = pg; g.fillRect(bx, by, bw, bh); g.restore();
  rr(g, bx, by, bw, bh, 2); g.strokeStyle = "rgba(255,255,255,0.45)"; g.lineWidth = 0.8; g.stroke();
  rr(g, bx + 0.6, by + 0.6, bw, bh, 2); g.strokeStyle = "rgba(60,50,30,0.18)"; g.lineWidth = 0.8; g.stroke();
  g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(bx, by + 2, bw, 1.2); g.fillStyle = "rgba(80,70,50,0.18)"; g.fillRect(bx, by + 3.2, bw, 0.8);
  g.fillStyle = "#a8261c"; g.fillRect(bx + bw - 10, by + 1, 6, 3.5);
  cardText(g, c, w, { name: "#17191c", price: "#7a1810", dim: "rgba(122,24,16,0.45)", stat: "#3c3a33", warn: "#8a2a20", buyBg: "#17191c", buyInk: "#f5c542" });
  if (sel || c.from) { g.save(); tagShape(g, w, h); g.clip(); tagShape(g, w, h); g.strokeStyle = sel ? "#f5c542" : "#f59a23"; g.lineWidth = sel ? 6 : 4; g.stroke(); g.restore(); }
}

// ---------------------------------------------------------------------------------------------- S3 Kit case
let FOAM: HTMLCanvasElement | null = null;
function foamTex(): HTMLCanvasElement {
  FOAM ??= (() => { const c = mk(96, 96), g = c.getContext("2d") as G, r = rng(77); g.fillStyle = "#808080"; g.fillRect(0, 0, 96, 96);
    for (let i = 0; i < 260; i++) { const x = r() * 96, y = r() * 96, rad = 0.8 + r() * 2.2; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(30,30,30,${0.35 + r() * 0.3})`); gr.addColorStop(1, "rgba(128,128,128,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    return c; })();
  return FOAM;
}
function foam(g: G, x: number, y: number, w: number, h: number, r: number, base = "#4a4e54"): void {
  rr(g, x, y, w, h, r); g.fillStyle = base; g.fill();
  g.save(); rr(g, x, y, w, h, r); texFill(g, "rgba(0,0,0,0)", foamTex(), 0.9, 0.45); g.clip();
  const sh = g.createLinearGradient(x, y, x + w * 0.6, y + h); sh.addColorStop(0, "rgba(255,255,255,0.06)"); sh.addColorStop(1, "rgba(0,0,0,0.18)"); g.fillStyle = sh; g.fillRect(x, y, w, h); g.restore();
  // the cut edge of the foam block: lit top-left, shadowed bottom-right
  rr(g, x + 0.5, y + 0.5, w - 1, h - 1, r); const fr = g.createLinearGradient(x, y, x + w, y + h); fr.addColorStop(0, "rgba(255,255,255,0.14)"); fr.addColorStop(1, "rgba(0,0,0,0.5)"); g.strokeStyle = fr; g.lineWidth = 1; g.stroke();
}
/** A hole cut in the foam to the object's shape (its silhouette dilated 2.5 px), and the object in it unless `empty`. */
function cutout(g: G, img: HTMLCanvasElement, box: [number, number, number, number], empty: boolean, lift = 0): void {
  const S = 3, [bx, by, bw, bh] = box, W = Math.ceil(bw * S) + 24, H = Math.ceil(bh * S) + 24;
  const sil = mk(W, H), s = sil.getContext("2d") as G;
  const iw = img.width / OBJ_K, ih = img.height / OBJ_K, k = Math.min(bw / iw, bh / ih);
  const dx = 12 + (bw - iw * k) / 2 * S, dy = 12 + (bh - ih * k) / 2 * S, dw = iw * k * S, dh = ih * k * S;
  for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; s.drawImage(img, dx + Math.cos(t) * 9, dy + Math.sin(t) * 9, dw, dh); }
  s.drawImage(img, dx, dy, dw, dh);
  s.globalCompositeOperation = "source-in"; s.fillStyle = "#15171a"; s.fillRect(0, 0, W, H);
  // the lower-right wall faces the light: a lit crescent = hole minus the hole shifted up-left
  const wall = mk(W, H), wg = wall.getContext("2d") as G; wg.drawImage(sil, 0, 0); wg.globalCompositeOperation = "source-in"; wg.fillStyle = "rgba(128,134,142,0.7)"; wg.fillRect(0, 0, W, H);
  wg.globalCompositeOperation = "destination-out"; wg.drawImage(sil, -5, -5);
  const ox = bx - 12 / S, oy = by - 12 / S;
  g.drawImage(sil, ox, oy, W / S, H / S); g.drawImage(wall, ox, oy, W / S, H / S);
  if (empty) return;
  g.save(); g.beginPath(); g.rect(ox, oy, W / S, H / S); objShadow(g, lift ? 0.75 : 0.85, lift ? 3 : 1.2, lift ? 4 : 1.6, lift ? 5 : 1.5);
  g.drawImage(img, bx + (bw - iw * k) / 2 - lift, by + (bh - ih * k) / 2 - lift, iw * k, ih * k); g.restore();
}
function dymo(g: G, x: number, y: number, w: number, h: number, c: Card): void {
  const base = c.from ? "#f59a23" : c.rarity === "rare" ? "#2a63bd" : c.rarity === "epic" ? "#b32a1c" : "#1c1e21";
  const ink = c.from ? "#17191c" : "#f4f2ec";
  g.save(); objShadow(g, 0.5, 0.8, 1.2, 1.5); rr(g, x, y, w, h, 1.5); g.fillStyle = base; g.fill(); g.restore();
  g.save(); rr(g, x, y, w, h, 1.5); g.clip();
  const sh = g.createLinearGradient(0, y, 0, y + h); sh.addColorStop(0, "rgba(255,255,255,0.3)"); sh.addColorStop(0.4, "rgba(255,255,255,0.04)"); sh.addColorStop(1, "rgba(0,0,0,0.25)"); g.fillStyle = sh; g.fillRect(x, y, w, h);
  if (c.rarity === "epic" && !c.from) { g.fillStyle = "#e8901c"; g.fillRect(x, y + h - 2.5, w, 2.5); }
  g.restore();
  const ty = y + h / 2 + 0.5;
  const emb = (s: string, tx: number, align: CanvasTextAlign, maxW: number): void => { const t = ellipsis(g, s, maxW, F(14, 600)); text(g, t, tx + 0.6, ty + 0.7, F(14, 600), "rgba(0,0,0,0.45)", align, 1.2); text(g, t, tx, ty, F(14, 600), ink, align, 1.2); };
  if (c.from) {
    const s = 13; rr(g, x + 3, ty - s / 2, s, s, 2); g.fillStyle = SLOT[c.from.slot] ?? "#888"; g.fill(); g.strokeStyle = "#17191c"; g.lineWidth = 2; g.stroke();
    text(g, `${c.from.slot + 1}`, x + 3 + s / 2, ty + 0.5, F(14, 600), "#fff", "center");
    emb(`FROM ${c.from.name.toUpperCase()}`, x + s + 8, "left", w - s - 12);
  } else { emb(`#${String(c.no + 1).padStart(2, "0")}`, x + 5, "left", 40); emb(c.kind === "weapon" ? "WPN" : "GEAR", x + w - 5, "right", 50); }
}
function cardS3(g: G, c: Card, w: number, h: number): void {
  const sel = c.state === "selected", gone = c.state === "sold";
  g.save(); objShadow(g, 0.6, 1, 2, 4); rr(g, 0, 0, w, h, 4); g.fillStyle = "#4a4e54"; g.fill(); g.restore();
  foam(g, 0, 0, w, h, 4);
  // the text sits on a darker foam strip (the lower half of the cell is a second, recessed layer) so it stays readable
  foam(g, 3, 52, w - 6, h - 55, 3, "#303338");
  dymo(g, 3, 2, w - 6, 15, c);
  cutout(g, objOf(c), ART(w).map((v, i) => (i === 0 ? v + 2 : i === 2 ? v - 4 : v)) as [number, number, number, number], gone, sel ? 2.5 : 0);
  cardText(g, c, w, { name: "#eef0f2", price: H1.amber, dim: "#6b727b", stat: "#a3abb4", warn: "#ff8a80", buyBg: "rgba(0,0,0,0.6)", buyInk: H1.amber, accent: H1.amber });
  if (sel || c.from) { rr(g, 1, 1, w - 2, h - 2, 4); g.strokeStyle = sel ? "#f5b54a" : "#f59a23"; g.lineWidth = sel ? 2.5 : 2; g.stroke(); }
}

const CARD: Record<Take, (g: G, c: Card, w: number, h: number) => void> = { S1: cardS1, S2: cardS2, S3: cardS3 };
/** One card at (x, y) CSS px, with today's state rules: selected lifts 4 px; sold / owned grey out (grayscale .85, brightness .7). */
function drawCard(g: G, take: Take, c: Card, x: number, y: number, w: number, h: number): void {
  if (c.state === "empty") { rr(g, x + 1, y + 1, w - 2, h - 2, 3); g.fillStyle = take === "S3" ? "rgba(14,16,18,0.6)" : "rgba(236,227,200,0.08)"; g.fill(); g.setLineDash([5, 4]); g.strokeStyle = "rgba(200,205,210,0.35)"; g.lineWidth = 2; g.stroke(); g.setLineDash([]); text(g, "—", x + w / 2, y + h / 2, F(22, 500), "rgba(200,205,210,0.6)", "center"); return; }
  const k = 3, pad = 12, cv = mk(Math.ceil((w + pad * 2) * k), Math.ceil((h + pad * 2) * k)), cg = cv.getContext("2d") as G;
  cg.scale(k, k); cg.translate(pad, pad); CARD[take](cg, c, w, h);
  g.save();
  if (c.state === "sold" || c.state === "owned") g.filter = take === "S3" ? "grayscale(0.6) brightness(0.8)" : "grayscale(0.85) brightness(0.7)";
  g.drawImage(cv, x - pad, y - pad - (c.state === "selected" ? 4 : 0), w + pad * 2, h + pad * 2);
  g.restore();
}

// ---------------------------------------------------------------------------------------------- rows of the always-available column
function rowBase(g: G, take: Take, x: number, y: number, w: number, h: number, dim = false): void {
  if (take === "S3") { foam(g, x, y, w, h, 4, "#3a3e43"); }
  else { h1Plate(g, x, y, w, h, 4, false); }
  if (dim) { rr(g, x, y, w, h, 4); g.fillStyle = "rgba(10,12,14,0.45)"; g.fill(); }
}
/** HUD- and row-size icon of an item per take (S1 the object; S2 on a kraft tag; S3 in a foam inset). */
function smallIcon(g: G, take: Take, img: HTMLCanvasElement, x: number, y: number, s: number, tag: boolean): void {
  if (take === "S2" && tag) {
    g.save(); objShadow(g, 0.5, 0.8, 1, 1.5); rr(g, x, y, s, s, s * 0.14); g.fillStyle = "#9c7b4e"; g.fill(); g.restore();
    g.save(); rr(g, x, y, s, s, s * 0.14); texFill(g, "rgba(0,0,0,0)", PAPER, 0.6, 0.3); g.restore();
    g.beginPath(); g.arc(x + s * 0.17, y + s * 0.17, Math.max(1, s * 0.07), 0, 7); g.fillStyle = "rgba(30,22,12,0.7)"; g.fill();
    g.save(); objShadow(g, 0.45, 0.6, 0.8, 1); drawObj(g, img, x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8); g.restore();
  } else if (take === "S3" && tag) {
    foam(g, x, y, s, s, s * 0.18, "#42464c");
    cutout(g, img, [x + s * 0.12, y + s * 0.12, s * 0.76, s * 0.76], false);
  } else { g.save(); objShadow(g, 0.6, 0.8, 1, 1.5); drawObj(g, img, x, y, s, s); g.restore(); }
}
function upgradeRow(g: G, take: Take, x: number, y: number, w: number, weapon: string, level: number): void {
  const max = level >= 4, h = 55;
  rowBase(g, take, x, y, w, h, max);
  const img = wObj(weapon, level);
  if (take === "S3") cutout(g, img, [x + 8, y + 12, 64, 29], false);
  else { g.save(); objShadow(g, 0.6, 1.2, 1.6, 2.5); drawObj(g, img, x + 8, y + 12, 64, 29); g.restore(); }
  const tx = x + 80, name = WNAME[weapon] ?? CAT[weapon]?.name ?? weapon;
  const nw = text(g, name, tx, y + 18, F(17, 500), "#f2f4f6");
  let px = tx + nw + 6;
  px += tierPlate(g, px, y + 18, level) + 4;
  if (!max && px + 46 < x + w) { text(g, "→", px, y + 18, F(15, 500), H1.label); px += 16; tierPlate(g, px, y + 18, level + 1); }
  text(g, max ? "MAX" : `$${UPG[weapon] ?? 0}`, tx, y + 39, F(16, 600), max ? H1.label : H1.amber, "left", max ? 1.5 : 0);
}
function consRow(g: G, take: Take, x: number, y: number, w: number, id: string, name: string, pack: number, price: number): void {
  rowBase(g, take, x, y, w, 55);
  smallIcon(g, take, iObj(id), x + 10, y + 11, 32, true);
  text(g, `${name} ×${pack}`, x + 52, y + 18, F(17, 500), "#f2f4f6");
  text(g, `$${price}`, x + 52, y + 39, F(16, 600), H1.amber);
}

// ---------------------------------------------------------------------------------------------- the shop frame
function panel(g: G, take: Take, x: number, y: number, w: number, h: number): void {
  if (take === "S3") {
    g.save(); objShadow(g, 0.6, 2, 3, 8); rr(g, x, y, w, h, 8); g.fillStyle = "#6e747b"; g.fill(); g.restore();
    g.save(); rr(g, x, y, w, h, 8); texFill(g, "rgba(110,116,123,1)", BRUSHED, 0.6, 0.5); g.clip(); const sh = g.createLinearGradient(x, y, x + w * 0.3, y + h); sh.addColorStop(0, "rgba(255,255,255,0.25)"); sh.addColorStop(1, "rgba(0,0,0,0.35)"); g.fillStyle = sh; g.fillRect(x, y, w, h); g.restore();
    foam(g, x + 5, y + 5, w - 10, h - 10, 5, "#1f2225");
  } else {
    g.save(); objShadow(g, 0.6, 2, 3, 8); rr(g, x, y, w, h, 4); g.fillStyle = "rgba(15,17,20,0.94)"; g.fill(); g.restore();
    h1Plate(g, x, y, w, h, 4, true);
  }
}
function headBtn(g: G, take: Take, r: [number, number, number, number], label: string, amber: boolean): void {
  const [x, y, w, h] = r;
  h1Plate(g, x, y, w, h, 4, false);
  if (amber) { g.fillStyle = H1.amber; g.fillRect(x + 12, y + h - 8, w - 24, 2.5); }
  text(g, label, x + w / 2, y + h / 2 - (amber ? 2 : 0), F(18, 600), amber ? H1.amber : H1.white, "center", 2);
}
function shopFrame(take: Take, w: number, h: number, scale = 2, cards: Card[] = FRAME_CARDS, wallet = 180): HTMLCanvasElement {
  const G0 = GEO[w] as Geo;
  const c = mk(w * scale, h * scale), g = c.getContext("2d") as G;
  const bg = IMG[`build-${w}`]; if (bg?.naturalWidth) g.drawImage(bg, 0, 0, c.width, c.height);
  g.scale(scale, scale);
  drawH1(g, layout(w, h, "build"), STATES.build!);
  g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(0, 0, w, h);
  // the panel: today's rect, but kept inside the screen (today it starts at y = -1 and is 2 px too tall: finding F1)
  const [px, , pw] = G0.panel;
  panel(g, take, px, 2, pw, h - 4);
  text(g, "SHOP", 16, 25, F(22, 600), H1.white, "left", 2);
  text(g, `$${wallet}`, 16 + measure(g, "SHOP", F(22, 600), 2) + 10, 25, F(22, 600), H1.amber);
  headBtn(g, take, G0.reroll, "REROLL $20", true);
  headBtn(g, take, G0.close, "CLOSE", false);
  cards.forEach((cd, i) => { const [x, y] = G0.cards[i] as [number, number]; drawCard(g, take, cd, x, y, G0.cw, G0.ch); });
  const [cx, cy, cw, ch] = G0.col;
  g.save(); g.beginPath(); g.rect(cx - 4, cy, cw + 8, ch); g.clip();
  text(g, "UPGRADES", cx, G0.sec[0]! + 9, F(14, 500), H1.label, "left", 1.5);
  upgradeRow(g, take, cx, G0.rows[0]!, cw, "smg", 2);
  upgradeRow(g, take, cx, G0.rows[1]!, cw, "shotgun", 1);
  text(g, "CONSUMABLES", cx, G0.sec[1]! + 9, F(14, 500), H1.label, "left", 1.5);
  consRow(g, take, cx, G0.rows[2]!, cw, "medkit", "Medkit", 1, 60);
  consRow(g, take, cx, G0.rows[3]!, cw, "grenades", "Grenades", 3, 80);
  g.restore();
  // the column scrolls (Molotovs and the two hints are below): a soft fade says so (finding F4: today nothing does)
  const fg = g.createLinearGradient(0, cy + ch - 26, 0, cy + ch); fg.addColorStop(0, "rgba(15,17,20,0)"); fg.addColorStop(1, take === "S3" ? "rgba(31,34,37,0.95)" : "rgba(15,17,20,0.95)");
  g.fillStyle = fg; g.fillRect(cx - 4, cy + ch - 26, cw + 8, 26);
  text(g, "▾ 3 MORE", cx + cw - 4, cy + ch - 9, F(14, 500), H1.label, "right", 1);
  return c;
}
function nowFrame(key: string, w: number, h: number, scale = 2): HTMLCanvasElement {
  const c = mk(w * scale, h * scale), g = c.getContext("2d") as G;
  const img = IMG[key]; if (img?.naturalWidth) g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function crop(src: HTMLCanvasElement, srcScale: number, x: number, y: number, w: number, h: number, zoom: number): HTMLCanvasElement {
  const c = mk(Math.round(w * zoom * 2), Math.round(h * zoom * 2)), g = c.getContext("2d") as G; g.imageSmoothingQuality = "high";
  g.drawImage(src, x * srcScale, y * srcScale, w * srcScale, h * srcScale, 0, 0, c.width, c.height);
  c.style.width = `${w * zoom}px`; return c;
}

// ---------------------------------------------------------------------------------------------- today's DOM cards (the real CSS)
/** The game's own `.shop-card`, `.shop__item` and `.tier-mark` rules from overlay.css (the rest of the file is left out). */
function injectGameCss(): void {
  const keep = (overlayCss as string).match(/(^|\n)\s*\.(shop-card|shop__item|shop__icon|shop__text|shop__name|shop__price|tier-mark)[^{]*\{[^}]*\}/g) ?? [];
  const st = document.createElement("style"); st.textContent = keep.join("\n") + "\n.now-ui{font:500 16px/1.3 system-ui,sans-serif;color:#fff}"; document.head.append(st);
}
function nowCard(c: Card, w: number, h: number, zoom: number): HTMLElement {
  const wrap = el("div", "now-ui"); wrap.style.cssText = `zoom:${zoom};width:${w}px;height:${h}px;display:flex;padding-top:4px`;
  if (c.state === "empty") { wrap.innerHTML = `<div class="shop-card shop-card--empty" style="width:${w}px;height:${h}px"><span class="shop-card__empty">—</span></div>`; return wrap; }
  const icon = c.kind === "weapon" ? weaponIconUrl(c.id) : gearIconUrl(c.id);
  const st = c.state === "selected" ? "ok" : c.state;
  const b = document.createElement("button"); b.type = "button";
  b.className = `shop-card shop-card--${c.rarity} shop-card--${st}${c.state === "selected" ? " shop-card--selected" : ""}${c.from ? " shop-card--borrowed" : ""}`;
  b.style.cssText = `width:${w}px;height:${h}px`;
  const tape = c.from ? `<span class="shop-card__tape shop-card__tape--borrowed"><span class="shop-card__lender" style="background:${SLOT[c.from.slot]}">${c.from.slot + 1}</span><span class="shop-card__from">From ${c.from.name}</span></span>`
    : `<span class="shop-card__tape"><span class="shop-card__no">#${String(c.no + 1).padStart(2, "0")}</span><span class="shop-card__kind">${c.kind === "weapon" ? "WPN" : "GEAR"}</span></span>`;
  const price = c.state === "sold" ? "Sold" : c.state === "owned" ? "Owned" : c.state === "selected" ? `Buy $${c.price}` : `$${c.price}`;
  b.innerHTML = `${tape}<span class="shop-card__art">${icon ? `<img class="shop-card__icon${c.kind === "gear" ? " shop-card__icon--gear" : ""}" src="${icon}">` : ""}</span><span class="shop-card__name">${c.name}</span><span class="shop-card__price">${price}</span><span class="shop-card__stat">${c.state === "short" ? "Too dear" : c.stat}</span>`;
  wrap.append(b); return wrap;
}
function nowRow(html: string, w: number, zoom: number): HTMLElement {
  const wrap = el("div", "now-ui"); wrap.style.cssText = `zoom:${zoom};width:${w}px;background:rgba(16,16,16,0.92);padding:4px`;
  wrap.innerHTML = html; const b = wrap.firstElementChild as HTMLElement; b.style.width = "100%"; b.style.minHeight = "48px"; b.style.padding = "6px 10px"; return wrap;
}
const tm = (lvl: number): string => { const u = tierMarkUrl(lvl); return u ? `<img class="tier-mark" src="${u}" width="${tierPlateWidth(lvl)}" height="${TIER_PLATE_H}">` : ""; };
function nowUpgradeRow(weapon: string, level: number, w: number, zoom: number): HTMLElement {
  const icon = weaponIconUrl(weapon, level), max = level >= 4, name = WNAME[weapon] ?? CAT[weapon]?.name ?? weapon;
  return nowRow(`<button type="button" class="shop__item shop__item--upgrade${max ? " shop__item--owned" : ""}${icon ? " shop__item--icon" : ""}" ${max ? "disabled" : ""}>${icon ? `<img class="shop__icon" src="${icon}" width="64" height="29">` : ""}<span class="shop__text"><span class="shop__name shop__name--upgrade">${name} ${tm(level)}${max ? "" : ` → ${tm(level + 1)}`}</span><span class="shop__price">${max ? "Max" : `$${UPG[weapon]}`}</span></span></button>`, w, zoom);
}
function nowConsRow(id: string, name: string, pack: number, price: number, w: number, zoom: number): HTMLElement {
  const icon = consumableIconUrl(id);
  return nowRow(`<button type="button" class="shop__item shop__item--gear shop__item--icon"><img class="shop__icon shop__icon--gear" src="${icon}" width="32" height="32"><span class="shop__text"><span class="shop__name">${name} ×${pack}</span><span class="shop__price">$${price}</span></span></button>`, w, zoom);
}

// ---------------------------------------------------------------------------------------------- HUD-size icons (H1 HP plate's 20 px gear, the 34 px consumable disc)
function hudStrip(take: Take | "now", gear: string[], cons: string, zoomCss: number): HTMLCanvasElement {
  const W = 300, H = 70, k = 2 * zoomCss, c = mk(W * k, H * k), g = c.getContext("2d") as G;
  g.scale(k, k); g.fillStyle = "#1d2125"; g.fillRect(0, 0, W, H);
  const bg = IMG["build-568"]; if (bg?.naturalWidth) { g.globalAlpha = 0.9; g.drawImage(bg, 0, 0, 1136, 640, -10, -6, 568, 320); g.globalAlpha = 1; }
  // the H1 HP plate as built in 9.7a: label + numerals left, gear icons at the right end, segmented bar
  const P = { x: 8, y: 8, w: 216 }, ph = 50; h1Plate(g, P.x, P.y, P.w, ph);
  let x = P.x + 10; x += text(g, "HP", x, P.y + 17, F(14, 500), H1.label, "left", 1) + 6; x += text(g, "100", x, P.y + 17, F(19, 600), H1.white); text(g, " / 125", x, P.y + 18, F(14, 500), H1.label);
  let gx = P.x + P.w - 10;
  for (let i = gear.length - 1; i >= 0; i--) {
    const id = gear[i] as string;
    if (take === "now") { const im = iconImg(gearIconUrl(id)); if (im) g.drawImage(im, gx - 20, P.y + 7, 20, 20); }
    else smallIcon(g, take, iObj(id), gx - 20, P.y + 7, 20, true);
    gx -= 24;
  }
  const bx = P.x + 10, by = P.y + 33, bw = P.w - 20;
  rr(g, bx, by, bw, 9, 1.5); g.fillStyle = "rgba(0,0,0,0.55)"; g.fill(); rr(g, bx, by, bw * 0.8, 9, 1.5); g.fillStyle = "#62a856"; g.fill();
  g.fillStyle = "rgba(17,19,22,0.9)"; for (let q = 25; q < 125; q += 25) g.fillRect(bx + (bw * q) / 125 - 1, by, 2, 9);
  // the consumable disc (r 26, icon 34 px) with its count badge
  const cx = 262, cy = 34; h1Disc(g, cx, cy, 26);
  if (take === "now") { const im = iconImg(consumableIconUrl(cons)); if (im) g.drawImage(im, cx - 17, cy - 17, 34, 34); }
  else if (take === "S3") { g.save(); g.beginPath(); g.arc(cx, cy, 21, 0, 7); g.clip(); foam(g, cx - 21, cy - 21, 42, 42, 21, "#42464c"); g.restore(); cutout(g, iObj(cons), [cx - 15, cy - 15, 30, 30], false); }
  else smallIcon(g, take, iObj(cons), cx - 17, cy - 17, 34, false);
  badge(g, cx + 18, cy + 16, "2", "#1a1d21", H1.white, H1.frameA);
  c.style.width = `${W * zoomCss}px`;
  return c;
}

// ---------------------------------------------------------------------------------------------- page
const TAKES: Take[] = ["S1", "S2", "S3"];
const NAMES: Record<Take | "now", string> = { now: "Now (the game today)", S1: "S1 · Field plates", S2: "S2 · Evidence tag", S3: "S3 · Kit case" };
function fig(node: HTMLElement, cap: string, cssW?: number): HTMLElement {
  const f = el("figure"); if (cssW !== undefined && node instanceof HTMLCanvasElement) { node.style.width = `${cssW}px`; node.style.maxWidth = "100%"; } f.append(node, el("figcaption", "", cap)); return f;
}
function sec(id: string, title: string, intro: string): HTMLElement {
  const s = el("section"); s.id = id; s.append(el("h2", "", title), el("p", "intro", intro)); document.getElementById("draw")!.append(s); return s;
}
function cardCanvas(take: Take, c: Card, w: number, h: number, zoom: number): HTMLCanvasElement {
  const cv = mk(Math.round(w * zoom * 2), Math.round((h + 8) * zoom * 2)), g = cv.getContext("2d") as G;
  g.scale(zoom * 2, zoom * 2); drawCard(g, take, c, 0, 4, w, h); cv.style.width = `${w * zoom}px`; return cv;
}
function rowCanvas(take: Take, w: number, zoom: number, f: (g: G) => void): HTMLCanvasElement {
  const cv = mk(Math.round((w + 8) * zoom * 2), Math.round(63 * zoom * 2)), g = cv.getContext("2d") as G;
  g.scale(zoom * 2, zoom * 2); g.fillStyle = take === "S3" ? "#1f2225" : "rgba(15,17,20,1)"; g.fillRect(0, 0, w + 8, 63); g.translate(4, 4); f(g); cv.style.width = `${(w + 8) * zoom}px`; return cv;
}
async function main(): Promise<void> {
  const fonts = [new FontFace("Oswald", `url(${oswald400})`, { weight: "400" }), new FontFace("Oswald", `url(${oswald500})`, { weight: "500" }), new FontFace("Oswald", `url(${oswald600})`, { weight: "600" })];
  for (const f of fonts) { await f.load(); document.fonts.add(f); }
  await Promise.all([loadImg("build-800", build800), loadImg("build-568", build568), loadImg("now-a-800", nowA800), loadImg("now-a-568", nowA568), loadImg("now-b-800", nowB800), loadImg("now-b-568", nowB568), loadImg("now-c-800", nowC800), loadImg("now-c-568", nowC568)]);
  makeTextures(); injectGameCss();
  for (const id of GEAR) iconImg(gearIconUrl(id)); for (const [id] of CONS) iconImg(consumableIconUrl(id));
  await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
  await new Promise((r) => setTimeout(r, 50));

  // 1 · the whole shop, Now vs takes, both sizes
  const s1 = sec("frames", "The shop, side by side", "The same moment in every frame: wallet $180 after buying Body armor I (SOLD), the Machete selected (BUY $150), Hunting Rifle and Fire Axe too dear, Running shoes borrowed from Mo (BT1), Revive kit buyable. Now is the game's own screenshot (the borrowed tag set with the game's own BT1 classes: it only shows online). The takes redraw only the shop, over the same street with the H1 HUD under the shop's dim.");
  for (const [w, h] of [[800, 360], [568, 320]] as const) {
    s1.append(el("h3", "", `${w} × ${h}`));
    const grid = el("div", "grid");
    grid.append(fig(nowFrame(`now-c-${w}`, w, h), NAMES.now, w));
    for (const t of TAKES) grid.append(fig(shopFrame(t, w, h), NAMES[t], w));
    s1.append(grid);
  }
  s1.append(el("h3", "", "Now, before buying (wallet $3000, 800 × 360)"));
  const ga = el("div", "grid"); ga.append(fig(nowFrame("now-a-800", 800, 360), "Now · every card buyable", 800)); s1.append(ga);

  // 2 · zoomed crops of the same 568 frame
  const s2 = sec("zoom", "Zoomed: the same 568 × 320 frame (3×)", "Crops of the frames above, side by side at 3×: the top card row (states), the bottom row (SOLD and the BT1 borrowed tag), the upgrade rows.");
  const frames: Record<string, HTMLCanvasElement> = { now: nowFrame("now-c-568", 568, 320, 4) };
  for (const t of TAKES) frames[t] = shopFrame(t, 568, 320, 4);
  for (const [name, x, y, w, h, z] of [["Top row: too dear · selected · too dear", 12, 40, 314, 144, 2.4], ["Bottom row: sold · borrowed (BT1) · buyable", 12, 180, 314, 140, 2.4], ["Upgrade rows (SMG II → III, Shotgun I → II)", 328, 70, 230, 155, 2.4], ["Head: title, wallet, Reroll, Close", 8, 0, 552, 50, 1.6]] as const) {
    s2.append(el("h3", "", name));
    const grid = el("div", "grid");
    for (const k of ["now", ...TAKES] as const) grid.append(fig(crop(frames[k] as HTMLCanvasElement, 4, x, y, w, h, z), NAMES[k]));
    s2.append(grid);
  }

  // 3 · every weapon, level I card + level IV row
  const s3 = sec("weapons", "Every weapon at I and IV (1.75×)", "Each weapon's card (the shop sells level I) at the 568 × 320 card size (97 × 128), and its upgrade row at IV (MAX, the IV look). The Pistol is not a card (you start with it): only its row, and today it has no icon there. The objects are the game's own weapon painters (every look: I, III, IV), relit with the game's static relight (the 9.14 atlas way), the same in all three takes.");
  for (const wpn of WEAPONS) {
    const c0 = CAT[wpn] ? card(wpn, WEAPONS.indexOf(wpn) - 1) : null;
    s3.append(el("h3", "", WNAME[wpn] ?? c0?.name ?? wpn));
    const grid = el("div", "grid");
    const nowCol = el("div", "pair"); if (c0) nowCol.append(nowCard(c0, 97, 128, 1.75)); nowCol.append(nowUpgradeRow(wpn, 4, 218, 1.75)); grid.append(fig(nowCol, NAMES.now));
    for (const t of TAKES) { const col = el("div", "pair"); if (c0) col.append(cardCanvas(t, c0, 97, 128, 1.75)); col.append(rowCanvas(t, 218, 1.75, (g) => upgradeRow(g, t, 0, 0, 218, wpn, 4))); grid.append(fig(col, NAMES[t])); }
    s3.append(grid);
  }
  // the objects themselves, I and IV, today vs relit
  const s3b = sec("objects", "The weapon objects, zoomed (3×)", "Today's shop icon (left of each pair) and the relit object (right), at I and at IV. The relight keeps every chosen look (S1 SMG, H2 lever-action, M2 panga, the III / IV looks); it turns the flat colour areas into lit volumes and puts the shine where the street's key light (upper left) falls.");
  const og = el("div", "grid objs");
  for (const wpn of WEAPONS) for (const lvl of [1, 4]) {
    const c = mk(2 * 96 * 3 * 2 + 20, 44 * 3 * 2), g = c.getContext("2d") as G; g.fillStyle = "#1d2125"; g.fillRect(0, 0, c.width, c.height);
    const u = weaponIconUrl(wpn, lvl), im = iconImg(u); if (im) g.drawImage(im, 0, 0, 576, 264);
    g.drawImage(weaponObj(wpn, lvl), 596, 0, 576, 264); // untrimmed: same box as today's icon
    og.append(fig(c, `${WNAME[wpn] ?? CAT[wpn]?.name} ${lvl === 1 ? "I" : "IV"}: today · relit${u ? "" : " (today: no icon)"}`, 390));
  }
  s3b.append(og);

  // 4 · gear and consumables at card size
  const s4 = sec("gear", "Gear cards and consumable rows (2×)", "Every gear item as a card (568 size) and every consumable as its row, Now beside each take. The gear and consumables keep their GR6 / CI4 objects and colours but are redrawn as real things (Cordura and webbing, mesh and foam, nylon, anodised aluminium, enamelled steel, cast iron, glass) and relit; no black cartoon outline, no speed lines, no steel tag under them on a card (the card is the mount).");
  for (const id of GEAR) {
    const c0 = card(id, GEAR.indexOf(id)); s4.append(el("h3", "", c0.name));
    const grid = el("div", "grid"); grid.append(fig(nowCard(c0, 97, 128, 2), NAMES.now));
    for (const t of TAKES) grid.append(fig(cardCanvas(t, c0, 97, 128, 2), NAMES[t]));
    s4.append(grid);
  }
  for (const [id, name, pack, price] of CONS) {
    s4.append(el("h3", "", `${name} ×${pack}`));
    const grid = el("div", "grid"); grid.append(fig(nowConsRow(id, name, pack, price, 218, 2), NAMES.now));
    for (const t of TAKES) grid.append(fig(rowCanvas(t, 218, 2, (g) => consRow(g, t, 0, 0, 218, id, name, pack, price)), NAMES[t]));
    s4.append(grid);
  }

  // 5 · HUD size
  const s5 = sec("hud", "At HUD size: the H1 HP plate's 20 px gear icons and the 34 px consumable disc", "As in play (H1, built in Story 9.7a): four gear items at the right end of the HP plate and the consumable disc with its count. 1× (as on a phone) and 2.2×. Now = today's GR6 icons (object on a steel tag) and CI4.");
  for (const [cons, gear] of [["medkit", ["body_armor_2", "running_shoes", "revive_kit", "tactical_flashlight"]], ["grenades", ["body_armor_1", "running_shoes"]], ["molotovs", ["body_armor_2"]]] as const) {
    s5.append(el("h3", "", `${gear.length} gear + ${cons}`));
    const g1 = el("div", "grid"); for (const t of ["now", ...TAKES] as const) g1.append(fig(hudStrip(t, [...gear], cons, 1), `${NAMES[t]} · 1×`)); s5.append(g1);
    const g4 = el("div", "grid"); for (const t of ["now", ...TAKES] as const) g4.append(fig(hudStrip(t, [...gear], cons, 2.2), `${NAMES[t]} · 2.2×`)); s5.append(g4);
  }

  // 6 · rarity and states sheet
  const s6 = sec("states", "Rarity and every state (800 size, 1.5×)", "Common, rare and epic buyable; then selected (BUY, lifted 4 px as today), too dear, sold, owned, borrowed (BT1: slot chip + FROM MO, amber outline) and an empty slot. S3's sold card is an empty hole: the item has left the case.");
  const SHEET: [string, Card][] = [["Common", card("shotgun", 0)], ["Rare", card("assault_rifle", 1)], ["Epic", card("grenade_launcher", 2)], ["Selected", card("chainsaw", 3, "selected")], ["Too dear", card("flamethrower", 4, "short")], ["Sold", card("body_armor_2", 5, "sold")], ["Owned", card("smg", 0, "owned")], ["Borrowed (Mo, slot 1)", card("gas_torch", 1, "ok", { slot: 0, name: "Mo" })], ["Borrowed (Kit, slot 3)", card("tactical_flashlight", 2, "ok", { slot: 2, name: "Kit" })], ["Empty", { ...card("smg", 0), state: "empty" }]];
  for (const k of ["now", ...TAKES] as const) {
    s6.append(el("h3", "", NAMES[k]));
    const grid = el("div", "grid");
    for (const [label, cd] of SHEET) grid.append(fig(k === "now" ? nowCard(cd, 142, 148, 1.5) : cardCanvas(k, cd, 142, 148, 1.5), label));
    s6.append(grid);
  }
  const cl = document.getElementById("clipped"); if (cl) cl.textContent = clipped.size ? [...clipped].join(" · ") : "nothing";
  document.getElementById("loading")?.remove();
  (window as unknown as { __done: boolean }).__done = true;
}
if (document.querySelector('[data-page="shop"]')) void main();
