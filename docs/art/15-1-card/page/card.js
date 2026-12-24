// Story 15.1: three looks for the "new zombie" card, drawn over real build-phase frames of the game. All sizes in CSS px.
// drawCard(g, look, W, type, t, moves) is the spec: t = seconds since the card appeared.
const IN = 0.25, HOLD = 6, OUT = 0.3;
const RED = "#e0402e", H1 = { face: "rgba(17,19,22,0.80)", a: "#6b727b", b: "#262a2f", tick: "#a7aeb6", label: "#9ba4ae", white: "#f2f4f6", sub: "#d5dade" };
const Z = {
  screamer: { name: "SCREAMER", line: "Its scream makes the horde run. Kill it first.", wave: 4, walk: 10, act: [[0.35, 10], [0.55, 11], [0.95, 12]], still: 12 },
  riot: { name: "RIOT ZOMBIE", line: "Its shield stops bullets. Get round it.", wave: 7, walk: 10, act: [[0.4, 10], [0.35, 11], [0.8, 12]], still: 0 },
  lineman: { name: "LINEMAN", line: "Turns off turrets and lights. Kill it far away.", wave: 7, walk: 8, act: [], still: 0 },
};
const IMG = {}; let FR = {};
const F = (px, w = 500) => `${w} ${px}px Oswald, "Arial Narrow", system-ui, sans-serif`;
const ACT_AT = 1.8;

function frameAt(type, t, moves) {
  const z = Z[type];
  if (!moves) return 0;
  let a = t - ACT_AT;
  if (a >= 0) for (const [d, f] of z.act) { if (a < d) return f; a -= d; }
  return Math.floor(((t * 0.9) % 1) * z.walk);
}
/** The zombie from above, walking down the screen, `ppm` px per metre, middle at (x, y). */
function zombie(g, type, f, x, y, ppm) {
  const { n, m } = FR[type], s = m * ppm;
  g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = ppm * 0.12; g.shadowOffsetX = ppm * 0.09; g.shadowOffsetY = ppm * 0.13;
  g.imageSmoothingQuality = "high"; g.drawImage(IMG[type], f * n, 0, n, n, x - s / 2, y - s / 2, s, s); g.restore();
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function text(g, s, x, y, font, col, sp = 0, align = "left") {
  g.font = font; g.letterSpacing = sp + "px"; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillStyle = col; g.fillText(s, x + (align === "center" ? sp / 2 : 0), y); g.letterSpacing = "0px";
}
function wrap(g, s, font, w) {
  g.font = font; const out = [""];
  // break after the first sentence when it fits: what it does / how to beat it
  const [a, b] = s.split(/(?<=\.) /);
  if (b && g.measureText(a).width <= w && g.measureText(b).width <= w) return [a, b];
  for (const word of s.split(" ")) { const l = out.at(-1), n = l ? l + " " + word : word; if (g.measureText(n).width > w && l) out.push(word); else out[out.length - 1] = n; }
  return out;
}
/** The HUD's own plate (Story 9.7a). */
function plate(g, x, y, w, h) {
  g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 6; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2; rr(g, x, y, w, h, 4); g.fillStyle = H1.face; g.fill(); g.restore();
  const f = g.createLinearGradient(x, y, x + w, y + h); f.addColorStop(0, H1.a); f.addColorStop(1, H1.b); rr(g, x + .5, y + .5, w - 1, h - 1, 4); g.strokeStyle = f; g.lineWidth = 1.4; g.stroke();
  g.strokeStyle = H1.tick; g.lineWidth = 1.5; g.lineCap = "square"; g.beginPath(); g.moveTo(x + 1, y + 8); g.lineTo(x + 1, y + 1); g.lineTo(x + 8, y + 1); g.moveTo(x + w - 1, y + h - 8); g.lineTo(x + w - 1, y + h - 1); g.lineTo(x + w - 8, y + h - 1); g.stroke();
}
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
/** Lit asphalt behind the picture. */
function ground(g, x, y, w, h, bright) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bright ? "#4b4f52" : "#2b3035"; g.fillRect(x, y, w, h);
  const r = seeded(7); for (let i = 0; i < w * h / 26; i++) { g.fillStyle = r() < .5 ? "rgba(150,158,164,.13)" : "rgba(0,0,0,.2)"; g.fillRect(x + r() * w, y + r() * h, 1.2, 1.2); }
  const l = g.createRadialGradient(x + w * .36, y + h * .3, 4, x + w * .5, y + h * .5, w * .78); l.addColorStop(0, "rgba(205,216,226,.34)"); l.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = l; g.fillRect(x, y, w, h); g.restore();
}

