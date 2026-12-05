import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";
import { relightCharSteps } from "./charRelight";

/**
 * Story 9.2 (CR-A, X9), ported from the approved page `docs/art/9-2/src/heli.ts › crewABody / crewAArm`: "the Guard
 * crew chief who leans out of the door and pulls you in", in the survivors' take-4 style (their grey see-through
 * outline), top-down, facing the walkers (south, +y): olive flight suit, survival vest, flight helmet with the dark
 * visor down, boom mic, gloves. Q6 (main session, designer pick): the vest and cuff tape are white-grey (people), not
 * amber (amber = an event you can use). Today's poses and timing (`crewPose.ts`) are unchanged; the arm stays its own
 * sprite. Relit with the characters' 9.13 relight (ss 2 at 34 px per radius), in slices on the main thread (two small
 * pictures; ≤ `CREW_SLICE_MS` a frame); the plain drawing shows until the relit pictures land.
 *
 * One canvas atlas `atlas_crew`: `crew_body_0` (the body, centred) and `crew_arm_0` (the arm, its shoulder at
 * `CREW_ARM_ORIGIN_PX` from the left, middle height), each `CREW_PX` square.
 */
export const ATLAS_CREW = "atlas_crew";
export const CREW_BODY = "crew_body_0";
export const CREW_ARM = "crew_arm_0";
/** Frame side (px) and px per body radius (the 9.13 characters' 34). */
export const CREW_PX = 96;
export const CREW_PX_PER_R = 34;
/** The arm frame's shoulder (px from its left edge). */
export const CREW_ARM_ORIGIN_PX = 6;
/** Relight supersampling and the per-frame slice budget (ms, 9.13's 4 ms a frame). */
const SS = 2;
export const CREW_SLICE_MS = 4;
/** Q6: white-grey reflective tape (people's colour family) and its sheen. */
const TAPE = "#c9ccc8";
const TAPE_SHINE = "rgba(255,255,255,0.55)";
const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

/** The crew member's body radius (m). */
export const CREW_R_M = 0.3;
const OUT = "rgba(6,6,6,0.7)";
export function crewABody(g: G, r: number): void {
  const ow = Math.max(1, r * 0.08);
  g.lineJoin = "round";
  g.strokeStyle = OUT;
  g.lineWidth = ow;
  const ell = (x: number, y: number, rx: number, ry: number, col: string): void => {
    g.beginPath();
    g.ellipse(x * r, y * r, rx * r, ry * r, 0, 0, TAU);
    g.fillStyle = col;
    g.fill();
    g.stroke();
  };
  // the far (left) arm at rest, along the body
  ell(-0.88, 0.16, 0.2, 0.42, "#434a39");
  ell(-0.9, 0.55, 0.13, 0.13, "#2a2622"); // glove
  // shoulders in the flight suit
  ell(0, 0, 1.0, 0.68, "#4c5541");
  // the survival vest over them, its pouches, the white-grey reflective tape across the back (Q6; the shoulders seen above)
  g.beginPath();
  g.ellipse(0, 0.02, 0.78, 0.55, 0, 0, TAU);
  g.fillStyle = "#6a6648";
  g.fill();
  g.stroke();
  for (const x of [-0.55, 0.45]) {
    g.beginPath();
    g.rect((x - 0.12) * r, 0.18 * r, 0.24 * r, 0.24 * r);
    g.fillStyle = "#5a573d";
    g.fill();
    g.stroke();
  }
  g.fillStyle = TAPE;
  g.fillRect(-0.74 * r, -0.12 * r, 1.48 * r, 0.12 * r);
  g.fillStyle = TAPE_SHINE;
  g.fillRect(-0.74 * r, -0.1 * r, 1.48 * r, 0.03 * r);
  // the flight helmet (olive shell, dark visor down, toward the walkers), the boom mic
  ell(0, 0.05, 0.46, 0.5, "#3e4535");
  g.beginPath();
  g.ellipse(0, 0.28 * r, 0.34 * r, 0.2 * r, 0, 0, Math.PI);
  g.fillStyle = "#14181d";
  g.fill();
  g.stroke();
  g.fillStyle = "rgba(170,190,210,0.5)";
  g.beginPath();
  g.ellipse(-0.14 * r, 0.33 * r, 0.1 * r, 0.04 * r, 0, 0, TAU);
  g.fill();
  g.strokeStyle = "#1a1a1a";
  g.lineWidth = Math.max(1, r * 0.06);
  g.beginPath();
  g.moveTo(0.36 * r, 0.14 * r);
  g.quadraticCurveTo(0.42 * r, 0.42 * r, 0.16 * r, 0.5 * r);
  g.stroke();
}
export function crewAArm(g: G, r: number): void {
  // the waving arm from the shoulder (origin) along +x: sleeve, the reflective cuff band, glove
  const ow = Math.max(1, r * 0.08);
  g.strokeStyle = OUT;
  g.lineWidth = ow;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(0, -0.17 * r);
  g.lineTo(1.25 * r, -0.13 * r);
  g.quadraticCurveTo(1.36 * r, 0, 1.25 * r, 0.13 * r);
  g.lineTo(0, 0.17 * r);
  g.closePath();
  g.fillStyle = "#4c5541";
  g.fill();
  g.stroke();
  g.fillStyle = TAPE;
  g.fillRect(1.0 * r, -0.14 * r, 0.1 * r, 0.28 * r);
  g.beginPath();
  g.ellipse(1.42 * r, 0, 0.2 * r, 0.17 * r, 0, 0, TAU);
  g.fillStyle = "#2a2622";
  g.fill();
  g.stroke();
}

