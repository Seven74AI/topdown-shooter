import { artKit, clamp01, clothTex, layer, outline, ramp, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { arm, clipped, ease, fold, grip, hair, leg, mix, skull, smooth, soaked, soft, span, tone, trunk, walkLegs, type Path } from "./looter-body";
const { mulberry, R, E, blobPath, fillP, strokeP, part, polyTex, skinTex, drawLimb, rivet, wound } = artKit;

interface Look { skin: string; cloth: string; stain: string; pants: string; shoe: string; seed: number; w: number; wb: number; W: number; H: number; D: number; sag: number }
/** W, H: half width and height of the shield; D: how much of its face shows from above while it leans on him; sag: how far its ends curve back. */
const L: readonly Look[] = [
  { skin: "#929682", cloth: "#6b6d69", stain: "60,16,12", pants: "#3a3d44", shoe: "#2f2e2e", seed: 3100, w: 0.265, wb: 0.19, W: 0.47, H: 0.86, D: 0.17, sag: 0.13 },
  { skin: "#9a9078", cloth: "#74715f", stain: "80,30,18", pants: "#48505c", shoe: "#5a4632", seed: 3200, w: 0.275, wb: 0.24, W: 0.51, H: 0.88, D: 0.18, sag: 0.05 },
  { skin: "#8b907d", cloth: "#3e3c40", stain: "60,14,12", pants: "#5a5342", shoe: "#3a3230", seed: 3300, w: 0.235, wb: 0.185, W: 0.48, H: 0.8, D: 0.16, sag: 0.07 },
];

// ───────────────────────────── the shield ─────────────────────────────

/** Where the shield is: its top edge (nearest to the body), how much of the face shows (`d`), how curved it looks. */
interface Sh { y: number; d: number; sag: number; rot: number; x: number }
/** Shield coordinates: u −1…1 across, v 0 (top edge) … 1 (foot). */
const at = (V: Look, S: Sh, u: number, v: number): Pt => [u * V.W, -S.sag * u * u + v * S.d];
function strip(V: Look, S: Sh, v0: number, v1: number, u0 = -1, u1 = 1): Path {
  return (q) => {
    const n = 18;
    for (let i = 0; i <= n; i++) { const p = at(V, S, mix(u0, u1, i / n), v0); if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); }
    for (let i = n; i >= 0; i--) { const p = at(V, S, mix(u0, u1, i / n), v1); q.lineTo(p[0], p[1]); }
    q.closePath();
  };
}
/** The top edge seen end-on: a thick, bright bar. */
function rim(c: G, V: Look, S: Sh, v: number, t: number, col: string, u0 = -1, u1 = 1): void {
  const p: number[] = [], w: number[] = [];
  for (let i = 0; i <= 14; i++) { const q = at(V, S, mix(u0, u1, i / 14), v); p.push(q[0], q[1]); w.push(t); }
  drawLimb(c, p, w, col, 7, { tex: null, hi: 0.4, knobs: false });
}
/** Letters on the front face, one by one along its curve: their tops point at the top edge, so they read right for whoever stands in front. */
function text(c: G, V: Look, S: Sh, s: string, u: number, v: number, h: number, col: string): void {
  c.save();
  c.font = `700 ${h * 1000}px "Arial Narrow", sans-serif`; c.fillStyle = col; c.textAlign = "center"; c.textBaseline = "middle";
  const w = [...s].map((l) => c.measureText(l).width / 1000 + 0.008);
  let x = u * V.W - w.reduce((n, l) => n + l, 0) / 2;
  [...s].forEach((l, i) => {
    const lw = w[i] as number, uu = (x + lw / 2) / V.W;
    x += lw;
    const p = at(V, S, uu, v);
    c.save(); c.translate(p[0], p[1]); c.rotate(Math.atan2(-2 * S.sag * uu, V.W)); c.scale(0.001, 0.001 * Math.max(0.42, S.d / V.H)); // never flatter than readable
    c.fillText(l, 0, 0); c.restore();
  });
  c.restore();
}
/** A bullet star in the front face. */
function star(c: G, V: Look, S: Sh, u: number, v: number, r: number, seed: number, col: string, n = 7): void {
  const q = mulberry(seed);
  const [x, y] = at(V, S, u, v);
  const f = S.d / V.H;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + q();
    const l = r * (0.5 + q() * 0.7);
    strokeP(c, (p) => { p.moveTo(x, y); p.lineTo(x + Math.cos(a) * l * 0.5 + 0.004, y + Math.sin(a) * l * 0.5 * f); p.lineTo(x + Math.cos(a + 0.12) * l, y + Math.sin(a + 0.12) * l * f); }, col, 0.007);
  }
  fillP(c, (p) => E(p, x, y, 0.016, Math.max(0.007, 0.016 * f)), "rgba(18,20,23,0.8)");
}
function policeShield(c: G, V: Look, S: Sh): void {
  const lying = S.d > 0.5;
  const face = strip(V, S, 0, 1);
  const box = [-V.W, -S.sag, V.W, S.d] as const;
  // clear polycarbonate: you see the street (and him) through it
  part(c, face, { base: "rgba(156,178,190,0.36)", lit: "top", box, hi: 0.5, lo: 0.22, rim: 0.4, inner: 0.25, line: 1.4 });
  clipped(c, face, () => {
    // broad reflections across the curve, scuffs at the foot
    for (const [u, w, a] of [[-0.62, 0.13, 0.26], [-0.4, 0.05, 0.2], [0.55, 0.09, 0.16]] as const) fillP(c, strip(V, S, 0, 1, u - w, u + w), `rgba(226,238,246,${a})`);
    fillP(c, strip(V, S, 0.86, 1), "rgba(60,58,52,0.4)");
    // the marking: a dark band with the word
    fillP(c, strip(V, S, lying ? 0.36 : 0.24, lying ? 0.64 : 0.82, -0.66, 0.66), "rgba(22,25,30,0.82)");
    text(c, V, S, "POLICE", 0, lying ? 0.505 : 0.54, lying ? 0.17 : 0.14, "#d4d8da");
    star(c, V, S, -0.5, 0.2, 0.12, 3, "rgba(236,244,250,0.75)"); star(c, V, S, 0.34, 0.76, 0.14, 4, "rgba(236,244,250,0.75)", 9); star(c, V, S, 0.78, 0.3, 0.1, 5, "rgba(236,244,250,0.7)");
    for (const v of [0.12, 0.88]) for (const u of [-0.16, 0.16]) { const p = at(V, S, u, v); fillP(c, (q) => E(q, p[0], p[1], 0.014, Math.max(0.005, 0.014 * S.d / V.H)), "#24272b"); }
  });
  outline(c, face);
  // black rubber round the edge; the top one is the bright line you see from above
  rim(c, V, S, 1, 0.024, "#3a3d41");
  if (lying) for (const s of [-1, 1]) drawLimb(c, [s * V.W, 0, s * V.W, S.d], [0.03, 0.03], "#43474c", 8, { tex: null, knobs: false });
  rim(c, V, S, 0, 0.05, "#c4ccd0");
  rim(c, V, S, -0.02 * (0.17 / S.d), 0.018, "#4a4f55");
}
function carDoor(c: G, V: Look, S: Sh): void {
  const lying = S.d > 0.5;
  const paint = "#7c4f47";
  const sill = 0.42;
  const box = [-V.W, -S.sag, V.W, S.d] as const;
  // the mirror, still on its arm: it sticks out past the edge
  const m = at(V, S, -0.93, sill);
  drawLimb(c, [m[0], m[1] + 0.02, m[0] - 0.085, m[1] + 0.05], [0.045, 0.04], "#2f3032", 21, { tex: null, knobs: false });
  part(c, smooth([[m[0] - 0.05, m[1] - 0.01], [m[0] - 0.1, m[1] - 0.012], [m[0] - 0.165, m[1] + 0.03], [m[0] - 0.165, m[1] + 0.1], [m[0] - 0.1, m[1] + 0.115], [m[0] - 0.055, m[1] + 0.08]]), { base: "#45474a", lit: "radial", box: [m[0] - 0.17, m[1] - 0.02, m[0] - 0.04, m[1] + 0.12], hi: 0.45, lo: 0.45, line: 1.2 });
  // window frame: thin posts and top, the hole left open, teeth of glass along the sill
  const post = (u: number, u2: number, w: number): void => { const a = at(V, S, u2, 0), b = at(V, S, u, sill); drawLimb(c, [a[0], a[1], b[0], b[1]], [w, w * 1.2], paint, 22, { tex: polyTex(23), knobs: false }); };
  if (lying) {
    fillP(c, strip(V, S, 0, sill, -0.6, 0.92), "rgba(20,24,28,0.25)");
    for (const [u, h, w] of [[-0.62, 0.16, 0.11], [-0.36, 0.09, 0.1], [0.12, 0.07, 0.09], [0.62, 0.12, 0.12], [0.8, 0.22, 0.08]] as const) {
      const a = at(V, S, u - w, sill), b = at(V, S, u + w * 0.3, sill - h), d = at(V, S, u + w, sill);
      part(c, (q) => { q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.lineTo(d[0], d[1]); q.closePath(); }, { base: "rgba(160,182,186,0.5)", lit: "top", box: [a[0], b[1], d[0], a[1]], hi: 0.5, lo: 0.1, line: 0.7 });
    }
    post(-0.95, -0.56, 0.05); post(0.97, 0.93, 0.055);
    rim(c, V, S, 0, 0.052, paint, -0.56, 0.93);
  }
  const face = strip(V, S, sill, 1);
  part(c, face, { base: paint, lit: "top", box, hi: 0.42, lo: 0.4, tex: polyTex(24), rim: 0.5, line: 1.4 });
  clipped(c, face, () => {
    // the crease pressed along the door, a dent with primer, rust eating the foot, scrapes to bare metal
    fillP(c, strip(V, S, 0.6, 0.625), "rgba(255,225,210,0.22)"); fillP(c, strip(V, S, 0.625, 0.66), "rgba(0,0,0,0.3)");
    const d = at(V, S, 0.38, 0.8), f = S.d / V.H;
    soft(c, d[0], d[1], 0.13, 0.1 * f, "0,0,0", 0.5); soft(c, d[0] + 0.02, d[1] + 0.025 * f, 0.07, 0.05 * f, "190,178,165", 0.55);
    fillP(c, (q) => { const n = 20; for (let i = 0; i <= n; i++) { const p = at(V, S, -1 + (2 * i) / n, 0.93 + 0.035 * Math.sin(i * 1.7) + 0.02 * Math.sin(i * 3.1)); if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); } q.lineTo(V.W, S.d + 0.02); q.lineTo(-V.W, S.d + 0.02); q.closePath(); }, "rgba(58,36,24,0.85)");
    star(c, V, S, -0.45, 0.76, 0.05, 6, "rgba(200,190,178,0.6)", 6); star(c, V, S, 0.05, 0.85, 0.05, 8, "rgba(200,190,178,0.6)", 6); star(c, V, S, -0.12, 0.52, 0.05, 9, "rgba(200,190,178,0.6)", 6);
  });
  outline(c, face);
  // the handle
  const h0 = at(V, S, 0.62, 0.545), h1 = at(V, S, 0.86, 0.545);
  drawLimb(c, [...h0, ...h1], [0.026, 0.026], "#a7a69e", 25, { tex: null, knobs: false, hi: 0.4 });
  if (!lying) { // leaning, the open window is a dark slot between the frame's top and the thick sill
    fillP(c, strip(V, S, 0, sill, -0.85, 0.95), "rgba(14,16,19,0.8)");
    for (const u of [-0.55, -0.1, 0.45, 0.72]) { const a = at(V, S, u, sill), b = at(V, S, u + 0.05, 0.08), d = at(V, S, u + 0.13, sill); part(c, (q) => { q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.lineTo(d[0], d[1]); q.closePath(); }, { base: "#9fb0b2", lit: "top", box: [a[0], b[1], d[0], a[1]], hi: 0.4, lo: 0.1, line: 0.6 }); }
    post(-0.99, -0.86, 0.042); post(0.99, 0.96, 0.046);
    rim(c, V, S, 0, 0.042, tone(paint, 0.1), -0.87, 0.96);
  }
  rim(c, V, S, sill, 0.05, tone(paint, 0.22));
  rim(c, V, S, sill, 0.014, "#26282a");
}
function roadSign(c: G, V: Look, S: Sh): void {
  const f = S.d / V.H;
  const lying = S.d > 0.5;
  const box = [-V.W, -S.sag, V.W, S.d] as const;
  // one lower corner is folded in: it hit something hard
  const face: Path = (q) => {
    const n = 18;
    for (let i = 0; i <= n; i++) { const p = at(V, S, -1 + (2 * i) / n, 0); if (i) q.lineTo(p[0], p[1]); else q.moveTo(p[0], p[1]); }
    for (const [u, v] of [[1, 0.93], [0.93, 1], [0.4, 1], [0, 1], [-0.4, 1], [-0.7, 1], [-1, 0.74]] as const) { const p = at(V, S, u, v); q.lineTo(p[0], p[1]); }
    q.closePath();
  };
  part(c, face, { base: "#5f4a38", lit: "top", box, hi: 0.42, lo: 0.36, tex: polyTex(31), rim: 0.5, line: 1.4 });
  clipped(c, face, () => {
    const white = "rgba(196,192,178,0.92)";
    // white border, town name, arrow
    fillP(c, strip(V, S, 0.06, 0.11, -0.93, 0.93), white); fillP(c, strip(V, S, 0.89, 0.94, -0.93, 0.93), white);
    fillP(c, strip(V, S, 0.06, 0.94, -0.95, -0.91), white); fillP(c, strip(V, S, 0.06, 0.94, 0.91, 0.95), white);
    if (lying) { text(c, V, S, "OLD TOWN", 0.03, 0.31, 0.14, "#c6c2b3"); text(c, V, S, "HARBOUR", -0.2, 0.55, 0.12, "#c6c2b3"); }
    else text(c, V, S, "OLD TOWN", -0.24, 0.53, 0.105, "#cfcbbc");
    const p = at(V, S, lying ? 0.34 : 0.66, lying ? 0.74 : 0.52);
    fillP(c, (q) => { const k = Math.max(0.35, f); q.moveTo(p[0] - 0.13, p[1] - 0.022 * k); q.lineTo(p[0] + 0.06, p[1] - 0.022 * k); q.lineTo(p[0] + 0.06, p[1] - 0.065 * k); q.lineTo(p[0] + 0.15, p[1]); q.lineTo(p[0] + 0.06, p[1] + 0.065 * k); q.lineTo(p[0] + 0.06, p[1] + 0.022 * k); q.lineTo(p[0] - 0.13, p[1] + 0.022 * k); q.closePath(); }, white);
    // dents and bare metal where things hit it
    for (const [u, v, r] of [[-0.5, 0.62, 0.12], [0.7, 0.42, 0.1], [0.05, 0.86, 0.11]] as const) { const d = at(V, S, u, v); soft(c, d[0], d[1], r, Math.max(0.03, r * f), "0,0,0", 0.45); soft(c, d[0] + r * 0.25, d[1] + r * 0.3 * f, r * 0.5, Math.max(0.015, r * 0.5 * f), "205,210,212", 0.4); }
    star(c, V, S, -0.28, 0.2, 0.045, 11, "rgba(210,214,216,0.75)", 6); star(c, V, S, 0.55, 0.68, 0.045, 12, "rgba(210,214,216,0.75)", 6); star(c, V, S, -0.75, 0.35, 0.045, 13, "rgba(210,214,216,0.75)", 6);
  });
  outline(c, face);
  const a = at(V, S, -1, 0.74), b = at(V, S, -0.7, 1), m = at(V, S, -0.7, 0.72);
  part(c, (q) => { q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.lineTo(m[0], m[1]); q.closePath(); }, { base: "#9a9fa2", lit: "top", box: [a[0], m[1], b[0], b[1]], hi: 0.4, lo: 0.3, line: 1 });
  rim(c, V, S, 0, 0.042, "#aeb3b5");
}
const SHIELD = [policeShield, carDoor, roadSign] as const;
/** What holds the shield, on its back: seen only while it stands. */
function fittings(c: G, look: number, V: Look, S: Sh): void {
  if (look === 2) { // the sign's two rails and the sawn-off post
    for (const u of [-0.55, 0.55]) { const p = at(V, S, u, 0); drawLimb(c, [p[0], p[1] - 0.012, p[0], p[1] - 0.05], [0.06, 0.06], "#81878a", 41, { tex: null, knobs: false }); }
    drawLimb(c, [-0.33, -0.052, 0.33, -0.052], [0.034, 0.034], "#90969a", 42, { tex: null, knobs: false, hi: 0.4 });
  } else if (look === 0) {
    part(c, (q) => R(q, -0.13, -0.052, 0.26, 0.045, 0.012), { base: "#2f3236", lit: "top", box: [-0.13, -0.05, 0.13, 0], hi: 0.3, lo: 0.3, line: 1 });
  } else { // the door's inner trim and its armrest
    rim(c, V, { ...S, sag: S.sag }, -0.16, 0.05, "#4a453f", -0.9, 0.93);
    part(c, (q) => R(q, 0.06, -0.085, 0.3, 0.05, 0.015), { base: "#5b554b", lit: "top", box: [0.06, -0.085, 0.36, -0.035], hi: 0.3, lo: 0.3, line: 1 });
  }
}
/** The bands round the locked forearm. */
function bands(c: G, look: number, A: Pt, B: Pt): void {
  const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1;
  const n: Pt = [-dy / l, dx / l];
  const col = ["#26282b", "#8d8a80", "#9b8f72"][look]!; // police webbing; seat belt; rope and tape
  for (const t of look === 2 ? [0.2, 0.3, 0.62, 0.72] : [0.24, 0.68]) {
    const x = A[0] + dx * t, y = A[1] + dy * t, w = 0.058;
    drawLimb(c, [x - n[0] * w, y - n[1] * w, x + n[0] * w, y + n[1] * w], look === 2 ? [0.026, 0.026] : [0.045, 0.045], col, 44, { tex: null, knobs: false, hi: 0.3 });
  }
}

