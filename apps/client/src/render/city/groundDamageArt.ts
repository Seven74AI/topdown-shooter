/**
 * Asset fixes (designer, 2026-11-24): the Behemoth's slam decal, picked from `docs/art/asset-fixes-1`
 * round 2 ("great, there is detail, it's not cartoonesque") as R1 + R2 + R3 combined: a shaded impact
 * dish from a noise height field, a scorched centre, tapering fractures with a lit lip, long hairline
 * fractures, dust ejecta rays and loose gravel. Drawn once into the boss FX atlas (and again by its
 * repaint after a lost canvas). Pure Canvas 2D, seeded: the same decal every time.
 */

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Fractal value noise, about 0–1. */
export function fbm(x: number, y: number, seed: number, oct = 5): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * vnoise(x * f, y * f, seed + i * 17);
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export interface DamageLook {
  /** How deep the impact dish reads (0 = flat). */
  readonly bowl: number;
  /** Main fractures. */
  readonly cracks: number;
  /** Scorch strength. */
  readonly soot: number;
  /** Dust ejecta strength. */
  readonly rays: number;
  /** Loose chunks. */
  readonly debris: number;
  /** Long hairline fractures reaching past the dish. */
  readonly fine: number;
  readonly seed: number;
  /**
   * Story 9.21 (GD-R): what a falling slab adds to the fists' mark: this many asphalt plates heaved up round the dish's
   * lip and as many pieces of the thrown slab in the pit, the pit's own shade, a soft mottling (0 / absent: none).
   */
  readonly slabs?: number;
}

/** The designer's pick: R1 + R2 + R3 in one decal. */
export const SLAM_DAMAGE: DamageLook = { bowl: 1, cracks: 11, soot: 0.6, rays: 0.55, debris: 260, fine: 9, seed: 7 };

/**
 * Story 9.21 (GD-R, designer 2026-11-28: "why slam cracks and craters are so different?"): the throw's crater from the
 * same drawing, its own look (`docs/art/photoreal-5/src/telegraphs-r2-art.ts`, picked with TH-R): a dish 1.7 × as
 * deep (a 1.3 m slab fell 3 m), 5 main fractures (the slabs take the rim), the soot as the pit's dark floor, more
 * ejecta, 3 long hairlines, 6 heaved slabs and 6 pieces of the thrown slab. Drawn at 2 × the 3 m reach (6 m), so its
 * fractures end where the danger ended.
 */
export const CRATER_DAMAGE: DamageLook = { bowl: 1.7, cracks: 5, soot: 0.62, rays: 0.8, debris: 300, fine: 3, seed: 19, slabs: 6 };

/**
 * Draws the ground damage into `g` as an `n` × `n` square at (x0, y0) (transparent where untouched).
 * `scratch` makes the pixel buffer (a canvas of n × n; injectable for tests).
 */
export function drawGroundDamage(g: G, x0: number, y0: number, n: number, o: DamageLook = SLAM_DAMAGE, scratch: () => HTMLCanvasElement = () => document.createElement("canvas")): void {
  const it = groundDamageSteps(g, x0, y0, n, o, scratch);
  while (!it.next().done);
}

/**
 * Story 9.21 (B1): `drawGroundDamage` as resumable steps (the same drawing, call for call: `drawGroundDamage` runs it to
 * the end). It yields after every `GD_BAND_ROWS` rows of each pixel pass and after each fracture, so a caller can bake
 * a 384-px decal on the main thread in slices of a few milliseconds (`groundDamageBake.ts`).
 */
