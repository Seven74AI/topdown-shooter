/**
 * The Lineman. Driving idea: an electrician, electrocuted at work; the live cable is now part of the body.
 * Three people of the same trade. Always the same: hard hat, orange rubber gloves to the elbow, one tight bundle of cable sunk into the back
 * that leaves as a tail with three bare ends. What changes is the person, and the way the bundle takes over the body.
 * The only light is the current at bare copper ends. One charge, one beat per step.
 */
import { artKit, clothTex, glowDot, layer, make, outline, ramp, ring, TAU, type G, type Pt, type Sprite, type Zombie } from "../lib";
import { drawFloodlightFL1, drawPropInFrame } from "../../../../../apps/client/src/render/city/propArt";
import { clipTo, fold, L2, leg, lerpRig, sample, shape, soft, walkRig, poly, type ArmR, type Rig } from "./lineman-kit";
import { arc, bareEnd, bridge, bundle, fern, hardHat, lip, live, ORANGE, ponytail, rubberGlove, sleeve, strand, trench } from "./lineman-parts";
const { mulberry, E, strokeP, part, lerp } = artKit;
const A2 = Math.PI / 2;

interface Look {
  skin: string; cloth: string; stain: string; trousers: string; boots: string; hat: string; dirt: string; burn: Pt;
  w: number; wb: number; f: number; b: number; amp: number; drag: number; swing: number; arms: [ArmR, ArmR]; head: Pt;
}
const LOOKS: readonly Look[] = [
  // LM-D lean, upright, dark blue overalls
  { skin: "#8b8471", cloth: "#3a4d70", stain: "18,18,20", trousers: "#33435f", boots: "#4a3626", hat: "#e9e5d8", dirt: "70,52,34", burn: [0.05, -0.05], w: 0.245, wb: 0.155, f: 0.1, b: -0.25, amp: 0.21, drag: 0.15, swing: 0.055, head: [0, 0.125],
    arms: [{ S: [0.185, 0.03], E: [0.285, 0.15], W: [0.225, 0.33], a: A2 + 0.2 }, { S: [-0.185, 0.02], E: [-0.265, 0.17], W: [-0.18, 0.35], a: A2 - 0.2 }] },
  // LM-H big and heavy, charcoal work jacket, yellow hat
  { skin: "#8f7d69", cloth: "#63676b", stain: "20,18,16", trousers: "#3d3a35", boots: "#3b2c20", hat: "#d9a92e", dirt: "64,44,24", burn: [-0.076, -0.055], w: 0.315, wb: 0.225, f: 0.105, b: -0.28, amp: 0.17, drag: 0.1, swing: 0.035, head: [0, 0.14],
    arms: [{ S: [0.245, 0.03], E: [0.375, 0.15], W: [0.315, 0.35], a: A2 + 0.22 }, { S: [-0.245, 0.03], E: [-0.365, 0.17], W: [-0.29, 0.37], a: A2 - 0.24 }] },
  // LM-I small and thin, olive-brown overalls over a pale T-shirt
  { skin: "#a08d78", cloth: "#bdb7a4", stain: "70,56,40", trousers: "#756a3c", boots: "#43352a", hat: "#e9e5d8", dirt: "70,52,34", burn: [0.034, -0.1], w: 0.205, wb: 0.135, f: 0.085, b: -0.275, amp: 0.22, drag: 0.3, swing: 0.06, head: [0.008, 0.15],
    arms: [{ S: [0.155, 0.03], E: [0.29, 0.115], W: [0.25, 0.295], a: A2 + 0.1 }, { S: [-0.155, 0.03], E: [-0.278, 0.14], W: [-0.185, 0.31], a: A2 - 0.25 }] },
];
const fallen = (V: Look, look: number): Rig => {
  const m = look === 1 ? -1 : 1;
  return {
    w: V.w, wb: V.wb * 1.05, f: 0.18, b: -0.25, rot: m * (look === 2 ? 0.26 : 0.16), x: 0, y: 0.03, head: [m * 0.035, look === 2 ? 0.235 : 0.255], tilt: m * 0.6,
    arms: [{ S: [V.w - 0.06, 0.11], E: [V.w + 0.12, 0.17], W: [V.w + 0.12, 0.35], a: A2 + 0.2 }, { S: [-V.w + 0.06, 0.1], E: [-V.w - 0.12, 0.02], W: [-V.w - 0.15, -0.15], a: -A2 - 0.25 }],
    legs: [{ H: [0.085, -0.2], K: [0.16 + (m > 0 ? 0.08 : 0), -0.4], F: [m > 0 ? 0.08 : 0.19, -0.55], a: Math.PI + (m > 0 ? 1.0 : -0.15) }, { H: [-0.085, -0.2], K: [-0.16 - (m < 0 ? 0.08 : 0), -0.4], F: [m < 0 ? -0.08 : -0.19, -0.55], a: Math.PI + (m < 0 ? -1.0 : 0.15) }],
  };
};

