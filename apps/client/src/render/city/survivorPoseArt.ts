/**
 * Story 9.3 (SP-A, WA-A, DN-A, WK-B, BK-A; designer 2026-12-05): the survivor's pose pictures, ported stroke for stroke
 * from the approved proposal page (`docs/art/9-3/src/model.ts`, take A). Drawn with the game's own part code
 * (`survivorParts.ts`, `weaponArt.ts`), facing +x, centred on the body, `r` = collision radius in px. Pure: no Phaser,
 * no DOM (the bake worker imports it). Every picture is ONE layer the view places and turns:
 *
 * - torso (pack + top: today's drawing exactly), head (skin, hair, headgear; turned round `HEAD_C`),
 * - the arms of one pose key and one z group (two-segment arms ending ON the weapon, hands in the look's skin),
 * - the downed body (DN-A: slumped, knees up, fixed dark trousers Q3, the wound) and its arms,
 * - shared: each weapon's held picture at identity (WA-A adds Pistol, SMG, Hunting Rifle, Machete), the gas torch
 *   without its canister, the flamethrower's tanks, the six loose items, one shoe.
 *
 * Outline: the game's grey see-through outline (`CHAR.outline`, width `max(1, 0.08 r)`), untouched. Deterministic.
 */
import { CHAR, circle, ell, rrect, shade } from "./spriteArt";
import { PART_COLOURS, drawHair, drawHead, drawPack, drawSkin, drawTop, outlineWidth, partColour } from "./survivorParts";
import { stageDim, type ResolvedLook } from "./survivorLook";
import { WEAPON_ART, WEAPON_BACK_ART, drawChainsawRunning } from "./weaponArt";
import { DOWN_LEAN, handAt, keyOf, zOf, type Family, type Item, type Key, type V, type Z } from "./survivorPose";

type G = CanvasRenderingContext2D;

