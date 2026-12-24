import { LIGHT_DIR, shadowLenPx } from "./palette";
import { MAP_PX_PER_M } from "./dressing";
import { STACKS, WX, WY, roofHash, type RoofStack } from "./roofLife";

/**
 * Story 9.24: the two brick chimney stacks (CH-A short, CH-C long), ported from the approved page
 * (`docs/art/roofs/src/roofs.ts › drawStack`, `brickStack`, `pot`). Drawn in metres into the city's base bake after the
 * roofs and before the night's light, so brick and roof get the same night. The soot lies down-wind of the pot in use.
 */
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function boxShadow(g: G, x: number, y: number, w: number, h: number, hM: number): void {
  const len = shadowLenPx(hM) / MAP_PX_PER_M;
  const n = 10;
  for (let q = n; q >= 1; q--) {
    const k = (len * q) / n;
    g.fillStyle = "rgba(0,0,0,0.075)";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w + LIGHT_DIR.x * k, y + LIGHT_DIR.y * k);
    g.lineTo(x + w + LIGHT_DIR.x * k, y + h + LIGHT_DIR.y * k);
    g.lineTo(x + LIGHT_DIR.x * k, y + h + LIGHT_DIR.y * k);
    g.lineTo(x, y + h);
    g.closePath();
    g.fill();
  }
}
function blob(g: G, x: number, y: number, rx: number, ry: number, col: string, a: number, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(rx, ry);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(0.5, `rgba(${col},${a * 0.55})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}
/** A brick stack seen from straight above: the brick rim, the sloped mortar crown inside it, the pots on the crown. */
function brickStack(g: G, cx: number, cy: number, w: number, h: number, pots: readonly { x: number; y: number; r: number; use: boolean; broken?: boolean }[], seed: number): void {
  const x = cx - w / 2;
  const y = cy - h / 2;
  // lead flashing where the stack goes through the deck
  g.fillStyle = "#4d5054";
  g.fillRect(x - 0.07, y - 0.07, w + 0.14, h + 0.14);
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(x - 0.07, y - 0.07, w + 0.14, 0.02);
  g.fillRect(x - 0.07, y - 0.07, 0.02, h + 0.14);
  boxShadow(g, x, y, w, h, 1.6);
  // mortar bed, then the top course: headers laid round the rim
  g.fillStyle = "#544a42";
  g.fillRect(x, y, w, h);
  const cols = ["#66493d", "#5b4138", "#6e5345", "#4f3a33", "#614a40"];
  const d = 0.15;
  const brick = (bx: number, by: number, bw: number, bh: number, k: number): void => {
    g.fillStyle = cols[Math.floor(roofHash(k + seed) * cols.length)]!;
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = "rgba(255,235,215,0.2)";
    g.fillRect(bx, by, bw, 0.018);
    g.fillRect(bx, by, 0.018, bh);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(bx, by + bh - 0.018, bw, 0.018);
  };
  const nx = Math.round(w / 0.115);
  const ny = Math.round((h - 2 * d) / 0.115);
  const m = 0.014;
  for (let i = 0; i < nx; i++) {
    brick(x + (i * w) / nx + m / 2, y + m / 2, w / nx - m, d - m, i);
    brick(x + (i * w) / nx + m / 2, y + h - d + m / 2, w / nx - m, d - m, i + 40);
  }
  for (let i = 0; i < ny; i++) {
    brick(x + m / 2, y + d + (i * (h - 2 * d)) / ny + m / 2, d - m, (h - 2 * d) / ny - m, i + 80);
    brick(x + w - d + m / 2, y + d + (i * (h - 2 * d)) / ny + m / 2, d - m, (h - 2 * d) / ny - m, i + 120);
  }
  // the crown: weathered mortar sloping up to the pots (lit upper-left, dark lower-right)
  const gr = g.createLinearGradient(x + d, y + d, x + w - d, y + h - d);
  gr.addColorStop(0, "#96918a");
  gr.addColorStop(0.55, "#79746d");
  gr.addColorStop(1, "#57534e");
  g.fillStyle = gr;
  g.fillRect(x + d, y + d, w - 2 * d, h - 2 * d);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (let i = 0; i < 9; i++) blob(g, x + d + roofHash(i + seed * 2) * (w - 2 * d), y + d + roofHash(i * 3 + seed) * (h - 2 * d), 0.12, 0.09, i % 2 ? "40,36,32" : "190,185,175", 0.16);
  for (const p of pots) if (p.use) blob(g, p.x + WX * 0.12, p.y + WY * 0.12, 0.42, 0.3, "12,11,10", 0.6, Math.atan2(WY, WX));
  g.restore();
  for (const p of pots) pot(g, p.x, p.y, p.r, p.use, !!p.broken);
}
/** A clay chimney pot from above: its shadow, the rounded rim, the black flue. */
function pot(g: G, x: number, y: number, r: number, use: boolean, broken: boolean): void {
  for (let q = 6; q >= 1; q--) {
    g.fillStyle = "rgba(0,0,0,0.1)";
    g.beginPath();
    g.arc(x + LIGHT_DIR.x * 0.018 * q, y + LIGHT_DIR.y * 0.018 * q, r, 0, TAU);
    g.fill();
  }
  const gr = g.createRadialGradient(x - r * 0.45, y - r * 0.55, r * 0.1, x, y, r);
  gr.addColorStop(0, use ? "#8d7060" : "#a08470");
  gr.addColorStop(0.75, use ? "#675044" : "#7a6051");
  gr.addColorStop(1, "#4c3027");
  g.fillStyle = gr;
  g.beginPath();
  if (broken) {
    g.arc(x, y, r, 0.9, TAU - 0.1);
    g.lineTo(x + r * 0.55, y + r * 0.12);
    g.lineTo(x + r * 0.72, y + r * 0.42);
  } else g.arc(x, y, r, 0, TAU);
  g.closePath();
  g.fill();
  const fl = g.createRadialGradient(x + r * 0.2, y + r * 0.25, 0, x, y, r * 0.66);
  fl.addColorStop(0, "#2a2320");
  fl.addColorStop(1, "#181413");
  g.fillStyle = fl;
  g.beginPath();
  g.arc(x, y, r * 0.64, 0, TAU);
  g.fill();
}
/** One chimney with its soot on the roof (`g` in metres; the canvas state is left as it was). */
export function drawStack(g: G, s: RoofStack): void {
  const { w, h, mouthX, brickSeed } = STACKS[s.kind];
  const { x, y } = s;
  g.save();
  // soot the wind has laid on the roof
  blob(g, x + mouthX + WX * 1.05, y + WY * 1.05, 1.15, 0.42, "14,13,12", 0.24, Math.atan2(WY, WX));
  if (s.kind === "short") {
    brickStack(g, x, y, w, h, [
      { x: x - 0.25, y, r: 0.17, use: false },
      { x: x + mouthX, y, r: 0.17, use: true },
    ], brickSeed);
  } else {
    brickStack(g, x, y, w, h, [
      { x: x - 0.6, y, r: 0.16, use: false },
      { x: x - 0.2, y, r: 0.16, use: false, broken: true },
      { x: x + mouthX, y, r: 0.16, use: true },
      { x: x + 0.6, y, r: 0.16, use: false },
    ], brickSeed);
  }
  g.restore();
}
/** How far a stack, its shadow and its soot reach from its centre (m): a bake tile further away skips it. */
export const STACK_REACH_M = 2.5;