export const GD_BAND_ROWS = 8;
export function* groundDamageSteps(g: G, x0: number, y0: number, n: number, o: DamageLook = SLAM_DAMAGE, scratch: () => HTMLCanvasElement = () => document.createElement("canvas")): Generator<void, void, void> {
  const N = n;
  const c = scratch();
  c.width = N;
  c.height = N;
  const sg = c.getContext("2d");
  if (!sg) return;
  const img = sg.createImageData(N, N);
  const d = img.data;
  const cx = N / 2;
  const R0 = N * 0.15; // dish radius
  const unit = N / 256; // the look was tuned at 256 px
  // the height field, once per pixel (plus a 1 px border for the slopes)
  const W = N + 2;
  const H = new Float32Array(W * W);
  for (let y = -1; y <= N; y++) {
    for (let x = -1; x <= N; x++) {
      const dx = (x - cx) / R0;
      const dy = (y - cx) / R0;
      const r = Math.sqrt(dx * dx + dy * dy);
      const dish = r < 1.6 ? -Math.cos(Math.min(1, r / 1.25) * Math.PI * 0.5) * (1 - Math.max(0, r - 1.25) / 0.35) : 0;
      const rim = Math.exp(-((r - 1.25) ** 2) / 0.04) * 0.25; // the pushed-up lip
      const nz = fbm(x / (9 * unit), y / (9 * unit), o.seed, 4) - 0.5;
      H[(y + 1) * W + (x + 1)] = (dish + rim) * o.bowl + nz * 0.35 * Math.min(1, 1.8 / (r + 0.3));
    }
    if ((y + 2) % GD_BAND_ROWS === 0) yield;
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const hi = (y + 1) * W + (x + 1);
      const nx = (H[hi - 1] as number) - (H[hi + 1] as number);
      const ny = (H[hi - W] as number) - (H[hi + W] as number);
      const shade = (nx * -0.55 + ny * -0.83) * 6 * unit; // light from the top-left (the map's light)
      const dx = (x - cx) / (N / 2);
      const dy = (y - cx) / (N / 2);
      const r = Math.sqrt(dx * dx + dy * dy);
      const fade = Math.max(0, 1 - r / 0.62);
      let soot = 0;
      if (o.soot > 0 && r < 0.45) soot = o.soot * Math.max(0, 1 - r / (0.32 + 0.12 * fbm(x / (20 * unit), y / (20 * unit), o.seed + 9, 3))) * (0.7 + 0.3 * fbm(x / (6 * unit), y / (6 * unit), o.seed + 4, 3));
      let dust = 0;
      if (o.rays > 0 && Math.abs(r - 0.45) < 0.32) {
        const ang = Math.atan2(dy, dx);
        const ray = Math.pow(fbm(Math.cos(ang) * 6 + 10, Math.sin(ang) * 6 + 10, o.seed + 2, 3), 3) * 4;
        dust = o.rays * ray * (1 - Math.abs(r - 0.45) / 0.32) * (0.6 + 0.4 * fbm(x / (3 * unit), y / (3 * unit), o.seed + 5, 2));
      }
      let lr = 0;
      let lg = 0;
      let lb = 0;
      let a: number;
      if (shade > 0) {
        lr = lg = lb = 200;
        a = Math.min(0.5, shade * 0.6) * fade;
      } else a = Math.min(0.75, -shade * 0.8) * fade;
      const sa = Math.min(0.85, soot);
      lr = lr * (1 - sa) + 18 * sa;
      lg = lg * (1 - sa) + 14 * sa;
      lb = lb * (1 - sa) + 12 * sa;
      a = a + sa * (1 - a);
      const da = Math.min(0.35, dust);
      lr = lr * (1 - da) + 150 * da;
      lg = lg * (1 - da) + 144 * da;
      lb = lb * (1 - da) + 134 * da;
      a = a + da * (1 - a);
      d[i] = lr;
      d[i + 1] = lg;
      d[i + 2] = lb;
      d[i + 3] = Math.round(a * 255);
    }
    if ((y + 1) % GD_BAND_ROWS === 0) yield;
  }
  sg.putImageData(img, 0, 0);
  g.drawImage(c, x0, y0);
  c.width = 0; // free the scratch pixels at once
  c.height = 0;
  // fractures: branching, tapering, straight runs with sharp kinks, a lit lip on the light side
  g.save();
  g.translate(x0, y0);
  g.scale(unit, unit);
  const rr = rng(o.seed);
  const crack = (x: number, y: number, ang: number, len: number, w: number, depth: number): void => {
    const pts: number[] = [x, y, w];
    let px = x;
    let py = y;
    let pa = ang;
    for (let t = 0; t < len; t += 2.2) {
      pa += (rr() - 0.5) * 0.16 + (fbm(px / 30, py / 30, o.seed + 30, 2) - 0.5) * 0.1 + (rr() < 0.07 ? (rr() - 0.5) * 1.3 : 0);
      px += Math.cos(pa) * 2.2;
      py += Math.sin(pa) * 2.2;
      pts.push(px, py, w * (1 - t / len) + 0.35);
      if (depth < 2 && rr() < 0.022) crack(px, py, pa + (rr() < 0.5 ? -1 : 1) * (0.5 + rr() * 0.6), len * (0.3 + rr() * 0.3), w * 0.55, depth + 1);
    }
    g.lineCap = "round";
    for (const [ox, col, k] of [
      [-0.8, "rgba(190,185,175,0.18)", 1.1],
      [0, "rgba(6,5,4,0.92)", 1],
    ] as const) {
      g.strokeStyle = col;
      for (let i = 3; i < pts.length; i += 3) {
        g.lineWidth = (pts[i - 1] as number) * k;
        g.beginPath();
        g.moveTo((pts[i - 3] as number) + ox, (pts[i - 2] as number) + ox);
        g.lineTo((pts[i] as number) + ox, (pts[i + 1] as number) + ox);
        g.stroke();
      }
    }
  };
  const C = 128;
  const D0 = 256 * 0.15;
  for (let i = 0; i < o.cracks; i++) {
    const ang = (i / o.cracks) * TAU + rr() * 0.4;
    const start = D0 * (0.3 + rr() * 0.5);
    crack(C + Math.cos(ang) * start, C + Math.sin(ang) * start, ang, 256 * (0.18 + rr() * 0.22), 1.6 + rr() * 1.2, 0);
    yield;
  }
  for (let i = 0; i < o.cracks * 2; i++) {
    const ang = rr() * TAU;
    const rad = D0 * (0.5 + rr() * 0.9);
    crack(C + Math.cos(ang) * rad, C + Math.sin(ang) * rad, ang + Math.PI / 2 + (rr() - 0.5) * 0.6, 10 + rr() * 16, 1.3, 2);
    if (i % 4 === 3) yield;
  }
  for (let i = 0; i < o.fine; i++) {
    const ang = rr() * TAU;
    const start = D0 * (1.1 + rr() * 0.6);
    crack(C + Math.cos(ang) * start, C + Math.sin(ang) * start, ang + (rr() - 0.5) * 0.4, 256 * (0.12 + rr() * 0.16), 0.9 + rr() * 0.5, 1);
    yield;
  }
  for (let i = 0; i < o.debris; i++) {
    const ang = rr() * TAU;
    const dd = D0 * (0.6 + Math.pow(rr(), 0.7) * 2.6);
    const x = C + Math.cos(ang) * dd;
    const y = C + Math.sin(ang) * dd;
    const s = rr() < 0.15 ? 2 + rr() * 3 : 0.8 + rr() * 1.2;
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(x + 0.8, y + 0.8, s, s * 0.8);
    const v = Math.round(55 + rr() * 55);
    g.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
    g.fillRect(x, y, s, s * 0.8);
    if (i % 64 === 63) yield;
  }
  g.restore();
  if (o.slabs && o.slabs > 0) yield* slabSteps(g, x0, y0, N, o.slabs, o.seed);
}

