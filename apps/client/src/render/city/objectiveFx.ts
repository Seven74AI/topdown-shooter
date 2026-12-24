import type * as Phaser from "phaser";
import { packAtlas, type AtlasLayout, type FrameSpec } from "./atlasLayout";
import { addGeneratedTexture } from "./canvasTexture";
import { WHITE, coilLight } from "./objectiveDraw";
import { AMBER, LAMPW, halo, lamp, panel } from "./objectiveKit";

/**
 * Story 14.5: what the side objectives share, in one small atlas: their lamps and blooms (additive), the hold ring's dashes and the
 * marker, drawn with the approved plan's own functions and numbers (`docs/art/14-5/src/models.ts › drawGlow, drawRing, drawPin`).
 * Halos, dashes and the marker's plain shapes are white here and coloured by their sprite's tint.
 */
export const OBJECTIVE_FX = "objective_fx";
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const hexOf = (rgb: string): number => rgb.split(",").reduce((n, v) => n * 256 + Number(v), 0);
export const AMBER_HEX = hexOf(AMBER);
export const LAMPW_HEX = hexOf(LAMPW);
export const WHITE_HEX = hexOf(WHITE);
const PLAIN = "255,255,255";

/** One frame: what it shows, in metres round its own zero point, and its px per metre. */
export interface FxFrame {
  readonly name: string;
  readonly box: readonly [x0: number, y0: number, x1: number, y1: number];
  readonly px: number;
  readonly draw: (g: G) => void;
}
const F = (id: string, box: FxFrame["box"], px: number, draw: (g: G) => void): FxFrame => ({ name: `objfx_${id}`, box, px, draw });
const square = (r: number): FxFrame["box"] => [-r, -r, r, r];

/* ---------------- light ---------------- */

/** A halo of radius 1 m. */
export const FX_HALO = "objfx_light_halo";
/** Lamps whose core is `LAMP_R` across half. */
export const FX_LAMP_AMBER = "objfx_lamp_amber";
export const FX_LAMP_LAMPW = "objfx_lamp_lampw";
export const FX_LAMP_WHITE = "objfx_lamp_white";
export const LAMP_R = 0.1;
export const FX_COIL_AMBER = "objfx_coil_amber";
export const FX_COIL_WHITE = "objfx_coil_white";
/** The props' lit panels as the plan draws them: w, h, colour, strength, bloom. */
export const FX_PANELS = {
  policeBar: ["objfx_panel_bar", 0.13, 0.38, AMBER, 1, 5],
  policeBed: ["objfx_panel_bed", 0.05, 1.5, WHITE, 0.85, 1.2],
  setDim: ["objfx_panel_dim", 0.28, 0.13, AMBER, 0.95, 1],
  setBar: ["objfx_panel_signal", 0.28, 0.13, AMBER, 0.95, 4],
  setDone: ["objfx_panel_set", 0.28, 0.13, LAMPW, 0.8, 3],
  caseOn: ["objfx_panel_case", 0.3, 0.15, AMBER, 0.95, 4],
  caseDone: ["objfx_panel_casedone", 0.3, 0.15, LAMPW, 0.7, 2.5],
} as const;

/* ---------------- the ring ---------------- */

/** The ring's dashes (m): gap between two, and the bands: thin faint, thick lit, soft inner (held / flash). */
const GAP_M = 0.16;
const BANDS = { thin: [0.04, 0.07], thick: [0.07, 0.14], band: [0.26, 0.26], flash: [0.26, 0.3] } as const;
export type RingBand = keyof typeof BANDS;
export const RING_BANDS: readonly RingBand[] = ["thin", "thick", "band", "flash"];
export const dashFrame = (seconds: number, b: RingBand): string => `objfx_ring_${b}${seconds}`;
/** The angle a dash covers, and where the first one starts after "up". */
export const dashSpan = (seconds: number, ringM: number): number => TAU / seconds - GAP_M / ringM;
export const dashStart = (ringM: number): number => GAP_M / ringM / 2;
export const FX_WASH = "objfx_ring_wash";
function dash(seconds: number, ringM: number, b: RingBand): FxFrame {
  const [inset, w] = BANDS[b];
  const r = ringM - inset;
  const span = dashSpan(seconds, ringM);
  const m = 0.04;
  return F(`ring_${b}${seconds}`, [(r - w / 2) * Math.cos(span) - m, -m, r + w / 2 + m, (r + w / 2) * Math.sin(span) + m], 64, (g) => {
    g.strokeStyle = `rgb(${PLAIN})`;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, span);
    g.stroke();
  });
}

/* ---------------- the marker ---------------- */