/* ---------------- WA-A: held art the game lacked (Pistol, SMG, Hunting Rifle, Machete) ---------------- */
const H_OUT = "rgba(6,6,6,0.85)";
type PathFn = (c: G) => void;
function hp(c: G, r: number, path: PathFn, fill: string): void {
  c.beginPath();
  path(c);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = Math.max(1, r * 0.05);
  c.strokeStyle = H_OUT;
  c.stroke();
}
function glint(c: G, r: number, x0: number, x1: number, y: number, a = 0.4): void {
  c.strokeStyle = `rgba(190,205,225,${a})`;
  c.lineWidth = Math.max(0.8, r * 0.03);
  c.lineCap = "butt";
  c.beginPath();
  c.moveTo(r * x0, r * y);
  c.lineTo(r * x1, r * y);
  c.stroke();
}
const box = (r: number, x: number, y: number, w: number, h: number, rad: number): PathFn => (q) => rrect(q, r * x, r * y, r * w, r * h, r * rad);
/** Pistol: a full-size service pistol seen from above, 0.5 r (0.2 m) slide, muzzle at 1.48 r. */
function heldPistol(c: G, r: number): void {
  hp(c, r, box(r, 0.86, -0.1, 0.24, 0.2, 0.06), "#202226");
  hp(c, r, box(r, 0.96, -0.085, 0.52, 0.17, 0.04), "#2a2d31");
  c.fillStyle = "rgba(0,0,0,0.55)";
  for (let i = 0; i < 4; i++) c.fillRect(r * (0.99 + i * 0.035), -r * 0.07, Math.max(1, r * 0.015), r * 0.14);
  glint(c, r, 1.02, 1.44, -0.06);
  hp(c, r, box(r, 1.43, -0.035, 0.06, 0.07, 0.02), "#17181a");
}
/** SMG (S1): folding wire stock, compact receiver, short perforated barrel jacket, muzzle 1.6 r. */
function heldSmg(c: G, r: number): void {
  c.strokeStyle = "#34373b";
  c.lineWidth = r * 0.06;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(r * 0.1, -r * 0.08);
  c.lineTo(r * 0.5, -r * 0.06);
  c.moveTo(r * 0.1, r * 0.08);
  c.lineTo(r * 0.5, r * 0.06);
  c.stroke();
  hp(c, r, box(r, 0.06, -0.11, 0.07, 0.22, 0.02), "#2b2d31");
  hp(c, r, box(r, 0.48, -0.11, 0.72, 0.22, 0.05), "#26282c");
  hp(c, r, box(r, 1.18, -0.075, 0.36, 0.15, 0.04), "#303338");
  c.fillStyle = "rgba(0,0,0,0.6)";
  for (let x = 1.24; x < 1.5; x += 0.08) {
    c.beginPath();
    c.arc(r * x, 0, Math.max(0.6, r * 0.028), 0, Math.PI * 2);
    c.fill();
  }
  hp(c, r, box(r, 1.52, -0.04, 0.08, 0.08, 0.02), "#17181a");
  glint(c, r, 0.52, 1.16, -0.08);
}
/** Hunting Rifle (H2 lever action): walnut stock and forend, blued receiver, long barrel + magazine tube, 2.35 r. */
function heldHuntingRifle(c: G, r: number): void {
  const W = "#6a4122";
  hp(c, r, (q) => {
    q.moveTo(r * 0.04, -r * 0.13);
    q.lineTo(r * 0.7, -r * 0.08);
    q.lineTo(r * 0.7, r * 0.08);
    q.lineTo(r * 0.04, r * 0.13);
    q.quadraticCurveTo(r * 0.0, 0, r * 0.04, -r * 0.13);
    q.closePath();
  }, W);
  hp(c, r, box(r, 0.68, -0.1, 0.4, 0.2, 0.04), "#2a2d31");
  hp(c, r, box(r, 1.06, -0.055, 1.3, 0.11, 0.03), "#24272b");
  hp(c, r, box(r, 1.1, -0.09, 0.46, 0.18, 0.07), W);
  hp(c, r, box(r, 2.3, -0.06, 0.06, 0.12, 0.02), "#1a1b1e");
  glint(c, r, 0.72, 1.04, -0.075);
  glint(c, r, 1.6, 2.28, -0.035, 0.3);
}
/** Machete (M2 panga): black grip, wide steel blade with the panga's angled tip, flat to the camera; 1.95 r. */
function heldMachete(c: G, r: number): void {
  hp(c, r, box(r, -0.02, -0.07, 0.38, 0.14, 0.06), "#1d1e21");
  hp(c, r, box(r, 0.33, -0.11, 0.06, 0.22, 0.02), "#2a2c30");
  hp(c, r, (q) => {
    q.moveTo(r * 0.38, -r * 0.075);
    q.lineTo(r * 1.45, -r * 0.09);
    q.quadraticCurveTo(r * 1.8, -r * 0.1, r * 1.98, -r * 0.2);
    q.quadraticCurveTo(r * 2.0, r * 0.08, r * 1.75, r * 0.2);
    q.quadraticCurveTo(r * 1.1, r * 0.22, r * 0.38, r * 0.085);
    q.closePath();
  }, "#7c8188");
  c.fillStyle = "rgba(20,24,30,0.22)";
  c.beginPath();
  c.moveTo(r * 0.4, r * 0.02);
  c.quadraticCurveTo(r * 1.1, r * 0.08, r * 1.8, r * 0.1);
  c.quadraticCurveTo(r * 1.1, r * 0.2, r * 0.4, r * 0.08);
  c.closePath();
  c.fill();
  glint(c, r, 0.5, 1.4, -0.06, 0.45);
}
/** WA-A held art (the four weapons that only had a shop icon). */
export const NEW_HELD: Readonly<Record<string, (c: G, r: number) => void>> = { pistol: heldPistol, smg: heldSmg, hunting_rifle: heldHuntingRifle, machete: heldMachete };
/** Today's plain gun bar (a weapon without any held art: none of today's, kept for a future weapon). */
function plainBar(c: G, r: number): void {
  c.fillStyle = CHAR.gun;
  rrect(c, r * 0.3, -r * 0.13, r * 1.75, r * 0.26, 1);
  c.fill();
}