/** mulberry32: the crater's slab pass keeps the picked page's random stream (`kit.ts › rng`). */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type P = [number, number];
/** A jagged closed path through `pts` (each side broken into 3 steps). */
function jagged(g: G, pts: readonly P[], R: () => number, amp: number): void {
  g.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i] as P;
    const [bx, by] = pts[(i + 1) % pts.length] as P;
    if (i === 0) g.moveTo(ax, ay);
    for (let k = 1; k <= 3; k++) {
      const f = k / 3;
      const j = k < 3 ? (R() - 0.5) * amp : 0;
      g.lineTo(ax + (bx - ax) * f + j, ay + (by - ay) * f + j);
    }
  }
  g.closePath();
}

/**
 * Story 9.21 (GD-R): the crater's slab pass (the picked `telegraphs-r2-art.ts › craterFlat`, after its
 * `drawGroundDamage`): the pit's shade, `nSlabs` heaved plates round the lip (each with its shadow down-right, a tilted
 * top of the street's asphalt, a broken face toward the pit, the tear crack), as many pieces of the thrown slab in the
 * pit, then a soft mottling of everything it drew. Seeded by the look's seed (19 → the page's 401 / 433). Palette:
 * the decal's own (lip 200 grey at low alpha, crack black 6,5,4, gravel greys).
 */