/** The marker's size on the map (m), as the game's event pins. */
export const PIN = { disc: 0.35, up: 0.84, arc: 0.44, arcW: 0.09 } as const;
export type MarkerIcon = "lamp" | "rounds" | "aerial";
export const MARKER_ICONS: readonly MarkerIcon[] = ["lamp", "rounds", "aerial"];
/** The disc with its icon: amber, and warm white when the job is done. */
export const FX_DISC: Readonly<Record<MarkerIcon, readonly [amber: string, white: string]>> = {
  lamp: ["objfx_disc_lamp", "objfx_disc_lampw"],
  rounds: ["objfx_disc_rounds", "objfx_disc_roundsw"],
  aerial: ["objfx_disc_aerial", "objfx_disc_aerialw"],
};
/** The tip under the disc, and under the arc's band (it hangs below it, not behind it). */
export const FX_TIP = "objfx_tip_disc";
export const FX_TIP_ARC = "objfx_tip_arc";
/** The dark band behind the arc; one of `ARC_SEGS` pieces of the arc, from "up" clockwise. */
export const FX_ARC_BAND = "objfx_arc_band";
export const FX_ARC_SEG = "objfx_arc_seg";
export const ARC_SEGS = 24;
/** The arrow beside the disc at the screen's edge, pointing right. */
export const FX_ARROW = "objfx_edge_arrow";
/** The waiting marker's pulse ring at these radii (m): the nearest one is scaled a little, so its line stays as thin. */
export const PULSE_R = [0.3, 0.42, 0.55, 0.7] as const;
export const FX_PULSE: readonly string[] = PULSE_R.map((_, i) => `objfx_pulse_r${i}`);
export const MARKER_AMBER = "#ffb648";
export const MARKER_WHITE = "#fff0d6";

function icon(g: G, c: MarkerIcon, col: string): void {
  g.fillStyle = g.strokeStyle = col;
  g.lineWidth = 0.045;
  g.lineCap = "round";
  g.beginPath();
  if (c === "lamp") {
    // a street lamp, the mark on the vault's leaf
    g.moveTo(-0.09, 0.2);
    g.lineTo(-0.09, -0.12);
    g.quadraticCurveTo(-0.09, -0.19, -0.02, -0.19);
    g.lineTo(0.06, -0.19);
    g.stroke();
    g.fillRect(0.01, -0.19, 0.16, 0.07);
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(0.05, -0.06);
    g.lineTo(0.0, 0.08);
    g.moveTo(0.09, -0.06);
    g.lineTo(0.09, 0.09);
    g.moveTo(0.13, -0.06);
    g.lineTo(0.18, 0.08);
    g.stroke();
  } else if (c === "rounds") {
    // the three rounds painted on both trucks
    for (const x of [-0.13, 0, 0.13]) {
      g.beginPath();
      g.moveTo(x - 0.045, -0.05);
      g.quadraticCurveTo(x - 0.04, -0.15, x, -0.2);
      g.quadraticCurveTo(x + 0.04, -0.15, x + 0.045, -0.05);
      g.closePath();
      g.fill();
      g.fillRect(x - 0.045, -0.02, 0.09, 0.2);
    }
  } else {
    // an aerial calling
    g.moveTo(0, 0.2);
    g.lineTo(0, -0.06);
    g.stroke();
    g.beginPath();
    g.arc(0, -0.09, 0.04, 0, TAU);
    g.fill();
    for (const r of [0.11, 0.19]) for (const s of [0, Math.PI]) {
      g.beginPath();
      g.arc(0, -0.09, r, s - 0.65, s + 0.65);
      g.stroke();
    }
  }
}
const disc = (id: string, c: MarkerIcon, col: string): FxFrame => F(id, square(PIN.disc + 0.03), 96, (g) => {
  g.fillStyle = col;
  g.beginPath();
  g.arc(0, 0, PIN.disc, 0, TAU);
  g.fill();
  g.fillStyle = "#14181c";
  g.beginPath();
  g.arc(0, 0, PIN.disc - 0.055, 0, TAU);
  g.fill();
  icon(g, c, col);
});
/** The marker's tip: from (0, 0), the point, up to `top` m under the disc's middle. */
const tip = (id: string, top: number): FxFrame => {
  const half = (0.19 * (PIN.up - top)) / (PIN.up - 0.22);
  return F(id, [-half - 0.03, -PIN.up + top - 0.03, half + 0.03, 0.03], 96, (g) => {
    g.fillStyle = `rgb(${PLAIN})`;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-half, -PIN.up + top);
    g.lineTo(half, -PIN.up + top);
    g.closePath();
    g.fill();
  });
};
const circle = (id: string, r: number, w: number, col: string, from = 0, to = TAU): FxFrame => F(id, square(r + w / 2 + 0.03), 96, (g) => {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.arc(0, 0, r, from, to);
  g.stroke();
});