/** `v(s)`: the charge at place s (0 near the body – 1 the far end). `up` 0–1: feeding, the loose ends lift. `e` 0–1: fallen. */
interface Now { rig: Rig; v: (s: number) => number; sway: number; up: number; e: number }
function now(V: Look, look: number, pose: string, k: number): Now {
  const base = { w: V.w, wb: V.wb, f: V.f, b: V.b, amp: V.amp, drag: V.drag, arms: V.arms, swing: V.swing, head: V.head };
  if (pose === "death") {
    const t = k * 2, e = ramp(t, 0, 0.6);
    // the charge runs out: the ends go dark one after the other, the last one at 2 s
    return { rig: lerpRig(walkRig(0.25, base), fallen(V, look), e), sway: 0.4 * (1 - e), up: 1 - e, e, v: (s) => (t < 0.3 ? 1 : t < 0.6 + 1.35 * s ? 0.8 : 0) };
  }
  if (pose === "strike") {
    const wd = ramp(k, 0, 0.28), ht = ramp(k, 0.3, 0.68);
    const g = walkRig(0.12, base);
    const both: [ArmR, ArmR] = [{ S: [V.w - 0.07, 0.05], E: [0.21, 0.24], W: [0.11, 0.4], a: A2 + 0.15 }, { S: [-V.w + 0.07, 0.05], E: [-0.21, 0.24], W: [-0.11, 0.39], a: A2 - 0.15 }];
    const back: [ArmR, ArmR] = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03, g.arms[0].E[1] - 0.05], W: [g.arms[0].W[0] + 0.06, g.arms[0].W[1] - 0.08] }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03, g.arms[1].E[1] - 0.05], W: [g.arms[1].W[0] - 0.06, g.arms[1].W[1] - 0.08] }];
    // both hands close on you
    const wind: Rig = { ...g, rot: 0, y: -0.02, arms: back };
    const hit: Rig = { ...g, rot: 0, y: 0.05, arms: both, tilt: 0 };
    const rig = ht > 0 ? lerpRig(wind, hit, ht) : lerpRig(g, wind, wd);
    return { rig, sway: 0.3 - ht * 0.8, up: ht, e: 0, v: () => (ht > 0 ? 0.4 + 0.6 * ht : 0.4 * (1 - wd)) };
  }
  const drain = pose === "drain", d = drain ? 1 : 0;
  const s = Math.sin(k * TAU);
  const g = walkRig(k, base);
  g.arms = [{ ...g.arms[0], E: [g.arms[0].E[0] + 0.03 * d, g.arms[0].E[1]], W: [g.arms[0].W[0] + 0.06 * d, g.arms[0].W[1] + 0.01 * d], a: g.arms[0].a - 0.2 * d }, { ...g.arms[1], E: [g.arms[1].E[0] - 0.03 * d, g.arms[1].E[1]], W: [g.arms[1].W[0] - 0.06 * d, g.arms[1].W[1] + 0.01 * d], a: g.arms[1].a + 0.2 * d }];
  // one charge runs from the body to the loose ends with every step
  const beat = (q: number): number => { const x = Math.cos((k * 2 - q + 0.5) * TAU); return x > 0 ? x : 0; };
  return { rig: g, sway: s, up: d, e: 0, v: (q) => (drain ? 0.75 + 0.25 * beat(q) : 0.25 + 0.75 * beat(q)) };
}