function* slabSteps(g: G, x0: number, y0: number, n: number, nSlabs: number, lookSeed: number): Generator<void, void, void> {
  const seed = lookSeed - 19;
  const before = g.getImageData(x0, y0, n, n).data;
  yield;
  const R = mulberry(401 + seed);
  const cx = n / 2;
  const lip = n * 0.15 * 1.25; // the dish's lip (R0 × 1.25)
  const u = n / 256;
  const LX = -0.6; // the light, upper left
  const LY = -0.8;
  g.save();
  g.translate(x0, y0);
  // 0. the pit's own shade: a deep dish lit from the upper left keeps its upper-left wall and its floor in shadow
  {
    const gr = g.createRadialGradient(cx - lip * 0.22, cx - lip * 0.28, 0, cx, cx, lip * 1.02);
    gr.addColorStop(0, "rgba(8,7,6,0.72)");
    gr.addColorStop(0.55, "rgba(8,7,6,0.5)");
    gr.addColorStop(0.85, "rgba(8,7,6,0.18)");
    gr.addColorStop(1, "rgba(8,7,6,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cx, lip * 1.02, 0, Math.PI * 2);
    g.fill();
  }
  // 1. heaved slabs: a few angular plates round the pit, their inner edges pushed up; gaps between them
  let a0 = R() * Math.PI * 2;
  const at = (r: number, a: number): P => [cx + Math.cos(a) * r, cx + Math.sin(a) * r];
  for (let i = 0; i < nSlabs; i++) {
    const span = 0.45 + R() * 0.4;
    const a1 = a0 + span;
    const lift = 0.4 + R() * 0.6;
    const r0 = lip * (0.84 + R() * 0.1);
    const r1 = r0 + n * (0.045 + 0.04 * lift);
    const am = (a0 + a1) / 2;
    const plate: P[] = [at(r0, a0 + 0.03), at(r0 * 1.02, am + (R() - 0.5) * 0.2), at(r0, a1 - 0.03), at(r1 * (0.97 + R() * 0.06), a1 - 0.08), at(r1 * (1.02 + R() * 0.05), am), at(r1 * (0.96 + R() * 0.06), a0 + 0.07)];
    const path = (): void => {
      g.beginPath();
      for (let k = 0; k < plate.length; k++) {
        const [x, y] = plate[k] as P;
        if (k) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.closePath();
    };
    g.save();
    g.translate((2 + 2.5 * lift) * u, (2.4 + 3 * lift) * u);
    path();
    g.fillStyle = `rgba(6,5,4,${(0.35 + 0.25 * lift).toFixed(2)})`;
    g.fill();
    g.restore();
    const out = Math.cos(am) * LX + Math.sin(am) * LY; // > 0: the top tilts toward the light
    const v = Math.round(40 + 14 * out * lift); // the street's asphalt, tilted
    const [gx0, gy0] = at(r0, am);
    const [gx1, gy1] = at(r1, am);
    const gr = g.createLinearGradient(gx0, gy0, gx1, gy1);
    gr.addColorStop(0, `rgb(${v + 6},${v + 8},${v + 10})`);
    gr.addColorStop(1, `rgb(${v - 4},${v - 2},${v})`);
    path();
    g.fillStyle = gr;
    g.fill();
    const facing = -out; // the broken face looks at the pit
    g.lineCap = "round";
    g.lineWidth = (1.2 + 2.2 * lift) * u;
    g.strokeStyle = facing > 0.1 ? `rgba(170,165,156,${(0.3 + 0.35 * facing).toFixed(2)})` : "rgba(6,5,4,0.85)";
    g.beginPath();
    g.moveTo(...(plate[0] as P));
    g.lineTo(...(plate[1] as P));
    g.lineTo(...(plate[2] as P));
    g.stroke();
    for (let pass = 0; pass < 2; pass++) {
      const ox = pass === 0 ? -0.8 * u : 0;
      g.strokeStyle = pass === 0 ? "rgba(190,185,175,0.18)" : "rgba(6,5,4,0.85)";
      g.lineWidth = (pass === 0 ? 1.5 : 1.1) * u;
      g.beginPath();
      for (let k = 2; k <= 6; k++) {
        const [x, y] = plate[k % 6] as P;
        if (k === 2) g.moveTo(x + ox, y + ox);
        else g.lineTo(x + ox, y + ox);
      }
      g.stroke();
    }
    a0 = a1 + 0.25 + R() * 0.45; // a gap: the lip there is only cracked
  }
  yield;
  // 2. the slab's own pieces in the pit (one keeps a stretch of the worn centre line)
  for (let i = 0; i < nSlabs; i++) {
    const a = R() * Math.PI * 2;
    const d = lip * (0.1 + R() * 0.5);
    const x = cx + Math.cos(a) * d;
    const y = cx + Math.sin(a) * d;
    const s = n * (0.026 + R() * 0.026) * (i === 0 ? 1.5 : 1);
    const pts: P[] = [];
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * Math.PI * 2 + R() * 0.6;
      pts.push([x + Math.cos(b) * s * (0.7 + R() * 0.5), y + Math.sin(b) * s * (0.6 + R() * 0.4)]);
    }
    g.save();
    g.translate(1.8 * u, 2.2 * u);
    jagged(g, pts, R, 1.5 * u);
    g.fillStyle = "rgba(6,5,4,0.55)";
    g.fill();
    g.restore();
    jagged(g, pts, R, 1.5 * u);
    g.fillStyle = "#353438"; // the road chunk's asphalt, darker in the pit
    g.fill();
    if (i === 0) {
      g.save();
      g.clip();
      g.strokeStyle = "rgba(150,126,52,0.6)"; // the worn centre line, as on the slab in flight
      g.lineWidth = s * 0.32;
      g.beginPath();
      g.moveTo(x - s, y + s * 0.2);
      g.lineTo(x + s, y - s * 0.25);
      g.stroke();
      g.restore();
    }
  }
  g.restore();
  yield;
  // 3. soft aggregate mottling inside what the pass drew (no hard specks: the relight would ring them)
  const img = g.getImageData(x0, y0, n, n);
  const d = img.data;
  const mSeed = 433 + seed;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const j = (y * n + x) * 4;
      if (d[j + 3] === before[j + 3] && d[j] === before[j]) continue; // untouched
      const f = 1 + (mottleFbm(x / 5, y / 5, mSeed) - 0.5) * 0.45;
      d[j] = Math.min(255, (d[j] as number) * f);
      d[j + 1] = Math.min(255, (d[j + 1] as number) * f);
      d[j + 2] = Math.min(255, (d[j + 2] as number) * f);
    }
    if ((y + 1) % GD_BAND_ROWS === 0) yield;
  }
  g.putImageData(img, x0, y0);
}

/** The page's mottling noise (`telegraphs-r2-art.ts › mottle` calls this file's `fbm` with 4 octaves). */
function mottleFbm(x: number, y: number, seed: number): number {
  return fbm(x, y, seed, 4);
}