/** The HUD is drawn above the dark glow, as in the game: HP, money and wave plates back from the frame. */
function hudOver(g, W) {
  for (const [x, y, w, h] of [[14, 13, 204, 41], [14, 58, 60, 25], [W < 700 ? 223 : W / 2 - 72, 8, 146, 28]]) g.drawImage(IMG[W], x * 2, y * 2, w * 2, h * 2, x, y, w, h);
}
const LOOKS = {
  /** Field plate: the banner's plate with a window on the zombie, under the wave line. */
  A(g, W, type, t, moves, wave) {
    const z = Z[type], tw0 = W < 700 ? 206 : 226, h = 88, bay = 88, font = F(15, 400);
    const lines = wrap(g, z.line, font, tw0), tw = Math.max(150, ...lines.map((l) => (g.font = font, g.measureText(l).width)));
    const w = bay + 14 + tw + 16, x = W / 2 - w / 2, y = W < 700 ? 55 : 46;
    plate(g, x, y, w, h);
    ground(g, x + 4, y + 4, bay - 4, h - 8);
    g.save(); g.beginPath(); g.rect(x + 4, y + 4, bay - 4, h - 8); g.clip(); zombie(g, type, frameAt(type, t, moves), x + 2 + bay / 2, y + h / 2 + (type === "riot" ? -5 : 6), type === "riot" ? 78 : 80); g.restore();
    g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1; g.strokeRect(x + 4.5, y + 4.5, bay - 5, h - 9);
    const tx = x + bay + 13;
    text(g, `NEW ZOMBIE · WAVE ${wave}`, tx, y + 18, F(13, 500), H1.label, 1.2);
    text(g, z.name, tx, y + 41, F(22, 600), H1.white, 2);
    lines.forEach((l, i) => text(g, l, tx, y + 60 + i * 17, font, H1.sub));
    const left = Math.max(0, 1 - Math.max(0, t - IN) / HOLD); g.fillStyle = "rgba(224,64,46,.25)"; g.fillRect(tx, y + h - 6, w - bay - 29, 2); g.fillStyle = RED; g.fillRect(tx, y + h - 6, (w - bay - 29) * left, 2);
    return { x, y, w, h };
  },
  /** Street notice: a paper alert someone taped up, on the right, clear of the survivor. */
  B(g, W, type, t, moves, wave) {
    const z = Z[type], w = 160, font = F(15, 500), lines = wrap(g, z.line, font, w - 20), h = 137 + lines.length * 18;
    const x = W < 700 ? W - w - 84 : W < 1000 ? W - w - 92 : W - w - 110, y = W < 700 ? 62 : 72;
    g.save(); g.translate(x + w / 2, y); g.rotate(0.022); g.translate(-w / 2, 0);
    g.save(); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 9; g.shadowOffsetX = 4; g.shadowOffsetY = 6;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h - 11); g.lineTo(w - 13, h); const r = seeded(31); for (let i = w - 20; i > 0; i -= 7) g.lineTo(i, h - r() * 2.4); g.lineTo(0, h); g.closePath();
    const p = g.createLinearGradient(0, 0, w, h); p.addColorStop(0, "#cfc9b8"); p.addColorStop(1, "#a39d8d"); g.fillStyle = p; g.fill(); g.restore();
    g.save(); g.clip(); for (let i = 0; i < 700; i++) { g.fillStyle = r() < .5 ? "rgba(255,255,255,.09)" : "rgba(60,45,25,.08)"; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
    for (const fy of [h * .36, h * .69]) { const c = g.createLinearGradient(0, fy - 4, 0, fy + 4); c.addColorStop(0, "rgba(40,30,20,0)"); c.addColorStop(.5, "rgba(40,30,20,.13)"); c.addColorStop(.55, "rgba(255,255,255,.17)"); c.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = c; g.fillRect(0, fy - 4, w, 8); } g.restore();
    g.fillStyle = "#8e2319"; g.fillRect(8, 9, w - 16, 21); text(g, `NEW · WAVE ${wave}`, w / 2, 25, F(14, 600), "#efe9da", 2, "center");
    ground(g, 8, 35, w - 16, 72, true);
    g.save(); g.beginPath(); g.rect(8, 35, w - 16, 72); g.clip(); zombie(g, type, frameAt(type, t, moves), w / 2, 71 + (type === "riot" ? -4 : 5), type === "riot" ? 70 : 74); g.restore();
    text(g, z.name, 9, 128, F(20, 600), "#1d1a16", 1);
    lines.forEach((l, i) => text(g, l, 10, 147 + i * 18, font, "#2c2721"));
    g.save(); g.translate(w / 2, -2); g.rotate(-.05); const tp = g.createLinearGradient(-26, 0, 26, 0); tp.addColorStop(0, "rgba(184,176,146,.85)"); tp.addColorStop(.5, "rgba(214,206,178,.8)"); tp.addColorStop(1, "rgba(172,164,134,.85)"); g.fillStyle = tp; g.fillRect(-27, -7, 54, 15); g.restore();
    g.restore();
    return { x: x - 2, y: y - 8, w: w + 4, h: h + 10 };
  },
  /** Caught in the beam: no box; the zombie at full size in a flashlight's pool, big letters beside it. */
  C(g, W, type, t, moves, wave) {
    const z = Z[type], small = W < 700, R = small ? 50 : 64, cy = small ? 98 : 108, font = F(small ? 15 : 17, 500), lines = wrap(g, z.line, font, small ? 205 : 250);
    const nf = F(small ? 26 : 34, 600); g.font = nf; g.letterSpacing = "3px"; const tw = Math.max(g.measureText(z.name).width, ...lines.map((l) => (g.font = font, g.letterSpacing = "0px", g.measureText(l).width)));
    const total = 2 * R + 16 + tw, x0 = W / 2 - total / 2, cx = x0 + R;
    const dark = g.createRadialGradient(W / 2, cy, 20, W / 2, cy, total * .64); dark.addColorStop(0, "rgba(4,6,9,.66)"); dark.addColorStop(.6, "rgba(4,6,9,.45)"); dark.addColorStop(1, "rgba(4,6,9,0)");
    g.save(); g.translate(0, cy); g.scale(1, .36); g.translate(0, -cy); g.fillStyle = dark; g.fillRect(W / 2 - total * .64, cy - total * .64, total * 1.28, total * 1.28); g.restore();
    const beam = g.createRadialGradient(cx - 6, cy - 8, 3, cx, cy, R); beam.addColorStop(0, "rgba(236,240,232,.62)"); beam.addColorStop(.62, "rgba(196,206,206,.4)"); beam.addColorStop(.86, "rgba(150,164,172,.2)"); beam.addColorStop(1, "rgba(150,164,172,0)");
    g.fillStyle = beam; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    hudOver(g, W);
    zombie(g, type, frameAt(type, t, moves), cx, cy + (type === "riot" ? -4 : 6), small ? 88 : 112);
    const tx = cx + R + 16, k = small ? 1 : 1.18; g.save(); g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 5; const top = cy - 32 * k;
    text(g, `NEW · WAVE ${wave}`, tx, top + 5, F(small ? 13 : 15, 600), "#ff6a58", 2);
    text(g, z.name, tx, top + 32 * k, nf, "#fff", 3);
    lines.forEach((l, i) => text(g, l, tx, top + 53 * k + i * (small ? 18 : 21), font, "#e6eaed")); g.restore();
    return { x: x0, y: cy - R, w: total, h: 2 * R };
  },
};
/** Arrives in 0.25 s, holds 6 s, leaves in 0.3 s. */
function drawCard(g, look, W, type, t, moves, wave) {
  if (t < 0 || t > IN + HOLD + OUT) return;
  const a = t < IN ? t / IN : t > IN + HOLD ? 1 - (t - IN - HOLD) / OUT : 1, e = 1 - (1 - a) ** 2;
  g.save(); g.globalAlpha = e; if (look === "B") g.translate((1 - e) * 26, 0); else if (look === "A") g.translate(0, (e - 1) * 14);
  LOOKS[look](g, W, type, t, moves, wave ?? Z[type].wave); g.restore();
}