/** Back and shoulders: neck slope, round shoulders, ribs narrowing to the waist, a loose hem. */
function backShape(g: Rig, seed: number): (q: G) => void {
  const { w, wb, f, b } = g;
  const r = mulberry(seed);
  const half: Pt[] = [[0.05, f + 0.028], [0.115, f + 0.014], [w * 0.7, f - 0.004], [w * 0.93, f - 0.04], [w, f - 0.095], [w * 0.94, f - 0.155], [lerp(w, wb, 0.62), f - 0.215], [wb, b + 0.085], [wb * 0.96, b + 0.03]];
  const hem = [0.7, 0.35, 0, -0.35, -0.7].map((u): Pt => [u * wb, b - 0.004 + (r() - 0.6) * 0.012 + Math.abs(u) * 0.012]);
  return shape([...half, ...hem, ...half.slice().reverse().map(([x, y]) => [-x, y - 0.008] as Pt)]);
}
function body(c: G, V: Look, g: Rig, seed: number, detail: () => void): void {
  const p = backShape(g, seed);
  part(c, p, { base: V.cloth, lit: "radial", box: [-g.w, g.b, g.w, g.f], hi: 0.32, lo: 0.5, tex: clothTex(seed, V.stain), rim: 0.26 });
  clipTo(c, p, () => {
    const { w, wb, f, b } = g;
    for (const m of [1, -1]) {
      soft(c, m * w * 0.48, f - 0.1, 0.095, "228,226,214", 0.13, 1.15); soft(c, m * w * 0.84, f - 0.065, 0.075, "228,226,214", 0.13);
      // seam of the sleeve, folds from the armpit to the spine, slack cloth over the belt
      strokeP(c, (q) => { q.moveTo(m * w * 0.7, f + 0.01); q.quadraticCurveTo(m * w * 0.62, f - 0.08, m * w * 0.88, f - 0.17); }, "rgba(0,0,0,0.3)", 0.007);
      fold(c, [m * w * 0.92, f - 0.15], [m * w * 0.6, f - 0.18], [m * w * 0.2, f - 0.145], 0.015, 1.1);
      fold(c, [m * w * 0.84, f - 0.2], [m * w * 0.55, f - 0.245], [m * w * 0.25, f - 0.25], 0.013);
      fold(c, [m * wb * 0.9, b + 0.05], [m * wb * 0.7, b + 0.08], [m * wb * 0.35, b + 0.075], 0.013, 0.9);
      fold(c, [m * wb * 0.55, b - 0.01], [m * wb * 0.5, b + 0.03], [m * wb * 0.3, b + 0.05], 0.011, 0.8);
    }
    soft(c, 0, f - 0.17, 0.05, "0,0,0", 0.28, 2.6);
    detail();
  });
  outline(c, p);
}
/** The seat of the trousers and the belt under the shirt hem. */
function hips(c: G, V: Look, g: Rig, seed: number): void {
  part(c, shape([[g.wb * 0.98, g.b + 0.06], [g.wb * 0.96, g.b - 0.005], [g.wb * 0.6, g.b - 0.045], [0, g.b - 0.03], [-g.wb * 0.6, g.b - 0.045], [-g.wb * 0.96, g.b - 0.005], [-g.wb * 0.98, g.b + 0.06]]), { base: V.trousers, lit: "radial", box: [-g.wb, g.b - 0.05, g.wb, g.b + 0.06], hi: 0.2, lo: 0.4, tex: clothTex(seed, V.stain) });
}
/** The face pushing out under the peak: jaw, nose. */
function face(c: G, V: Look, x: number, y: number, tilt: number, seed: number): void {
  c.save(); c.translate(x, y); c.rotate(tilt);
  for (const m of [1, -1]) part(c, (q) => E(q, m * 0.112, -0.005, 0.022, 0.034), { base: V.skin, lit: "radial", box: [m * 0.112 - 0.02, -0.04, m * 0.112 + 0.02, 0.03], hi: 0.2, lo: 0.3, line: 0.9 });
  void seed; c.restore();
}

