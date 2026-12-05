import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";

/**
 * Story 6.11, redrawn by Story 9.2 (HE-A, X9; look: `docs/art/9-2/src/heli.ts`): the evacuation helicopter top-down,
 * drawn in game code. One canvas atlas `atlas_heli` (≤ 2048²) with frames (category_name_variant):
 *
 * - `heli_body_0`: the Guard Little Bird (cabin, canopy, door, engine, roof panel, boom, T-tail, tail rotor, skids, the
 *   searchlight pod under the nose), nose to −x, the tail to +x. No baked ground shadow (Q9).
 * - `heli_rotor_0`: the 7.5 m disc, four motion-blurred blades and the tip-path ring (the view spins the image).
 * - `heli_beacon_0`: the red tail beacon's glow (additive; it blinks).
 * - `heli_pad_0`: the 6 m pad's dashed white ring (unchanged: a gameplay marker).
 * - `heli_beam_0`: the searchlight pool, a soft white radial fall-off with NO hot core (brief 24, BL4; unchanged).
 * - `heli_shadow_0` (9.2, Q9): the body's soft ground shadow, its own sprite under the people.
 * - `heli_cone_0` (9.2, Q5): the faint beam from the nose light to the pool in the rain (origin at its narrow end).
 *
 * Drawn once through `addGeneratedTexture` (Story 4.13: repainted after a lost graphics context).
 */
export const ATLAS_HELI = "atlas_heli";
export const HELI_BODY = "heli_body_0";
export const HELI_ROTOR = "heli_rotor_0";
export const HELI_BEACON = "heli_beacon_0";
export const HELI_PAD = "heli_pad_0";
export const HELI_BEAM = "heli_beam_0";
export const HELI_SHADOW = "heli_shadow_0";
export const HELI_CONE = "heli_cone_0";

/** Texture pixels per metre. */
export const HELI_PX_PER_M = 40;
/** Body frame extent in metres (x −2.3 … 5.0, y −1.1 … 1.1): the hub at (0, 0). */
export const HELI_BODY_M = { x0: -2.3, x1: 5.0, y0: -1.1, y1: 1.1 } as const;
/** Rotor disc radius (m). */
export const HELI_ROTOR_M = 3.75;
/** The beacon on the tail fin (m from the hub). */
export const HELI_BEACON_AT_M = { x: 4.75, y: 0 } as const;
/** The searchlight lens under the nose (m from the hub; the page's `rot(-1.84, 0.7)`). */
export const HELI_NOSE_LIGHT_M = { x: -1.84, y: 0.7 } as const;
/** The beacon glow's radius (m; the page's 0.45 × scale). */
export const HELI_BEACON_GLOW_M = 0.45;
/** Pad ring frame: the ring's centre line at `PAD_RING_PX` from the centre of a `PAD_FRAME_PX` square. */
export const PAD_FRAME_PX = 256;
export const PAD_RING_PX = 122;
/** Searchlight pool frame (a radial fall-off over the square). */
export const BEAM_FRAME_PX = 128;
/** The shadow frame: the body frame grown by this blur margin (m) on every side, its blur (m). */
export const HELI_SHADOW_PAD_M = 0.3;
const SHADOW_BLUR_M = 0.1;
/** The beam cone frame (px): along × across; its near end is `CONE_NEAR` of the far end's width. */
export const CONE_W_PX = 128;
export const CONE_H_PX = 64;
export const CONE_NEAR = 0.15;

const BODY_W = Math.ceil((HELI_BODY_M.x1 - HELI_BODY_M.x0) * HELI_PX_PER_M);
const BODY_H = Math.ceil((HELI_BODY_M.y1 - HELI_BODY_M.y0) * HELI_PX_PER_M);
const SHADOW_W = BODY_W + Math.ceil(2 * HELI_SHADOW_PAD_M * HELI_PX_PER_M);
const SHADOW_H = BODY_H + Math.ceil(2 * HELI_SHADOW_PAD_M * HELI_PX_PER_M);
const ROTOR_PX = Math.ceil(HELI_ROTOR_M * 2 * HELI_PX_PER_M) + 4;
const BEACON_PX = 12;