/** The weapon's held picture at identity (the shared kit picture), with or without the gas torch's canister. */
export function drawPoseWeapon(c: G, r: number, w: string, opts: { readonly running?: boolean; readonly noCan?: boolean } = {}): void {
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
  const art = WEAPON_ART[w];
  const held = NEW_HELD[w];
  if (w === "chainsaw" && opts.running) drawChainsawRunning(c, "held", r);
  else if (w === "gas_torch" && opts.noCan) drawGasTorchNoCan(c, r);
  else if (art) art(c, "held", r);
  else if (held) held(c, r);
  else plainBar(c, r);
  c.restore();
}
/** The gas torch without its canister (the reload's middle): the game's art with the red canister area left out. */
function drawGasTorchNoCan(c: G, r: number): void {
  c.save();
  c.beginPath();
  c.rect(-r * 3, -r * 3, r * 6, r * 6);
  c.roundRect(r * 0.6, r * 0.0, r * 1.0, r * 0.44, r * 0.17);
  c.clip("evenodd");
  (WEAPON_ART.gas_torch as (c: G, v: "held", s: number) => void)(c, "held", r);
  c.restore();
  hp(c, r, box(r, 0.6, 0.04, 0.14, 0.18, 0.04), "#8f9399");
}
/** The flamethrower's back tanks as their own picture (they belong to the torso, not to the recoil: finding F4). */
export function drawPoseTanks(c: G, r: number): void {
  const back = WEAPON_BACK_ART.flamethrower;
  if (!back) return;
  c.save();
  c.lineJoin = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
  back(c, r);
  c.restore();
}

/* ---------------- loose items in a hand ---------------- */
export function drawPoseItem(c: G, r: number, it: Item): void {
  c.save();
  c.lineJoin = "round";
  if (it === "pmag") hp(c, r, box(r, -0.08, -0.05, 0.16, 0.1, 0.03), "#1e2023");
  else if (it === "rmag") {
    hp(c, r, (q) => {
      q.moveTo(-r * 0.18, -r * 0.06);
      q.quadraticCurveTo(0, -r * 0.1, r * 0.2, -r * 0.03);
      q.lineTo(r * 0.2, r * 0.06);
      q.quadraticCurveTo(0, -r * 0.01, -r * 0.18, r * 0.05);
      q.closePath();
    }, "#2a2c30");
  } else if (it === "shell") {
    hp(c, r, box(r, -0.1, -0.045, 0.16, 0.09, 0.03), "#8e2a22");
    hp(c, r, box(r, 0.05, -0.05, 0.06, 0.1, 0.02), "#b8963e");
  } else if (it === "round") {
    hp(c, r, box(r, -0.1, -0.03, 0.17, 0.06, 0.02), "#b8963e");
    hp(c, r, box(r, 0.06, -0.02, 0.06, 0.04, 0.02), "#7a5a2c");
  } else if (it === "grenade") {
    hp(c, r, box(r, -0.1, -0.1, 0.2, 0.2, 0.1), "#5f6a3a");
    hp(c, r, box(r, -0.13, -0.08, 0.06, 0.16, 0.02), "#b8963e");
  } else if (it === "canister") {
    hp(c, r, box(r, -0.24, -0.16, 0.48, 0.32, 0.15), "#9a2a1f");
    hp(c, r, box(r, 0.2, -0.06, 0.08, 0.12, 0.03), "#8f9399");
  }
  c.restore();
}

/** WK-B: one shoe (shared picture; the view places two). */
export function drawPoseShoe(c: G, r: number): void {
  lineState(c, r);
  c.fillStyle = "#1c1d20";
  ell(c, 0, 0, r * 0.19, r * 0.1);
  c.fill();
  c.stroke();
  c.fillStyle = "#2a2b2f";
  ell(c, r * 0.06, 0, r * 0.08, r * 0.06);
  c.fill();
}

/* ---------------- the player's pictures ---------------- */
function lineState(c: G, r: number): void {
  c.lineJoin = "round";
  c.lineCap = "butt";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = outlineWidth(r);
}
/** The torso picture (pack + top), today's drawing exactly, at identity. */
export function drawPoseTorso(c: G, r: number, look: ResolvedLook, withPack: boolean): void {
  lineState(c, r);
  if (withPack) drawPack(c, r, look.pack, partColour(look, "pack", look.pack), look);
  drawTop(c, r, look.top, look.colours.top, look);
}
/** The head picture (skin, hair, headgear without its animated layer), at identity. */
export function drawPoseHead(c: G, r: number, look: ResolvedLook): void {
  lineState(c, r);
  drawSkin(c, r, look.skin, look.colours.skin);
  if (!look.hidesHair) drawHair(c, r, look.hair, look.colours.hair);
  drawHead(c, r, look.head, partColour(look, "head", look.head), look, false);
}