function draw(c: G, look: number, pose: string, k: number): void {
  const V = LOOKS[look % LOOKS.length] as Look;
  const seed = 5100 + look * 97;
  const n = now(V, look, pose, k);
  const g = n.rig;
  const fr = Math.round(k * 9.999);
  const ends: { p: Pt; a: number; s: number; k: number }[] = [];
  const sway = (t: number): number => -n.sway * 0.04 * t; // what hangs lags behind the step
  const end = (c: G, p: readonly Pt[], w: number, s: number, sd: number, kk = 1): void => { const t = bareEnd(c, p, w, sd, kk); const q = p[p.length - 4] as Pt; ends.push({ p: t, a: Math.atan2(t[1] - q[1], t[0] - q[0]), s, k: kk }); };
  layer(c, "legs", (c) => { for (const i of [1, 0] as const) leg(c, g.legs[i], V.trousers, V.boots, seed + 60 + i, [0.112, 0.138, 0.098][look] as number); });
  c.save();
  c.translate(g.x, g.y); c.rotate(g.rot);
  const cy = (g.f + g.b) / 2;

  // ───── what hangs from the body ─────
  // where the bundle lies: LM-D shoulder to hip; LM-I the other shoulder to the other hip, then once round the waist
  const spineLine: Pt[] = sample(look === 2 ? [[-0.142, g.f + 0.02], [-0.13, g.f - 0.05], [-0.07, cy - 0.005], [0.02, g.b + 0.115], [0.095, g.b + 0.06]] : [[0.165, g.f + 0.02], [0.135, g.f - 0.045], [0.03, cy - 0.005], [-0.075, g.b + 0.07], [-0.135, g.b - 0.012]]);
  const belt: Pt[] = sample([[-g.wb * 0.97, g.b + 0.062], [-g.wb * 0.6, g.b + 0.034], [g.wb * 0.3, g.b + 0.02], [g.wb * 0.97, g.b + 0.034]]);
  // LM-H: three strands over each shoulder; they meet and lie side by side down the spine
  const yoke = (m: number, j: number, tail = false): Pt[] => { const x = m * (j + 0.5) * 0.0336; return sample([[m * (0.168 + j * 0.0336), g.f + 0.02], [m * (0.16 + j * 0.0336), g.f - 0.075], [x + m * 0.03, cy + 0.0], [x, cy - 0.075], [x, g.b - 0.012], ...(tail ? [[x * 0.82 + sway(0.25), g.b - 0.09], [0.01 + x * 0.5 + sway(0.6), g.b - 0.175]] as Pt[] : [])]); };
  const T = look === 0
    ? { run: [[-0.105, g.b + 0.035], [-0.15, g.b - 0.04]], q: [-0.165, g.b - 0.18], n: 4, d: [[-0.13, -0.2, -0.08], [-0.015, -0.25, -0.015], [0.09, -0.21, 0.07]] }
    : look === 1
      ? { run: [[0, g.b + 0.035], [0, g.b - 0.05]], q: [0.012, g.b - 0.18], n: 0, d: [[-0.125, -0.19, -0.07], [-0.01, -0.235, -0.01], [0.115, -0.2, 0.07]] }
      : { run: [[0.06, g.b + 0.05], [0.13, g.b + 0.005]], q: [0.215, g.b - 0.13], n: 3, d: [[-0.01, -0.235, -0.06], [0.1, -0.2, 0.01], [0.17, -0.1, 0.05]] };
  layer(c, "cable, trailing", (c) => {
    const q: Pt = [(T.q[0] as number) + sway(0.6), T.q[1] as number];
    const u = n.up;
    const run = sample([...(T.run as unknown as Pt[]), q]);
    (T.d as unknown as [number, number, number][]).forEach(([x, y, o], i) => {
      const dx = x + o * u, dy = y + [0.05, 0.02, 0.05][i]! * u;
      const p = sample([run[8] as Pt, q, [q[0] + dx * 0.4 + sway(0.8), q[1] + dy * 0.55], [q[0] + dx + sway(1.5), q[1] + dy]]);
      strand(c, p, 0.03); end(c, p, 0.03, [0.55, 0.95, 0.75][i] as number, seed + i);
    });
    if (look !== 1) bundle(c, run, T.n, 0.03, (t) => 1 - 0.35 * t);
  });

  // ───── arms ─────
  layer(c, "arms", (c) => {
    for (const i of [1, 0] as const) {
      const a = g.arms[i], m = i ? -1 : 1;
      if (look === 0) { sleeve(c, a, 1, [0.13, 0.116, 0.1], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20 + i, m, 0.08); }
      else if (look === 1) { sleeve(c, a, 1, [0.168, 0.15, 0.128], V.cloth, V.skin, V.stain, seed + i, m); rubberGlove(c, a, seed + 20 + i, m, 0.1, 1.16); }
      else {
        sleeve(c, a, 0.18, [0.118, 0.12, 0.112], V.cloth, V.skin, V.stain, seed + i, m);
        fern(c, L2(a.S, a.E, 0.95), Math.atan2(a.S[1] - a.E[1], a.S[0] - a.E[0]), 0.1, seed + 40 + i);
        rubberGlove(c, a, seed + 20 + i, m, 0.2, 0.92);
      }
    }
  });
  // ───── body ─────
  layer(c, "body", (c) => {
    hips(c, V, g, seed + 2);
    body(c, V, g, seed + 10, () => {
      const { w, f, b } = g;
      if (look === 0) { trench(c, spineLine, 0.12); for (const m of [1]) strokeP(c, (q) => { q.moveTo(-m * 0.11, f + 0.03); q.quadraticCurveTo(-m * 0.12, f - 0.08, -m * 0.15, b); }, "rgba(0,0,0,0.25)", 0.007); }
      if (look === 1) {
        // a jacket: the seam across the shoulders, then the burned Y
        strokeP(c, (q) => { q.moveTo(-w, f - 0.12); q.quadraticCurveTo(0, f - 0.15, w, f - 0.12); }, "rgba(0,0,0,0.3)", 0.008);
        for (const m of [1, -1]) trench(c, yoke(m, 1), 0.085);
        trench(c, [[0, cy - 0.09], [0, b - 0.02]], 0.17);
      }
      if (look === 2) {
        // the overalls: a back panel with two wide straps over the T-shirt
        const o = { base: V.trousers, lit: "radial" as const, box: [-w, b, w, f] as [number, number, number, number], hi: 0.26, lo: 0.4, rim: 0.3, tex: clothTex(seed + 3, V.stain), line: 1.2 };
        part(c, shape([[-w, b + 0.12], [-0.095, b + 0.16], [-0.088, f + 0.04], [-0.04, f + 0.04], [-0.05, b + 0.145], [0.07, b + 0.145], [0.085, f + 0.04], [0.13, f + 0.04], [0.118, b + 0.15], [w, b + 0.12], [w, b - 0.03], [-w, b - 0.03]]), o);
        trench(c, spineLine, 0.075); trench(c, belt, 0.07);
      }
    });
  });

  // ───── what is fused into it ─────
  if (look === 0) {
    layer(c, "cable, in the back", (c) => { c.save(); bundle(c, spineLine, 4, 0.03); c.restore(); });
    layer(c, "skin over the cable", (c) => {
      lip(c, spineLine, 1, 0.074, "#7d6b5b", seed + 6, 0.16, 0.9); lip(c, spineLine, -1, 0.074, "#7d6b5b", seed + 7, 0.2, 0.92);
      bridge(c, spineLine[29] as Pt, 2.35, 0.17, 0.03, "#877463", seed + 8);
    });
  }
  if (look === 1) {
    layer(c, "cable, in the back", (c) => { for (const j of [2, 1, 0]) for (const m of [1, -1]) strand(c, yoke(m, j, true), 0.03, j === 2 ? "#2c2f35" : undefined); });
    layer(c, "skin over the cable", (c) => {
      for (const m of [1, -1]) { lip(c, yoke(m, 2), m, 0.022, "#806c5a", seed + 6 + m, 0.12, 0.95); lip(c, yoke(m, 0), -m, 0.02, "#806c5a", seed + 9 + m, 0.1, 0.4); }
      bridge(c, [0, g.b + 0.085], 0.06, 0.235, 0.031, "#8a7462", seed + 8);
    });
  }
  if (look === 2) {
    layer(c, "cable, in the back", (c) => { bundle(c, spineLine, 3, 0.03); bundle(c, belt, 3, 0.03); });
    layer(c, "skin over the cable", (c) => {
      lip(c, spineLine, 1, 0.056, "#8f7a67", seed + 6, 0.16, 0.7); lip(c, spineLine, -1, 0.056, "#8f7a67", seed + 7, 0.2, 0.74);
      bridge(c, spineLine[Math.round(spineLine.length * 0.52)] as Pt, 0.66, 0.13, 0.027, "#96806c", seed + 8);
    });
    layer(c, "ponytail", (c) => ponytail(c, g.head, g.tilt + 0.3, n.sway * 0.02, seed + 9));
  }

  layer(c, "hard hat", (c) => { const [x, y] = g.head; face(c, V, x, y, g.tilt, seed); hardHat(c, x, y, g.tilt, V.hat, V.dirt, seed + 30, V.burn, 0.98, look === 2 ? ORANGE : undefined); });
  layer(c, "sparks", (c) => {
    ends.forEach((e, i) => live(c, e.p, e.a, n.v(e.s), 400 + fr * 7 + i * 3, e.k));
    // both hands close on you: one spark between them
    if (pose === "strike" && k > 0.6) { const h = (i: 0 | 1): Pt => { const q = g.arms[i]; return [q.W[0] + Math.cos(q.a) * 0.1, q.W[1] + Math.sin(q.a) * 0.1]; }; arc(c, h(0), h(1), 800 + fr, 0.013); }
  });
  c.restore();
}

