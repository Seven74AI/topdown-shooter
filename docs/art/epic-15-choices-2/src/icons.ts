/**
 * The designer (2026-12-25), "Add an icon above turret downed": three proposals for the icon above a machine a Lineman switched off.
 * NOT in the game yet. The game's status icons are the family: one dark badge 0.56 m wide, one glyph of light on it, no ring
 * (a phone is only told on or off, not how long). Colour: the Lineman's own pale electric blue (his ring, his sparks), so the
 * icon says who did it; no red (danger), no amber (an event you can use), no white (pick-ups, people).
 */
type G = CanvasRenderingContext2D;
export const PX = 128;
const HOT = "226,243,255", BLOOM = "88,176,255";
const canvas = (): HTMLCanvasElement => Object.assign(document.createElement("canvas"), { width: PX, height: PX });

export function badge(): HTMLCanvasElement {
  const c = canvas(), g = c.getContext("2d") as G, m = PX / 2, r = g.createRadialGradient(m, m, 0, m, m, m);
  r.addColorStop(0, "rgba(10,12,15,0.86)"); r.addColorStop(0.8, "rgba(10,12,15,0.8)"); r.addColorStop(1, "rgba(10,12,15,0)");
  g.fillStyle = r; g.fillRect(0, 0, PX, PX);
  return c;
}
interface Part { path(g: G): void; fill?: boolean; w?: number }
/** The parts as light; `cross`: a bar from corner to corner, with a gap cut round it so it stays apart when it is 26 px wide. */
function light(parts: readonly Part[], cross: boolean): HTMLCanvasElement {
  const c = canvas(), g = c.getContext("2d") as G;
  const draw = (list: readonly Part[], pass: 0 | 1 | 2): void => {
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    g.filter = pass === 0 ? "blur(6px)" : pass === 1 ? "blur(1.6px)" : "none";
    g.strokeStyle = g.fillStyle = pass === 2 ? `rgba(${HOT},1)` : `rgba(${BLOOM},${pass === 0 ? 0.6 : 1})`;
    g.translate(PX / 2, PX / 2);
    for (const p of list) { const w = p.w ?? 9; g.lineWidth = pass === 2 ? w * 0.5 : pass === 1 ? w : w * 1.5; p.path(g); if (p.fill) g.fill(); if (!p.fill || pass < 2) { if (p.fill) g.lineWidth = pass === 0 ? 6 : 2.5; g.stroke(); } }
    g.restore();
  };
  for (const pass of [0, 1, 2] as const) draw(parts, pass);
  if (cross) {
    const bar: Part = { w: 10, path: (q) => { q.beginPath(); q.moveTo(-33, -33); q.lineTo(33, 33); } };
    g.save(); g.globalCompositeOperation = "destination-out"; g.translate(PX / 2, PX / 2); g.lineCap = "butt"; g.lineWidth = 19; g.beginPath(); g.moveTo(-46, -46); g.lineTo(46, 46); g.stroke(); g.restore();
    for (const pass of [0, 1, 2] as const) draw([bar], pass);
  }
  return c;
}
const poly = (g: G, p: readonly (readonly [number, number])[]): void => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
/** A: a plug, prongs up, its cord down. */
const plug: readonly Part[] = [
  { w: 9, path: (g) => { g.beginPath(); g.moveTo(-11, -20); g.lineTo(-11, -35); g.moveTo(11, -20); g.lineTo(11, -35); } },
  { fill: true, path: (g) => { g.beginPath(); g.moveTo(-23, -17); g.lineTo(23, -17); g.lineTo(23, -2); g.quadraticCurveTo(22, 17, 7, 19); g.lineTo(-7, 19); g.quadraticCurveTo(-22, 17, -23, -2); g.closePath(); } },
  { w: 9, path: (g) => { g.beginPath(); g.moveTo(0, 20); g.lineTo(0, 38); } },
];
/** B: a bolt. */
const bolt: readonly Part[] = [{ fill: true, path: (g) => poly(g, [[14, -40], [-27, 8], [-5, 8], [-14, 40], [27, -10], [5, -10]]) }];
/** C: the sign on every power button. */
const power: readonly Part[] = [
  { w: 11, path: (g) => { g.beginPath(); g.arc(0, 4, 27, -Math.PI / 2 + 0.72, Math.PI * 1.5 - 0.72); } },
  { w: 11, path: (g) => { g.beginPath(); g.moveTo(0, -33); g.lineTo(0, -3); } },
];
export const ICONS = [
  { code: "A", name: "crossed-out plug", draw: () => light(plug, true) },
  { code: "B", name: "crossed-out bolt", draw: () => light(bolt, true) },
  { code: "C", name: "power sign", draw: () => light(power, false) },
] as const;
