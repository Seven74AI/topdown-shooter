/**
 * Telegraphs (photoreal group 5): the small bake helpers of the picked Behemoth looks (SD-A, TH-R, CL-A, CR-R), out of
 * telegraphs.ts so the game's `boss` atlas page (`atlas/boss.atlas.ts`, Story 9.21) pulls in only these and the art
 * helpers, never the whole card module. Every look on the proposal page draws with the same functions.
 */
import { make, rng, clamp01 } from "./kit";
import { relief, fbm, type Seg } from "./telegraphs-art";

/** A thrown chunk (road slab / rubble / burnt-car panel), drawn as the real thing and relit from the upper left. */
export function chunkTex(kind: number, px: number): HTMLCanvasElement {
  const c = make(px, px);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const s = px / 2;
  g.translate(s, s);
  const pts = kind === 2 ? [-0.8, -0.35, 0.7, -0.55, 0.85, 0.3, -0.6, 0.6] : [-0.7, -0.5, 0.6, -0.65, 0.8, 0.3, 0.1, 0.7, -0.75, 0.35];
  const R = rng(300 + kind);
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    // broken edges: each straight side becomes a few jagged steps
    const ax = (pts[i] as number) * s * 0.8;
    const ay = (pts[i + 1] as number) * s * 0.8;
    const bx = (pts[(i + 2) % pts.length] as number) * s * 0.8;
    const by = (pts[(i + 3) % pts.length] as number) * s * 0.8;
    if (i === 0) g.moveTo(ax, ay);
    for (let k = 1; k <= 4; k++) {
      const f = k / 4;
      const j = k < 4 ? (R() - 0.5) * s * 0.12 : 0;
      g.lineTo(ax + (bx - ax) * f + j, ay + (by - ay) * f + j);
    }
  }
  g.closePath();
  g.fillStyle = ["#3d3c3e", "#8a857b", "#3a2c25"][kind] as string;
  g.fill();
  g.save();
  g.clip();
  // aggregate / grit: soft mottling (no hard specks)
  const img = g.getImageData(0, 0, px, px);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const j = (y * px + x) * 4;
      if ((img.data[j + 3] as number) === 0) continue;
      const n = fbm(x / 6, y / 6, 11 + kind, 4) - 0.5;
      const f = 1 + n * (kind === 1 ? 0.5 : 0.35);
      img.data[j] = Math.min(255, (img.data[j] as number) * f);
      img.data[j + 1] = Math.min(255, (img.data[j + 1] as number) * f);
      img.data[j + 2] = Math.min(255, (img.data[j + 2] as number) * f);
    }
  g.putImageData(img, 0, 0);
  if (kind === 0) {
    g.strokeStyle = "rgba(196,160,48,0.9)"; // the road's centre line, worn
    g.lineWidth = s * 0.16;
    g.beginPath();
    g.moveTo(-s * 0.45, s * 0.1);
    g.lineTo(s * 0.4, -s * 0.12);
    g.stroke();
  } else if (kind === 1) {
    g.strokeStyle = "#5e3a24"; // rebar stubs
    g.lineWidth = s * 0.07;
    g.beginPath();
    g.moveTo(-s * 0.2, -s * 0.3);
    g.lineTo(-s * 0.4, -s * 0.62);
    g.moveTo(s * 0.25, -s * 0.2);
    g.lineTo(s * 0.42, -s * 0.58);
    g.stroke();
  } else {
    g.fillStyle = "rgba(118,58,30,0.55)";
    g.fillRect(-s * 0.5, -s * 0.25, s * 0.55, s * 0.35);
    g.fillStyle = "#0c0908";
    g.fillRect(s * 0.12, -s * 0.28, s * 0.36, s * 0.26);
  }
  g.restore();
  return relief(c, { fromAlpha: 1.4, fromLum: 0.5, blur: 3, depth: 9 });
}

/** A straight light strip along +x (`lenM` × `wM`): a hot core line at its centre, red bloom both sides. */
export function edgeStrip(lenM: number, wM: number, pxm: number, seed: number, jag = 0): Seg {
  const W = Math.ceil(lenM * pxm);
  const H = Math.ceil(wM * pxm);
  const c = make(W, H);
  const g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const xm = x / pxm;
      const off = jag ? (fbm(xm * 1.4, 2, seed) - 0.5) * 2 * jag : 0;
      const d = (y + 0.5) / pxm - wM / 2 - off;
      const core = Math.exp(-Math.pow(d / 0.035, 2));
      const ag = 0.72 + 0.28 * fbm(xm * 6, y / pxm * 6, seed + 4);
      const bloom = Math.exp(-Math.pow(d / (wM * 0.22), 2)) * ag;
      const a = clamp01(bloom * 0.7 + core);
      const k = core / (core + bloom * 0.7 + 1e-6);
      const j = (y * W + x) * 4;
      img.data[j] = 255;
      img.data[j + 1] = Math.round(48 + 190 * k);
      img.data[j + 2] = Math.round(32 + 190 * k);
      img.data[j + 3] = Math.round(255 * a);
    }
  g.putImageData(img, 0, 0);
  return { tex: c, x0: 0, y0: -wM / 2, w: W / pxm, h: H / pxm };
}