// ───────────── the actions ─────────────
const REACH = 4;
const TUR: Pt = [0.6, -1.55];
const FLO: Pt = [2.1, 1.35];
/** The game's turret, sketched with its own colours: plate, head, barrel. `on` 0–1, `aim` radians. */
function turret(g: G, [x, y]: Pt, aim: number, on: number, flash: number): void {
  g.save(); g.translate(x, y);
  g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(-0.44, -0.42, 1, 1);
  g.fillStyle = "#4e3b28"; g.fillRect(-0.5, -0.5, 1, 1);
  g.strokeStyle = "rgba(15,10,6,0.7)"; g.lineWidth = 0.025; for (const q of [-0.25, 0, 0.25]) { g.beginPath(); g.moveTo(-0.5, q); g.lineTo(0.5, q); g.stroke(); }
  g.fillStyle = "#3b444d"; g.fillRect(-0.38, -0.38, 0.76, 0.76); g.strokeStyle = "#1b2025"; g.lineWidth = 0.05; g.strokeRect(-0.38, -0.38, 0.76, 0.76);
  g.rotate(aim);
  g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0.04, -0.01, 0.66, 0.14);
  g.fillStyle = "#23282e"; g.fillRect(0, -0.07, 0.66, 0.14);
  g.beginPath(); g.arc(0, 0, 0.27, 0, TAU); g.fillStyle = "#65717c"; g.fill(); g.strokeStyle = "#15181c"; g.stroke();
  g.beginPath(); g.arc(-0.1, 0, 0.06, 0, TAU); g.fillStyle = on > 0.5 ? "#e8e2cf" : "#1d2125"; g.fill();
  if (flash > 0) { g.globalCompositeOperation = "lighter"; const q = g.createRadialGradient(0.76, 0, 0, 0.76, 0, 0.28); q.addColorStop(0, `rgba(255,226,160,${flash})`); q.addColorStop(1, "rgba(255,160,60,0)"); g.fillStyle = q; g.fillRect(0.4, -0.4, 0.8, 0.8); }
  g.restore();
}
let floodPic: HTMLCanvasElement | null = null;
/** A floodlight's beam and its game drawing; `on` 0–1. */
function flood(g: G, [x, y]: Pt, on: number): void {
  if (on > 0.02) {
    g.save(); g.translate(x, y); g.globalCompositeOperation = "lighter";
    const q = g.createRadialGradient(0, 0, 0.1, 0, 0, 5);
    q.addColorStop(0, `rgba(255,232,185,${0.42 * on})`); q.addColorStop(0.5, `rgba(255,226,170,${0.13 * on})`); q.addColorStop(1, "rgba(255,226,170,0)");
    g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 5, Math.PI - 0.35, Math.PI + 0.75); g.closePath(); g.fill();
    g.restore();
  }
  if (!floodPic) { floodPic = make(260, 260); drawPropInFrame(floodPic.getContext("2d")!, 0, 0, 260, 260, 200, drawFloodlightFL1); }
  g.save(); g.translate(x, y); g.rotate(A2 + 0.2);
  g.drawImage(floodPic, -0.65, -0.65, 1.3, 1.3);
  if (on < 0.98) { g.fillStyle = `rgba(24,26,30,${0.88 * (1 - on)})`; g.fillRect(-0.18, 0.05, 0.36, 0.075); }
  g.restore();
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A stutter that ends dark: a machine losing its power between t0 and t0 + 0.35 s. */
const dying = (t: number, t0: number): number => (t < t0 ? 1 : t < t0 + 0.35 ? [0.25, 0.8, 0.1, 0.55, 0][Math.floor((t - t0) / 0.07)] ?? 0 : 0);
const waking = (t: number, t1: number): number => (t < t1 ? 0 : t < t1 + 0.28 ? [0.5, 0.1, 0.75, 0.3][Math.floor((t - t1) / 0.07)] ?? 1 : 1);
/** One spark crawling along the ground from the machine to the zombie: where the power goes. */
function leash(g: G, from: Pt, to: Pt, a: number, seed: number): void {
  if (a <= 0) return;
  const r = mulberry(seed);
  g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a; g.lineJoin = "round";
  const p: Pt[] = Array.from({ length: 13 }, (_, i): Pt => { const t = i / 12; const o = i % 12 ? 0.22 : 0; return [mix(from[0], to[0], t) + (r() - 0.5) * o, mix(from[1], to[1], t) + (r() - 0.5) * o]; });
  for (const [w, col] of [[0.14, "rgba(70,150,255,0.18)"], [0.04, "rgba(110,185,255,0.75)"], [0.014, "rgba(235,247,255,0.9)"]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); poly(p)(g); g.stroke(); }
  g.restore();
}
const SPD = 1.3;
const X0 = -4.4;
/** Time at which it comes within 4 m of a machine. */
const reachT = (m: Pt): number => (m[0] - Math.sqrt(REACH * REACH - m[1] * m[1]) - X0) / SPD;
const T_T = reachT(TUR), T_F = reachT(FLO);
const STOP = 3.4;
const xAt = (t: number): number => X0 + SPD * Math.min(t, STOP);
const walkK = (t: number): number => (t * SPD) / 1.1;
const aimAt = (from: Pt, to: Pt): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