/** Every frame, for rings of these many dashes. */
export function objectiveFxFrames(seconds: readonly number[], ringM: number): FxFrame[] {
  const out: FxFrame[] = [
    F("light_halo", square(1), 64, (g) => halo(g, 0, 0, 1, PLAIN, 1)),
    ...([["lamp_amber", AMBER], ["lamp_lampw", LAMPW], ["lamp_white", WHITE]] as const).map(([id, rgb]) => F(id, square(LAMP_R * 7), 96, (g) => lamp(g, 0, 0, LAMP_R, rgb, 1))),
    ...([["coil_amber", AMBER], ["coil_white", WHITE]] as const).map(([id, rgb]) => F(id, square(0.6), 72, (g) => coilLight(g, 0, rgb, 1))),
    ...Object.values(FX_PANELS).map(([name, w, h, rgb, k, bloom]) => {
      const r = Math.max(w, h) * bloom * 0.5;
      return F(name.slice(6), [-Math.max(r, w / 2 + 0.03), -Math.max(r, h / 2 + 0.03), Math.max(r, w / 2 + 0.03), Math.max(r, h / 2 + 0.03)], 72, (g) => panel(g, 0, 0, w, h, rgb, k, bloom));
    }),
    F("ring_wash", square(ringM + 0.1), 16, (g) => {
      const q = g.createRadialGradient(0, 0, ringM * 0.55, 0, 0, ringM);
      q.addColorStop(0, `rgba(${PLAIN},0)`);
      q.addColorStop(1, `rgba(${PLAIN},1)`);
      g.fillStyle = q;
      g.beginPath();
      g.arc(0, 0, ringM, 0, TAU);
      g.fill();
    }),
    ...[...new Set(seconds)].flatMap((n) => RING_BANDS.map((b) => dash(n, ringM, b))),
    ...MARKER_ICONS.flatMap((c) => [disc(FX_DISC[c][0].slice(6), c, MARKER_AMBER), disc(FX_DISC[c][1].slice(6), c, MARKER_WHITE)]),
    tip("tip_disc", 0.22),
    tip("tip_arc", PIN.arc + PIN.arcW / 2),
    circle("arc_band", PIN.arc, PIN.arcW + 0.05, "rgba(12,14,16,0.85)"),
    F("arc_seg", [-0.03, -PIN.arc - PIN.arcW / 2 - 0.03, (PIN.arc + PIN.arcW / 2) * Math.sin(TAU / ARC_SEGS) + 0.05, -(PIN.arc - PIN.arcW / 2) * Math.cos(TAU / ARC_SEGS) + 0.03], 96, (g) => {
      g.strokeStyle = `rgb(${PLAIN})`;
      g.lineWidth = PIN.arcW;
      g.beginPath();
      g.arc(0, 0, PIN.arc, -Math.PI / 2, -Math.PI / 2 + TAU / ARC_SEGS + 0.03); // a hair into the next one: no seam
      g.stroke();
    }),
    F("edge_arrow", [0.53, -0.2, 0.81, 0.2], 96, (g) => {
      g.fillStyle = `rgb(${PLAIN})`;
      g.beginPath();
      g.moveTo(0.78, 0);
      g.lineTo(0.56, -0.17);
      g.lineTo(0.56, 0.17);
      g.closePath();
      g.fill();
    }),
    ...PULSE_R.map((r, i) => circle(`pulse_r${i}`, r, 0.05, `rgb(${PLAIN})`)),
  ];
  return out;
}
const specOf = (f: FxFrame): FrameSpec => ({ name: f.name, w: Math.ceil((f.box[2] - f.box[0]) * f.px), h: Math.ceil((f.box[3] - f.box[1]) * f.px) });
export function objectiveFxLayout(frames: readonly FxFrame[]): AtlasLayout {
  return packAtlas(frames.map(specOf), 1024);
}
export function paintObjectiveFx(g: G, frames: readonly FxFrame[], layout: AtlasLayout): void {
  for (const f of frames) {
    const p = layout.frames.find((q) => q.name === f.name);
    if (!p) continue;
    g.save();
    g.beginPath();
    g.rect(p.x, p.y, p.w, p.h);
    g.clip();
    g.translate(p.x, p.y);
    g.scale(f.px, f.px);
    g.translate(-f.box[0], -f.box[1]);
    f.draw(g);
    g.restore();
  }
}
/** Where a frame's zero point lies in it (0–1, may lie outside) and its size (m): what a sprite needs to stand on its zero point. */
export interface FxPlace {
  readonly ox: number;
  readonly oy: number;
  readonly w: number;
  readonly h: number;
  readonly px: number;
}
const places = new Map<string, FxPlace>();
/** The place of frame `name` (every ensured frame has one). */
export const fxPlace = (name: string): FxPlace => places.get(name) ?? { ox: 0.5, oy: 0.5, w: 1, h: 1, px: 1 };
function notePlaces(frames: readonly FxFrame[]): void {
  for (const f of frames) {
    const s = specOf(f);
    const w = s.w / f.px;
    const h = s.h / f.px;
    places.set(f.name, { ox: -f.box[0] / w, oy: -f.box[1] / h, w, h, px: f.px });
  }
}
/** The atlas for rings of these many dashes (one per second of the job) and this reach. Idempotent. */
export function ensureObjectiveFx(scene: Phaser.Scene, seconds: readonly number[], ringM: number): void {
  const frames = objectiveFxFrames(seconds, ringM);
  notePlaces(frames);
  if (typeof document === "undefined" || scene.textures.exists(OBJECTIVE_FX)) return;
  const layout = objectiveFxLayout(frames);
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  addGeneratedTexture(
    scene,
    OBJECTIVE_FX,
    canvas,
    (g) => paintObjectiveFx(g, frames, layout),
    (tex) => {
      for (const f of layout.frames) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
    },
  );
}
