/**
 * Story 9.2 proposal, X9: the extraction helicopter and its crew.
 *
 * HELICOPTER BRIEF (one model): "A National Guard light helicopter that came down into a dead city at night to take
 * the last people out." Every element follows from it:
 * - TYPE: today's size, layout and parts are kept (body frame 7.3 × 2.2 m, nose west, 4 blades on a 7.5 m disc, skids,
 *   tail beacon, the crew door on the south side). The real type that IS that: an OH-6 / MH-6 "Little Bird" class
 *   light helicopter (egg cabin, bubble canopy, slim boom, T-tail, 4 blades, skids). HE-A dresses it as the Guard's:
 *   matte olive drab, a white roof panel (the rescue ID for anyone above: today's white mark, kept), soot aft of the
 *   exhaust (it has been flying all night), rain beading on the canopy. HE-B: the same airframe as a civil air rescue
 *   (navy and white, reflective band): the other believable owner.
 * - LIGHT: the key light from the upper left like everything else (canopy glint upper-left, cast shadow down-right on
 *   the ground at landing); its own lights are the red tail beacon (1 Hz) and the nose searchlight, whose pool keeps
 *   today's sweep, size and BL4 "no hot core", now joined to the nose by a faint beam in the rain.
 * - ROTOR: the same disc spun at the game's 14 rad/s, but the blades are drawn motion-blurred (each a wedge fading
 *   behind it) with the tip-path ring: at 2.2 turns per second sharp blades read as slow sticks.
 *
 * CREW BRIEF: "the Guard crew chief who leans out of the door and pulls you in". Take-4 character style (the
 * survivors' drawing kit, the 9.13 relight, today's grey see-through outline), top-down, facing the walkers (south):
 * olive flight suit, survival vest with the amber reflective tape (the extraction is the event you can use), the
 * flight helmet with a dark visor, gloves. Today's poses and timing (`crewPose.ts`) kept: step out 0.5 s, wave
 * (7 rad/s, ±0.6 rad), pull-in 0.8 s per boarding, climb back 0.4 s. The arm stays its own sprite (as `CrewView`).
 */
import { captured, fakeScene, frameCanvas } from "../../photoreal-5/src/textureShim";
import { run } from "../../photoreal-5/src/kit";
import { ensureHeliAtlas, ATLAS_HELI, HELI_BODY, HELI_ROTOR, HELI_PAD, HELI_BEAM, HELI_BEACON, HELI_BODY_M, HELI_PX_PER_M, HELI_ROTOR_M, HELI_BEACON_AT_M, PAD_FRAME_PX, PAD_RING_PX } from "../../../../apps/client/src/render/city/heliArt";
import { heliPose, DESCEND_S, ROTOR_RAD_S, BEAM_RX_M, BEAM_RY_M, BEAM_R_M, BEAM_SWEEP_HZ, flyOutDxM, type HeliPose } from "../../../../apps/client/src/render/heliPose";
import { crewPose, createCrewPose, CREW_STEP_S, CREW_CLIMB_S, CREW_PULL_S, CREW_DOOR_M, CREW_STAND_M } from "../../../../apps/client/src/render/crewPose";
import { relightCharSteps } from "../../../../apps/client/src/render/city/charRelight";
import { make, type G } from "./render";
import { renderTake } from "./takeA";
import { renderNow, drawRain } from "./render";
import { MAP, balanceNow } from "./world";

const TAU = Math.PI * 2;
const evac = balanceNow.waves.evac;
export type HeliTake = "now" | "A" | "B";
export type CrewTake = "now" | "A";

/* ================================================================ NOW: the game's own pictures */
function nowFrames(): Record<string, HTMLCanvasElement> {
  if (!captured.has(ATLAS_HELI)) ensureHeliAtlas(fakeScene, () => document.createElement("canvas"));
  return {
    body: frameCanvas(ATLAS_HELI, HELI_BODY),
    rotor: frameCanvas(ATLAS_HELI, HELI_ROTOR),
    pad: frameCanvas(ATLAS_HELI, HELI_PAD),
    beam: frameCanvas(ATLAS_HELI, HELI_BEAM),
    beacon: frameCanvas(ATLAS_HELI, HELI_BEACON),
  };
}

/* ================================================================ HE-A / HE-B: the body */
interface Livery {
  base: string;
  hi: string;
  lo: string;
  belly: string;
  roofPanel: string;
  band: string | null;
  boom: string;
}
const LIVERY: Record<"A" | "B", Livery> = {
  A: { base: "#4b5441", hi: "#69735b", lo: "#2b3125", belly: "#3a4133", roofPanel: "rgba(226,224,214,0.82)", band: null, boom: "#454d3b" },
  B: { base: "#26344a", hi: "#3e4f69", lo: "#141c28", belly: "#1c2636", roofPanel: "rgba(236,236,232,0.9)", band: "#d9dde3", boom: "#2c3a52" },
};
let HL: string | null = null;
function part(g: G, name: string, fn: () => void): void {
  if (!HL) return fn();
  g.save();
  if (HL !== name) g.globalAlpha *= 0.22;
  fn();
  g.restore();
  if (HL === name) {
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.restore();
  }
}
export const HELI_PARTS = ["fuselage", "canopy", "engine", "door", "roof panel", "tail boom", "tail", "tail rotor", "skids", "searchlight", "beacon"] as const;