const bullets = (g: G, from: Pt, to: Pt, t: number, t0: number, n: number, gapS: number): void => {
  for (let i = 0; i < n; i++) {
    const u = (t - t0 - i * gapS) / 0.12;
    if (u < 0 || u > 1) continue;
    const p = L2(from, to, u), q = L2(from, to, Math.max(0, u - 0.25));
    g.strokeStyle = "rgba(255,225,160,0.95)"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(...q); g.lineTo(...p); g.stroke();
  }
};
const KILL = 3.6;

export const zombie: Zombie = {
  id: "lineman", name: "Lineman",
  idea: "An electrician, electrocuted at work: the live cable is now part of the body, and it still wants power.",
  sees: "A hard hat orange rubber gloves to the elbow, and a bundle of black cable sunk into the back, dragging three sparking ends.",
  does: "60 HP. Turrets and floodlights within 4 m switch off. They come back 2 s after it dies. Wave 7+, at most 2 alive.",
  radiusM: 0.35, extentM: 0.95,
  looks: [
    { code: "LM-D", name: "The electrician", note: "Lean, dark blue overalls, pale hard hat, orange rubber gloves to the elbow. One tight bundle of cable lies across the back, sunk into it, and drags behind with three bare ends." },
    { code: "LM-H", name: "The foreman", note: "Big and heavy, charcoal work jacket, yellow hard hat, the same orange gloves. Cable comes over both shoulders and joins into one thick bundle down the spine: a Y. The tail drags straight behind." },
    { code: "LM-I", name: "The apprentice", note: "Small and thin, white hard hat with an orange stripe, a short ponytail, olive-brown overalls over a pale T-shirt. Lightning scars on the bare arms. The bundle crosses the back, goes once round the waist and trails off to one side." },
  ],
  poses: [
    { id: "walk", label: "Walk", when: "Moving, nothing to switch off nearby. The bare ends spark in turn, with the steps.", frames: 10, loop: true },
    { id: "drain", label: "Feeding", when: "Moving with a turret or floodlight within 4 m: every bare end is live, the arms push out, the loose ends lift and spread.", frames: 10, loop: true },
    { id: "strike", label: "Strike", when: "Hitting a player or a barricade: a pull back, then both gloves close on them, with a spark between the hands.", frames: 5 },
    { id: "death", label: "Death", when: "Falls in 0.6 s, then the bare ends go dark one by one. The last goes out at 2 s: the machines come back at that moment.", frames: 10 },
  ],
  elements: {
    legs: "Work trousers and boots. Under everything.",
    "cable, trailing": "The end of the bundle, dragged along the road; it splits into three bare copper ends. Under the arms and the body, because it hangs down. LM-D: from the hip. LM-H: straight behind, thicker. LM-I: from the side, on a diagonal.",
    arms: "They reach for the next power source. The rubber gloves protected the hands, so they are still whole and orange. LM-I: bare upper arms, with the lightning's scars. Under the shoulders.",
    body: "Overalls or a work jacket in a plain colour, so the cable and the gloves stand out. Burned only where the cable lies.",
    "cable, in the back": "Tight, parallel strands in a burned trench, never loose. LM-D: shoulder to hip. LM-H: a Y, over both shoulders and down the spine. LM-I: the other shoulder to the other hip, then once round the waist.",
    "skin over the cable": "Skin that closed over the edges, and one band of scar right across. It covers the cable, so you see that it can't come off.",
    ponytail: "LM-I: comes out from under the back of the hat, so it lies over the shirt and under the hat. Brown, short, off to one side: it is hair, not a cable.",
    "hard hat": "Highest, because the body stoops. A peak and a middle ridge say \"worker\" at once. White (D), yellow (H), white with an orange stripe (I). A black hole near the edge (I: at the back, through the end of the stripe), where the current went out.",
    sparks: "The only light. Only at the bare copper ends, and between the hands when it grabs you.",
  },
  actions: [
    {
      id: "blackout", name: "It walks in and the base goes dark", seconds: 8.2, view: [4.2, 2.4],
      goal: "\"Our turret just died, and THAT did it\": the power visibly runs from the machine into the electrician.",
      keys: [[0.6, "far: both still work"], [T_T + 0.12, "4 m: turret dies"], [T_F + 0.12, "4 m: light dies"], [3.0, "feeding in the dark"], [KILL + 0.3, "shot: down"], [KILL + 1.4, "charge runs out"], [KILL + 2.4, "2 s: both back on"]],
      parts: [
        ["Pose", "Walks; at 4 m the arms push out and the loose ends lift. Falls forward when killed."],
        ["Cable light", "Far: the bare ends spark in turn. Feeding: all of them. Dead: they go out one by one over exactly 2 s."],
        ["Turret", "Stutters for 0.35 s, the barrel sinks, the lamp on it goes black. Snaps back at 2 s."],
        ["Floodlight", "Flickers, then its beam is gone: the street is darker. Comes back with a flicker."],
        ["Spark on the ground", "One flash from the machine to the zombie at the moment it dies, and back at the end. It says who did it."],
        ["Players", "Shoot it first, by hand: the turret that would do it is off."],
      ],
      stage(t, look) {
        const x = xAt(t);
        const P1: Pt = [2.9, -0.35], P2: Pt = [3.1, 0.55];
        const s: Sprite[] = [
          { frame: "ref:walker", x: x - 1.1 + (look ? 0.1 : 0), y: 1.25, rot: -0.05, k: walkK(t) + 0.4 },
          { frame: "ref:survivor", x: P1[0], y: P1[1], rot: aimAt(P1, [x, 0]) },
          { frame: "ref:survivor", x: P2[0], y: P2[1], rot: aimAt(P2, [x, 0]) },
        ];
        if (t < KILL) s.push({ frame: t < T_T ? "walk" : "drain", x, y: 0, k: walkK(t), glow: t < T_T ? 0.9 : 1 });
        else s.push({ frame: "death", x, y: 0, k: Math.min(1, (t - KILL) / 2), glow: Math.max(0, 1 - (t - KILL) / 2.1) });
        return s;
      },
      under(g, t) {
        const back = KILL + 2;
        const on = (t0: number): number => (t < back ? dying(t, t0) : waking(t, back));
        const x = xAt(t);
        flood(g, FLO, on(T_F));
        const o = on(T_T);
        const tgt: Pt = t < back ? [Math.min(x, xAt(T_T)), 0] : [x - 1.1, 1.25];
        const shoot = o > 0.9 && (t < T_T || t > back + 0.6);
        turret(g, TUR, aimAt(TUR, tgt) + (t < T_T || t > back ? 0 : 0.35 * ramp(t, T_T, T_T + 0.5)) + (t > back ? 0.35 * (1 - ramp(t, back, back + 0.3)) : 0), o, shoot && (t * 5) % 1 < 0.35 ? 1 : 0);
        if (shoot) bullets(g, TUR, tgt, (t * 5) % 1 / 5, 0, 1, 1);
        if (t > T_T && t < KILL) ring(g, x, 0, REACH, "#8fb7d8", 0.22, 0.03);
      },
      over(g, t) {
        const x = xAt(t);
        const back = KILL + 2;
        for (const [m, t0] of [[TUR, T_T], [FLO, T_F]] as const) {
          leash(g, m, [x + 0.15, 0], t > t0 && t < t0 + 0.35 ? 1 - (t - t0) / 0.45 : 0, 50 + Math.floor(t * 14));
          leash(g, [x + 0.1, 0], m, t > back - 0.12 && t < back + 0.15 ? 0.7 : 0, 90 + Math.floor(t * 14));
        }
        bullets(g, [2.4, -0.3], [x + 0.2, 0], t, KILL - 0.85, 5, 0.19);
        bullets(g, [2.6, 0.5], [x + 0.2, 0.05], t, KILL - 0.75, 5, 0.17);
      },
    },
    {
      id: "strike", name: "It reaches you", seconds: 2.2, view: [1.7, 0.95],
      goal: "An ordinary zombie hit, but electric: the spark on you is the hit. All three grab with both gloves.",
      keys: [[0.2, "walks in"], [1.0, "pulls back"], [1.25, "hit, with a spark"], [1.9, "walks on"]],
      parts: [["Gloves", "Pull back 0.2 s, then close on your chest."], ["Bare ends", "Go dim in the pull back; all light on the hit, together with the spark on you."], ["Legs", "Planted during the hit."]],
      stage: (t) => { const x = -1.1 + Math.min(t, 0.85) * 1.3; return [{ frame: "ref:survivor", x: 0.86, y: 0, rot: Math.PI }, t > 0.85 && t < 1.6 ? { frame: "strike", x, y: 0, k: (t - 0.85) / 0.45 } : { frame: "walk", x, y: 0, k: walkK(Math.min(t, 0.85)) + Math.max(0, t - 1.6) }]; },
      over(g, t) {
        const u = (t - 1.2) / 0.24; if (u < 0 || u > 1) return;
        const p: Pt = [0.52, 0], q = Math.floor(t * 20);
        glowDot(g, p[0], p[1], 0.32, "90,165,255", 0.55 * (1 - u));
        g.save(); g.globalAlpha = 1 - u * 0.5; for (let i = 0; i < 4; i++) { const w = i * 1.7 + q; arc(g, p, [p[0] + Math.cos(w) * 0.15, p[1] + Math.sin(w) * 0.15], 40 + q + i, 0.016); } g.restore();
      },
    },
  ],
  notes: [
    "The gloves are orange, close to player two's orange (and so is LM-I's hat stripe). The black cable and the sparks keep them apart, but look at it in play.",
    "LM-H's yellow hat is close to the amber of events you can use, and other zombies wear hard hats too. The Y of cable and the gloves are what sets this one apart.",
    "LM-D and LM-I wear a white hard hat. White is also the colour of people and pick-ups; it is dirty and has a burn hole for that reason.",
    "\"Feeding\" needs the game to tell the picture that a machine is in reach. Without that only the walk shows.",
    "The 2 s of the death light are the countdown: if the return time changes, the death has to change with it.",
  ],
  draw,
};