/** SD-A's lit tick (TH-R's too): a hot ellipse cooling to red (ADD), 40 × 10 px; drawn 0.5 m (major) / 0.28 m long. */
export function litTick(): HTMLCanvasElement {
  const tick = make(40, 10);
  const tg = tick.getContext("2d")!;
  const gr = tg.createRadialGradient(20, 5, 0, 20, 5, 20);
  gr.addColorStop(0, "rgba(255,240,226,1)");
  gr.addColorStop(0.35, "rgba(255,110,80,0.7)");
  gr.addColorStop(1, "rgba(255,40,28,0)");
  tg.fillStyle = gr;
  tg.beginPath();
  tg.ellipse(20, 5, 20, 5, 0, 0, Math.PI * 2);
  tg.fill();
  return tick;
}

/** A soft round contact shadow (normal blend), `px` square; `soft` = where the core ends. */
export function shadowTex(px: number, soft: number): HTMLCanvasElement {
  const c = make(px, px);
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
  gr.addColorStop(0, "rgba(6,6,8,0.85)");
  gr.addColorStop(soft, "rgba(6,6,8,0.6)");
  gr.addColorStop(1, "rgba(6,6,8,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, px, px);
  return c;
}

/** A concrete / asphalt bit (debris), relit: 28 px, three variants (i 0–2). */
export function bitTex(i: number): HTMLCanvasElement {
  const c = make(28, 28);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  const R = rng(90 + i);
  g.fillStyle = ["#4a4746", "#6e6a63", "#3b3836"][i] as string;
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const r = 8 + R() * 5;
    if (k === 0) g.moveTo(14 + Math.cos(a) * r, 14 + Math.sin(a) * r);
    else g.lineTo(14 + Math.cos(a) * r, 14 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  return relief(c, { fromAlpha: 1, fromLum: 0.4, blur: 2, depth: 8 });
}

/** CL-A's sweep front (ADD): a bright edge of red light, 32 × 160 px for 0.5 × 4.8 m, the front at the right. */
export function laneFront(): HTMLCanvasElement {
  const front = make(32, 160);
  const fg = front.getContext("2d")!;
  const gr = fg.createLinearGradient(0, 0, 32, 0);
  gr.addColorStop(0, "rgba(255,40,30,0)");
  gr.addColorStop(0.7, "rgba(255,70,50,0.55)");
  gr.addColorStop(0.9, "rgba(255,210,190,0.9)");
  gr.addColorStop(1, "rgba(255,60,40,0)");
  fg.fillStyle = gr;
  fg.fillRect(0, 0, 32, 160);
  return front;
}

/** CL-A's chevron of white light (ADD), 48 × 64 px, pointing +x; drawn 0.9 m wide. */
export function laneChevron(): HTMLCanvasElement {
  const chev = make(48, 64);
  const cg = chev.getContext("2d")!;
  cg.filter = "blur(4px)";
  for (const [w, s] of [
    [10, "rgba(255,60,40,0.8)"],
    [4, "rgba(255,236,226,1)"],
  ] as const) {
    cg.strokeStyle = s;
    cg.lineWidth = w;
    cg.lineCap = "round";
    cg.lineJoin = "round";
    cg.beginPath();
    cg.moveTo(12, 10);
    cg.lineTo(34, 32);
    cg.lineTo(12, 54);
    cg.stroke();
    cg.filter = "none";
  }
  return chev;
}

/** CR-A's amber bar of light at the wall (ADD), 40 × 240 px, drawn 0.55 × 4.6 m. */
export function crashBarTex(): HTMLCanvasElement {
  const bar = make(40, 240);
  const bg = bar.getContext("2d")!;
  const bgr = bg.createLinearGradient(0, 0, 40, 0);
  bgr.addColorStop(0, "rgba(255,150,30,0)");
  bgr.addColorStop(0.5, "rgba(255,226,160,1)");
  bgr.addColorStop(1, "rgba(255,150,30,0)");
  bg.fillStyle = bgr;
  bg.fillRect(0, 6, 40, 228);
  return bar;
}