const UPPER = 0.62;
const FORE = 0.62;
/** Shoulder joints (r), body facing +x, before the twist. */
const SHOULDER: Readonly<Record<"L" | "R", V>> = { L: [-0.02, -0.58], R: [-0.02, 0.58] };
function rot(p: V, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * p[0] - s * p[1], s * p[0] + c * p[1]];
}
/** Two-bone arm: the elbow bends outward (−y for the left arm, +y for the right). Over-reach stretches straight. */
export function elbow(S: V, H: V, side: -1 | 1, k = 1): [number, number] {
  const dx = H[0] - S[0];
  const dy = H[1] - S[1];
  const d = Math.hypot(dx, dy) || 1e-6;
  const a = UPPER * k;
  const b = FORE * k;
  if (d >= a + b) return [S[0] + (dx * a) / (a + b), S[1] + (dy * a) / (a + b)];
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const ux = dx / d;
  const uy = dy / d;
  let px = -uy;
  let py = ux;
  if (py * side < 0) {
    px = -px;
    py = -py;
  }
  return [S[0] + ux * along + px * h, S[1] + uy * along + py * h];
}
function sleeveOf(look: ResolvedLook): { col: string; w: number } {
  const col = look.top === "camo" ? stageDim(PART_COLOURS.camo.base, look.stage) : look.colours.top;
  return { col, w: look.top === "puffer" ? 0.06 : 0 };
}
function seg(c: G, r: number, a: V, b: V, w: number, col: string): void {
  c.lineCap = "round";
  c.strokeStyle = CHAR.outline;
  c.lineWidth = r * w + outlineWidth(r);
  c.beginPath();
  c.moveTo(r * a[0], r * a[1]);
  c.lineTo(r * b[0], r * b[1]);
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = r * w;
  c.stroke();
}
/** Bone coordinates → body: `t` along the bone (0..1), `s` across (r, + = left of the bone's direction). */
function onBone(a: V, b: V, t: number, s: number): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * t - (dy / d) * s, a[1] + dy * t + (dx / d) * s];
}
/** One arm + its hand (the hand last: on the weapon). Sleeve detail lives in the bone's own frame. */
function drawArm(c: G, r: number, look: ResolvedLook, S: V, H: V, side: -1 | 1, torsoClip: () => void, k: number, hs: number): void {
  const E = elbow(S, H, side, k);
  const sl = sleeveOf(look);
  c.save();
  c.beginPath();
  c.rect(-r * 4, -r * 4, r * 8, r * 8);
  torsoClip();
  c.clip("evenodd");
  seg(c, r, S, E, 0.3 + sl.w, sl.col);
  if (look.top === "camo") {
    for (const [t, s, k2] of [[0.62, 0.04, 0], [0.86, -0.05, 2]] as const) {
      const p = onBone(S, E, t, s);
      c.fillStyle = stageDim(PART_COLOURS.camo.blots[k2] as string, look.stage);
      ell(c, r * p[0], r * p[1], r * 0.09, r * 0.06, Math.atan2(E[1] - S[1], E[0] - S[0]));
      c.fill();
    }
  }
  c.restore();
  seg(c, r, E, H, 0.27 + sl.w, sl.col);
  if (look.top === "track") {
    c.strokeStyle = shade(look.colours.top, 0.55);
    c.lineWidth = r * 0.07;
    c.lineCap = "round";
    const a1 = onBone(E, H, 0.0, side * 0.09);
    const b1 = onBone(E, H, 0.78, side * 0.08);
    c.beginPath();
    c.moveTo(r * a1[0], r * a1[1]);
    c.lineTo(r * b1[0], r * b1[1]);
    c.stroke();
  }
  if (look.top === "puffer") {
    const p0 = onBone(E, H, 0.45, -0.15);
    const p1 = onBone(E, H, 0.45, 0.15);
    c.strokeStyle = shade(look.colours.top, -0.4);
    c.lineWidth = r * 0.05;
    c.beginPath();
    c.moveTo(r * p0[0], r * p0[1]);
    c.lineTo(r * p1[0], r * p1[1]);
    c.stroke();
  }
  lineState(c, r);
  c.fillStyle = look.colours.skin;
  ell(c, r * H[0], r * H[1], r * 0.16 * hs, r * 0.13 * hs, Math.atan2(H[1] - E[1], H[0] - E[0]));
  c.fill();
  c.stroke();
}

