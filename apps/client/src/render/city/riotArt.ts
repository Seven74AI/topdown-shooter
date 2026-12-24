/**
 * Story 14.4: the Riot zombie's two looks (designer 2026-12-24: RZ-A riot police, RZ-C car door) in every pose of the approved
 * action plan, ported from `docs/art/14-3/src/models.ts` (metres, facing +y; the exported function takes the game's
 * convention: `r` px, facing +x).
 *
 * Driving idea: "he still holds the line". The shield arm is locked; the shield never swings with the walk. The torn armour is
 * on his back, where he is weak. Dying, he goes down with his shield and lies on it.
 */
import { artKit } from "./bruteArt";
import { TAU, arm, clipTo, cloth, el, frame, hand, limb, soft, swing, tone, type Arm, type G, type Pt } from "./newZombieKit";

const { mulberry, E, R, blobPath, fillP, strokeP, part, polyTex, skinTex, drawLimb } = artKit;

export type RiotKey = "walk" | "pull" | "shove" | "brace" | "flinch" | "kneel" | "tip" | "fall" | "down";
interface RP {
  /** Shield: front edge y, turn, how it stands (1 as held, small: upright), or lying: near edge y + length seen. */
  sh: number;
  srot: number;
  sk: number;
  flat?: readonly [number, number];
  /** Torso: centre y, half depth, turn. */
  t: readonly [number, number, number];
  head: readonly [number, number, number];
  R: Arm;
  L: Arm;
  /** Shoulder line y; how much of the legs shows. */
  sy: number;
  legs: number;
  /** The baton from the right hand: direction (rad, 0 = straight back). */
  bat: number;
}
const HOLD = (sh: number, e = 0): Arm => arm(0.35, 0.14 + e, 0.13, sh - 0.15, 0.1, 0.6);
const RZ: Readonly<Record<RiotKey, RP>> = {
  walk: { sh: 0.45, srot: 0, sk: 1, t: [-0.07, 0.18, 0], head: [0, 0.07, 0], R: arm(0.37, 0.09, 0.33, 0.24, 0.2, 0.6), L: HOLD(0.45), sy: 0, legs: 0, bat: 0.62 },
  pull: { sh: 0.385, srot: 0, sk: 1, t: [-0.105, 0.17, -0.1], head: [0, 0.035, 0], R: arm(0.4, -0.02, 0.39, 0.12, 0.2, 0.7), L: HOLD(0.385, -0.03), sy: -0.03, legs: 0, bat: 0.75 },
  shove: { sh: 0.54, srot: 0, sk: 1, t: [-0.04, 0.19, 0.06], head: [0, 0.105, 0], R: arm(0.36, 0.13, 0.3, 0.29, 0.2, 0.6), L: HOLD(0.54, 0.05), sy: 0.03, legs: 0, bat: 0.5 },
  brace: { sh: 0.425, srot: 0, sk: 1, t: [-0.055, 0.18, 0], head: [0, 0.135, 0], R: arm(0.35, 0.1, 0.27, 0.23, 0.2, 0.7), L: HOLD(0.425), sy: 0.015, legs: 0, bat: 0.5 },
  flinch: { sh: 0.44, srot: 0.08, sk: 1, t: [-0.08, 0.175, 0.26], head: [0.02, 0.06, 0.38], R: arm(0.42, 0.02, 0.46, 0.15, 0.7, 0.1), L: HOLD(0.44), sy: 0, legs: 0, bat: 0.45 },
  kneel: { sh: 0.44, srot: 0, sk: 0.42, t: [-0.05, 0.2, 0], head: [0.01, 0.12, 0.1], R: arm(0.38, 0.05, 0.37, 0.18, 0.4, 0.5), L: HOLD(0.485), sy: 0.02, legs: 0.18, bat: 0.8 },
  tip: { sh: 0, srot: 0, sk: 1, flat: [0.41, 0.22], t: [-0.01, 0.225, 0], head: [0.01, 0.215, 0.11], R: arm(0.39, 0.13, 0.42, 0.28, 0.5, 0.4), L: arm(0.33, 0.23, 0.14, 0.42, 0.1, 0.6), sy: 0.08, legs: 0.36, bat: 1.0 },
  fall: { sh: 0, srot: 0, sk: 1, flat: [0.4, 0.5], t: [0.05, 0.26, 0], head: [0.01, 0.34, 0.12], R: arm(0.4, 0.25, 0.46, 0.4, 0.6, 0.3), L: arm(0.31, 0.36, 0.14, 0.52, 0.1, 0.6), sy: 0.17, legs: 0.6, bat: 1.3 },
  down: { sh: 0, srot: 0, sk: 1, flat: [0.4, 0.92], t: [0.16, 0.34, 0], head: [0.02, 0.6, 0.28], R: arm(0.44, 0.5, 0.53, 0.68, 0.7, 0.2), L: arm(0.34, 0.62, 0.14, 0.8, 0.1, 0.6), sy: 0.36, legs: 1, bat: 2.35 },
};
interface Riot {
  cloth: string;
  armour: string;
  helmet: string;
  skin: string;
  stain: string;
  pants: string;
  police: boolean;
}
const RIOT: readonly Riot[] = [
  { cloth: "#27303d", armour: "#3a4452", helmet: "#2c3542", skin: "#7f8a78", stain: "60,14,10", pants: "#232a35", police: true },
  { cloth: "#5b4a35", armour: "#5b4a35", helmet: "#b08a2c", skin: "#808a78", stain: "60,20,12", pants: "#3d434c", police: false },
];