/** Frame rects in the atlas (x, y, w, h): body and shadow on top, rotor under them, pad, beam, beacon, cone right. */
export const HELI_FRAMES = {
  [HELI_BODY]: [0, 0, BODY_W, BODY_H],
  [HELI_SHADOW]: [BODY_W + 2, 0, SHADOW_W, SHADOW_H],
  [HELI_ROTOR]: [0, SHADOW_H + 2, ROTOR_PX, ROTOR_PX],
  [HELI_PAD]: [ROTOR_PX + 2, SHADOW_H + 2, PAD_FRAME_PX, PAD_FRAME_PX],
  [HELI_BEAM]: [ROTOR_PX + 2, SHADOW_H + 2 + PAD_FRAME_PX + 2, BEAM_FRAME_PX, BEAM_FRAME_PX],
  [HELI_BEACON]: [ROTOR_PX + 2 + BEAM_FRAME_PX + 2, SHADOW_H + 2 + PAD_FRAME_PX + 2, BEACON_PX, BEACON_PX],
  [HELI_CONE]: [ROTOR_PX + 2 + BEAM_FRAME_PX + 2, SHADOW_H + 2 + PAD_FRAME_PX + 2 + BEACON_PX + 2, CONE_W_PX, CONE_H_PX],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export const HELI_ATLAS_W = Math.max(BODY_W + 2 + SHADOW_W, ROTOR_PX + 2 + Math.max(PAD_FRAME_PX, BEAM_FRAME_PX + 2 + CONE_W_PX));
export const HELI_ATLAS_H = SHADOW_H + 2 + Math.max(ROTOR_PX, PAD_FRAME_PX + 2 + BEAM_FRAME_PX, PAD_FRAME_PX + 2 + BEACON_PX + 2 + CONE_H_PX);

type G = CanvasRenderingContext2D;

function rr(c: G, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

const TAU = Math.PI * 2;
/** HE-A: the Guard's matte olive drab (no band), the white rescue panel on the roof (today's mark). */
const LIVERY = { base: "#4b5441", hi: "#69735b", lo: "#2b3125", belly: "#3a4133", roofPanel: "rgba(226,224,214,0.82)", band: null as string | null, boom: "#454d3b" };
/** The page's element groups (its inspector): drawn as is here. */
function part(_g: G, _name: string, fn: () => void): void {
  fn();
}

/**
 * Story 9.2 (HE-A), ported from the approved page `docs/art/9-2/src/heli.ts › drawBodyTake("A")`: "a National Guard
 * light helicopter that came down into a dead city at night to take the last people out" (OH-6 / MH-6 class: egg
 * cabin, bubble canopy, slim boom, T-tail, skids), in metres round the hub, nose to −x, the door on the south (+y)
 * side, the searchlight pod under the nose. Lit from the upper left. No ground shadow: that is its own frame (Q9).
 */
function drawBody(g: G, wet: boolean): void {
  const L = LIVERY;
  const px = 1 / HELI_PX_PER_M;
  // ground shadow is drawn by the scene (it depends on the height); here only the contact-free body
  part(g, "skids", () => {
    for (const sy of [-1, 1]) {
      // cross tubes then the skid tube, lit on top
      g.strokeStyle = "#1c1d1e";
      g.lineWidth = 0.07;
      for (const x of [-0.9, 0.45]) {
        g.beginPath();
        g.moveTo(x, sy * 0.55);
        g.lineTo(x + 0.05, sy * 1.0);
        g.stroke();
      }
      const gr = g.createLinearGradient(0, sy - 0.06, 0, sy + 0.06);
      gr.addColorStop(0, "#58595a");
      gr.addColorStop(1, "#151516");
      g.fillStyle = gr;
      rr(g, -1.75, sy * 1.0 - 0.055, 2.8, 0.11, 0.055);
      g.fill();
      g.fillStyle = "#2a2b2c";
      rr(g, -1.95, sy * 1.0 - 0.04, 0.3, 0.08, 0.04); // the upturned toe
      g.fill();
    }
  });
  part(g, "tail boom", () => {
    // tapering boom: from the cabin's back (1.4 m) to the tail (4.6 m)
    const gr = g.createLinearGradient(0, -0.2, 0, 0.2);
    gr.addColorStop(0, L.hi);
    gr.addColorStop(0.45, L.boom);
    gr.addColorStop(1, L.lo);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(1.3, -0.24);
    g.lineTo(4.7, -0.1);
    g.lineTo(4.7, 0.1);
    g.lineTo(1.3, 0.24);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(8,10,8,0.85)";
    g.lineWidth = 1.2 * px;
    g.stroke();
    // panel joints along the boom
    g.strokeStyle = "rgba(0,0,0,0.3)";
    g.lineWidth = px;
    for (const x of [2.2, 3.1, 4.0]) {
      g.beginPath();
      g.moveTo(x, -0.2 + (x - 1.3) * 0.04);
      g.lineTo(x, 0.2 - (x - 1.3) * 0.04);
      g.stroke();
    }
    // the soot of a night's flying: from the exhaust (aft of the cabin, upper side) along the boom
    const sg = g.createLinearGradient(1.2, 0, 3.6, 0);
    sg.addColorStop(0, "rgba(10,10,8,0.55)");
    sg.addColorStop(1, "rgba(10,10,8,0)");
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(1.2, -0.22);
    g.lineTo(3.6, -0.1);
    g.lineTo(3.6, 0.02);
    g.lineTo(1.2, 0.05);
    g.closePath();
    g.fill();
    if (L.band) {
      g.fillStyle = L.band;
      g.fillRect(1.5, -0.035, 2.9, 0.07);
    }
  });
  part(g, "tail", () => {
    // horizontal stabiliser across the boom, then the vertical fin (seen edge-on from above) with the beacon
    const gr = g.createLinearGradient(0, -0.7, 0, 0.7);
    gr.addColorStop(0, L.hi);
    gr.addColorStop(0.5, L.base);
    gr.addColorStop(1, L.lo);
    g.fillStyle = gr;
    rr(g, 4.25, -0.72, 0.34, 1.44, 0.08);
    g.fill();
    g.strokeStyle = "rgba(8,10,8,0.85)";
    g.lineWidth = 1.1 * px;
    g.stroke();
    g.fillStyle = L.lo;
    rr(g, 4.5, -0.07, 0.5, 0.14, 0.05);
    g.fill();
    g.stroke();
  });
  part(g, "tail rotor", () => {
    // the 2-blade tail rotor on the left of the fin (seen edge-on: a thin blurred bar)
    g.fillStyle = "rgba(25,27,28,0.55)";
    rr(g, 4.72, -0.42, 0.08, 0.84, 0.04);
    g.fill();
    g.fillStyle = "rgba(190,195,200,0.12)";
    rr(g, 4.68, -0.46, 0.16, 0.92, 0.06);
    g.fill();
  });
  // the searchlight pod hangs UNDER the nose on the left (door-side) mount: drawn before the cabin, only its edge and lens show
  part(g, "searchlight", () => {
    g.fillStyle = "#151617";
    g.beginPath();
    g.ellipse(-1.75, 0.66, 0.15, 0.12, 0, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(240,246,255,0.85)";
    g.beginPath();
    g.ellipse(-1.84, 0.7, 0.06, 0.07, 0, 0, TAU);
    g.fill();
  });
  part(g, "fuselage", () => {
    // the egg cabin: lit from the upper left (the map's light), olive matte, a soft rim shadow
    const gr = g.createRadialGradient(-0.55, -0.45, 0.1, -0.05, 0.05, 1.95);
    gr.addColorStop(0, L.hi);
    gr.addColorStop(0.55, L.base);
    gr.addColorStop(1, L.lo);
    g.fillStyle = gr;
    egg(g);
    g.fill();
    g.lineWidth = 1.5 * px;
    g.strokeStyle = "rgba(8,10,8,0.9)";
    g.stroke();
    // panel lines and the belly join (no flat fill: a faint mottle of matte paint)
    g.save();
    egg(g);
    g.clip();
    g.strokeStyle = "rgba(0,0,0,0.28)";
    g.lineWidth = px;
    for (const x of [-0.35, 0.55, 1.15]) {
      g.beginPath();
      g.moveTo(x, -1);
      g.lineTo(x, 1);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const a = (i * 2.399) % TAU;
      const d = ((i * 0.618) % 1) * 1.7;
      g.fillStyle = i % 2 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)";
      g.beginPath();
      g.ellipse(Math.cos(a) * d, Math.sin(a) * d * 0.45, 0.25, 0.12, a, 0, TAU);
      g.fill();
    }
    if (L.band) {
      g.fillStyle = L.band;
      g.fillRect(-2.2, 0.36, 4, 0.12);
      g.fillRect(-2.2, -0.48, 4, 0.12);
    }
    g.restore();
  });
  part(g, "door", () => {
    // the open side door on the south (+y) side, where the crew chief stands: a dark slot and the slid-back panel
    g.fillStyle = "#0b0c0b";
    rr(g, -0.85, 0.62, 0.95, 0.22, 0.05);
    g.fill();
    g.fillStyle = L.lo;
    rr(g, 0.15, 0.6, 0.62, 0.2, 0.04);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.12)";
    g.lineWidth = px;
    g.stroke();
  });
  part(g, "engine", () => {
    // the engine fairing behind the mast and its exhaust
    const gr = g.createLinearGradient(0.1, -0.35, 0.9, 0.35);
    gr.addColorStop(0, L.hi);
    gr.addColorStop(1, L.lo);
    g.fillStyle = gr;
    rr(g, 0.15, -0.34, 0.95, 0.68, 0.22);
    g.fill();
    g.strokeStyle = "rgba(8,10,8,0.8)";
    g.lineWidth = 1.1 * px;
    g.stroke();
    g.fillStyle = "#121212";
    g.beginPath();
    g.ellipse(1.18, -0.08, 0.1, 0.13, 0, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(0,0,0,0.45)";
    for (let k = 0; k < 4; k++) g.fillRect(0.3 + k * 0.17, -0.26, 0.08, 0.52);
  });
  part(g, "roof panel", () => {
    // the white rescue panel on the cabin roof (today's mark), worn at its edges
    g.fillStyle = L.roofPanel;
    rr(g, -0.62, -0.26, 0.62, 0.52, 0.05);
    g.fill();
    g.fillStyle = "rgba(60,60,55,0.35)";
    g.fillRect(-0.62, -0.26, 0.62, 0.04);
    g.fillStyle = "rgba(40,44,36,0.9)";
    g.fillRect(-0.36, -0.2, 0.1, 0.4);
    g.fillRect(-0.51, -0.05, 0.4, 0.1);
  });
  part(g, "canopy", () => {
    // the bubble canopy over the nose: dark tinted glass, the instrument glow faint inside, a glint upper-left
    g.save();
    g.beginPath();
    g.ellipse(-1.38, 0, 0.78, 0.74, 0, Math.PI * 0.5, Math.PI * 1.5);
    g.lineTo(-1.0, -0.66);
    g.quadraticCurveTo(-0.72, 0, -1.0, 0.66);
    g.closePath();
    const gl = g.createRadialGradient(-1.55, -0.3, 0.05, -1.3, 0, 0.85);
    gl.addColorStop(0, "#466078");
    gl.addColorStop(0.6, "#16212c");
    gl.addColorStop(1, "#090d12");
    g.fillStyle = gl;
    g.fill();
    g.lineWidth = 1.3 * px;
    g.strokeStyle = "rgba(6,8,10,0.95)";
    g.stroke();
    g.clip();
    g.fillStyle = "rgba(120,200,160,0.12)"; // the instrument panel's faint glow
    g.beginPath();
    g.ellipse(-1.15, 0, 0.18, 0.45, 0, 0, TAU);
    g.fill();
    g.strokeStyle = "rgba(10,12,14,0.9)";
    g.lineWidth = 0.04;
    g.beginPath();
    g.moveTo(-2.15, 0);
    g.lineTo(-1.0, 0);
    g.stroke();
    g.fillStyle = "rgba(235,242,255,0.5)";
    g.beginPath();
    g.ellipse(-1.75, -0.38, 0.22, 0.07, -0.6, 0, TAU);
    g.fill();
    if (wet) {
      for (let i = 0; i < 26; i++) {
        const a = (i * 2.4) % TAU;
        const d = ((i * 0.37) % 1) * 0.7;
        g.fillStyle = "rgba(210,225,240,0.35)";
        g.beginPath();
        g.arc(-1.4 + Math.cos(a) * d, Math.sin(a) * d, 0.018, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  });
}
function egg(g: G): void {
  g.beginPath();
  g.moveTo(-2.15, 0);
  g.bezierCurveTo(-2.15, -0.75, -1.2, -0.95, -0.2, -0.92);
  g.bezierCurveTo(0.8, -0.88, 1.5, -0.55, 1.55, -0.2);
  g.lineTo(1.55, 0.2);
  g.bezierCurveTo(1.5, 0.55, 0.8, 0.88, -0.2, 0.92);
  g.bezierCurveTo(-1.2, 0.95, -2.15, 0.75, -2.15, 0);
  g.closePath();
}
/** The cabin's outline (also the shadow's shape). */
/** The rotor (HE-A): 4 motion-blurred blades + the tip-path ring + hub, at the game's 7.5 m disc. */
function drawRotor(g: G): void {
  const R = HELI_ROTOR_M;
  g.strokeStyle = "rgba(200,205,212,0.10)";
  g.lineWidth = 0.05;
  g.beginPath();
  g.arc(0, 0, R - 0.04, 0, TAU);
  g.stroke();
  g.fillStyle = "rgba(200,205,212,0.035)";
  g.beginPath();
  g.arc(0, 0, R - 0.05, 0, TAU);
  g.fill();
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2;
    // the blade smeared over the last 1/60 s and more: a sector fading 55° behind it (clockwise spin = +angle)
    const steps = 22;
    for (let k = steps; k >= 0; k--) {
      const a = a0 - (k / steps) * 0.95;
      const al = 0.3 * Math.pow(1 - k / steps, 1.8) + 0.018;
      g.save();
      g.rotate(a);
      g.fillStyle = `rgba(20,22,24,${al.toFixed(3)})`;
      g.beginPath();
      g.moveTo(0.22, -0.05);
      g.lineTo(R - 0.06, -0.085);
      g.lineTo(R - 0.06, 0.085);
      g.lineTo(0.22, 0.05);
      g.closePath();
      g.fill();
      g.restore();
    }
    // the painted tip trails into an arc of the tip ring
    g.strokeStyle = "rgba(225,228,232,0.16)";
    g.lineWidth = 0.14;
    g.beginPath();
    g.arc(0, 0, R - 0.16, a0 - 0.8, a0);
    g.stroke();
  }
  const hg = g.createRadialGradient(-0.06, -0.08, 0.02, 0, 0, 0.26);
  hg.addColorStop(0, "#5a5d60");
  hg.addColorStop(1, "#141516");
  g.fillStyle = hg;
  g.beginPath();
  g.arc(0, 0, 0.26, 0, TAU);
  g.fill();
}

/** The shadow's silhouette (cabin + boom + tail), the page's `egg` + boom rectangle, in metres. */
function shadowShape(g: G): void {
  egg(g);
  g.rect(1.3, -0.15, 3.4, 0.3);
  g.rect(4.25, -0.6, 0.34, 1.2);
}

/** Paints the whole atlas (also the 4.13 repaint). */
export function paintHeliAtlas(c: G): void {
  const k = HELI_PX_PER_M;
  const [bx, by] = HELI_FRAMES[HELI_BODY];
  c.save();
  c.translate(bx - HELI_BODY_M.x0 * k, by - HELI_BODY_M.y0 * k);
  c.scale(k, k);
  drawBody(c, true); // it only flies in the last wave's rain: the canopy beaded
  c.restore();
  // the ground shadow: the silhouette drawn far off the frame and its blurred shadow cast back (no canvas filter)
  const [hx, hy] = HELI_FRAMES[HELI_SHADOW];
  const off = 10000;
  c.save();
  c.beginPath();
  c.rect(hx, hy, HELI_FRAMES[HELI_SHADOW][2], HELI_FRAMES[HELI_SHADOW][3]);
  c.clip();
  c.shadowColor = "#000";
  c.shadowBlur = SHADOW_BLUR_M * k;
  c.shadowOffsetX = off;
  c.translate(hx + (HELI_SHADOW_PAD_M - HELI_BODY_M.x0) * k - off, hy + (HELI_SHADOW_PAD_M - HELI_BODY_M.y0) * k);
  c.scale(k, k);
  c.fillStyle = "#000";
  c.beginPath();
  shadowShape(c);
  c.fill();
  c.restore();
  const [rx, ry, rw] = HELI_FRAMES[HELI_ROTOR];
  c.save();
  c.translate(rx + rw / 2, ry + rw / 2);
  c.scale(k, k);
  drawRotor(c);
  c.restore();
  // the pad's dashed ring (white = people and pick-ups' colour family; the look page's #e8e6e0)
  const [px, py, pw] = HELI_FRAMES[HELI_PAD];
  c.save();
  c.translate(px + pw / 2, py + pw / 2);
  c.strokeStyle = "#e8e6e0";
  c.lineWidth = 4.8;
  // dashes as arc pieces (20 px on, 14 px off along the ring: the look page's 0.5 m / 0.35 m)
  const step = 34 / PAD_RING_PX;
  const on = 20 / PAD_RING_PX;
  for (let a = 0; a < Math.PI * 2 - 1e-6; a += step) {
    c.beginPath();
    c.arc(0, 0, PAD_RING_PX, a, Math.min(Math.PI * 2, a + on));
    c.stroke();
  }
  c.restore();
  // the searchlight pool: a flat soft fall-off, no hot core (brief 24)
  const [sx, sy, sw] = HELI_FRAMES[HELI_BEAM];
  const g = c.createRadialGradient(sx + sw / 2, sy + sw / 2, 0, sx + sw / 2, sy + sw / 2, sw / 2);
  g.addColorStop(0, "rgba(235, 242, 255, 0.55)");
  g.addColorStop(0.62, "rgba(235, 242, 255, 0.43)");
  g.addColorStop(1, "rgba(235, 242, 255, 0)");
  c.fillStyle = g;
  c.fillRect(sx, sy, sw, sw);
  // the tail beacon's red glow (the page's radial: hot centre, a soft halo)
  const [ex, ey, ew] = HELI_FRAMES[HELI_BEACON];
  const bg = c.createRadialGradient(ex + ew / 2, ey + ew / 2, 0, ex + ew / 2, ey + ew / 2, ew / 2);
  bg.addColorStop(0, "rgba(255,70,60,0.9)");
  bg.addColorStop(0.2, "rgba(255,60,50,0.35)");
  bg.addColorStop(1, "rgba(255,60,50,0)");
  c.fillStyle = bg;
  c.fillRect(ex, ey, ew, ew);
  // the beam: a faint cone from the nose (left, narrow) to the pool (right), fading along (the page's 0.07 → 0.015,
  // drawn at full strength here: the view sets its alpha)
  const [cx, cy, cw, ch] = HELI_FRAMES[HELI_CONE];
  const cg = c.createLinearGradient(cx, 0, cx + cw, 0);
  cg.addColorStop(0, "rgba(235,242,255,1)");
  cg.addColorStop(1, "rgba(235,242,255,0.21)");
  c.fillStyle = cg;
  c.beginPath();
  c.moveTo(cx, cy + (ch * (1 - CONE_NEAR)) / 2);
  c.lineTo(cx + cw, cy);
  c.lineTo(cx + cw, cy + ch);
  c.lineTo(cx, cy + (ch * (1 + CONE_NEAR)) / 2);
  c.closePath();
  c.fill();
}

/** Bakes `atlas_heli` once per game (no-op when it exists). */
export function ensureHeliAtlas(scene: Phaser.Scene, makeCanvas: () => HTMLCanvasElement = () => document.createElement("canvas")): void {
  if (scene.textures.exists(ATLAS_HELI)) return;
  const canvas = makeCanvas();
  canvas.width = HELI_ATLAS_W;
  canvas.height = HELI_ATLAS_H;
  addGeneratedTexture(scene, ATLAS_HELI, canvas, paintHeliAtlas, (tex) => {
    for (const [name, [x, y, w, h]] of Object.entries(HELI_FRAMES)) tex.add(name, 0, x, y, w, h);
  });
}