/**
 * The arms picture of one key and z group (the arms of that group with their hands), in the body's frame with the key's
 * torso twist / lean (the game turns the torso picture by the same amounts). `lean` overrides the key's (downed).
 */
export function drawPoseArms(c: G, r: number, look: ResolvedLook, fam: Family | "down", keyId: string, z: Z | null): void {
  const key0 = keyOf(fam, keyId);
  const key: Key = fam === "down" ? { ...key0, lean: DOWN_LEAN } : key0;
  lineState(c, r);
  const SL = rot(SHOULDER.L, key.tw);
  const SR = rot(SHOULDER.R, key.tw);
  SL[0] += key.lean;
  SR[0] += key.lean;
  const HL = handAt(key, key.L);
  const HR = handAt(key, key.R);
  const cs = Math.cos(key.tw);
  const sn = Math.sin(key.tw);
  const T = (x: number, y: number): [number, number] => [r * (key.lean + cs * x - sn * y), r * (sn * x + cs * y)];
  const torsoClip = (): void => {
    const [cx, rx, ry] = look.top === "camo" ? [-0.08, 0.58, 0.94] : [-0.05, 0.52, 0.9];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const [x, y] = T(cx + rx * Math.cos(a), ry * Math.sin(a));
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  };
  for (const [S, H, side] of [[SR, HR, 1], [SL, HL, -1]] as const) {
    if (z !== null && zOf(fam, keyId, side < 0 ? "L" : "R") !== z) continue;
    drawArm(c, r, look, S, H, side, torsoClip, side > 0 ? (key.rk ?? 1) : (key.lk ?? 1), side > 0 ? (key.rh ?? 1) : (key.lh ?? 1));
  }
}

/** DN-A: sitting slumped, knees up (fixed dark trousers, Q3); the pack squashed behind; the torso leaning back. */
const TROUSERS = "#2c3036";
export function drawPoseDownedBody(c: G, r: number, look: ResolvedLook): void {
  lineState(c, r);
  const tro = stageDim(TROUSERS, look.stage);
  const back = DOWN_LEAN;
  c.save();
  c.translate(r * back * 0.7, 0);
  c.scale(0.8, 1);
  drawPack(c, r, look.pack, partColour(look, "pack", look.pack), look);
  c.restore();
  for (const s of [-1, 1]) {
    seg(c, r, [0.0, s * 0.2], [0.58, s * 0.28], 0.3, tro);
    lineState(c, r);
    c.fillStyle = shade(tro, 0.12);
    circle(c, r * 0.6, r * s * 0.28, r * 0.17);
    c.fill();
    c.stroke();
    c.fillStyle = "#1c1d20";
    ell(c, r * 0.86, r * s * 0.33, r * 0.17, r * 0.11);
    c.fill();
    c.stroke();
  }
  c.save();
  c.translate(r * back, 0);
  c.scale(1.12, 1);
  lineState(c, r);
  drawTop(c, r, look.top, look.colours.top, look);
  c.restore();
  // the wound: a dark, matte patch on the cloth where the hand presses (blood only where something went in)
  c.save();
  c.beginPath();
  ell(c, r * (back - 0.05), 0, r * 0.52 * 1.12, r * 0.9);
  c.clip();
  const g = c.createRadialGradient(r * 0.1, -r * 0.3, 0, r * 0.1, -r * 0.3, r * 0.26);
  g.addColorStop(0, "rgba(70,12,10,0.75)");
  g.addColorStop(1, "rgba(70,12,10,0)");
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}