/** Frame rects in the atlas (x, y, w, h). */
export const CREW_FRAMES = {
  [CREW_BODY]: [0, 0, CREW_PX, CREW_PX],
  [CREW_ARM]: [CREW_PX + 2, 0, CREW_PX, CREW_PX],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export const CREW_ATLAS_W = 2 * CREW_PX + 2;
export const CREW_ATLAS_H = CREW_PX;

type Make = (w: number, h: number) => HTMLCanvasElement;
const domMake: Make = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

/** Where each picture's drawing origin sits in its frame (px). */
const ORIGIN: Readonly<Record<string, readonly [number, number]>> = { [CREW_BODY]: [CREW_PX / 2, CREW_PX / 2], [CREW_ARM]: [CREW_ARM_ORIGIN_PX, CREW_PX / 2] };
const DRAW: Readonly<Record<string, (g: G, r: number) => void>> = { [CREW_BODY]: crewABody, [CREW_ARM]: crewAArm };
const SEED: Readonly<Record<string, number>> = { [CREW_BODY]: 913, [CREW_ARM]: 917 };

/** The relit pictures once made (kept as pixels: a lost graphics context repaints from them). */
const lit = new Map<string, ImageData>();
let job: { name: string; it: Generator<number, { base: HTMLCanvasElement }, void> } | null = null;
let queue: string[] = [];
let canvasRef: HTMLCanvasElement | null = null;
let texRef: { refresh(): void } | null = null;
let make: Make = domMake;

/** Paints the atlas: each frame relit if its picture is in, else the plain drawing. */
export function paintCrewAtlas(c: G): void {
  c.clearRect(0, 0, CREW_ATLAS_W, CREW_ATLAS_H);
  for (const [name, [x, y]] of Object.entries(CREW_FRAMES)) {
    const pic = lit.get(name);
    if (pic) {
      c.putImageData(pic, x, y);
      continue;
    }
    const [ox, oy] = ORIGIN[name] as readonly [number, number];
    c.save();
    c.translate(x + ox, y + oy);
    (DRAW[name] as (g: G, r: number) => void)(c, CREW_PX_PER_R);
    c.restore();
  }
}

/** Bakes `atlas_crew` once per game (no-op when it exists) and queues the relight. */
export function ensureCrewAtlas(scene: Phaser.Scene, makeCanvas: Make = domMake): void {
  if (scene.textures.exists(ATLAS_CREW)) return;
  make = makeCanvas;
  const canvas = makeCanvas(CREW_ATLAS_W, CREW_ATLAS_H);
  const tex = addGeneratedTexture(scene, ATLAS_CREW, canvas, paintCrewAtlas, (t) => {
    for (const [name, [x, y, w, h]] of Object.entries(CREW_FRAMES)) t.add(name, 0, x, y, w, h);
  });
  canvasRef = canvas;
  texRef = tex;
  queue = Object.keys(CREW_FRAMES).filter((n) => !lit.has(n));
}

function startJob(name: string): void {
  const [ox, oy] = ORIGIN[name] as readonly [number, number];
  const src = make(CREW_PX * SS, CREW_PX * SS);
  const sg = src.getContext("2d") as G;
  sg.translate(ox * SS, oy * SS);
  (DRAW[name] as (g: G, r: number) => void)(sg, CREW_PX_PER_R * SS);
  job = { name, it: relightCharSteps(src, CREW_PX, SS, CREW_PX_PER_R * SS, SEED[name] as number, make) };
}

/** Runs the relight for up to `budgetMs`; true while work remains. Each finished picture repaints the atlas. */
export function pumpCrewRelight(budgetMs = CREW_SLICE_MS, now: () => number = () => performance.now()): boolean {
  const t0 = now();
  while (job || queue.length) {
    if (!job) startJob(queue.shift() as string);
    const j = job as NonNullable<typeof job>;
    let r = j.it.next();
    while (!r.done && now() - t0 < budgetMs) r = j.it.next();
    if (!r.done) return true;
    const base = r.value.base;
    lit.set(j.name, (base.getContext("2d") as G).getImageData(0, 0, CREW_PX, CREW_PX));
    job = null;
    if (canvasRef && texRef) {
      paintCrewAtlas(canvasRef.getContext("2d") as G);
      texRef.refresh();
    }
    if (now() - t0 >= budgetMs) return job !== null || queue.length > 0;
  }
  return false;
}

/** Both relit pictures are in (checks). */
export function crewRelitReady(): boolean {
  return lit.size === Object.keys(CREW_FRAMES).length;
}

/** Tests: a fresh page. */
export function resetCrewArtForTests(): void {
  lit.clear();
  job = null;
  queue = [];
  canvasRef = null;
  texRef = null;
  make = domMake;
}