// ---- page
const SIZES = { 844: 390, 568: 320, 1280: 720 };
const $ = (s) => document.querySelector(s), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const st = { look: "A", type: "screamer", size: "844", moves: "1" };
let t0 = 0;
function paint(c, look, W, type, t, moves) {
  const H = SIZES[W]; if (c.width !== W * 2) { c.width = W * 2; c.height = H * 2; }
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(IMG[W], 0, 0, W * 2, H * 2); g.scale(2, 2);
  // the frame was taken in wave 4's build phase: the card keeps the wave its frame shows
  drawCard(g, look, W, type, t, moves, 4);
}
const stillT = (type, moves) => moves && Z[type].act.length ? ACT_AT + Z[type].act[0][0] + Z[type].act[1][0] + .1 : 1;
function live(now) {
  const t = still ? stillT(st.type, st.moves === "1") : ((now - t0) / 1000) % (IN + HOLD + OUT + 1.2);
  paint($("#live"), st.look, +st.size, st.type, t, st.moves === "1");
  if (!still) requestAnimationFrame(live);
}
async function start() {
  FR = await (await fetch("frames.json")).json();
  await Promise.all([...["screamer", "riot", "lineman"].map((n) => [n, n]), ...Object.keys(SIZES).map((n) => [n, "now-" + n])].map(([k, f]) => { const i = IMG[k] = new Image(); i.src = f + ".webp"; return i.decode(); }));
  await Promise.all([400, 500, 600].map((w) => document.fonts.load(F(16, w))));
  for (const c of document.querySelectorAll("canvas[data-look]")) paint(c, c.dataset.look, +c.dataset.size, c.dataset.type, stillT(c.dataset.type, c.dataset.moves === "1"), c.dataset.moves === "1");
  document.querySelectorAll("button[data-k]").forEach((b) => b.addEventListener("click", () => { st[b.dataset.k] = b.dataset.v; t0 = performance.now(); sync(); if (still) live(0); }));
  $("#replay").addEventListener("click", () => { t0 = performance.now(); });
  sync(); t0 = performance.now(); live(t0); document.body.dataset.done = "1";
}
function sync() { document.querySelectorAll("button[data-k]").forEach((b) => b.setAttribute("aria-pressed", String(st[b.dataset.k] === b.dataset.v))); }
start().catch((e) => { $("#err").textContent = "The pictures did not load: " + e.message; });
