/**
 * Story 9.7, open question Q1 (designer 2026-11-29: "Hp plate: show me"): the in-play HP plate at 568 × 320 with Burning
 * and 4 gear items, two ways, on the same game frame:
 *  A  the gear icons move to a row under the HP bar (the plate gets taller, money moves down); the wave line keeps 16 px.
 *  B  as built in 9.7a: the plate grows sideways; the wave line shrinks to fit the space left while it shows.
 * Drawn with the page-1 H1 kit (the built game matches it; see docs/art/9-7-hud/verify/). Output: hpq.html.
 */
import { G, IMG, loadImg, F, text, measure, rr, H1, h1Plate, drawH1, layout, makeTextures, STATES, iconImg, drawIconFit, hpColor, type State } from "./hud";
import { gearIconUrl } from "../../../../apps/client/src/render/city/gearIcons";
import oswald500 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff2";
import oswald600 from "../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import wave568 from "./bg/wave-568.jpg";

const S: State = { ...(STATES.hard as State), hp: 60, maxHp: 125, status: "Burning", wave: 7, zombies: 63, gear: ["body_armor_1", "running_shoes", "revive_kit", "tactical_flashlight"], reload: null, online: true };
const W = 568, H = 320;

function hpBlock(g: G, x: number, y: number, w: number, gearBelow: boolean): { right: number } {
  const numW = measure(g, "HP", F(14, 500), 1) + 6 + measure(g, `${S.hp}`, F(19, 600)) + measure(g, ` / ${S.maxHp}`, F(14, 500));
  const chipW = measure(g, "BURNING", F(14, 600), 1) + 12;
  const pw = gearBelow ? Math.max(w, 20 + numW + chipW + 8) : Math.max(w, 20 + numW + chipW + 8 + S.gear.length * 24 + 4);
  const ph = gearBelow ? 74 : 50;
  h1Plate(g, x, y, pw, ph);
  let tx = x + 10;
  tx += text(g, "HP", tx, y + 17, F(14, 500), H1.label, "left", 1) + 6;
  tx += text(g, `${S.hp}`, tx, y + 17, F(19, 600), H1.white);
  tx += text(g, ` / ${S.maxHp}`, tx, y + 18, F(14, 500), H1.label);
  const sx = tx + 8;
  rr(g, sx, y + 8, chipW, 19, 2); g.fillStyle = "rgba(255,138,40,0.18)"; g.fill(); g.strokeStyle = "rgba(255,150,60,0.7)"; g.lineWidth = 1; g.stroke();
  text(g, "BURNING", sx + chipW / 2, y + 18, F(14, 600), "#ffb070", "center", 1);
  const bx = x + 10, by = y + 33, bw = pw - 20, bh = 9, frac = S.hp / S.maxHp;
  rr(g, bx, by, bw, bh, 1.5); g.fillStyle = "rgba(0,0,0,0.55)"; g.fill();
  g.save(); rr(g, bx, by, bw * frac, bh, 1.5); g.clip(); g.fillStyle = hpColor(frac, 0.2); g.fillRect(bx, by, bw, bh); g.restore();
  g.fillStyle = "rgba(17,19,22,0.9)";
  for (let k = 25; k < S.maxHp; k += 25) g.fillRect(bx + (bw * k) / S.maxHp - 1, by, 2, bh);
  if (gearBelow) S.gear.forEach((id, i) => drawIconFit(g, iconImg(gearIconUrl(id)), x + 10 + i * 24, y + 48, 20, 20));
  else {
    let gx = x + pw - 10;
    for (let i = S.gear.length - 1; i >= 0; i--) { drawIconFit(g, iconImg(gearIconUrl(S.gear[i] as string)), gx - 20, y + 7, 20, 20); gx -= 24; }
  }
  const mt = `$${S.money}`, mw = measure(g, mt, F(18, 600)) + 22;
  h1Plate(g, x, y + ph + 6, mw, 28, 3, false);
  text(g, mt, x + 11, y + ph + 20, F(18, 600), H1.amber);
  return { right: x + pw };
}
function waveLine(g: G, left: number, right: number): number {
  const a = `WAVE ${S.wave}`, b = `ZOMBIES ${S.zombies}`;
  const width = (p: number): number => measure(g, a, F(p, 600), 1.5) + measure(g, b, F(p, 500), 1) + 38;
  let px = 16;
  while (px > 11 && width(px) > right - left) px -= 0.5;
  const ww = width(px), wx = Math.max(W / 2 - ww / 2, left);
  h1Plate(g, wx, 8, ww, 32);
  const aw = text(g, a, wx + 12, 24, F(px, 600), H1.white, "left", 1.5);
  g.fillStyle = H1.tick; g.fillRect(wx + 12 + aw + 6, 17, 1.5, 14);
  text(g, b, wx + 12 + aw + 14, 24, F(px, 500), H1.label, "left", 1);
  return px;
}
function frame(kind: "A" | "B"): HTMLCanvasElement {
  const sc = 2, c = document.createElement("canvas"); c.width = W * sc; c.height = H * sc;
  const g = c.getContext("2d") as G;
  g.drawImage(IMG.bg as HTMLImageElement, 0, 0, c.width, c.height); g.scale(sc, sc);
  const L = layout(W, H, "wave");
  drawH1(g, L, { ...S, gear: [], status: "" }, "all");
  // wipe the kit's top-left block and wave line, then draw this variant's
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(IMG.bg as HTMLImageElement, 0, 0, (L.ping.x - 4) * sc, 100 * sc, 0, 0, (L.ping.x - 4) * sc, 100 * sc); g.restore();
  const hp = hpBlock(g, L.hp.x, L.hp.y, L.hp.w, kind === "A");
  const px = waveLine(g, hp.right + 6, L.ping.x - 6);
  g.fillStyle = "rgba(0,0,0,0.6)"; rr(g, 8, H - 30, 300, 22, 4); g.fill();
  text(g, kind === "A" ? `A · gear under the bar · wave line ${px} px` : `B · as built · wave line ${px} px`, 16, H - 19, F(14, 500), "#ffffff");
  return c;
}
async function main(): Promise<void> {
  for (const [wgt, src] of [["500", oswald500], ["600", oswald600]] as const) { const f = new FontFace("Oswald", `url(${src})`, { weight: wgt }); await f.load(); document.fonts.add(f); }
  await loadImg("bg", wave568);
  makeTextures();
  for (const id of S.gear) iconImg(gearIconUrl(id));
  await new Promise((r) => setTimeout(r, 300));
  const m = document.getElementById("main") as HTMLElement;
  for (const k of ["A", "B"] as const) { const c = frame(k); c.style.width = "568px"; c.style.maxWidth = "100%"; c.id = "f" + k; m.append(c); }
  document.body.dataset.ready = "1";
}
void main();