/** A plate held up in front, leaning back over the body: half width `w`, bowed by `bow`, `d` deep as seen from above. */
const plate = (w: number, y: number, bow: number, d: number) => (q: G): void => {
  q.moveTo(-w, y - bow);
  q.quadraticCurveTo(0, y + bow, w, y - bow);
  q.lineTo(w * 0.97, y - bow - d);
  q.quadraticCurveTo(0, y + bow - d, -w * 0.97, y - bow - d);
  q.closePath();
};
/** Where a round starred the polycarbonate: a pale bruise and a few uneven cracks. */
function star(c: G, x: number, y: number, s: number, seed: number): void {
  const r = mulberry(seed);
  soft(c, x, y, s * 0.5, s * 0.4, "232,240,246", 0.55);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + r() * 0.7;
    const l = s * (0.5 + r() * 0.6);
    strokeP(c, (q) => {
      q.moveTo(x, y);
      q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.8);
    }, "rgba(228,237,244,0.55)", 0.007);
  }
}
function word(c: G, x: number, y: number, s: string, px: number, sx: number, sy: number, col: string): void {
  c.save();
  c.translate(x, y);
  c.scale(sx * 0.001, sy * 0.001);
  c.font = `700 ${px}px sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(s, 0, 0);
  c.restore();
}

function shieldPolice(c: G, y: number): void {
  const p = plate(0.43, y, 0.06, 0.13);
  c.save();
  c.globalAlpha = 0.8;
  part(c, p, { base: "#7d92a3", lit: "top", box: [-0.43, y - 0.2, 0.43, y + 0.03], hi: 0.5, lo: 0.35, rim: 0.6, line: 1.2 });
  c.restore();
  clipTo(c, p, () => {
    strokeP(c, (q) => {
      q.moveTo(-0.24, y - 0.055);
      q.quadraticCurveTo(0, y + 0.01, 0.24, y - 0.055);
    }, "rgba(18,24,32,0.9)", 0.055); // the POLICE band
    star(c, -0.32, y - 0.1, 0.06, 3101);
    star(c, 0.32, y - 0.095, 0.075, 3107);
  });
  word(c, 0, y - 0.024, "POLICE", 46, 1, 1, "rgba(232,236,240,0.95)");
  strokeP(c, (q) => {
    q.moveTo(-0.43, y - 0.06);
    q.quadraticCurveTo(0, y + 0.06, 0.43, y - 0.06);
  }, "rgba(222,234,244,0.85)", 0.016);
}
function shieldDoor(c: G, y: number): void {
  const p = plate(0.47, y, 0.03, 0.2);
  part(c, p, { base: "#8c3b2c", lit: "top", box: [-0.47, y - 0.24, 0.47, y + 0.03], hi: 0.42, lo: 0.45, tex: polyTex(3202), rim: 0.45, line: 1.5 });
  part(c, (q) => {
    q.moveTo(-0.37, y - 0.135);
    q.quadraticCurveTo(-0.05, y - 0.11, 0.13, y - 0.115);
    q.lineTo(0.1, y - 0.168);
    q.quadraticCurveTo(-0.1, y - 0.163, -0.33, y - 0.186);
    q.closePath();
  }, { base: "#2a333a", lit: "top", box: [-0.37, y - 0.21, 0.13, y - 0.1], hi: 0.5, lo: 0.3, line: 1.1 });
  strokeP(c, (q) => {
    q.moveTo(-0.24, y - 0.14);
    q.lineTo(-0.16, y - 0.17);
    q.lineTo(-0.05, y - 0.135);
  }, "rgba(220,230,236,0.6)", 0.008);
  part(c, (q) => R(q, 0.22, y - 0.1, 0.12, 0.028, 0.012), { base: "#a9a9a4", lit: "top", box: [0.22, y - 0.1, 0.34, y - 0.07], hi: 0.5, lo: 0.4, line: 0.9 });
  clipTo(c, p, () => { // scraped to primer: soft, or each scrape reads as a lump
    soft(c, 0.36, y - 0.16, 0.09, 0.05, "70,52,40", 0.85);
    soft(c, -0.41, y - 0.075, 0.06, 0.05, "70,52,40", 0.8);
  });
}
/** The shield lying on its front: we see the side he held. `y` near edge, `len` its height as seen. */
function flatPolice(c: G, y: number, len: number): void {
  c.save();
  c.translate(0, y);
  c.scale(1, len / 0.92);
  const p = (q: G): void => R(q, -0.43, 0, 0.86, 0.92, 0.07);
  c.globalAlpha = 0.82;
  part(c, p, { base: "#73879a", lit: "top", box: [-0.43, 0, 0.43, 0.92], hi: 0.4, lo: 0.4, rim: 0.5, line: 1.2 });
  c.globalAlpha = 1;
  clipTo(c, p, () => {
    fillP(c, (q) => R(q, -0.3, 0.6, 0.6, 0.13, 0.02), "rgba(24,31,40,0.75)");
    word(c, 0, 0.665, "POLICE", 105, 1, -1, "rgba(206,214,222,0.5)"); // read through the plate, so back to front
    star(c, -0.31, 0.45, 0.09, 3101);
    star(c, 0.31, 0.5, 0.11, 3107);
  });
  part(c, (q) => R(q, -0.24, 0.32, 0.24, 0.16, 0.03), { base: "#22262b", lit: "top", box: [-0.24, 0.32, 0, 0.48], hi: 0.3, lo: 0.4, tex: polyTex(3111), line: 1 }); // the arm pad
  c.restore();
}
function flatDoor(c: G, y: number, len: number): void {
  c.save();
  c.translate(0, y);
  c.scale(1, len / 0.92);
  const outer = (q: G): void => {
    q.moveTo(-0.45, 0.02);
    q.quadraticCurveTo(0, -0.02, 0.45, 0.02);
    q.lineTo(0.47, 0.52);
    q.lineTo(0.2, 0.9);
    q.quadraticCurveTo(-0.12, 0.94, -0.4, 0.9);
    q.lineTo(-0.47, 0.52);
    q.closePath();
  };
  part(c, outer, { base: "#8c3b2c", lit: "top", box: [-0.47, 0, 0.47, 0.92], hi: 0.35, lo: 0.45, tex: polyTex(3202), rim: 0.4, line: 1.5 });
  part(c, (q) => {
    q.moveTo(-0.4, 0.57);
    q.lineTo(0.37, 0.57);
    q.lineTo(0.17, 0.85);
    q.quadraticCurveTo(-0.12, 0.88, -0.35, 0.85);
    q.closePath();
  }, { base: "#2a333a", lit: "top", box: [-0.4, 0.57, 0.37, 0.87], hi: 0.45, lo: 0.3, line: 1.1 });
  part(c, (q) => R(q, -0.41, 0.06, 0.82, 0.44, 0.04), { base: "#4a4239", lit: "top", box: [-0.41, 0.06, 0.41, 0.5], hi: 0.28, lo: 0.42, tex: cloth(3215, "50,30,20"), rim: 0.25, line: 1.1 }); // the inside trim
  part(c, (q) => R(q, -0.24, 0.36, 0.34, 0.07, 0.03), { base: "#2b2723", lit: "top", box: [-0.24, 0.36, 0.1, 0.43], hi: 0.35, lo: 0.4, line: 1 }); // the armrest he held
  c.restore();
}

/** Riot look 0 (RZ-A) or 1 (RZ-C) in pose `k`; `ph` (0–1) is the walk loop. `r` px = 0.42 m. */
export function drawRiot(c: G, r: number, look: number, k: RiotKey, ph = 0): void {
  const V = RIOT[look] as Riot;
  const Z = RZ[k];
  const seed = 3000 + (look ? 120 : 0);
  const walk = k === "walk";
  const sw = walk ? Math.sin(ph * TAU) : 0;
  const lag = walk ? Math.sin((ph - 0.12) * TAU) : 0;
  const lying = Z.flat !== undefined;
  const [ty, try_, trot] = Z.t;
  const roll = trot + sw * 0.055; // the shoulders roll; the shield does not
  frame(c, r, 0.42, () => {
    /** A point fixed on the torso. */
    const onT = (x: number, y: number): Pt => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll)];
    const flat = (): void => el(c, "shield", (q) => (V.police ? flatPolice : flatDoor)(q, (Z.flat as Pt)[0], (Z.flat as Pt)[1]));
    const legs = (): void =>
      el(c, "legs", (q) => {
        const hip = ty - try_ * 0.6;
        const L = 0.62 * Z.legs;
        for (const s of [-1, 1]) {
          const x1 = s * (0.13 + 0.06 * Z.legs);
          const fy = hip - 0.08 - L;
          part(q, (p) => E(p, x1 + s * 0.012, fy, 0.062, 0.1), { base: "#1f1d1b", lit: "radial", box: [x1 - 0.07, fy - 0.1, x1 + 0.07, fy + 0.1], hi: 0.3, lo: 0.45, rim: 0.3, line: 1.1 });
          limb(q, [s * 0.12, hip], [s * 0.15, hip - L * 0.5], [x1, hip - L], [0.18, 0.155, 0.125], V.pants, seed + 70 + s, cloth(seed + 70 + s, V.stain), 1, 0.2);
        }
      });
    const S = (s: number): Pt => onT(s * 0.24, Z.sy);
    const armW = [0.15, 0.13, 0.11] as const;
    const RW: Pt = Z.R.W;
    const swingR = (q: G, fn: () => void): void => swing(q, S(1), walk ? -sw * 0.16 : 0, fn);
    const baton = (): void =>
      el(c, "baton", (q) => swingR(q, () => {
        const a = Z.bat + lag * 0.08;
        const dx = Math.sin(a);
        const dy = -Math.cos(a);
        drawLimb(q, [RW[0] - dx * 0.05, RW[1] - dy * 0.05, RW[0] + dx * 0.3, RW[1] + dy * 0.3], [0.038, 0.036], "#24272b", seed + 8, { tex: polyTex(seed + 8), hi: 0.5, knobs: false });
      }));
    const armR = (): void => {
      el(c, "armR", (q) => swingR(q, () => {
        limb(q, S(1), Z.R.E, RW, [0.12, 0.1, 0.08], V.skin, seed + 1, skinTex(seed + 1, 0.6));
        limb(q, S(1), Z.R.E, RW, armW, V.cloth, seed + 6, cloth(seed + 6, V.stain), 0.84, 0.25);
      }));
      el(c, "handR", (q) => swingR(q, () => hand(q, RW, Math.atan2(RW[1] - Z.R.E[1], RW[0] - Z.R.E[0]), 0.05, V.skin, seed + 11, Z.R.sp, Z.R.cu)));
    };
    const armL = (): void => {
      const El: Pt = [-Z.L.E[0], Z.L.E[1]];
      const W: Pt = [-Z.L.W[0], Z.L.W[1]];
      el(c, "armL", (q) => {
        limb(q, S(-1), El, W, [0.12, 0.1, 0.08], V.skin, seed - 1, skinTex(seed - 1, 0.6));
        limb(q, S(-1), El, W, armW, V.cloth, seed + 4, cloth(seed + 4, V.stain), 0.84, 0.25);
      });
      el(c, "handL", (q) => hand(q, W, Math.PI / 2 - 0.5, 0.05, V.skin, seed + 12, Z.L.sp, Z.L.cu));
    };
    /** The torso's own frame: everything on it is drawn where the pick has it and moves with it. */
    const inT = (q: G, fn: () => void): void => {
      q.rotate(roll);
      q.translate(0, ty);
      q.scale(1, try_ / 0.18);
      q.translate(0, 0.07);
      fn();
    };
    const tp = (q: G): void => blobPath(q, 0, -0.07, 0.31, 0.18, seed + 20, 0.04, 60);
    const torso = (): void => {
      el(c, "torso", (q) => inT(q, () => {
        part(q, tp, { base: V.cloth, lit: "radial", box: [-0.31, -0.26, 0.31, 0.12], hi: 0.34, lo: 0.55, tex: cloth(seed + 21, V.stain), rim: 0.3 });
        clipTo(q, tp, () => soft(q, -0.12, -0.19, 0.1, 0.07, "40,9,7", 0.6));
      }));
      el(c, "back", (q) => inT(q, () => clipTo(q, tp, () => {
        if (V.police) {
          part(q, (p) => R(p, -0.19, -0.225, 0.38, 0.25, 0.05), { base: V.armour, lit: "top", box: [-0.19, -0.23, 0.19, 0.03], hi: 0.34, lo: 0.4, tex: polyTex(seed + 22), rim: 0.35, line: 1.1 });
          soft(q, -0.03, -0.12, 0.018, 0.12, "8,10,14", 0.5); // the spine groove
          soft(q, -0.12, -0.18, 0.07, 0.05, "40,9,7", 0.5);
        } else for (const s of [-1, 1]) strokeP(q, (p) => { // two reflective bands gone grey
          p.moveTo(s * 0.13, -0.26);
          p.lineTo(s * 0.12, 0.1);
        }, "rgba(150,147,130,0.75)", 0.035);
      })));
      // torn open on the right: the cloth (or plate) is gone and grey flesh shows, bitten in the middle
      el(c, "tear", (q) => inT(q, () => clipTo(q, tp, () => {
        const hole = (p: G): void => blobPath(p, 0.13, -0.15, 0.088, 0.062, seed + 23, 0.38, 40);
        soft(q, 0.13, -0.15, 0.13, 0.095, "36,9,7", 0.75);
        part(q, hole, { base: tone(V.skin, -0.5), lit: "radial", box: [0.04, -0.22, 0.22, -0.08], hi: 0.15, lo: 0.45, tex: skinTex(seed + 24, 0), rim: 0, inner: 0.4, line: 1 });
        clipTo(q, hole, () => {
          soft(q, 0.135, -0.15, 0.092, 0.066, "78,16,13", 1);
          soft(q, 0.14, -0.148, 0.036, 0.026, "24,5,5", 0.95);
        });
      })));
      if (V.police) el(c, "pads", (q) => {
        for (const s of [-1, 1]) {
          const [px, py] = onT(s * 0.27, Z.sy - 0.01);
          q.save();
          q.translate(px, py);
          q.rotate(roll);
          part(q, (p) => blobPath(p, 0, 0, 0.1, 0.115, seed + 30 + s, 0.05, 36), { base: V.armour, lit: "radial", box: [-0.1, -0.12, 0.1, 0.12], hi: 0.42, lo: 0.4, tex: polyTex(seed + 31), rim: 0.35, line: 1.2 });
          q.restore();
        }
      });
    };
    const onHead = (q: G, fn: () => void): void => {
      q.translate(Z.head[0] + sw * 0.008, Z.head[1]);
      q.rotate(Z.head[2] - lag * 0.045); // the head trails the shoulders
      fn();
    };
    const helmet = (): void => {
      el(c, "helmet", (q) => onHead(q, () => {
        part(q, (p) => blobPath(p, 0, 0, 0.135, 0.15, seed + 40, 0.02, 48), { base: V.helmet, lit: "radial", box: [-0.14, -0.15, 0.14, 0.15], hi: 0.5, lo: 0.45, tex: polyTex(seed + 41), rim: 0.4, line: 1.4 });
        if (V.police) strokeP(q, (p) => {
          p.moveTo(0, -0.14);
          p.lineTo(0, 0.06);
        }, "rgba(205,212,220,0.65)", 0.03);
        else {
          soft(q, 0, -0.01, 0.024, 0.12, "40,28,8", 0.45); // a site helmet's ridges
          soft(q, -0.06, -0.01, 0.018, 0.1, "40,28,8", 0.4);
          soft(q, 0.06, -0.01, 0.018, 0.1, "40,28,8", 0.4);
          soft(q, -0.06, -0.06, 0.055, 0.06, "50,34,16", 0.5);
        }
      }));
      if (V.police) el(c, "visor", (q) => onHead(q, () => part(q, (p) => {
        p.moveTo(-0.125, 0.07);
        p.quadraticCurveTo(0, 0.24, 0.125, 0.07);
        p.quadraticCurveTo(0, 0.14, -0.125, 0.07);
        p.closePath();
      }, { base: "#8fa6b5", lit: "top", box: [-0.13, 0.05, 0.13, 0.2], hi: 0.55, lo: 0.25, line: 1 })));
    };
    const held = (): void =>
      el(c, "shield", (q) => {
        q.rotate(Z.srot);
        q.translate(0, Z.sh);
        q.scale(1, Z.sk);
        q.translate(0, -Z.sh);
        (V.police ? shieldPolice : shieldDoor)(q, Z.sh);
      });
    if (lying) flat();
    if (Z.legs > 0) legs();
    if (V.police) baton();
    armR();
    armL();
    torso();
    helmet();
    if (!lying) held();
  });
}
