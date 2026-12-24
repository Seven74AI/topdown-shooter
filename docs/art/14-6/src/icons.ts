/** Proposed icons, in the build bar's own style (`buildIcons.ts`, I1: small tilted objects in a 44 x 30 box) and its colours. */
export type C2 = CanvasRenderingContext2D;
const OUT = "#1a1008", TAU = Math.PI * 2;
const ell = (g: C2, x: number, y: number, rx: number, ry: number, col: string, line = true): void => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); if (line) g.stroke(); };
/** The turret both looks share: a wooden foot, a steel lid, one barrel to the right. */
export function basicIcon(g: C2, w: number, h: number): void {
  const cx = w * 0.42;
  g.save();
  g.strokeStyle = OUT;
  g.lineWidth = w * 0.02;
  g.lineJoin = "round";
  ell(g, cx, h * 0.9, w * 0.36, h * 0.08, "rgba(0,0,0,0.38)", false);
  // the wooden foot, seen from a little above
  g.fillStyle = "#9a6a3a";
  g.beginPath(); g.moveTo(cx - w * 0.25, h * 0.6); g.lineTo(cx + w * 0.25, h * 0.6); g.lineTo(cx + w * 0.33, h * 0.8); g.lineTo(cx - w * 0.33, h * 0.8); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#4f3218";
  g.fillRect(cx - w * 0.33, h * 0.8, w * 0.66, h * 0.1); g.strokeRect(cx - w * 0.33, h * 0.8, w * 0.66, h * 0.1);
  g.beginPath();
  for (const x of [-0.5, 0, 0.5]) { g.moveTo(cx + x * w * 0.25, h * 0.6); g.lineTo(cx + x * w * 0.33, h * 0.8); }
  g.stroke();
  // the drum: side, then lid
  g.fillStyle = "#4a5560";
  g.beginPath(); g.moveTo(cx - w * 0.21, h * 0.4); g.lineTo(cx - w * 0.21, h * 0.62); g.ellipse(cx, h * 0.62, w * 0.21, h * 0.11, 0, Math.PI, 0, true); g.lineTo(cx + w * 0.21, h * 0.4); g.closePath(); g.fill(); g.stroke();
  // the barrel comes out of the side, under the lid
  g.fillStyle = "#7d8a96";
  g.fillRect(cx + w * 0.12, h * 0.43, w * 0.34, h * 0.13); g.strokeRect(cx + w * 0.12, h * 0.43, w * 0.34, h * 0.13);
  g.fillStyle = "#c9ced4"; g.fillRect(cx + w * 0.14, h * 0.45, w * 0.3, h * 0.035);
  g.fillStyle = "#11151a"; g.fillRect(cx + w * 0.44, h * 0.4, w * 0.075, h * 0.19); g.strokeRect(cx + w * 0.44, h * 0.4, w * 0.075, h * 0.19);
  ell(g, cx, h * 0.4, w * 0.21, h * 0.12, "#7d8a96");
  ell(g, cx - w * 0.02, h * 0.385, w * 0.14, h * 0.065, "#94a1ad", false);
  g.restore();
}
function dish(g: C2, x: number, y: number, r: number, lw: number): void {
  g.save();
  g.translate(x, y);
  g.strokeStyle = OUT;
  g.lineWidth = lw;
  g.fillStyle = "#4a5560";
  g.fillRect(-r * 0.12, 0, r * 0.24, r * 1.5); g.strokeRect(-r * 0.12, 0, r * 0.24, r * 1.5);
  g.rotate(-0.5);
  g.fillStyle = "#aeb6bf";
  g.beginPath(); g.ellipse(-r * 0.1, 0, r * 0.75, r, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = "#e6eaec";
  g.beginPath(); g.ellipse(r * 0.12, 0, r * 0.5, r * 0.86, 0, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = "#22282e"; g.lineWidth = lw * 1.4;
  g.beginPath(); g.moveTo(r * 0.1, 0); g.lineTo(r * 1.1, 0); g.stroke();
  const q = g.createRadialGradient(r * 1.15, 0, 0, r * 1.15, 0, r * 0.95);
  q.addColorStop(0, "rgba(111,227,255,0.75)"); q.addColorStop(1, "rgba(111,227,255,0)");
  g.fillStyle = q; g.fillRect(r * 0.2, -r, r * 1.9, r * 2);
  g.fillStyle = "#b9f2ff"; g.beginPath(); g.arc(r * 1.15, 0, r * 0.27, 0, TAU); g.fill();
  g.restore();
}
export function smartIcon(g: C2, w: number, h: number): void {
  g.save();
  g.translate(0, h * 0.1); // a little lower and smaller, so the dish fits the box
  g.scale(1, 0.9);
  basicIcon(g, w, h);
  g.restore();
  dish(g, w * 0.25, h * 0.27, h * 0.235, w * 0.018);
}
/** 28 x 28, for the Upgrade button: what you get (the dish), over the button's own arrows. */
export function upgradeIcon(g: C2, s: number): void {
  dish(g, s * 0.36, s * 0.38, s * 0.27, s * 0.035);
  g.save();
  g.strokeStyle = "#f0a640"; g.lineWidth = s * 0.085; g.lineCap = g.lineJoin = "round";
  for (const y of [0.7, 0.87]) { g.beginPath(); g.moveTo(s * 0.64, s * y); g.lineTo(s * 0.79, s * (y - 0.14)); g.lineTo(s * 0.94, s * y); g.stroke(); }
  g.restore();
}
/** Today's Upgrade button icon (`hudPlates.ts › glyph("upgrade")`). */
export function arrows(g: C2, s: number): void {
  const k = s / 28;
  g.save(); g.translate(s / 2, s / 2); g.scale(k, k);
  g.strokeStyle = "#f0a640"; g.lineWidth = 2.4; g.lineCap = g.lineJoin = "round";
  for (const dy of [3, -3]) { g.beginPath(); g.moveTo(-7, dy + 3); g.lineTo(0, dy - 4); g.lineTo(7, dy + 3); g.stroke(); }
  g.restore();
}