/** The body in metres round the hub (nose to −x), as `heliArt.ts › drawBody` is laid out. */
function drawBodyTake(g: G, take: "A" | "B", wet: boolean): void {
  const L = LIVERY[take];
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
    g.fillStyle = LIVERY[take].lo;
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
    g.fillStyle = take === "A" ? "rgba(40,44,36,0.9)" : "rgba(30,40,60,0.9)";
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

/** The rotor (A / B): 4 motion-blurred blades + the tip-path ring + hub, at the game's 7.5 m disc. */
function drawRotorTake(g: G): void {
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

/* ================================================================ crew: Now and CR-A */
/** Today's `CrewView` figure, re-drawn with the same calls (Graphics → Canvas), in metres. */
function crewNowBody(g: G): void {
  g.fillStyle = "#4a5240";
  g.beginPath();
  g.ellipse(0, 0, 0.3, 0.2, 0, 0, TAU);
  g.fill();
  g.fillStyle = "#d9a441";
  g.fillRect(-0.3 * 0.85, -0.03, 0.3 * 1.7, 0.06);
  g.fillStyle = "#1d2024";
  g.beginPath();
  g.arc(0, 0, 0.15, 0, TAU);
  g.fill();
  g.fillStyle = "#6d7e8c";
  g.beginPath();
  g.ellipse(0, 0.15 * 0.45, 0.15 * 0.6, 0.15 * 0.3, 0, 0, TAU);
  g.fill();
}
function crewNowArm(g: G): void {
  g.fillStyle = "#2c3127";
  rr(g, 0, -0.05, 0.42, 0.1, 0.05);
  g.fill();
  g.fillStyle = "#d9a441";
  g.beginPath();
  g.arc(0.42, 0, 0.06, 0, TAU);
  g.fill();
}
/** CR-A drawn in the survivors' style at `r` px per radius (radius 0.3 m), facing south (+y), for the relight. */
const CREW_R_M = 0.3;
const OUT = "rgba(6,6,6,0.7)";
function crewABody(g: G, r: number): void {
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
  // the survival vest over them, its pouches, the amber reflective tape across the back (the shoulders seen above)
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
  g.fillStyle = "#d9a441";
  g.fillRect(-0.74 * r, -0.12 * r, 1.48 * r, 0.12 * r);
  g.fillStyle = "rgba(255,240,200,0.6)";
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
function crewAArm(g: G, r: number): void {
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
  g.fillStyle = "#d9a441";
  g.fillRect(1.0 * r, -0.14 * r, 0.1 * r, 0.28 * r);
  g.beginPath();
  g.ellipse(1.42 * r, 0, 0.2 * r, 0.17 * r, 0, 0, TAU);
  g.fillStyle = "#2a2622";
  g.fill();
  g.stroke();
}
interface CrewPics {
  body: HTMLCanvasElement;
  arm: HTMLCanvasElement;
  bodyPlain: HTMLCanvasElement;
  armPlain: HTMLCanvasElement;
  ms: number;
}
let crewPics: CrewPics | null = null;
const PXR = 34;
const SS = 2;
function relit(draw: (g: G, r: number) => void, n: number, ox: number, oy: number, seed: number): { lit: HTMLCanvasElement; plain: HTMLCanvasElement; ms: number } {
  const plain = make(n, n);
  const pg = plain.getContext("2d")!;
  pg.translate(ox, oy);
  draw(pg, PXR);
  const src = make(n * SS, n * SS);
  const sg = src.getContext("2d", { willReadFrequently: true })!;
  sg.translate(ox * SS, oy * SS);
  draw(sg, PXR * SS);
  const t0 = performance.now();
  const l = run(relightCharSteps(src, n, SS, PXR * SS, seed, make));
  return { lit: l.base, plain, ms: performance.now() - t0 };
}
/** CR-A: the body and the arm relit with the game's own 9.13 relight (ss 2 at 34 px per radius), as the bake would. */
export function crewA(): CrewPics {
  if (crewPics) return crewPics;
  const N = 96;
  const b = relit(crewABody, N, N / 2, N / 2, 913);
  const a = relit(crewAArm, N, 6, N / 2, 917);
  crewPics = { body: b.lit, arm: a.lit, bodyPlain: b.plain, armPlain: a.plain, ms: b.ms + a.ms };
  return crewPics;
}

/* ================================================================ composing a moment */
export interface Moment {
  t: number;
  heli: HeliPose;
  crew: ReturnType<typeof createCrewPose>;
  walkers: { x: number; y: number; a: number; aboard: boolean }[];
  beaconOn: boolean;
  rotorA: number;
  /** the takes' searchlight (pool centre, radius m, strength 0–1) and the game's own (Now) */
  beam: { x: number; y: number; on: boolean; r: number; a: number };
  beamNow: { x: number; y: number; on: boolean; r: number; a: number };
  phase: string;
  /** camera zoom × and dawn x (m, −1 none), white fade 0–1 */
  zoom: number;
  dawnX: number;
  white: number;
  /** the takes' heading: the nose's screen angle (rad; π = west, today's fixed picture), its rate (rad/s), the bank (rad) */
  yaw: number;
  yawRate: number;
  bank: number;
}

/**
 * HEADING (designer 2026-11-30: "it's not facing where it goes … going backward to exit the map"). The game draws the
 * body unrotated (nose west) and flies it EAST in the fly-out: tail first. The takes turn it, keeping 12.2's path
 * and timing exactly (`heliPose`):
 * - arrival: it comes in nose first from the east and settles onto the pad heading: yaw 200° → 180° (nose west) over
 *   the 2 s descent (smoothstep), so the door (left side) faces south where the crew steps out and the walkers come;
 * - on the pad: 180° (today's picture);
 * - lift-off: a hover turn to the right (through north, away from the door side) onto the exit track
 *   atan2(−11, 30 m) = −20°: 160° in the first 1.4 s of the fly-out (smoothstep; mean 114°/s, peak 171°/s), while
 *   12.2's smoothstep has moved it only 2.4 m; from then on it flies nose first;
 * - bank: into the turn, 0.06 s per rad/s of yaw rate, capped at 12° (drawn as the body narrowing across and its
 *   ground shadow sliding to the outside of the turn).
 */
export const YAW = { approachDeg: 200, padDeg: 180, turnS: 1.4, bankK: 0.06, bankMaxDeg: 12 } as const;
const D2R = Math.PI / 180;
function sm(u: number): number {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
}
function smD(u: number): number {
  const x = Math.min(1, Math.max(0, u));
  return u < 0 || u > 1 ? 0 : 6 * x * (1 - x);
}
export const EXIT_HEADING = (): number => Math.atan2(-11, flyOutDxM(MAP, 24));
export function yawAt(t: number): { yaw: number; rate: number } {
  const pad = YAW.padDeg * D2R;
  if (t < DESCEND_S) {
    const a = YAW.approachDeg * D2R;
    return { yaw: a + (pad - a) * sm(t / DESCEND_S), rate: ((pad - a) * smD(t / DESCEND_S)) / DESCEND_S };
  }
  if (t < T_LIFT) return { yaw: pad, rate: 0 };
  let target = EXIT_HEADING();
  while (target < pad) target += Math.PI * 2; // turn to the right (increasing screen angle: via north)
  const u = (t - T_LIFT) / YAW.turnS;
  return { yaw: pad + (target - pad) * sm(u), rate: ((target - pad) * smD(u)) / YAW.turnS };
}
/**
 * The extraction timeline the page plays (seconds from the vote opening), from the game's numbers and pure poses:
 * descent 2 s (`DESCEND_S`), the vote (15 s, cut short here: 1.5 s), the walk (two survivors from 7 and 9 m away at
 * 3.5 m/s; each boarding at the door starts a 0.8 s pull-in), the crew climbs back 0.4 s, the lift-off beat 0.5 s
 * (`evac.liftBeatS`), then the fly-out (`evac.flyOutS` 8 s, `heliPose` extract) with 12.3's zoom-out to 0.6× over 3 s
 * and the dawn line sweeping west over 6 s; the white fade lands when the helicopter reaches the map's east edge.
 */
export const VOTE_S = 1.5;
const PAD = { x: 24, y: 15.9 };
const WALK0 = [
  { x: 24 - 6.2, y: 15.9 + 4.6 },
  { x: 24 + 4.4, y: 15.9 + 8.2 },
];
const SPEED = 3.5;
export const T_START = DESCEND_S + VOTE_S;
function walkT(i: number): number {
  const w = WALK0[i]!;
  return Math.hypot(PAD.x + CREW_DOOR_M.x - w.x, PAD.y + CREW_DOOR_M.y + 0.3 - w.y) / SPEED;
}
export const T_ABOARD = T_START + Math.max(walkT(0), walkT(1));
export const T_LIFT = T_ABOARD + Math.max(CREW_CLIMB_S, evac.liftBeatS);
export const T_END = T_LIFT + evac.flyOutS;
const FLY_DX = flyOutDxM(MAP, PAD.x);
/**
 * SEARCHLIGHT (designer 2026-11-30: "makes sense when flying but when landed its orientation is a bit strange"). Today
 * the pool sweeps a 7 × 5 m ellipse round the PAD (sin(0.5 t)), tied to nothing, also on the pad. In the takes the
 * light comes from the pod under the nose in every phase. Flying (the descent, a Stay lift-off): it sweeps ±40° round
 * the heading at today's rhythm, its pool 6 m out (today's ellipse's mean reach), radius 3.2 m. On the pad, by the
 * choice `LS`:
 * - LS-A: it swings down to a steady pool on the boarding area just outside the door (south, 1.5 m radius = 3 m
 *   across), easing there over the last 0.5 s of the descent, back to the sweep at lift-off (0.5 s);
 * - LS-B: off on the pad (eases out over 0.3 s after touchdown, back on at lift-off): the beacon and pad ring guide;
 * - LS-C: a fixed landing light straight ahead of the nose, pool centre 4 m ahead, 2 m radius, no sweep.
 * The game hides the light during the Extract fly-out (the dawn); the takes keep that.
 */
export type LsMode = "A" | "B" | "C";
export const LS = { mode: "A" as LsMode };
export const LS_NUM = { sweepDeg: 40, reachM: 6, flyR: BEAM_R_M, doorR: 1.5, aheadM: 4, aheadR: 2, easeInS: 0.5, offS: 0.3, liftS: 0.5 } as const;
function searchlightAt(t: number, m: Moment, on: boolean): Moment["beam"] {
  const hx = PAD.x + m.heli.dx;
  const hy = PAD.y + m.heli.dy;
  const sweep = m.yaw + Math.sin(t * BEAM_SWEEP_HZ) * LS_NUM.sweepDeg * D2R;
  const fx = hx + Math.cos(sweep) * LS_NUM.reachM;
  const fy = hy + Math.sin(sweep) * LS_NUM.reachM;
  // how far into the pad mode: 0 flying … 1 settled on the pad
  let k = 0;
  if (t >= DESCEND_S - LS_NUM.easeInS && t < T_LIFT) k = sm((t - (DESCEND_S - LS_NUM.easeInS)) / LS_NUM.easeInS);
  else if (t >= T_LIFT) k = 1 - sm((t - T_LIFT) / LS_NUM.liftS);
  const mode = LS.mode;
  let px = fx;
  let py = fy;
  let r: number = LS_NUM.flyR;
  let a = 1;
  if (mode === "A") {
    const d = rot(-0.4, 2.4, m.yaw - Math.PI); // the boarding area just outside the door
    px = fx + (hx + d[0] - fx) * k;
    py = fy + (hy + d[1] - fy) * k;
    r = LS_NUM.flyR + (LS_NUM.doorR - LS_NUM.flyR) * k;
  } else if (mode === "C") {
    const d = rot(-LS_NUM.aheadM - 1.2, 0, m.yaw - Math.PI);
    px = fx + (hx + d[0] - fx) * k;
    py = fy + (hy + d[1] - fy) * k;
    r = LS_NUM.flyR + (LS_NUM.aheadR - LS_NUM.flyR) * k;
  } else {
    // B: off after touchdown
    const off = t >= DESCEND_S && t < T_LIFT ? sm((t - DESCEND_S) / LS_NUM.offS) : t >= T_LIFT ? 1 - sm((t - T_LIFT) / LS_NUM.liftS) : 0;
    a = 1 - off;
  }
  return { x: px, y: py, on: on && a > 0.01, r, a };
}

export function momentAt(t: number, out?: Moment): Moment {
  const m: Moment = out ?? { t, heli: { phase: "gone", dx: 0, dy: 0, scale: 1, alpha: 0 }, crew: createCrewPose(), walkers: [], beaconOn: false, rotorA: 0, beam: { x: 0, y: 0, on: false, r: BEAM_R_M, a: 1 }, beamNow: { x: 0, y: 0, on: false, r: BEAM_R_M, a: 1 }, phase: "", zoom: 1, dawnX: -1, white: 0, yaw: Math.PI, yawRate: 0, bank: 0 };
  m.t = t;
  heliPose(t, 0, t >= T_LIFT ? T_LIFT : -1, true, m.heli, evac.flyOutS, FLY_DX);
  const outS = t >= T_START && m.heli.phase === "landed" ? Math.min(t - Math.max(T_START, DESCEND_S), 99) : -1;
  const aboardS = t >= T_ABOARD ? t - T_ABOARD : -1;
  const boards = [0, 1].map((i) => T_START + walkT(i)).filter((b) => b <= t);
  const lastBoard = boards.length ? Math.max(...boards) : -1;
  const pullS = lastBoard >= 0 && outS >= 0 ? t - Math.max(lastBoard, T_START + CREW_STEP_S) : -1;
  crewPose(outS, aboardS, pullS, m.crew);
  m.walkers = WALK0.map((w, i) => {
    const k = t < T_START ? 0 : Math.min(1, (t - T_START) / walkT(i));
    const tx = PAD.x + CREW_DOOR_M.x;
    const ty = PAD.y + CREW_DOOR_M.y + 0.3;
    return { x: w.x + (tx - w.x) * k, y: w.y + (ty - w.y) * k, a: Math.atan2(ty - w.y, tx - w.x), aboard: k >= 1 };
  });
  m.beaconOn = Math.floor(t * 2) % 2 === 0;
  m.rotorA = t * ROTOR_RAD_S;
  const yw = yawAt(t);
  m.yaw = yw.yaw;
  m.yawRate = yw.rate;
  m.bank = Math.max(-YAW.bankMaxDeg * D2R, Math.min(YAW.bankMaxDeg * D2R, yw.rate * YAW.bankK));
  const f = Math.sin(t * BEAM_SWEEP_HZ) * 0.8 + 0.4;
  const beamOn = m.heli.phase !== "gone" && m.heli.phase !== "extracting";
  m.beamNow = { x: PAD.x + Math.cos(f) * BEAM_RX_M, y: PAD.y + Math.sin(f) * BEAM_RY_M, on: beamOn, r: BEAM_R_M, a: 1 };
  m.beam = searchlightAt(t, m, beamOn);
  const fly = t - T_LIFT;
  m.zoom = fly < 0 ? 1 : 1 - (1 - 0.6) * Math.min(1, fly / 3);
  m.dawnX = fly < 0 ? -1 : MAP.widthM - (MAP.widthM + 8) * Math.min(1, fly / 6);
  const heliX = PAD.x + m.heli.dx;
  m.white = fly < 0 ? 0 : Math.min(1, Math.max(0, (heliX - (MAP.widthM - 3)) / 3));
  m.phase = m.heli.phase === "descending" ? "descent" : t < T_START ? "vote" : t < T_ABOARD ? "walk + pull-in" : t < T_LIFT ? "aboard: crew climbs back, lift-off beat" : m.heli.phase === "extracting" ? "fly-out" : "gone";
  return m;
}

/** Draws the helicopter, its pad, beam and crew of a moment, `ppm` px per metre, camera region origin (x0, y0). */
export function drawMoment(g: G, m: Moment, take: HeliTake, crew: CrewTake, x0: number, y0: number, ppm: number, wet = true): void {
  const P = (x: number, y: number): [number, number] => [(x - x0) * ppm, (y - y0) * ppm];
  const B = take === "now" ? m.beamNow : m.beam;
  const h = m.heli;
  const on = h.phase !== "gone";
  const nf = take === "now" ? nowFrames() : null;
  const [hx, hy] = P(PAD.x + h.dx, PAD.y + h.dy);
  const height = (h.scale - 1) * 12;
  if (take === "now") {
    // the game's depths (HeliView / CrewView / PlayerView): survivors 10 (11.74 in a blackout), crew 11.75, then pad,
    // beam, body (its shadow baked in), rotor, beacon all at 11.76 in that order: the pad ring and the beam draw OVER
    // the walkers and the crew chief
  // walkers (survivors) under the crew and the helicopter
  for (const w of m.walkers) if (!w.aboard) drawWalker(g, P(w.x, w.y), w.a, ppm);
  // crew (pickup slot: under the helicopter's body, so it vanishes into the door)
  if (m.crew.visible) {
    const [cx, cy] = P(PAD.x + m.crew.dx, PAD.y + m.crew.dy);
    g.save();
    g.globalAlpha = m.crew.alpha;
    if (crew === "now") {
      g.translate(cx, cy);
      g.scale(ppm, ppm);
      g.save();
      g.translate(0.3 * 0.8, 0);
      g.rotate(m.crew.armRad);
      crewNowArm(g);
      g.restore();
      crewNowBody(g);
    } else {
      const pics = crewA();
      const k = (CREW_R_M / PXR) * ppm; // px per pic px
      // shadow
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.beginPath();
      g.ellipse(cx + 0.1 * ppm, cy + 0.13 * ppm, 0.32 * ppm, 0.24 * ppm, 0, 0, TAU);
      g.fill();
      g.save();
      g.translate(cx + 0.3 * 0.8 * ppm, cy - 0.02 * ppm);
      g.rotate(m.crew.armRad);
      g.drawImage(pics.arm, -6 * k, (-pics.arm.height / 2) * k, pics.arm.width * k, pics.arm.height * k);
      g.restore();
      g.drawImage(pics.body, cx - (pics.body.width / 2) * k, cy - (pics.body.height / 2) * k, pics.body.width * k, pics.body.height * k);
    }
    g.restore();
  }
  // pad ring (descending + landed, alpha 0.55): kept as today in every take (a gameplay marker)
  if (on && (h.phase === "descending" || h.phase === "landed")) {
    const pf = nf?.pad ?? nowFrames().pad;
    const side = (evac.padRadiusM * PAD_FRAME_PX) / PAD_RING_PX;
    const [x, y] = P(PAD.x, PAD.y);
    g.globalAlpha = 0.55;
    g.drawImage(pf, x - (side * ppm) / 2, y - (side * ppm) / 2, side * ppm, side * ppm);
    g.globalAlpha = 1;
  }
  // the searchlight pool (ADD, 0.35 × alpha), and in the takes the beam joining it to the nose in the rain
  if (on && B.on) {
    const [bx, by] = P(B.x, B.y);
    const R = B.r * ppm;
    g.save();
    g.globalCompositeOperation = "lighter";
    if (take === "now") {
      g.globalAlpha = 0.35 * h.alpha;
      g.drawImage(nf!.beam, bx - R, by - R, 2 * R, 2 * R);
    } else {
      const gr = g.createRadialGradient(bx, by, 0, bx, by, R);
      gr.addColorStop(0, `rgba(235,242,255,${(0.19 * h.alpha * B.a * (B.r < 2.5 ? 1.25 : 1)).toFixed(3)})`);
      gr.addColorStop(0.62, `rgba(235,242,255,${(0.15 * h.alpha * B.a * (B.r < 2.5 ? 1.25 : 1)).toFixed(3)})`);
      gr.addColorStop(1, "rgba(235,242,255,0)");
      g.fillStyle = gr;
      g.fillRect(bx - R, by - R, 2 * R, 2 * R);
      // the beam: from the nose light to the pool, a faint cone lit by the rain
      const nose = rot(-1.84 * h.scale, 0.7 * h.scale, m.yaw - Math.PI);
      const [nx, ny] = P(PAD.x + h.dx + nose[0], PAD.y + h.dy + nose[1]);
      const ang = Math.atan2(by - ny, bx - nx);
      const len = Math.hypot(bx - nx, by - ny);
      g.translate(nx, ny);
      g.rotate(ang);
      const bg = g.createLinearGradient(0, 0, len, 0);
      bg.addColorStop(0, `rgba(235,242,255,${(0.07 * h.alpha * B.a).toFixed(3)})`);
      bg.addColorStop(1, `rgba(235,242,255,${(0.015 * h.alpha * B.a).toFixed(3)})`);
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(0, -0.08 * ppm);
      g.lineTo(len, -R * 0.55);
      g.lineTo(len, R * 0.55);
      g.lineTo(0, 0.08 * ppm);
      g.closePath();
      g.fill();
      if (wet) {
        // rain streaks catching the beam
        for (let i = 0; i < 16; i++) {
          const u = ((i * 0.618 + m.t * 0.9) % 1) * len;
          const v = ((i * 0.37) % 1 - 0.5) * (0.16 * ppm + (R * 1.0 * u) / len);
          g.fillStyle = `rgba(230,238,250,${(0.22 * h.alpha * B.a).toFixed(3)})`;
          g.fillRect(u, v, Math.max(1, 0.02 * ppm), Math.max(2, 0.22 * ppm));
        }
      }
    }
    g.restore();
  }
    if (!on) return;
  } else {
    // the takes' order, bottom to top, from above: the pad paint and the shadow on the ground, the people standing on
    // it, the searchlight lighting them, the body over the crew in the door, the rotor over the body, the beacon on top
  // pad ring (descending + landed, alpha 0.55): kept as today in every take (a gameplay marker)
  if (on && (h.phase === "descending" || h.phase === "landed")) {
    const pf = nf?.pad ?? nowFrames().pad;
    const side = (evac.padRadiusM * PAD_FRAME_PX) / PAD_RING_PX;
    const [x, y] = P(PAD.x, PAD.y);
    g.globalAlpha = 0.55;
    g.drawImage(pf, x - (side * ppm) / 2, y - (side * ppm) / 2, side * ppm, side * ppm);
    g.globalAlpha = 1;
  }
    if (on) {
  // the body's shadow on the ground: down-right along the light, further and softer the higher it is
  if (take !== "now") {
    g.save();
    g.globalAlpha = h.alpha * Math.max(0.15, 0.5 - height * 0.02);
    g.filter = `blur(${Math.max(1, (0.08 + height * 0.04) * ppm)}px)`;
    g.translate(hx + (0.35 + height * 0.55) * 0.55 * ppm, hy + (0.35 + height * 0.55) * 0.83 * ppm);
    // the bank slides the shadow to the outside of the turn
    g.translate(-Math.sin(m.yaw) * m.bank * 0.8 * ppm, Math.cos(m.yaw) * m.bank * 0.8 * ppm);
    g.scale(ppm, ppm);
    g.rotate(m.yaw - Math.PI);
    g.fillStyle = "#000";
    egg(g);
    g.fill();
    g.fillRect(1.3, -0.15, 3.4, 0.3);
    g.restore();
  }
    }
  // walkers (survivors) under the crew and the helicopter
  for (const w of m.walkers) if (!w.aboard) drawWalker(g, P(w.x, w.y), w.a, ppm);
  // crew (pickup slot: under the helicopter's body, so it vanishes into the door)
  if (m.crew.visible) {
    const [cx, cy] = P(PAD.x + m.crew.dx, PAD.y + m.crew.dy);
    g.save();
    g.globalAlpha = m.crew.alpha;
    if (crew === "now") {
      g.translate(cx, cy);
      g.scale(ppm, ppm);
      g.save();
      g.translate(0.3 * 0.8, 0);
      g.rotate(m.crew.armRad);
      crewNowArm(g);
      g.restore();
      crewNowBody(g);
    } else {
      const pics = crewA();
      const k = (CREW_R_M / PXR) * ppm; // px per pic px
      // shadow
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.beginPath();
      g.ellipse(cx + 0.1 * ppm, cy + 0.13 * ppm, 0.32 * ppm, 0.24 * ppm, 0, 0, TAU);
      g.fill();
      g.save();
      g.translate(cx + 0.3 * 0.8 * ppm, cy - 0.02 * ppm);
      g.rotate(m.crew.armRad);
      g.drawImage(pics.arm, -6 * k, (-pics.arm.height / 2) * k, pics.arm.width * k, pics.arm.height * k);
      g.restore();
      g.drawImage(pics.body, cx - (pics.body.width / 2) * k, cy - (pics.body.height / 2) * k, pics.body.width * k, pics.body.height * k);
    }
    g.restore();
  }
  // the searchlight pool (ADD, 0.35 × alpha), and in the takes the beam joining it to the nose in the rain
  if (on && B.on) {
    const [bx, by] = P(B.x, B.y);
    const R = B.r * ppm;
    g.save();
    g.globalCompositeOperation = "lighter";
    if (take === "now") {
      g.globalAlpha = 0.35 * h.alpha;
      g.drawImage(nf!.beam, bx - R, by - R, 2 * R, 2 * R);
    } else {
      const gr = g.createRadialGradient(bx, by, 0, bx, by, R);
      gr.addColorStop(0, `rgba(235,242,255,${(0.19 * h.alpha * B.a * (B.r < 2.5 ? 1.25 : 1)).toFixed(3)})`);
      gr.addColorStop(0.62, `rgba(235,242,255,${(0.15 * h.alpha * B.a * (B.r < 2.5 ? 1.25 : 1)).toFixed(3)})`);
      gr.addColorStop(1, "rgba(235,242,255,0)");
      g.fillStyle = gr;
      g.fillRect(bx - R, by - R, 2 * R, 2 * R);
      // the beam: from the nose light to the pool, a faint cone lit by the rain
      const nose = rot(-1.84 * h.scale, 0.7 * h.scale, m.yaw - Math.PI);
      const [nx, ny] = P(PAD.x + h.dx + nose[0], PAD.y + h.dy + nose[1]);
      const ang = Math.atan2(by - ny, bx - nx);
      const len = Math.hypot(bx - nx, by - ny);
      g.translate(nx, ny);
      g.rotate(ang);
      const bg = g.createLinearGradient(0, 0, len, 0);
      bg.addColorStop(0, `rgba(235,242,255,${(0.07 * h.alpha * B.a).toFixed(3)})`);
      bg.addColorStop(1, `rgba(235,242,255,${(0.015 * h.alpha * B.a).toFixed(3)})`);
      g.fillStyle = bg;
      g.beginPath();
      g.moveTo(0, -0.08 * ppm);
      g.lineTo(len, -R * 0.55);
      g.lineTo(len, R * 0.55);
      g.lineTo(0, 0.08 * ppm);
      g.closePath();
      g.fill();
      if (wet) {
        // rain streaks catching the beam
        for (let i = 0; i < 16; i++) {
          const u = ((i * 0.618 + m.t * 0.9) % 1) * len;
          const v = ((i * 0.37) % 1 - 0.5) * (0.16 * ppm + (R * 1.0 * u) / len);
          g.fillStyle = `rgba(230,238,250,${(0.22 * h.alpha * B.a).toFixed(3)})`;
          g.fillRect(u, v, Math.max(1, 0.02 * ppm), Math.max(2, 0.22 * ppm));
        }
      }
    }
    g.restore();
  }
    if (!on) return;
  }
  g.save();
  g.translate(hx, hy);
  g.globalAlpha = h.alpha;
  const s = h.scale * ppm;
  if (take === "now") {
    const k = s / HELI_PX_PER_M;
    g.drawImage(nf!.body, HELI_BODY_M.x0 * HELI_PX_PER_M * k, HELI_BODY_M.y0 * HELI_PX_PER_M * k, nf!.body.width * k, nf!.body.height * k);
  } else {
    g.rotate(m.yaw - Math.PI);
    g.scale(s, s * Math.cos(m.bank * 2.2));
    drawBodyTake(g, take, wet);
  }
  g.restore();
  // rotor (spun), beacon (blinks 1 Hz)
  g.save();
  g.translate(hx, hy);
  g.globalAlpha = h.alpha;
  g.rotate(m.rotorA);
  if (take === "now") {
    const rs = HELI_ROTOR_M * 2 * s;
    g.drawImage(nf!.rotor, -rs / 2, -rs / 2, rs, rs);
  } else {
    g.scale(s, s);
    drawRotorTake(g);
  }
  g.restore();
  if (m.beaconOn) {
    const by0 = take === "now" ? [HELI_BEACON_AT_M.x, HELI_BEACON_AT_M.y] : rot(HELI_BEACON_AT_M.x, HELI_BEACON_AT_M.y, m.yaw - Math.PI);
    const [bx, by] = [hx + by0[0]! * s, hy + by0[1]! * s];
    g.save();
    g.globalAlpha = h.alpha;
    if (take === "now") g.drawImage(nf!.beacon, bx - 0.09 * ppm, by - 0.09 * ppm, 0.18 * ppm, 0.18 * ppm);
    else {
      g.globalCompositeOperation = "lighter";
      const gr = g.createRadialGradient(bx, by, 0, bx, by, 0.45 * s);
      gr.addColorStop(0, "rgba(255,70,60,0.9)");
      gr.addColorStop(0.2, "rgba(255,60,50,0.35)");
      gr.addColorStop(1, "rgba(255,60,50,0)");
      g.fillStyle = gr;
      g.fillRect(bx - 0.45 * s, by - 0.45 * s, 0.9 * s, 0.9 * s);
    }
    g.restore();
  }
}
function rot(x: number, y: number, a: number): [number, number] {
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}
import { relitSurvivor } from "../../photoreal-5/src/relit";
function drawWalker(g: G, p: [number, number], a: number, ppm: number): void {
  const pic = relitSurvivor("plain");
  const sizeM = (pic.width / 34) * 0.4;
  g.save();
  g.translate(p[0], p[1]);
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(0.12 * ppm, 0.16 * ppm, 0.4 * ppm, 0.32 * ppm, 0, 0, TAU);
  g.fill();
  g.rotate(a);
  g.drawImage(pic, (-sizeM / 2) * ppm, (-sizeM / 2) * ppm, sizeM * ppm, sizeM * ppm);
  g.restore();
}

/* ================================================================ the page section */
function h(tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}

/** The street under the extraction: stage 5 (wave 10's Extract), Now or take A, baked once at `ppm`. */
const streetCache = new Map<string, HTMLCanvasElement>();
function street(take: HeliTake, ppm: number, stage = 5): HTMLCanvasElement {
  const k = `${take === "now" ? "now" : "A"}/${ppm}/${stage}`;
  let c = streetCache.get(k);
  if (!c) {
    const r = { x0: 0, y0: 0, w: MAP.widthM, h: MAP.heightM };
    c = take === "now" ? renderNow(stage, r, ppm) : renderTake(stage, r, ppm);
    streetCache.set(k, c);
  }
  return c;
}

/** One frame of the player at the game camera (844 × 390), following 12.3's director roughly. */
function frame(cv: HTMLCanvasElement, m: Moment, take: HeliTake, crew: CrewTake, zoomed: boolean): void {
  const g = cv.getContext("2d")!;
  const basePpm = zoomed ? 90 : 844 / 24;
  const ppm = basePpm * (zoomed ? 1 : m.zoom);
  const hx = PAD.x + m.heli.dx;
  const hy = PAD.y + m.heli.dy;
  const fly = m.heli.phase === "extracting";
  const cx = zoomed ? PAD.x - 0.3 : fly ? PAD.x + (hx - PAD.x) * 0.85 : PAD.x;
  const cy = zoomed ? PAD.y + 0.9 : fly ? PAD.y + (hy - PAD.y) * 0.6 + 1 : PAD.y + 2.2;
  const x0 = cx - cv.width / ppm / 2;
  const y0 = cy - cv.height / ppm / 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#050505";
  g.fillRect(0, 0, cv.width, cv.height);
  const sp = zoomed ? 64 : 32;
  const st = street(take, sp);
  g.imageSmoothingEnabled = true;
  g.drawImage(st, -x0 * ppm, -y0 * ppm, MAP.widthM * ppm, MAP.heightM * ppm);
  // the stage-5 night over the street during the extraction (build-phase half dark 0.45), lifted east of the dawn line
  g.save();
  const dark = g.createLinearGradient(((m.dawnX < 0 ? 999 : m.dawnX) - x0) * ppm, 0, ((m.dawnX < 0 ? 999 : m.dawnX + 6) - x0) * ppm, 0);
  dark.addColorStop(0, "rgba(4,6,12,0.45)");
  dark.addColorStop(1, "rgba(4,6,12,0)");
  g.fillStyle = m.dawnX < 0 ? "rgba(4,6,12,0.45)" : dark;
  g.fillRect(0, 0, cv.width, cv.height);
  if (m.dawnX >= 0) {
    // DW1: warm low light east of the line
    const dw = g.createLinearGradient((m.dawnX - x0) * ppm, 0, (m.dawnX + 14 - x0) * ppm, 0);
    dw.addColorStop(0, "rgba(255,170,110,0)");
    dw.addColorStop(1, "rgba(255,170,110,0.16)");
    g.globalCompositeOperation = "lighter";
    g.fillStyle = dw;
    g.fillRect(0, 0, cv.width, cv.height);
  }
  g.restore();
  drawMoment(g, m, take, crew, x0, y0, ppm, true);
  // letterbox (8 %, 12 % once all aboard) and the white fade
  const bars = m.t < T_START ? 0 : m.t < T_ABOARD ? 0.08 : 0.12;
  g.fillStyle = "#000";
  g.fillRect(0, 0, cv.width, cv.height * bars);
  g.fillRect(0, cv.height * (1 - bars), cv.width, cv.height * bars);
  if (m.white > 0) {
    g.fillStyle = `rgba(255,255,255,${m.white.toFixed(3)})`;
    g.fillRect(0, 0, cv.width, cv.height);
  }
}

/** A still of one moment, the helicopter alone on a dark ground, zoomed (`ppm`), for the pose grid. */
function poseStill(t: number, take: HeliTake, crew: CrewTake, ppm = 64, w = 520, hgt = 360): HTMLCanvasElement {
  const cv = make(w, hgt);
  const m = momentAt(t);
  const g = cv.getContext("2d")!;
  const st = street(take, 64);
  const cx = PAD.x + m.heli.dx;
  const cy = PAD.y + 0.9 + m.heli.dy;
  const x0 = cx - w / ppm / 2;
  const y0 = cy - hgt / ppm / 2;
  g.drawImage(st, -x0 * ppm, -y0 * ppm, MAP.widthM * ppm, MAP.heightM * ppm);
  g.fillStyle = "rgba(4,6,12,0.45)";
  g.fillRect(0, 0, w, hgt);
  drawMoment(g, m, take, crew, x0, y0, ppm);
  return cv;
}

export function heliSection(root: HTMLElement): void {
  const sel = { heli: "A" as HeliTake, crew: "A" as CrewTake, ls: "A" as LsMode };
  root.append(
    h("div", { class: "brief" },
      h("h3", {}, "Helicopter brief (one model)"),
      h("p", {}, h("b", {}, "“A National Guard light helicopter that came down into a dead city at night to take the last people out.”")),
      h("ul", {},
        h("li", {}, "Type: today's size, layout and parts kept (body frame 7.3 × 2.2 m, nose west, 4 blades on a 7.5 m disc, skids, tail beacon, the door on the south side). The real type that is that: an OH-6 / MH-6 “Little Bird” class light helicopter (egg cabin, bubble canopy, slim boom, T-tail, 4 blades, skids)."),
        h("li", {}, "HE-A, Guard: matte olive drab, the white roof panel (the rescue ID for anyone above: today's white mark, kept), soot aft of the exhaust along the boom (it has flown all night), rain beading on the canopy, the open door where the crew chief stands. HE-B, civil air rescue: the same airframe in navy and white with a reflective band."),
        h("li", {}, "Light: lit from the upper left like the street (canopy glint upper-left, ground shadow down-right that grows and softens with height); its own lights are the red tail beacon (1 Hz, as today) and the nose searchlight: today's sweep, pool size and BL4 “no hot core” kept, joined to the nose by a faint beam in which the rain catches."),
        h("li", {}, "Rotor: the game's disc spun at 14 rad/s (2.2 turns a second), the blades drawn motion-blurred with a painted tip ring: sharp blades at that speed read as slow sticks."),
      ),
      h("h3", {}, "Crew brief"),
      h("p", {}, h("b", {}, "“The Guard crew chief who leans out of the door and pulls you in.”"), " The survivors' take-4 style (their drawing kit, the 9.13 relight, today's grey see-through outline), top-down, facing the walkers (south): olive flight suit, survival vest with the amber reflective tape (the extraction is the event you can use), flight helmet with the dark visor down, boom mic, gloves. Today's poses and timing kept (`crewPose.ts`): step out 0.5 s, wave 7 rad/s ±0.6 rad, pull-in 0.8 s per boarding, climb back 0.4 s. The arm stays its own sprite, as in `CrewView`."),
    ),
  );
  // selectors
  const bar = h("div", { class: "row" });
  const mk = (label: string, opts: [string, string][], get: () => string, set: (v: string) => void): HTMLElement => {
    const s = h("select") as HTMLSelectElement;
    for (const [v, t] of opts) s.append(h("option", { value: v }, t));
    s.value = get();
    s.onchange = (): void => {
      set(s.value);
      redraw();
    };
    return h("label", {}, label + " ", s);
  };
  bar.append(
    mk("Helicopter", [["now", "Now"], ["A", "HE-A Guard (recommended)"], ["B", "HE-B civil rescue"]], () => sel.heli, (v) => (sel.heli = v as HeliTake)),
    mk("Crew", [["now", "Now"], ["A", "CR-A (recommended)"]], () => sel.crew, (v) => (sel.crew = v as CrewTake)),
    mk("Searchlight on the pad", [["A", "LS-A door pool (recommended)"], ["B", "LS-B off"], ["C", "LS-C landing light"]], () => sel.ls, (v) => (sel.ls = v as LsMode)),
  );
  root.append(bar);
  // side by side: Now vs the selected take, landed with the crew waving
  const cmp = h("div", { class: "pair" });
  root.append(cmp);
  // pose grid
  const grid = h("div", { class: "grid" });
  root.append(h("h3", {}, "Every pose the game shows, in order (zoomed 64 px/m)"), grid);
  // player
  const player = h("div", { class: "player" });
  root.append(h("h3", {}, "Action player (real time; the game's own heliPose / crewPose, 12.3's camera roughly)"), player);
  const lsBox = h("div", {});
  root.append(lsBox);
  const facing = h("div", {});
  root.append(facing);
  const deco = h("div", {});
  root.append(h("h3", {}, "Decomposed"), deco);
  const layers = h("div", { id: "heli-layers" });
  root.append(layers);
  const KEY = [
    { t: 0.4, label: "descent 0.4 s: high (scale 1.6), fading in" },
    { t: 1.2, label: "descent 1.2 s" },
    { t: DESCEND_S + 0.5, label: "landed, the vote (pad ring, beam sweeping)" },
    { t: T_START + 0.25, label: "extraction: crew steps out (0.25 / 0.5 s)" },
    { t: T_START + 1.1, label: "crew waves (arm ±0.6 rad at 7 rad/s)" },
    { t: T_START + walkT(0) + 0.4, label: "first boarding: pull-in (0.8 s)" },
    { t: T_ABOARD + 0.2, label: "all aboard: crew climbs back (0.4 s)" },
    { t: T_LIFT + 1.2, label: "fly-out 1.2 s: climbing east, growing" },
    { t: T_LIFT + 4, label: "fly-out 4 s (zoom 0.6×, dawn sweeping)" },
  ];
  function redraw(): void {
    cmp.innerHTML = "";
    const tl = T_START + 1.1;
    for (const [take, crew, label] of [
      ["now", "now", "Now (heliArt.ts + CrewView)"],
      [sel.heli, sel.crew, `${sel.heli === "now" ? "Now" : "HE-" + sel.heli} + ${sel.crew === "now" ? "crew Now" : "CR-" + sel.crew}`],
    ] as const) {
      const c = poseStill(tl, take as HeliTake, crew as CrewTake, 80, 640, 440);
      c.className = "fit";
      cmp.append(h("div", { class: "cell" }, h("div", { class: "tag" }, label + " · landed, crew waving, 80 px/m"), c));
    }
    grid.innerHTML = "";
    for (const k of KEY) {
      const pair = h("div", { class: "pose" });
      const a = poseStill(k.t, "now", "now", 48, 360, 250);
      const b = poseStill(k.t, sel.heli, sel.crew, 48, 360, 250);
      a.className = b.className = "fit";
      pair.append(h("div", { class: "tag" }, `t ${k.t.toFixed(2)} s · ${k.label}`), h("div", { class: "pair tight" }, a, b));
      grid.append(pair);
    }
    LS.mode = sel.ls;
    playerBuild();
    lsBox.innerHTML = "";
    lsSection(lsBox, sel.heli, sel.crew);
    LS.mode = sel.ls;
    facing.innerHTML = "";
    facingSection(facing, sel.heli);
    layers.innerHTML = "";
    heliLayerChecks(layers, sel.heli, sel.crew);
    decomp();
  }
  // ---------------- player
  let raf = 0;
  function playerBuild(): void {
    cancelAnimationFrame(raf);
    player.innerHTML = "";
    const cvA = make(844, 390);
    const cvZ = make(560, 360);
    cvA.className = "game";
    cvZ.className = "fit";
    let speed = 1;
    let playing = true;
    let t = 0;
    let last = performance.now();
    const range = h("input", { type: "range", min: "0", max: String(T_END), step: "0.01", value: "0" }) as HTMLInputElement;
    const lab = h("span", { class: "mono" });
    const ctrls = h("div", { class: "row" });
    const pb = h("button", {}, "Pause");
    pb.onclick = (): void => {
      playing = !playing;
      pb.textContent = playing ? "Pause" : "Play";
      last = performance.now();
    };
    ctrls.append(pb);
    for (const s of [1, 0.5, 0.25]) {
      const b = h("button", { class: s === 1 ? "on" : "" }, `${s === 1 ? "1" : s === 0.5 ? "½" : "¼"}×`);
      b.onclick = (): void => {
        speed = s;
        ctrls.querySelectorAll("button.sp").forEach((x) => x.classList.remove("on"));
        b.classList.add("on");
      };
      b.classList.add("sp");
      ctrls.append(b);
    }
    ctrls.append(range, lab);
    range.oninput = (): void => {
      t = +range.value;
      draw();
    };
    const m = momentAt(0);
    const draw = (): void => {
      momentAt(t, m);
      frame(cvA, m, sel.heli, sel.crew, false);
      frame(cvZ, m, sel.heli, sel.crew, true);
      range.value = String(t);
      lab.textContent = ` t ${t.toFixed(2)} s · ${m.phase} · zoom ${m.zoom.toFixed(2)}×`;
    };
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing && root.isConnected) {
        t += dt * speed;
        if (t > T_END + 0.6) t = 0;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    player.append(ctrls, h("div", { class: "pair" }, h("div", { class: "cell" }, h("div", { class: "tag" }, "Game size 844 × 390 (35 px/m, zooms to 0.6× in the fly-out)"), cvA), h("div", { class: "cell" }, h("div", { class: "tag" }, "Zoomed on the door, 90 px/m"), cvZ)));
    player.append(h("p", { class: "cap" }, `Timeline: descent 0–${DESCEND_S} s; the vote (shortened to ${VOTE_S} s here; 15 s in the game); walk from ${T_START.toFixed(2)} s (two survivors 7.7 and 9.4 m away at 3.5 m/s), each boarding starts a ${CREW_PULL_S} s pull-in; all aboard at ${T_ABOARD.toFixed(2)} s, the crew climbs back ${CREW_CLIMB_S} s and the ${evac.liftBeatS} s lift-off beat; fly-out ${evac.flyOutS} s east (${FLY_DX.toFixed(0)} m), zoom 1 → 0.6× over 3 s, the dawn line sweeps west over 6 s, white when the helicopter reaches the east edge. The night (half dark 0.45), the dawn and the camera path are approximations; the poses, timings and frame choices are the game's.`));
    draw();
    raf = requestAnimationFrame(loop);
  }
  // ---------------- decomposition
  function decomp(): void {
    deco.innerHTML = "";
    // 1. frames and when they show
    const rows: [string, string, string][] = [
      ["heli_body_0", "descending (scale 1.8 → 1, alpha 0 → 1 in the first second), landed, lifting / extracting (scale 1 → 1.7, moving east, fading over the last 40 %)", "kept; HE-A / HE-B redraw it at the same extent (x −2.3 … 5.0, y −1.1 … 1.1 m)"],
      ["heli_rotor_0", "every phase the body shows, spun at 14 rad/s (one picture, rotated)", "blades motion-blurred (40° wedges), painted tips, faint tip ring"],
      ["heli_beacon_0", "on 0.5 s / off 0.5 s (1 Hz), at (4.75, 0) × scale", "kept, as a small red glow (ADD) instead of a flat dot"],
      ["heli_pad_0", "descending + landed, alpha 0.55, radius 3 m", "kept exactly (a gameplay marker)"],
      ["heli_beam_0", "every phase but the fly-out, ADD × 0.35, sweeping a 7 × 5 m ellipse round the pad (sin(0.5 t) × 0.8 + 0.4 rad)", "same pool (no hot core) and sweep; a faint beam from the nose light in the takes"],
      ["crew body + arm (Graphics)", "from the landing once the extraction began; step out 0.5 s, wave, pull-in 0.8 s per boarding, climb 0.4 s", "relit body + relit arm picture (2 pictures, 96 px each)"],
    ];
    const tb = h("table", {}, h("tr", {}, h("th", {}, "Picture"), h("th", {}, "When the game shows it"), h("th", {}, "In the takes")));
    for (const [a, b, c] of rows) tb.append(h("tr", {}, h("td", { class: "mono" }, a), h("td", {}, b), h("td", {}, c)));
    deco.append(h("h4", {}, "1 · Frames and when they show (HeliView.ts, CrewView.ts)"), tb);
    // 2. consecutive frames: rotor at t and t + 1/60 s, crew arm at its wave extremes
    const diffRow = h("div", { class: "grid" });
    for (const take of ["now", sel.heli] as const) {
      const a = rotorPic(take, 0);
      const b = rotorPic(take, ROTOR_RAD_S / 60);
      diffRow.append(diffCard(`${take === "now" ? "Now" : "HE-" + take} rotor, frame n vs n+1 (1/60 s = 13.4°)`, a, b));
    }
    for (const crew of ["now", sel.crew] as const) {
      const a = crewPic(crew, -Math.PI / 2 - 0.6);
      const b = crewPic(crew, -Math.PI / 2 + 0.6);
      diffRow.append(diffCard(`${crew === "now" ? "Crew Now" : "CR-" + crew} wave extremes (−0.6 / +0.6 rad)`, a, b));
    }
    deco.append(h("h4", {}, "2 · Consecutive frames, every changed pixel in magenta (only the moving part may change)"), diffRow);
    // 3. element inspector
    const insp = h("div", { class: "grid" });
    for (const p of HELI_PARTS) {
      HL = p;
      const c = make(300, 120);
      const g = c.getContext("2d")!;
      g.fillStyle = "#1a1c1f";
      g.fillRect(0, 0, 300, 120);
      g.translate(110, 60);
      g.scale(38, 38);
      drawBodyTake(g, sel.heli === "now" ? "A" : sel.heli, true);
      HL = null;
      c.className = "fit";
      insp.append(h("div", { class: "cell" }, h("div", { class: "tag" }, p), c));
    }
    deco.append(h("h4", {}, `3 · Element inspector (${sel.heli === "B" ? "HE-B" : "HE-A"}): each part alone at full strength, the rest at 22 %`), insp);
    // 4. rhythm
    const tb2 = h("table", {}, h("tr", {}, h("th", {}, "Rhythm"), h("th", {}, "Value (game)"), h("th", {}, "Steps")));
    tb2.append(h("tr", {}, h("td", {}, "Beacon"), h("td", {}, "1 Hz, 50 % duty"), h("td", {}, "0.0–0.5 s on · 0.5–1.0 s off")));
    tb2.append(h("tr", {}, h("td", {}, "Rotor"), h("td", {}, "14 rad/s = 2.23 turns/s; 13.4° per 60 Hz frame"), h("td", {}, "4 blades: the picture repeats every 90° = every 6.7 frames (no wagon-wheel stop at 60 Hz; at 30 Hz 26.7°/frame still reads forward with the blur)")));
    tb2.append(h("tr", {}, h("td", {}, "Searchlight sweep"), h("td", {}, "sin(0.5 t): one sweep every 12.6 s"), h("td", {}, "pool 3.2 m, ellipse 7 × 5 m round the pad")));
    tb2.append(h("tr", {}, h("td", {}, "Crew wave"), h("td", {}, "7 rad/s: 1.11 waves/s, ±0.6 rad"), h("td", {}, "arm angle −π/2 + 0.6 sin(7 t)")));
    deco.append(h("h4", {}, "4 · Rhythms step by step"), tb2);
    const cp = crewA();
    deco.append(h("p", { class: "cap" }, `CR-A relight on this page: ${cp.ms.toFixed(0)} ms for the 2 pictures (the 9.13 worker would take the same calls).`));
  }
  redraw();
}

function rotorPic(take: HeliTake, a: number): HTMLCanvasElement {
  const n = 220;
  const c = make(n, n);
  const g = c.getContext("2d")!;
  g.fillStyle = "#2a2c2f";
  g.fillRect(0, 0, n, n);
  g.translate(n / 2, n / 2);
  g.rotate(a);
  if (take === "now") {
    const r = nowFrames().rotor;
    g.drawImage(r, -n / 2, -n / 2, n, n);
  } else {
    g.scale(n / 2 / HELI_ROTOR_M, n / 2 / HELI_ROTOR_M);
    drawRotorTake(g);
  }
  return c;
}
function crewPic(crew: CrewTake, armRad: number): HTMLCanvasElement {
  const n = 160;
  const ppm = 160;
  const c = make(n, n);
  const g = c.getContext("2d")!;
  g.fillStyle = "#2a2c2f";
  g.fillRect(0, 0, n, n);
  const m = momentAt(0);
  m.crew.visible = true;
  m.crew.alpha = 1;
  m.crew.armRad = armRad;
  m.crew.dx = 0;
  m.crew.dy = 0;
  m.heli.phase = "gone";
  m.walkers = [];
  m.beam.on = false;
  m.beamNow.on = false;
  drawMoment(g, m, "now", crew, PAD.x - n / ppm / 2, PAD.y - n / ppm / 2, ppm);
  return c;
}
function diffCard(title: string, a: HTMLCanvasElement, b: HTMLCanvasElement): HTMLElement {
  const d = make(a.width, a.height);
  const g = d.getContext("2d")!;
  const A = a.getContext("2d")!.getImageData(0, 0, a.width, a.height).data;
  const B = b.getContext("2d")!.getImageData(0, 0, a.width, a.height).data;
  const out = g.createImageData(a.width, a.height);
  let changed = 0;
  for (let i = 0; i < A.length; i += 4) {
    const dd = Math.abs(A[i]! - B[i]!) + Math.abs(A[i + 1]! - B[i + 1]!) + Math.abs(A[i + 2]! - B[i + 2]!);
    const v = (A[i]! + A[i + 1]! + A[i + 2]!) / 6;
    if (dd > 12) {
      changed++;
      out.data[i] = 255;
      out.data[i + 1] = 0;
      out.data[i + 2] = 255;
    } else {
      out.data[i] = out.data[i + 1] = out.data[i + 2] = v;
    }
    out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  for (const c of [a, b, d]) c.className = "fit";
  return h("div", { class: "cell" }, h("div", { class: "tag" }, title), h("div", { class: "pair tight three" }, a, b, d), h("div", { class: "cap" }, `${changed} px changed (${((100 * changed) / (a.width * a.height)).toFixed(1)} %)`));
}

export const HELI_NUMBERS = { T_START, T_ABOARD, T_LIFT, T_END, FLY_DX };

/* ================================================================ facing (skill §6 step 7) and layer checks (step 6) */
function stillAt(m: Moment, take: HeliTake, crew: CrewTake, cx: number, cy: number, ppm: number, w: number, hgt: number, arrows: boolean): HTMLCanvasElement {
  const cv = make(w, hgt);
  const g = cv.getContext("2d")!;
  const x0 = cx - w / ppm / 2;
  const y0 = cy - hgt / ppm / 2;
  g.drawImage(street(take, 64), -x0 * ppm, -y0 * ppm, MAP.widthM * ppm, MAP.heightM * ppm);
  g.fillStyle = "rgba(4,6,12,0.45)";
  g.fillRect(0, 0, w, hgt);
  drawMoment(g, m, take, crew, x0, y0, ppm);
  if (arrows && m.heli.phase !== "gone") {
    const hx = (PAD.x + m.heli.dx - x0) * ppm;
    const hy = (PAD.y + m.heli.dy - y0) * ppm;
    const nose = take === "now" ? Math.PI : m.yaw;
    const travel = m.heli.phase === "extracting" ? EXIT_HEADING() : null;
    const arrow = (a: number, len: number, col: string, label: string): void => {
      g.strokeStyle = col;
      g.fillStyle = col;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(hx, hy);
      const ex = hx + Math.cos(a) * len;
      const ey = hy + Math.sin(a) * len;
      g.lineTo(ex, ey);
      g.stroke();
      g.beginPath();
      g.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10);
      g.lineTo(ex + Math.cos(a + 2.5) * 10, ey + Math.sin(a + 2.5) * 10);
      g.lineTo(ex + Math.cos(a - 2.5) * 10, ey + Math.sin(a - 2.5) * 10);
      g.closePath();
      g.fill();
      g.font = "600 13px system-ui";
      g.fillText(label, ex + Math.cos(a) * 16 - 14, ey + Math.sin(a) * 16 + 4);
    };
    arrow(nose, 60, "#4fd8ff", "nose");
    if (travel !== null) arrow(travel, 90, "#ffb648", "going");
  }
  return cv;
}

function el2(tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}

/** Now (tail first) vs the take (turned), at the start, middle and end of each move, with nose / travel arrows. */
export function facingSection(root: HTMLElement, take: HeliTake): void {
  const times: [number, string][] = [
    [0.3, "descent start (arriving from the east)"],
    [DESCEND_S - 0.2, "descent end (settled on the pad heading)"],
    [T_LIFT + 0.35, "lift-off 0.35 s: the hover turn starts"],
    [T_LIFT + 0.8, "lift-off 0.8 s: half-way through the turn"],
    [T_LIFT + YAW.turnS + 0.3, "turn done 1.7 s: nose first on the exit track"],
    [T_LIFT + 4.5, "fly-out 4.5 s (middle)"],
    [T_LIFT + 6.5, "fly-out 6.5 s (end, fading)"],
  ];
  const grid = el2("div", { class: "grid" });
  for (const [t, label] of times) {
    const m = momentAt(t);
    const cx = PAD.x + m.heli.dx;
    const cy = PAD.y + m.heli.dy;
    const a = stillAt(m, "now", "now", cx, cy, 36, 360, 240, true);
    const b = stillAt(momentAt(t), take === "now" ? "A" : take, "A", cx, cy, 36, 360, 240, true);
    a.className = b.className = "fit";
    const deg = ((m.yaw * 180) / Math.PI + 360) % 360;
    grid.append(el2("div", { class: "pose" }, el2("div", { class: "tag" }, `t ${t.toFixed(2)} s · ${label} · take nose ${deg.toFixed(0)}°, yaw rate ${((m.yawRate * 180) / Math.PI).toFixed(0)}°/s, bank ${((m.bank * 180) / Math.PI).toFixed(1)}°`), el2("div", { class: "pair tight" }, a, b)));
  }
  const ex = (EXIT_HEADING() * 180) / Math.PI;
  root.append(
    el2("h3", { id: "facing" }, "Facing: the helicopter faces where it goes (designer 2026-11-30)"),
    el2("p", {}, `Now (left in each pair): the game draws the body unrotated, nose west, and 12.2's fly-out moves it east (${FLY_DX.toFixed(0)} m) and north (11 m): it leaves the map TAIL FIRST. The take (right) keeps 12.2's path and timing exactly and turns the body: arrival nose first from the east, settling ${YAW.approachDeg}° → ${YAW.padDeg}° over the ${DESCEND_S} s descent (door on the left = south, toward the crew and the walkers); on the pad ${YAW.padDeg}°; at lift-off a hover turn to the right (through north, away from the door) onto the exit track ${ex.toFixed(0)}° (= ${(ex + 360).toFixed(0)}°): 160° in ${YAW.turnS} s (smoothstep; mean 114°/s, peak 171°/s), while 12.2's smoothstep has moved it only 2.4 m; then nose first to the edge; bank into the turn ${YAW.bankK} s per rad/s, capped at ${YAW.bankMaxDeg}°. Cyan = nose, amber = travel.`),
    grid,
  );
}

/** Zoomed checks of the helicopter's touching pairs, Now (the game's depths) vs the take. */
export function heliLayerChecks(root: HTMLElement, take: HeliTake, crew: CrewTake): void {
  const tk = take === "now" ? "A" : take;
  const cases: [string, number, number, number, string][] = [
    ["Pad ring vs a survivor walking onto the pad", T_START + walkT(1) * 0.62, 0, 0, "Now: the ring (marker 11.76) draws OVER the survivor (10). Take: the ring is paint on the asphalt, under the people."],
    ["Crew chief in the door vs the body", T_START + 0.18, 0, 0, "Both: the crew (11.75) is under the body (11.76): it steps out of the cabin from under the fuselage, and the rotor (above the head) passes over it. Correct."],
    ["Helicopter shadow vs the walkers at the door", T_START + walkT(0) - 0.15, 0, 0, "Now: the shadow is baked into the body picture (11.76), so it lies OVER the survivor at the door and flies off with the body. Take: on the ground, under the people, sliding away with height."],
    ["Shadow at lift-off + 1.5 s", T_LIFT + 1.5, 1, 0, "Now: the shadow rises with the body. Take: it stays on the ground and drifts down-right as the helicopter climbs."],
  ];
  const grid = el2("div", { class: "grid" });
  for (const [title, t, follow] of cases) {
    const m = momentAt(t);
    const w = m.walkers.find((x) => !x.aboard);
    const cx = follow ? PAD.x + m.heli.dx : w && t < T_ABOARD && title.startsWith("Pad") ? w.x : PAD.x - 0.3;
    const cy = follow ? PAD.y + m.heli.dy + 1 : w && title.startsWith("Pad") ? w.y : PAD.y + 1.1;
    const a = stillAt(m, "now", "now", cx, cy, 110, 360, 240, false);
    const b = stillAt(momentAt(t), tk, crew === "now" ? "A" : crew, cx, cy, 110, 360, 240, false);
    a.className = b.className = "fit";
    grid.append(el2("div", { class: "pose" }, el2("div", { class: "tag" }, `${title} · t ${t.toFixed(2)} s · 110 px/m`), el2("div", { class: "pair tight" }, a, b), el2("div", { class: "cap" }, cases.find((c) => c[0] === title)![4])));
  }
  root.append(el2("h4", {}, "Helicopter and crew: touching pairs zoomed (Now left, take right)"), grid);
}

/** "Searchlight on the pad": Now vs LS-A / LS-B / LS-C, on the pad while the survivors board, stage 5 night and 3 rain. */
export function lsSection(root: HTMLElement, take: HeliTake, crew: CrewTake): void {
  const tk: HeliTake = take === "now" ? "A" : take;
  const cr: CrewTake = crew === "now" ? "A" : crew;
  const t = T_START + 1.3;
  const keep = LS.mode;
  const one = (stage: number, which: "now" | LsMode, ppm: number, w: number, hgt: number): HTMLCanvasElement => {
    if (which !== "now") LS.mode = which;
    const m = momentAt(t);
    const cv = make(w, hgt);
    const g = cv.getContext("2d")!;
    const cx = PAD.x - 0.4;
    const cy = PAD.y + (ppm > 50 ? 1.4 : 2.2);
    const x0 = cx - w / ppm / 2;
    const y0 = cy - hgt / ppm / 2;
    g.drawImage(street(which === "now" ? "now" : tk, ppm > 50 ? 64 : 32, stage), -x0 * ppm, -y0 * ppm, MAP.widthM * ppm, MAP.heightM * ppm);
    g.fillStyle = stage === 5 ? "rgba(4,6,12,0.45)" : "rgba(4,6,12,0.12)";
    g.fillRect(0, 0, w, hgt);
    drawMoment(g, m, which === "now" ? "now" : tk, which === "now" ? "now" : cr, x0, y0, ppm, stage >= 3);
    if (stage === 3) drawRain(g, 3, { x0, y0, w: w / ppm, h: hgt / ppm }, ppm, t);
    cv.className = "fit";
    return cv;
  };
  const NOTE: Record<string, string> = {
    now: "Now: the pool sweeps a 7 × 5 m ellipse round the pad, tied to nothing; on the pad it wanders over empty street.",
    A: "LS-A: the pod swings the light down onto the boarding area outside the door (3 m across, steady): it lights the walkers' last metres and the crew chief.",
    B: "LS-B: the light is off on the pad; the beacon and the pad ring do the guiding (the walkers are lit only by the street).",
    C: "LS-C: a landing light straight ahead of the nose, pool 4 m ahead (4 m across): reads as 'it just landed', but it lights the street west of the pad, not the people.",
  };
  const wrap = el2("div", {});
  wrap.append(
    el2("h3", { id: "searchlight" }, "Searchlight on the pad (LS) · designer 2026-11-30"),
    el2("p", {}, `In every take the light comes from the pod under the nose (left, door side) and the faint beam joins pod and pool, so its direction reads. Flying (descent, a Stay lift-off) it sweeps ±${LS_NUM.sweepDeg}° round the heading at today's rhythm (sin 0.5 t), pool ${LS_NUM.reachM} m out, ${LS_NUM.flyR} m radius; the Extract fly-out keeps today's rule (light off, the dawn takes over). On the pad, three choices. Moment: t ${t.toFixed(2)} s, the survivors walking in, the crew chief out.`),
  );
  for (const stage of [5, 3]) {
    const grid = el2("div", { class: "grid" });
    for (const which of ["now", "A", "B", "C"] as const) {
      grid.append(
        el2("div", { class: "pose" },
          el2("div", { class: "tag" }, `${which === "now" ? "Now" : "LS-" + which}${which === "A" ? " (recommended)" : ""} · stage ${stage}`),
          el2("div", { class: "pair tight" }, one(stage, which, 36, 420, 260), one(stage, which, 80, 420, 260)),
          el2("div", { class: "cap" }, NOTE[which]!),
        ),
      );
    }
    wrap.append(el2("h4", {}, stage === 5 ? "Stage 5 night (Extract after wave 10): game size 36 px/m | zoom 80 px/m" : "Stage 3 heavy rain (the wave-5 evacuation): game size | zoom"), grid);
  }
  wrap.append(el2("p", { class: "cap" }, "Recommendation LS-A: on the pad the light's only job is to show the people where to go and that someone is there for them. A steady pool on the door's boarding area does that, agrees with the nose (the pod points down and left, toward the door), and lights the crew chief's wave. LS-B loses the strongest cue at night (stage 5 is a blackout: the pool is the brightest thing on screen); LS-C lights empty street ahead of the nose. Timing: LS-A eases into place over the last 0.5 s of the descent and back to the sweep in 0.5 s at a Stay lift-off; no change to the game's phases."));
  LS.mode = keep;
  root.append(wrap);
}