// ───────────────────────────── the three people ─────────────────────────────

const gash = (c: G, x0: number, y0: number, x1: number, y1: number, w: number): void => {
  const mx = (x0 + x1) / 2 + (x0 - x1) * 0.12, my = (y0 + y1) / 2;
  const n = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / n * w, ny = (x1 - x0) / n * w;
  soft(c, mx, my, 0.05, n * 0.55, "70,14,11", 0.5, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2);
  fillP(c, smooth([[x0, y0], [mx + nx, my + ny], [x1, y1], [mx - nx, my - ny]]), "#4a0f0c");
  fillP(c, smooth([[mix(x0, mx, 0.4), mix(y0, my, 0.4)], [mx + nx * 0.4, my + ny * 0.4], [mix(x1, mx, 0.4), mix(y1, my, 0.4)], [mx - nx * 0.4, my - ny * 0.4]]), "#260605");
};
/** Bare back: skin, spine and blades. Pale: the soft spot must show from far. */
function bareBack(c: G, p: Path, skin: string, seed: number, x: number, y: number): void {
  part(c, p, { base: tone(skin, 0.08), lit: "radial", box: [x - 0.16, y - 0.14, x + 0.16, y + 0.12], hi: 0.3, lo: 0.4, tex: skinTex(seed, 1.2), rim: 0.1, inner: 0.35, line: 1 });
  clipped(c, p, () => {
    for (const s of [-1, 1]) { soft(c, s * 0.1, y + 0.03, 0.07, 0.055, "255,250,235", 0.22, s * 0.35); soft(c, s * 0.1, y - 0.035, 0.07, 0.03, "30,24,18", 0.4, s * 0.3); }
    soft(c, 0, y - 0.01, 0.03, 0.14, "30,24,18", 0.42);
    for (let i = 0; i < 4; i++) soft(c, 0, y + 0.055 - i * 0.042, 0.016, 0.014, "250,245,228", 0.42);
  });
}
function backView(c: G, look: number, b: number): void {
  const V = L[look] as Look, S = V.seed + 10;
  const T = { w: V.w, f: 0.03, b, wb: V.wb, seed: S };
  if (look === 0) {
    trunk(c, T, V.cloth, clothTex(S, V.stain), () => {
      bareBack(c, smooth([[-0.13, 0.0], [-0.03, -0.012], [0.11, 0.005], [0.15, -0.08], [0.1, -0.17], [0.03, -0.2], [-0.07, -0.18], [-0.15, -0.1]]), V.skin, S + 1, 0, -0.09);
      // what is left of the vest: the shoulder yoke; its back plate tore off
      for (const s of [-1, 1]) part(c, smooth([[s * 0.09, 0.07], [s * 0.2, 0.06], [s * 0.215, -0.02], [s * 0.19, -0.06], [s * 0.135, -0.03]]), { base: "#303338", lit: "radial", box: [s > 0 ? 0.09 : -0.22, -0.06, s > 0 ? 0.22 : -0.09, 0.07], hi: 0.35, lo: 0.45, tex: polyTex(S + 2), line: 1.1 });
      part(c, (q) => R(q, -0.3, b - 0.01, 0.6, 0.055), { base: "#2b2d31", lit: "top", box: [-0.3, b, 0.3, b + 0.05], hi: 0.3, lo: 0.3, tex: polyTex(S + 3), line: 1 });
      wound(c, 0.055, -0.07, 0.036, S + 4); wound(c, -0.06, -0.125, 0.03, S + 5);
      soft(c, 0.055, -0.11, 0.03, 0.06, "70,12,10", 0.6);
    });
    // the plate hangs from its last strap
    drawLimb(c, [-0.17, -0.05, -0.215, -0.14], [0.03, 0.03], "#26282b", S + 6, { tex: null, knobs: false });
    c.save(); c.translate(-0.225, -0.21); c.rotate(-0.38);
    part(c, (q) => R(q, -0.085, -0.1, 0.17, 0.19, 0.03), { base: "#383b41", lit: "radial", box: [-0.085, -0.1, 0.085, 0.09], hi: 0.35, lo: 0.5, tex: polyTex(S + 7), line: 1.3 });
    c.save(); c.translate(0, -0.005); c.rotate(Math.PI); c.scale(0.001, 0.001); c.fillStyle = "rgba(190,194,192,0.75)"; c.font = "700 42px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("POLICE", 0, 0); c.restore();
    c.restore();
  } else if (look === 1) {
    trunk(c, T, tone(V.skin, 0.06), skinTex(S, 1.2), () => {
      // a worn vest: straps over bare shoulders, sweat and rakes down the back
      const p = smooth([[-0.05, -0.05], [0.05, -0.05], [0.085, 0.06], [0.14, 0.06], [0.135, -0.04], [0.2, -0.12], [0.32, -0.16], [0.32, -0.36], [-0.32, -0.36], [-0.32, -0.16], [-0.2, -0.12], [-0.135, -0.04], [-0.14, 0.06], [-0.085, 0.06]]);
      part(c, p, { base: V.cloth, lit: "radial", box: [-0.27, -0.33, 0.27, 0.05], hi: 0.26, lo: 0.5, tex: clothTex(S + 1, V.stain), rim: 0.15, line: 1.1 });
      soft(c, 0, -0.17, 0.05, 0.1, "70,60,40", 0.35);
      for (const s of [-1, 1]) fold(c, s * 0.2, -0.15, s * 0.1, -0.19, s * 0.02, -0.18, 0.02, 0.25);
      for (let i = 0; i < 4; i++) gash(c, -0.115 + i * 0.048, 0.0 - i * 0.012, -0.055 + i * 0.05, -0.17 - (i % 2) * 0.03, 0.009);
      part(c, (q) => R(q, -0.3, b - 0.012, 0.6, 0.04), { base: "#4a3526", lit: "top", box: [-0.3, b, 0.3, b + 0.04], hi: 0.3, lo: 0.3, line: 1 });
    });
  } else {
    trunk(c, T, V.cloth, clothTex(S, V.stain), () => {
      // a sleeveless shirt ripped open from neck to waist
      bareBack(c, smooth([[-0.05, 0.05], [0.055, 0.05], [0.09, -0.02], [0.125, -0.07], [0.09, -0.13], [0.1, -0.19], [0.02, -0.235], [-0.06, -0.19], [-0.045, -0.13], [-0.105, -0.08], [-0.075, -0.01]]), V.skin, S + 1, 0.01, -0.08);
      soaked(c, -0.04, -0.1, 0.045, S + 2, 0.8);
      gash(c, 0.075, -0.01, 0.0, -0.17, 0.013);
      for (const s of [-1, 1]) for (const y of [-0.09, -0.15]) fold(c, s * 0.12, y, s * 0.17, y - 0.02, s * 0.22, y - 0.01, 0.018, 0.25);
    });
    // the neck of a broken bottle, still in there
    c.save(); c.translate(-0.045, -0.095); c.rotate(0.55);
    drawLimb(c, [0, 0, 0, -0.045, 0, -0.085], [0.045, 0.036, 0.026], "#5d6552", S + 5, { tex: null, knobs: false, hi: 0.6 });
    c.restore();
  }
}
function drawHead(c: G, look: number, x: number, y: number, tilt: number): void {
  const V = L[look] as Look, S = V.seed + 80;
  soft(c, x + 0.012, y - 0.03, 0.125, 0.12, "0,0,0", 0.42);
  if (look === 0) skull(c, x, y, 0.102, V.skin, S, tilt, (c, s) => { // service crop, a radio earpiece
    hair(c, (q) => blobPath(q, 0, -s * 0.12, s * 0.86, s * 0.84, S + 1, 0.05, 40), s, "#4b4238", S + 2, (_x, yy) => [0.1, yy < 0 ? -1 : 0.6], 120);
    wound(c, -s * 0.4, -s * 0.35, s * 0.24, S + 3);
    fillP(c, (q) => E(q, s * 0.93, -s * 0.05, s * 0.1, s * 0.13), "#1f2123");
    strokeP(c, (q) => { q.moveTo(s * 0.93, -s * 0.1); q.bezierCurveTo(s * 1.0, -s * 0.6, s * 0.7, -s * 0.8, s * 0.72, -s * 1.25); }, "#2b2d30", 0.009);
  });
  else if (look === 1) skull(c, x, y, 0.106, V.skin, S, tilt, (c, s) => { // a cap worn backwards for work: the peak covers the nape
    part(c, smooth([[-s * 0.7, -s * 0.62], [-s * 0.6, -s * 1.3], [0, -s * 1.52], [s * 0.6, -s * 1.3], [s * 0.7, -s * 0.62], [0, -s * 0.8]]), { base: "#57564e", lit: "radial", box: [-s * 0.7, -s * 1.5, s * 0.7, -s * 0.6], hi: 0.3, lo: 0.5, tex: clothTex(S + 1, "60,40,20"), line: 1.2 });
    const p: Path = (q) => blobPath(q, 0, -s * 0.08, s * 0.93, s * 0.92, S + 2, 0.02, 48);
    part(c, p, { base: "#6d6a5c", lit: "radial", box: [-s, -s, s, s], hi: 0.36, lo: 0.5, tex: clothTex(S + 3, "60,40,20"), rim: 0.35, line: 1.2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; fold(c, 0, -s * 0.08, Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45 - s * 0.08, Math.cos(a) * s * 0.88, Math.sin(a) * s * 0.85 - s * 0.08, 0.01, 0.3); }
    rivet(c, 0, -s * 0.08, 0.012, "#77746a");
  });
  else skull(c, x, y, 0.1, V.skin, S, tilt, (c, s) => { // shaved sides, a bun, the crossed straps of a gas mask whose snout pokes out in front
    hair(c, (q) => { q.moveTo(-s * 0.42, s * 0.62); q.quadraticCurveTo(0, s * 0.85, s * 0.42, s * 0.62); q.quadraticCurveTo(s * 0.62, -s * 0.2, s * 0.35, -s * 0.9); q.lineTo(-s * 0.35, -s * 0.9); q.quadraticCurveTo(-s * 0.62, -s * 0.2, -s * 0.42, s * 0.62); q.closePath(); }, s, "#35302e", S + 1, () => [0, -1], 110);
    for (const k of [-1, 1]) { soft(c, k * s * 0.68, -s * 0.1, s * 0.24, s * 0.6, "50,44,40", 0.55); strokeP(c, (q) => { q.moveTo(k * s * 0.84, s * 0.42); q.quadraticCurveTo(k * s * 0.3, -s * 0.05, 0, -s * 0.22); q.quadraticCurveTo(-k * s * 0.4, -s * 0.45, -k * s * 0.66, -s * 0.74); }, "#8a8472", 0.016); }
    part(c, (q) => blobPath(q, 0, -s * 0.72, s * 0.38, s * 0.34, S + 2, 0.08, 30), { base: "#3f3834", lit: "radial", box: [-s * 0.4, -s * 1.1, s * 0.4, -s * 0.4], hi: 0.4, lo: 0.5, line: 1.1 });
    part(c, smooth([[-s * 0.7, s * 0.52], [0, s * 0.72], [s * 0.7, s * 0.52], [s * 0.5, s * 1.02], [0, s * 1.16], [-s * 0.5, s * 1.02]]), { base: "#46484a", lit: "radial", box: [-s * 0.7, s * 0.5, s * 0.7, s * 1.2], hi: 0.35, lo: 0.4, line: 1.1 });
    for (const k of [-1, 1]) part(c, (q) => E(q, k * s * 0.58, s * 1.02, s * 0.3, s * 0.2, k * -0.5), { base: "#77746a", lit: "radial", box: [k * s * 0.6 - 0.03, s * 0.8, k * s * 0.6 + 0.03, s * 1.25], hi: 0.35, lo: 0.4, line: 1 });
  });
}
/** Lying on his back: the face, seen for the first time (head towards −y). */
function faceUp(c: G, look: number, x: number, y: number, tilt: number): void {
  const V = L[look] as Look, S = V.seed + 90, s = 0.1;
  c.save(); c.translate(x, y); c.rotate(Math.PI + tilt); // now +y is the crown
  const cover = ["#4b4238", "#6d6a5c", "#35302e"][look]!;
  part(c, (q) => blobPath(q, 0, s * 0.35, s * 0.92, s * 0.98, S, 0.05, 40), { base: cover, lit: "radial", box: [-s, -s * 0.6, s, s * 1.3], hi: 0.3, lo: 0.5, tex: clothTex(S, V.stain), line: 1.2 });
  for (const k of [-1, 1]) part(c, (q) => E(q, k * s * 0.84, -s * 0.05, s * 0.13, s * 0.24), { base: tone(V.skin, -0.08), lit: "radial", box: [-s, -s, s, s], line: 0.9 });
  part(c, smooth([[0, s * 0.85], [s * 0.62, s * 0.62], [s * 0.78, s * 0.05], [s * 0.6, -s * 0.72], [0, -s * 1.12], [-s * 0.6, -s * 0.72], [-s * 0.78, s * 0.05], [-s * 0.62, s * 0.62]]), { base: V.skin, lit: "radial", box: [-s * 0.8, -s * 1.1, s * 0.8, s * 0.9], hi: 0.34, lo: 0.45, tex: skinTex(S, 1.2), line: 1.1 });
  for (const k of [-1, 1]) { soft(c, k * s * 0.34, s * 0.08, s * 0.28, s * 0.22, "20,14,12", 0.9); soft(c, k * s * 0.34, s * 0.07, s * 0.08, s * 0.06, "200,196,180", 0.7); strokeP(c, (q) => { q.moveTo(k * s * 0.12, s * 0.3); q.lineTo(k * s * 0.56, s * 0.34); }, "rgba(40,30,24,0.55)", 0.01); }
  if (look === 2) {
    part(c, smooth([[-s * 0.55, -s * 0.2], [0, s * 0.02], [s * 0.55, -s * 0.2], [s * 0.5, -s * 0.85], [0, -s * 1.1], [-s * 0.5, -s * 0.85]]), { base: "#46484a", lit: "radial", box: [-s * 0.6, -s * 1.1, s * 0.6, 0], hi: 0.35, lo: 0.4, line: 1.1 });
    for (const k of [-1, 1]) part(c, (q) => E(q, k * s * 0.52, -s * 0.68, s * 0.28, s * 0.28), { base: "#77746a", lit: "radial", box: [k * s * 0.52 - 0.03, -s, k * s * 0.52 + 0.03, -s * 0.4], hi: 0.35, lo: 0.4, line: 1 });
  } else {
    soft(c, 0, -s * 0.14, s * 0.1, s * 0.26, "255,250,235", 0.3); soft(c, 0, -s * 0.34, s * 0.16, s * 0.08, "20,14,12", 0.6);
    fillP(c, (q) => blobPath(q, 0, -s * 0.66, s * 0.26, s * 0.17, S + 1, 0.12, 24), "#260b09");
    soft(c, s * 0.1, -s * 0.85, s * 0.3, s * 0.2, "70,12,10", 0.6);
  }
  c.restore();
}
function frontView(c: G, look: number, y: number, len: number): void {
  const V = L[look] as Look, S = V.seed + 60;
  c.save(); c.translate(0, y); c.rotate(Math.PI);
  trunk(c, { w: V.w, f: 0, b: -len, wb: V.wb, seed: S }, look === 1 ? tone(V.skin, 0.04) : V.cloth, look === 1 ? skinTex(S, 1) : clothTex(S, V.stain), () => {
    if (look === 0) { // the vest's front panel, pouches
      part(c, (q) => R(q, -0.17, -len + 0.06, 0.34, len - 0.09, 0.04), { base: "#32353a", lit: "radial", box: [-0.17, -len, 0.17, 0], hi: 0.35, lo: 0.5, tex: polyTex(S + 1), line: 1.2 });
      for (const x of [-0.09, 0.02, 0.1]) part(c, (q) => R(q, x - 0.035, -len + 0.09, 0.065, 0.09, 0.012), { base: "#3e4147", lit: "top", box: [x - 0.035, -len + 0.09, x + 0.03, -len + 0.18], hi: 0.3, lo: 0.35, line: 1 });
    } else if (look === 1) part(c, smooth([[-0.06, -0.1], [0.06, -0.1], [0.1, 0.05], [0.15, 0.04], [0.16, -0.07], [0.32, -0.16], [0.32, -len - 0.05], [-0.32, -len - 0.05], [-0.32, -0.16], [-0.16, -0.07], [-0.15, 0.04], [-0.1, 0.05]]), { base: V.cloth, lit: "radial", box: [-0.27, -len, 0.27, 0.05], hi: 0.28, lo: 0.5, tex: clothTex(S + 1, V.stain), line: 1.1 });
    soft(c, 0.05, -len * 0.55, 0.12, 0.09, "56,12,10", 0.5);
  });
  c.restore();
}

// ───────────────────────────── poses ─────────────────────────────

interface Pose { sy: number; srot: number; sx: number; dy: number; lean: number; hy: number; tilt: number; legs: { ph: number; stride: number }; W: Pt; El: Pt }
function poseOf(pose: string, k: number): Pose {
  const s = Math.sin(k * TAU);
  const p: Pose = { sy: 0.33, srot: 0, sx: 0, dy: 0, lean: 0, hy: 0.06, tilt: 0, legs: { ph: 0.03, stride: 0.14 }, El: [-0.3, 0.09], W: [-0.27, 0.22] };
  if (pose === "walk") { // the shield never swings: only the legs, the back and the free arm walk
    p.legs = { ph: k, stride: 0.2 }; p.lean = s * 0.07; p.dy = 0.01 * Math.sin(2 * k * TAU); p.tilt = s * 0.07 - 0.06; p.srot = s * 0.012; p.sy += 0.006 * Math.sin(2 * k * TAU);
    p.El = [-0.315, 0.05 - s * 0.055]; p.W = [-0.3, 0.17 - s * 0.1];
  } else if (pose === "block") { // knocked back a little, chin down behind the rim, shoulder in
    const r = 1 - k; p.sy = 0.33 - 0.035 * r; p.srot = 0.03 * r; p.dy = 0.015 + 0.02 * k; p.lean = 0.12; p.hy = 0.085; p.tilt = -0.18; p.legs = { ph: 0.75, stride: 0.2 }; p.El = [-0.29, 0.14]; p.W = [-0.17, 0.21];
  } else if (pose === "shove") { // pulls the wall in (0–0.5), then everything goes forward at once
    const wind = Math.sin(clamp01(k / 0.56) * Math.PI / 2) * (1 - span(k, 0.5, 0.8)), hit = span(k, 0.5, 0.8);
    p.sy = 0.33 - 0.125 * wind + 0.18 * hit; p.dy = -0.1 * wind + 0.1 * hit; p.lean = -0.3 * wind + 0.12 * hit; p.hy = 0.055 + 0.035 * hit; p.tilt = 0.1 * wind; p.legs = { ph: 0.75, stride: 0.13 + 0.12 * hit }; p.El = [-0.31 - 0.03 * wind, 0.03 - 0.08 * wind + 0.12 * hit]; p.W = [-0.31, 0.12 - 0.17 * wind + 0.22 * hit];
  } else if (pose === "hurt") { // hit in the back: he arches, the free arm flies back, the shield still faces front
    const e = Math.sin(clamp01(0.35 + k * 0.65) * Math.PI * 0.62); p.dy = 0.05 * e; p.lean = 0.2 * e; p.hy = 0.06 - 0.055 * e; p.tilt = 0.4 * e; p.srot = -0.035 * e; p.El = [-0.35, -0.02 - 0.08 * e]; p.W = [-0.41, 0.06 - 0.24 * e]; p.legs = { ph: 0.25, stride: 0.12 };
  }
  return p;
}
function death(c: G, look: number, k: number): void {
  const V = L[look] as Look, S0 = V.seed;
  const e = ease(k);
  const front = k >= 0.45;
  // the legs give way, he sits, lies back; the locked arm brings the shield down on top of him
  const S: Sh = { y: mix(0.33, -0.27, span(k, 0.1, 1)), d: mix(V.D, V.H, span(k, 0.15, 0.95)), sag: V.sag * (1 - span(k, 0.2, 0.9)), rot: 0.07 * e, x: 0.02 * e };
  const sh = mix(0.0, -0.29, span(k, 0.1, 0.9)); // shoulders
  const hip = mix(-0.2, 0.1, span(k, 0.1, 0.8));
  layer(c, "blood", (c) => { const b = span(k, 0.55, 1); if (b > 0) { fillP(c, (q) => blobPath(q, -0.05, -0.2, 0.47 * b, 0.36 * b, S0 + 1, 0.3, 48), "rgba(38,9,8,0.85)"); fillP(c, (q) => blobPath(q, -0.04, -0.2, 0.33 * b, 0.25 * b, S0 + 2, 0.3, 40), "rgba(25,5,5,0.85)"); } });
  layer(c, "legs", (c) => {
    const l = span(k, 0.15, 0.9), col = { pants: V.pants, shoe: V.shoe, stain: V.stain, seed: S0 + 40 };
    leg(c, [-0.09, hip], [mix(-0.12, -0.24, l), hip + mix(0.03, 0.27, l)], [mix(-0.1, -0.17, l), hip + mix(-0.1, 0.56, l)], Math.PI / 2 + 0.55 * l, col);
    leg(c, [0.09, hip], [mix(0.12, 0.19, l), hip + mix(0.1, 0.3, l)], [mix(0.1, 0.24, l), hip + mix(0.05, 0.6, l)], Math.PI / 2 - 0.5 * l, { ...col, seed: S0 + 47 });
  });
  const o = { skin: V.skin, cloth: V.cloth, stain: V.stain, cuff: look === 0 ? 0.45 : 0, roll: look === 0 };
  layer(c, "free arm", (c) => {
    const El: Pt = [mix(-0.35, -0.47, e), mix(0, -0.36, e)], W: Pt = [mix(-0.4, -0.64, e), mix(-0.06, -0.2, e)];
    arm(c, [-(V.w - 0.05), sh], El, W, { ...o, seed: S0 + 20, ...(look === 1 ? { cloth: V.skin, tex: skinTex(S0 + 21, 1) } : {}) });
    grip(c, W, Math.atan2(W[1] - El[1], W[0] - El[0]), -1, V.skin, S0 + 30, 1, 0.3);
  });
  layer(c, "trunk", (c) => { if (front) frontView(c, look, sh - 0.04, Math.max(0.24, hip - sh + 0.1)); else { c.save(); c.translate(0, sh); backView(c, look, -0.26); c.restore(); } });
  layer(c, "head", (c) => { if (front) faceUp(c, look, -0.02, sh - 0.15, 0.32 * e); else drawHead(c, look, 0, sh + 0.07 - 0.12 * (k / 0.45), 0.3); });
  const El: Pt = [mix(0.29, V.W + 0.045, e), mix(0.12, -0.13, e)], W: Pt = [0.03, S.y + mix(-0.085, 0.24, e)];
  layer(c, "locked arm", (c) => {
    arm(c, [V.w - 0.05, sh], El, W, { ...o, seed: S0 + 25, ...(look === 1 ? { cloth: V.skin, tex: skinTex(S0 + 26, 1) } : {}) });
    grip(c, W, Math.atan2(W[1] - El[1], W[0] - El[0]), 1, V.skin, S0 + 33, 1, 0.9);
  });
  layer(c, "bands", (c) => bands(c, look, El, W));
  layer(c, "shield", (c) => { c.save(); c.translate(S.x, S.y); c.rotate(S.rot); if (k < 0.2) fittings(c, look, V, S); soft(c, 0.01, S.d * 0.5, V.W * 1.12, S.d * 0.66, "0,0,0", 0.3 * e); SHIELD[look]!(c, V, S); c.restore(); });
}

export const zombie: Zombie = {
  id: "riot", name: "Riot zombie",
  idea: "Died holding the line, the shield arm locked in place.",
  sees: "A thick curved bar wider than the body, always between you and it. Behind the bar: a normal-size body with a pale, torn-open back.",
  does: "150 HP. The shield stops every bullet from the front. Fire, explosions, melee and shots from the sides and behind hurt it as usual. At most 4 alive, from wave 6.",
  radiusM: 0.35, extentM: 0.92,
  looks: [
    { code: "RZ-A", name: "The officer", note: "A clear police shield with bullet stars: you see the street through it. No helmet, the vest's back plate torn loose and hanging. Bitten in the back. Not the riot-cop Brute: half its size, and the shield is in front." },
    { code: "RZ-B", name: "The father", note: "Tore the door off his car and stood behind it, arm belted in. Wing mirror, broken window, bullet holes. Vest, cap turned backwards, claw marks down his back. The thickest shield." },
    { code: "RZ-C", name: "The protester", note: "The other side of the line: a brown road sign tied to her arm with rope. Gas mask, shaved sides, shirt ripped open, a broken bottle in her back. The straightest, thinnest shield, one corner folded." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving. The shield does not swing: the arm is locked", frames: 10, loop: true },
    { id: "block", label: "Block", when: "A bullet hits the shield: knocked back 3 cm, chin down", frames: 3 },
    { id: "shove", label: "Shove", when: "Its hit: pulls the shield in (warning), then rams it forward", frames: 6 },
    { id: "hurt", label: "Hit from behind", when: "Any hit that gets round the shield: arches, still facing front", frames: 3 },
    { id: "death", label: "Death", when: "Falls on its back; the locked arm lays the shield over it", frames: 5 },
  ],
  elements: {
    blood: "Only in the death, from the back it died of. On the ground, under everything.",
    legs: "One foot braced behind: he is still pushing. Lowest part of the body.",
    "free arm": "The only arm that still moves. Kept behind the shield. Under the shoulder.",
    "locked arm": "Bent across the chest and stiff: the same shape in every pose, even dead. Under the shoulder, behind the shield.",
    bands: "What ties the arm in: police webbing, a seat belt, rope. They go over the forearm.",
    shield: "The idea itself. Its top leans on him, so from above you see the bright top edge, then a strip of the front. Its top is at head height, so it is above the arms. It has dents and bullet holes, never wounds or veins.",
    trunk: "He was killed from behind, so that is where he is torn open: pale skin and wounds say \"shoot here\". Above the arms.",
    head: "Chin down behind the edge. The highest part when he stands; in the death it lies past the shield's top edge.",
  },
  actions: [
    {
      id: "front", name: "Bullets from the front", seconds: 3.2, view: [3.0, 1.6],
      goal: "\"Shooting this does nothing\": every bullet ends in a spark on the bar and it keeps coming.",
      keys: [[0.3, "comes at you, shield first"], [1.02, "sparks: no damage"], [2.0, "still coming"], [2.8, "close, you must move"]],
      parts: [["Shield", "stays square to you, jumps 3 cm per hit"], ["Head", "ducks behind the edge"], ["Legs", "slow, never stop (1.1 m/s in this sketch)"], ["Game", "pale sparks and a bounce line, no blood, no hit flash"]],
      stage: frontStage, over: frontOver,
    },
    {
      id: "flank", name: "One pins it, one flanks", seconds: 4.6, view: [3.0, 1.9],
      goal: "\"Get behind it\": the same bullets that did nothing now tear it up.",
      keys: [[0.34, "one holds its attention"], [1.5, "the other walks round"], [2.37, "shots in the open back hurt"], [3.45, "150 HP gone"], [4.3, "the shield comes down on it"]],
      parts: [["Shield", "keeps facing the first player"], ["Trunk", "arches at each hit from behind"], ["Free arm", "flies back"], ["Game", "blood only on the back side, sparks only on the front"]],
      stage: flankStage, under: flankUnder, over: flankOver,
    },
    {
      id: "shove", name: "Shove", seconds: 2.2, view: [2.4, 1.4],
      goal: "\"It pulls back, so step back\": a short warning, then the whole wall hits you.",
      keys: [[0.2, "in reach"], [0.75, "warning: shield pulled in"], [0.95, "rams"], [1.7, "back to walking"]],
      parts: [["Shield", "in for 0.5 s, out in 0.1 s"], ["Trunk", "coils, then lunges at the same moment"], ["Legs", "back foot pushes"], ["Game", "dust at the feet after the hit; you are knocked back"]],
      stage: shoveStage, under: shoveUnder,
    },
    {
      id: "fire", name: "Fire ignores the shield", seconds: 4, view: [3.0, 1.6],
      goal: "\"It can't block the ground\": it walks in behind its shield and burns from below.",
      keys: [[0.4, "fire on the road"], [1.3, "steps in, starts to burn"], [2.3, "burning, shield useless"], [3.8, "dead under its shield"]],
      parts: [["Legs", "keep walking into it"], ["Trunk", "jerks while it burns"], ["Shield", "does not burn, still faces you, falls last"], ["Game", "flames on the body, not on the shield. A grenade works the same way"]],
      stage: fireStage, under: fireUnder, over: fireOver,
    },
  ],
  notes: [
    "Needs a new rule in the game: where a bullet comes from. Suggested: the shield covers 60° to each side of straight ahead.",
    "Needs a slow turn (suggested 90° per second), or a player alone can never get round it.",
    "Damage, speed and the 0.5 s shove warning are my sketch: only the 150 HP and the shield rule are decided.",
    "RZ-A's clear shield is the hardest to see on a dark street. Its bright top edge does most of the work.",
    "The dead picture hides most of the body under the shield, on purpose. It must not stop bullets any more.",
  ],
  draw(c, look, pose, k) {
    if (pose === "death") { death(c, look, k); return; }
    const V = L[look] as Look, S0 = V.seed;
    const P = poseOf(pose, k);
    const S: Sh = { y: P.sy, d: V.D, sag: V.sag, rot: P.srot, x: P.sx };
    const o = { skin: V.skin, cloth: V.cloth, stain: V.stain, cuff: look === 0 ? 0.45 : 0, roll: look === 0 };
    const bare = (n: number) => (look === 1 ? { cloth: V.skin, tex: skinTex(n, 1) } : {}); // vest: bare shoulders
    const sx = (V.w - 0.05) * Math.cos(P.lean), sy = (V.w - 0.05) * Math.sin(P.lean);
    layer(c, "legs", (c) => walkLegs(c, P.legs.ph, P.legs.stride, -0.18 + P.dy, { pants: V.pants, shoe: V.shoe, stain: V.stain, seed: S0 + 40 }, 0.12));
    layer(c, "free arm", (c) => {
      arm(c, [-sx, -0.03 + P.dy - sy], P.El, P.W, { ...o, seed: S0 + 20, ...bare(S0 + 21) });
      const a = Math.atan2(P.W[1] - P.El[1], P.W[0] - P.El[0]);
      grip(c, P.W, a, -1, V.skin, S0 + 30, 1.05, 0.45);
    });
    const El: Pt = [0.31, P.sy - 0.2], W: Pt = [0.06, P.sy - 0.082];
    layer(c, "locked arm", (c) => {
      arm(c, [sx, -0.03 + P.dy + sy], El, W, { ...o, seed: S0 + 25, ...bare(S0 + 26) });
      grip(c, W, Math.atan2(W[1] - El[1], W[0] - El[0]), 1, V.skin, S0 + 33, 1.05, 0.9);
    });
    layer(c, "bands", (c) => bands(c, look, El, W));
    layer(c, "shield", (c) => { c.save(); c.translate(S.x, S.y); c.rotate(S.rot); fittings(c, look, V, S); SHIELD[look]!(c, V, S); c.restore(); });
    layer(c, "trunk", (c) => { c.save(); c.translate(0, P.dy); c.rotate(P.lean); backView(c, look, -0.26); c.restore(); });
    layer(c, "head", (c) => drawHead(c, look, -Math.sin(P.lean) * 0.05, P.hy + P.dy + 0.03, P.tilt));
  },
};

// ───────────────────────────── the actions (stage metres: +x right, +y down) ─────────────────────────────

const rnd = (n: number): number => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
function tracer(g: G, x0: number, y0: number, x1: number, y1: number, a: number): void {
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.strokeStyle = "#ffe9b8"; g.lineWidth = 0.025; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.fillStyle = "#fff2cf"; g.beginPath(); g.arc(x0, y0, 0.08, 0, TAU); g.fill(); g.restore();
}
/** Index and age of the current shot of a burst. */
const shotAt = (t: number, from: number, to: number, every: number): readonly [number, number] | null => (t < from || t > to ? null : [Math.floor((t - from) / every), (t - from) % every]);
/** A bullet stopped by the shield: a white-hot point, streaks thrown back, one bounce line. */
function spark(g: G, x: number, y: number, dir: number, age: number, n: number): void {
  const a = clamp01(1 - age / 0.16);
  if (a <= 0) return;
  g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
  const q = g.createRadialGradient(x, y, 0, x, y, 0.26); q.addColorStop(0, `rgba(255,244,214,${0.85 * a})`); q.addColorStop(1, "rgba(255,220,160,0)"); g.fillStyle = q; g.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
  for (let i = 0; i < 8; i++) {
    const w = dir + (rnd(n * 9 + i) - 0.5) * 2.5, l = 0.14 + rnd(n * 5 + i) * 0.34, s = 0.04 + age * 2.4;
    g.strokeStyle = `rgba(255,238,200,${a})`; g.lineWidth = 0.018; g.beginPath(); g.moveTo(x + Math.cos(w) * s, y + Math.sin(w) * s); g.lineTo(x + Math.cos(w) * (s + l), y + Math.sin(w) * (s + l)); g.stroke();
  }
  const b = dir + (n % 2 ? 0.75 : -0.75); g.strokeStyle = `rgba(255,233,184,${a * 0.5})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 1.1, y + Math.sin(b) * 1.1); g.stroke();
  g.restore();
}
function spray(g: G, x: number, y: number, dir: number, age: number, n: number): void {
  const a = clamp01(1 - age / 0.22);
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.fillStyle = "#5a100c";
  for (let i = 0; i < 9; i++) { const w = dir + (rnd(n * 7 + i) - 0.5) * 1.4, d = 0.05 + age * (1 + rnd(n + i) * 2.2); g.beginPath(); g.ellipse(x + Math.cos(w) * d, y + Math.sin(w) * d, 0.05 - i * 0.003, 0.028, w, 0, TAU); g.fill(); }
  g.restore();
}
const puddle = (g: G, x: number, y: number, r: number, a: number, col: string): void => { if (a <= 0 || r <= 0.01) return; g.save(); g.globalAlpha = a; g.fillStyle = col; g.beginPath(); blobPath(g, x, y, r, r * 0.8, 17, 0.3); g.fill(); g.restore(); };

const fx = (t: number): number => -2.3 + 1.1 * t;
const fShot = (t: number) => shotAt(t, 0.7, 2.75, 0.16);
function frontStage(t: number): Sprite[] {
  const s = fShot(t);
  return [{ frame: s ? "block" : "walk", x: fx(t), y: 0.05, rot: 0, k: s ? s[1] / 0.16 : t * 0.9 }, { frame: "ref:survivor", x: 2.3, y: 0.05, rot: Math.PI }];
}
function frontOver(g: G, t: number): void {
  const s = fShot(t);
  if (!s) return;
  const y = 0.05 + (rnd(s[0]) - 0.5) * 0.42, x = fx(t) + 0.49;
  tracer(g, 1.55, 0.05, x, y, clamp01(1 - s[1] / 0.07));
  spark(g, x, y, 0, s[1], s[0]);
}

const ZX = 0.2, ZY = -0.1;
/** The second player's walk round to the back. */
function flanker(t: number): readonly [number, number, number] {
  const a = mix(0.35, Math.PI * 0.86, ramp(t, 0.2, 2.1)), r = mix(2.3, 1.95, ramp(t, 0.2, 2.1));
  const x = ZX + Math.cos(a) * r, y = ZY + Math.sin(a) * r * 0.82;
  return [x, y, Math.atan2(ZY - y, ZX - x)];
}
const back = (t: number) => shotAt(t, 2.35, 3.2, 0.17);
const pin = (t: number) => shotAt(t, 0.3, 2.2, 0.21);
function flankStage(t: number): Sprite[] {
  const [x, y, r] = flanker(t);
  const s = back(t), b = pin(t);
  const z: Sprite = t >= 3.2 ? { frame: "death", x: ZX, y: ZY, rot: -0.22, k: (t - 3.2) / 0.75 } : s ? { frame: "hurt", x: ZX, y: ZY, rot: -0.22, k: 1 - s[1] / 0.17 } : { frame: b ? "block" : "walk", x: ZX, y: ZY, rot: -0.22, k: b ? b[1] / 0.21 : 0.03 };
  return [{ frame: "ref:survivor", x: 2.35, y: -0.6, rot: Math.PI - 0.23 }, { frame: "ref:survivor", x, y, rot: r }, z];
}
function flankUnder(g: G, t: number): void { puddle(g, ZX - 0.35, ZY + 0.25, 0.2 * ramp(t, 2.4, 3.2), 0.75, "#1c0807"); }
function flankOver(g: G, t: number): void {
  const b = pin(t);
  if (b) { const o = (rnd(b[0] + 3) - 0.5) * 0.4, x = ZX + 0.47, y = ZY - 0.12 + o; tracer(g, 1.63, -0.43, x, y, clamp01(1 - b[1] / 0.07)); spark(g, x, y, -0.22, b[1], b[0]); }
  const s = back(t);
  if (s) { const [x, y, r] = flanker(t); tracer(g, x + Math.cos(r) * 0.75, y + Math.sin(r) * 0.75, ZX - 0.12, ZY + 0.04, clamp01(1 - s[1] / 0.07)); spray(g, ZX - 0.16, ZY + 0.06, r + Math.PI, s[1], s[0]); }
}

const shoveK = (t: number): number => (t < 0.35 ? -1 : t < 0.85 ? ((t - 0.35) / 0.5) * 0.5 : Math.min(1, 0.5 + ((t - 0.85) / 0.1) * 0.5));
function shoveStage(t: number): Sprite[] {
  const k = shoveK(t);
  const hit = ramp(t, 0.88, 1.15);
  const z: Sprite = k < 0 ? { frame: "walk", x: -0.75 + t * 0.6, y: 0, k: t * 0.9 } : t < 1.4 ? { frame: "shove", x: -0.54, y: 0, k } : { frame: "walk", x: -0.54 + (t - 1.4) * 1.0, y: 0, k: (t - 1.4) * 0.9 };
  return [{ frame: "ref:survivor", x: 1.0 + 0.85 * hit, y: 0, rot: Math.PI + 0.3 * hit * (1 - ramp(t, 1.3, 1.7)) }, z];
}
function shoveUnder(g: G, t: number): void {
  const u = clamp01((t - 0.92) / 0.6);
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < 9; i++) { const a = (i / 9 - 0.5) * 2.4, d = 0.15 + u * 0.5 * (0.6 + rnd(i)), x = 0.05 + Math.cos(a) * d, y = Math.sin(a) * d, r = 0.1 + u * 0.14; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(140,132,118,${0.35 * (1 - u)})`); q.addColorStop(1, "rgba(140,132,118,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
}

const FIRE: Pt = [0.35, 0.05];
const fireX = (t: number): number => -2.2 + 1.1 * Math.min(t, 2.35);
function fireStage(t: number): Sprite[] {
  const x = fireX(t);
  const z: Sprite = t >= 2.95 ? { frame: "death", x, y: 0.05, k: (t - 2.95) / 0.7 } : t > 1.5 && (t * 1.6) % 1 < 0.4 ? { frame: "hurt", x, y: 0.05, k: ((t * 1.6) % 1) / 0.4 } : { frame: "walk", x, y: 0.05, k: t * 0.9 };
  return [{ frame: "ref:survivor", x: 2.45, y: 0.05, rot: Math.PI }, z];
}
/** One tongue of flame, dark orange to pale. */
function flame(g: G, x: number, y: number, s: number, t: number, n: number, a: number): void {
  const f = (t * (1.6 + rnd(n) * 0.8) + rnd(n + 40)) % 1;
  const px0 = x + Math.sin(t * 7 + n * 2) * 0.03, py = y - f * 0.1, r = s * (0.55 + 0.6 * Math.sin(f * Math.PI));
  g.save(); g.globalCompositeOperation = "lighter";
  const q = g.createRadialGradient(px0, py, 0, px0, py, r); const b = a * Math.sin(f * Math.PI);
  q.addColorStop(0, `rgba(255,214,140,${0.6 * b})`); q.addColorStop(0.35, `rgba(236,120,34,${0.45 * b})`); q.addColorStop(1, "rgba(150,40,10,0)");
  g.fillStyle = q; g.fillRect(px0 - r, py - r, 2 * r, 2 * r); g.restore();
}
function fireUnder(g: G, t: number): void {
  puddle(g, FIRE[0], FIRE[1], 0.95, 0.75, "#100d0b");
  const out = 1 - ramp(t, 3.3, 4) * 0.6;
  for (let i = 0; i < 64; i++) { const a = i * 2.4 + rnd(i) * 1.2, d = Math.sqrt((i + 0.5) / 64); flame(g, FIRE[0] + Math.cos(a) * d * 0.78, FIRE[1] + Math.sin(a) * d * 0.62, 0.15 + rnd(i + 7) * 0.2, t, i, out * 0.75); }
}
function fireOver(g: G, t: number): void {
  const x = fireX(t);
  const a = ramp(t, 1.15, 1.6) * (1 - ramp(t, 3.4, 4));
  const e = ramp(t, 2.95, 3.6);
  for (let i = 0; i < 10; i++) flame(g, x + mix(-0.16 + (rnd(i) - 0.5) * 0.34, -0.38 + (rnd(i) - 0.5) * 0.24, e), 0.05 + (rnd(i + 20) - 0.5) * 0.5, 0.17, t, i + 60, a);
}
