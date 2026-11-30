/**
 * Stories 9.4 + 9.5, ONE proposal page (designer 2026-11-30: attack, death and gore are one body's ending): how every
 * zombie type attacks, dies and is torn apart, as one coherent model per type (dead-city-model skill §1, §5, §6).
 *
 * Build: `node docs/art/9-4-9-5/src/build.mjs` (from the repo root) → `docs/art/9-4-9-5/compare.html`.
 * Bodies: the game's relit 9.13 frames (photoreal-5's `relit.ts`, the game's own bake) for "Now" and every frame the
 * game already has (walk, windup, swell); the new frames are cut-outs of the game's own drawing, relit with the game's
 * relight (`bodies.ts`). Blood: the game's 9.16 `gunfire` atlas (BL-G, picked), the Bloater burst from the `matter`
 * atlas (BX-G pictures; motion sketched from its numbers). The plans are `plan.ts › planAt`.
 */
import { relitSurvivor, relitZombie } from "../../photoreal-5/src/relit";
import { frameCanvas } from "../../photoreal-5/src/textureShim";
import { make } from "../../photoreal-5/src/kit";
import { zombieSheet } from "../../../../apps/client/src/render/city/charactersAtlas";
import { CHAR_EXTENT_R } from "../../../../apps/client/src/render/city/spriteArt";
import { CHAR_PX_PER_R } from "../../../../apps/client/src/render/city/charactersFrames";
import { LOOK_NAMES, RADIUS_M, TYPES, VARIANTS, bakePose, bakedFrames, type ZT } from "./bodies";
import { ACTIONS, CAPS, PIECE, TYPEDEFS, ZC, planAt, type ActionId, type Mark, type PlanState, type Spr, type TypeDef } from "./plan";
import gunfireJson from "../../../../apps/client/src/render/fx/atlas/gunfire.json";
import gunfireWebp from "../../../../apps/client/src/render/fx/atlas/gunfire.webp";
import matterJson from "../../../../apps/client/src/render/fx/atlas/matter.json";
import matterWebp from "../../../../apps/client/src/render/fx/atlas/matter.webp";
import fireJson from "../../../../apps/client/src/render/fx/atlas/fire.json";
import fireWebp from "../../../../apps/client/src/render/fx/atlas/fire.webp";

type G = CanvasRenderingContext2D;
const $ = <T extends HTMLElement>(tag: string, attrs: Record<string, string> = {}, html = ""): T => {
  const e = document.createElement(tag) as T;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (html) e.innerHTML = html;
  return e;
};
const app = document.getElementById("app") as HTMLElement;
const LETTER = (v: number): string => String.fromCharCode(97 + v);
const CODE: Record<ZT, string> = { walker: "W", runner: "R", crawler: "C", spitter: "P", brute: "B", bloater: "X" };

/* ------------------------------------------------------------------ settings (the sticky bar) */
const S = { playing: !matchMedia("(prefers-reduced-motion: reduce)").matches, speed: 1, gore: true, corpse: "A" as "A" | "B", low: false };

/* ------------------------------------------------------------------ atlases (the game's FX pictures) */
interface AF { x: number; y: number; w: number; h: number; ox: number; oy: number; sw: number; sh: number }
const atl: Record<string, { img: HTMLImageElement; frames: Record<string, AF> }> = {};
const fxCache = new Map<string, HTMLCanvasElement>();
async function loadAtlas(name: string, url: string, json: { frames: Record<string, AF> }): Promise<void> {
  const img = new Image();
  img.src = url;
  await img.decode();
  atl[name] = { img, frames: json.frames };
}
/** An FX frame rebuilt to its page canvas (the crop put back where `cropOrigin` would put it). */
function fx(atlas: string, name: string): HTMLCanvasElement | null {
  const k = `${atlas}/${name}`;
  const hit = fxCache.get(k);
  if (hit) return hit;
  const a = atl[atlas];
  const f = a?.frames[name];
  if (!a || !f) return null;
  const c = make(f.sw, f.sh);
  c.getContext("2d")!.drawImage(a.img, f.x, f.y, f.w, f.h, f.ox, f.oy, f.w, f.h);
  fxCache.set(k, c);
  return c;
}

/* ------------------------------------------------------------------ frames */
interface Tex {
  c: HTMLCanvasElement;
  /** Metres per px. */
  mpp: number;
  flip?: boolean;
  glow?: HTMLCanvasElement | null;
}
const texCache = new Map<string, Tex>();
function gameFrame(type: ZT, v: number, name: string): HTMLCanvasElement {
  relitZombie(type, v, 0); // boots the bake
  return frameCanvas(zombieSheet(type, v), name);
}
function glowOf(type: ZT, v: number, name: string): HTMLCanvasElement | null {
  try {
    return frameCanvas(zombieSheet(type, v), `${name}_glow`);
  } catch {
    return null;
  }
}
/** The texture of frame `key` of look v (game frames from the game's sheets; new frames baked from `bodies.ts`). */
function tex(type: ZT, v: number, key: string): Tex | null {
  const id = `${type}/${v}/${key}`;
  const hit = texCache.get(id);
  if (hit) return hit;
  const r = RADIUS_M[type];
  const mpp = r / CHAR_PX_PER_R;
  let t: Tex | null = null;
  const L = LETTER(v);
  if (key === "stand") {
    const c = relitZombie(type, v, 0);
    const prim = type === "walker" || type === "runner" || type === "crawler" ? `zombie_${type}_${L}_w0` : `zombie_${type}_${L}`;
    t = { c, mpp, glow: type === "spitter" ? glowOf(type, v, prim) : null };
  } else if (key === "windup") {
    const n = `zombie_${type}_windup_${L}`;
    t = { c: gameFrame(type, v, n), mpp, glow: type === "spitter" ? glowOf(type, v, n) : null };
  } else if (/^swell[123]$/.test(key)) {
    t = { c: gameFrame(type, v, `zombie_bloater_${key}_${L}`), mpp };
  } else {
    const def = TYPEDEFS[type].frames[key];
    if (!def) return null;
    if (def.game) t = { c: gameFrame(type, v, `${def.game}_${L}`), mpp };
    else if (def.mirror) {
      const src = tex(type, v, def.mirror);
      if (src) t = { ...src, flip: true };
    } else {
      const glow = type === "spitter" && key === "strike";
      const b = bakePose(key, type, v, def.pose, def.ext, true, glow);
      t = { c: b.c, mpp, glow: b.glow ?? null };
    }
  }
  if (t) texCache.set(id, t);
  return t;
}

/* ------------------------------------------------------------------ the night street */
const streets = new Map<string, HTMLCanvasElement>();
function street(w: number, h: number, pxm: number): HTMLCanvasElement {
  const key = `${w}x${h}@${pxm}`;
  const hit = streets.get(key);
  if (hit) return hit;
  const c = make(w, h);
  const g = c.getContext("2d")!;
  g.fillStyle = "#23282d";
  g.fillRect(0, 0, w, h);
  let s = 7;
  const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = Math.round((w * h) / 45);
  const grain = Math.max(1, Math.min(2, pxm / 48));
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "120,130,140"},${0.04 + rnd() * 0.08})`;
    g.fillRect(rnd() * w, rnd() * h, grain * (1 + rnd() * 1.5), grain * (1 + rnd() * 1.5));
  }
  g.fillStyle = "rgba(200,196,170,0.10)";
  for (let x = 0; x < w; x += pxm * 3) g.fillRect(x, h * 0.86, pxm * 1.8, pxm * 0.12);
  const vg = g.createRadialGradient(w * 0.35, h * 0.3, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.8);
  vg.addColorStop(0, "rgba(255,226,170,0.05)");
  vg.addColorStop(1, "rgba(0,0,0,0.38)");
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  streets.set(key, c);
  return c;
}

/* ------------------------------------------------------------------ composing a plan state */
const darkCache = new Map<HTMLCanvasElement, HTMLCanvasElement>();
/** A black copy of a texture (for shadows and the char / dead darkening). */
function blackOf(c: HTMLCanvasElement): HTMLCanvasElement {
  let b = darkCache.get(c);
  if (!b) {
    b = make(c.width, c.height);
    const g = b.getContext("2d")!;
    g.drawImage(c, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = "#0a0806";
    g.fillRect(0, 0, b.width, b.height);
    darkCache.set(c, b);
  }
  return b;
}
export const stats = { sprites: 0 };
function drawTex(g: G, t: Tex, x: number, y: number, rot: number, a: number, pxm: number, opt: { z?: number; dark?: number; sc?: number; flip?: boolean; glow?: number } = {}): void {
  if (a <= 0.003) return;
  const w = t.c.width * t.mpp * pxm * (opt.sc ?? 1);
  const h = t.c.height * t.mpp * pxm * (opt.sc ?? 1);
  const flip = (opt.flip ?? false) !== (t.flip ?? false);
  const one = (img: HTMLCanvasElement, ox: number, oy: number, alpha: number, add = false): void => {
    g.save();
    g.globalAlpha = Math.min(1, alpha);
    if (add) g.globalCompositeOperation = "lighter";
    g.translate(x + ox, y + oy);
    g.rotate(rot);
    if (flip) g.scale(1, -1);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
    stats.sprites++;
  };
  if (opt.z && opt.z > 0.01) one(blackOf(t.c), opt.z * 0.45 * pxm, opt.z * 0.6 * pxm, 0.32 * a * Math.max(0.3, 1 - opt.z));
  one(t.c, 0, 0, a);
  if (opt.dark && opt.dark > 0.01) one(blackOf(t.c), 0, 0, a * opt.dark);
  if (t.glow && (opt.glow ?? 0) > 0.01) one(t.glow, 0, 0, a * (opt.glow ?? 0), true);
}
const MARK_FX: Record<Mark["kind"], (v: number) => [string, string] | null> = {
  pool: (v) => ["gunfire", `fx_gunfire_blood_pool_${v % 3}`],
  drop: (v) => ["gunfire", `fx_gunfire_kill_drop_${v % 2 ? "b" : "a"}`],
  mist: (v) => ["gunfire", `fx_gunfire_kill_mist_${"abc"[v % 3]}`],
  spurt: () => ["gunfire", "fx_gunfire_saw_drop_a"],
  dust: (v) => ["fire", `fx_fire_dust0_${v % 3}`],
  bile: (v) => ["matter", `fx_matter_bile_${v % 4}`],
  flash: () => ["matter", "fx_matter_flash_0"],
  smoke: (v) => ["fire", `fx_fire_soot0_${v % 3}`],
  glow: () => null,
  soot: () => ["fire", "fx_fire_scorch_0"],
  drool: () => null,
};
function drawMark(g: G, m: Mark, X: (x: number) => number, Y: (y: number) => number, pxm: number): void {
  if (m.a <= 0.003) return;
  const src = MARK_FX[m.kind](m.v ?? 0);
  const x = X(m.x);
  const y = Y(m.y);
  if (src) {
    const c = fx(src[0], src[1]);
    if (!c) return;
    const w = m.w * pxm;
    g.save();
    g.globalAlpha = Math.min(1, m.a);
    if (m.kind === "flash") g.globalCompositeOperation = "lighter";
    g.translate(x, y);
    g.rotate(m.rot);
    g.drawImage(c, -w / 2, -w / 2, w, w);
    g.restore();
    stats.sprites++;
    return;
  }
  const r = (m.w * pxm) / 2;
  if (r <= 0.3) return;
  g.save();
  g.globalAlpha = Math.min(1, m.a);
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  if (m.kind === "glow") {
    g.globalCompositeOperation = "lighter";
    gr.addColorStop(0, "rgba(190,220,90,0.35)");
    gr.addColorStop(1, "rgba(190,220,90,0)");
  } else if (m.kind === "soot") {
    gr.addColorStop(0, "rgba(10,9,8,0.75)");
    gr.addColorStop(0.7, "rgba(14,12,10,0.4)");
    gr.addColorStop(1, "rgba(14,12,10,0)");
  } else {
    // drool: a dark wet stain with no glow (dead acid; never the AC-N zone)
    gr.addColorStop(0, "rgba(36,40,22,0.8)");
    gr.addColorStop(1, "rgba(30,32,20,0)");
  }
  g.fillStyle = gr;
  g.translate(x, y);
  g.scale(1.4, 0.8);
  g.translate(-x, -y);
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.restore();
  stats.sprites++;
}

interface Scene {
  type: ZT;
  v: number;
  action: ActionId;
  take: "now" | "A" | "B";
  t: number;
  seed: number;
}
/** Draws one scene: street, the survivor (left, facing the zombie), the blast mark, then marks, bodies, pieces. */
/** A close-up camera (fixed for the whole action): framing the body and where its pieces land. */
interface Cam {
  pxm: number;
  fx: number;
  fy: number;
}
const camCache = new Map<string, Cam>();
function closeCam(type: ZT, action: ActionId, take: "now" | "A" | "B", W: number, H: number, maxPxm = 210): Cam {
  const key = `${type}/${action}/${take}/${W}x${H}/${maxPxm}/${S.gore}/${S.low}`;
  const hit = camCache.get(key);
  if (hit) return hit;
  const td = TYPEDEFS[type];
  const k = RADIUS_M[type] / 0.35;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number, r: number): void => {
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    y0 = Math.min(y0, y - r);
    y1 = Math.max(y1, y + r);
  };
  // the A take frames the B take too, so the columns compare at one scale
  for (const tk of take === "now" ? (["A"] as const) : ([take] as const)) {
    for (const t of [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8]) {
      const st = planAt(td, action, tk, t, { corpse: "A", gore: S.gore, low: S.low, seed: 11 });
      for (const b of st.body) add(b.x, b.y, (/down|fall|Upper|Lower/.test(b.frame) ? 0.75 : 0.42) * k);
      for (const p of st.pieces) add(p.x, p.y, 0.22 * k);
    }
  }
  if (!Number.isFinite(x0)) add(0, 0, 0.5 * k);
  if (type === "bloater") add(0, 0, 0.75);
  const m = 0.12;
  const bw = x1 - x0 + 2 * m;
  const bh = y1 - y0 + 2 * m;
  const pxm = Math.max(64, Math.min(maxPxm, W / bw, H / bh));
  const c = { pxm, fx: (x0 + x1) / 2, fy: (y0 + y1) / 2 };
  camCache.set(key, c);
  return c;
}

function drawScene(g: G, W: number, H: number, pxm0: number, sc: Scene, opts: { bg?: boolean; ox?: number; oy?: number; survivor?: boolean; cam?: Cam } = {}): PlanState {
  const td = TYPEDEFS[sc.type];
  const st = planAt(td, sc.action, sc.take, sc.t, { corpse: S.corpse, gore: S.gore, low: S.low, seed: sc.seed });
  const pxm = opts.cam ? opts.cam.pxm : pxm0;
  const cx = opts.cam ? W / 2 - opts.cam.fx * pxm : W / 2 + (opts.ox ?? 0.25) * pxm;
  const cy = opts.cam ? H / 2 - opts.cam.fy * pxm : H / 2 + (opts.oy ?? 0) * pxm;
  if (opts.bg !== false) g.drawImage(street(W, H, pxm), 0, 0);
  const X = (x: number): number => cx + x * pxm;
  const Y = (y: number): number => cy + y * pxm;
  if (opts.survivor !== false) {
    const sv = relitSurvivor(sc.action === "axe" ? "fire_axe" : sc.action === "saw" ? "chainsaw" : sc.action === "shotgun" ? "shotgun" : sc.action === "fire" ? "flamethrower" : sc.action === "blast" ? "grenade_launcher" : "plain");
    const svT: Tex = { c: sv, mpp: 0.35 / CHAR_PX_PER_R };
    const dist = sc.action === "attack" || sc.action === "axe" || sc.action === "saw" ? 0.95 + RADIUS_M[sc.type] : sc.action === "shotgun" ? 2.6 : 3.4;
    drawTex(g, svT, X(-dist), Y(0), 0, 1, pxm);
  }
  if (sc.action === "blast" && sc.take !== "now" ? true : sc.action === "blast") {
    // the blast centre 1.6 m to the zombie's lower left (its scorch only; EX1-G is the fire family's)
    const bx = X(-1.0);
    const by = Y(1.25);
    const r = 1.0 * pxm;
    const gr = g.createRadialGradient(bx, by, 0, bx, by, r);
    gr.addColorStop(0, "rgba(8,7,6,0.7)");
    gr.addColorStop(1, "rgba(8,7,6,0)");
    g.fillStyle = gr;
    g.fillRect(bx - r, by - r, 2 * r, 2 * r);
  }
  for (const m of st.marks) if (m.kind !== "flash" && m.kind !== "glow" && m.kind !== "dust" && m.kind !== "smoke") drawMark(g, m, X, Y, pxm);
  const drawSpr = (s: Spr): void => {
    const t = tex(sc.type, sc.v, s.frame);
    if (!t) return;
    drawTex(g, t, X(s.x), Y(s.y), s.rot, s.a, pxm, { z: s.z, dark: s.dark, sc: s.sc, flip: s.flip, glow: st.glow });
  };
  // the dead below, the pieces above the bodies (they fly)
  for (const s of st.body) drawSpr(s);
  if (sc.type === "bloater" && st.swell > 0 && st.body.length) {
    // the swell's green pulse (bloaterLook swellTint: quickening) as a multiply-ish overlay on the body picture
    const pulse = 0.5 + 0.5 * Math.sin(sc.t * (6 + 14 * st.swell) * Math.PI);
    g.save();
    g.globalAlpha = 0.18 * st.swell * pulse;
    g.globalCompositeOperation = "lighter";
    const r = 0.9 * pxm;
    const gr = g.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), r);
    gr.addColorStop(0, "rgba(170,220,90,0.9)");
    gr.addColorStop(1, "rgba(170,220,90,0)");
    g.fillStyle = gr;
    g.fillRect(X(0) - r, Y(0) - r, 2 * r, 2 * r);
    g.restore();
  }
  for (const s of st.pieces) drawSpr(s);
  for (const m of st.marks) if (m.kind === "flash" || m.kind === "glow" || m.kind === "dust" || m.kind === "smoke") drawMark(g, m, X, Y, pxm);
  return st;
}

/** How long an action plays on the page (s) before it loops. */
function actionLen(td: TypeDef, a: ActionId): number {
  if (a === "attack") return td.type === "bloater" ? 2.4 : td.type === "spitter" ? 1.4 : td.type === "brute" ? 1.3 : 0.9;
  return S.corpse === "B" ? 3 : 2.2;
}

/* ------------------------------------------------------------------ the loop */
interface Player {
  draw(t: number): void;
  len(): number;
  el: HTMLElement;
  visible: boolean;
  t0: number;
}
const players: Player[] = [];
let lastNow = performance.now();
let clock = 0;
function frameLoop(now: number): void {
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;
  if (S.playing) clock += dt * S.speed;
  for (const p of players) {
    if (!p.visible) continue;
    const L = p.len();
    p.draw(((clock - p.t0) % L + L) % L);
  }
  requestAnimationFrame(frameLoop);
}
const io = new IntersectionObserver((es) => {
  for (const e of es) {
    const p = players.find((q) => q.el === e.target);
    if (p) p.visible = e.isIntersecting;
  }
});
function addPlayer(p: Player): void {
  players.push(p);
  io.observe(p.el);
}

/* ------------------------------------------------------------------ dope sheet lanes */
interface BarD {
  lane: string;
  t0: number;
  t1: number;
  label: string;
  isNew?: boolean;
  acc?: boolean;
}
const LANES = ["Pose (frames)", "Glow / eyes", "Blood (9.16)", "Pieces", "Secondary", "Game events"];
function lanesFor(td: TypeDef, a: ActionId, take: "A" | "B"): { bars: BarD[]; len: number } {
  const b: BarD[] = [];
  const add = (lane: number, t0: number, t1: number, label: string, isNew = true, acc = false): void => {
    b.push({ lane: LANES[lane] as string, t0, t1, label, isNew, acc });
  };
  const ty = td.type;
  if (a === "attack") {
    if (ty === "bloater") {
      add(0, 0, 0.34, "swell 1", false);
      add(0, 0.34, 0.67, "swell 2", false);
      add(0, 0.67, 1.0, "swell 3", false);
      add(1, 0, 1.0, "green pulse quickening (kept)", false);
      add(0, 1.0, 1.06, "split", true, true);
      add(4, 1.0, 1.6, "BX-G burst (picked)", false, true);
      add(5, 0, 1.0, "SWELL state · bloater.swell_started", false);
      add(5, 1.0, 1.15, "bloater.burst", false, true);
      return { bars: b, len: 1.8 };
    }
    const lead = ty === "spitter" ? 0.6 : ty === "brute" ? 0.5 : 0;
    const hold = { walker: 0.16, runner: 0.12, crawler: 0.2, spitter: 0.15, brute: 0.17, bloater: 0 }[ty];
    const out = { walker: 0.42, runner: 0.35, crawler: 0.45, spitter: 0.4, brute: 0.45, bloater: 0 }[ty];
    if (lead) {
      add(0, 0, lead, ty === "spitter" ? "windup frame + 5 Hz pulse (kept)" : "windup: arms raised under clothes (kept)", false);
      if (ty === "spitter") add(1, 0, lead, "mouth + pustules blaze (kept)", false);
      add(5, 0, lead, "WINDUP state", false);
    }
    add(0, lead, lead + 0.06, "→ strike", true, true);
    add(0, lead + 0.06, lead + hold, "strike held");
    add(0, lead + hold, lead + out, "→ walk frame");
    if (ty === "spitter") add(4, lead, lead + 0.3, "glob leaves the mouth (AC-N, picked)", false, true);
    if (ty === "brute") add(4, lead, lead + 0.2, "target knocked 1.5 m (game)", false, true);
    add(5, lead, lead + 0.08, ty === "spitter" ? "spitter.spat" : ty === "brute" ? "state leaves WINDUP" : "player.damaged (its id)", false, true);
    return { bars: b, len: lead + 0.9 };
  }
  const path = take === "A" ? td.deathA : (td.deathB ?? td.deathA);
  add(5, 0, 0.08, "zombie.killed (+ zombie.hit)", false, true);
  add(1, 0, 0.08, "HT-G flash (kept)", false);
  if (ty === "bloater") {
    add(0, 0, 0.06, "swell 3 held", false);
    add(0, 0.06, 0.08, "gone", true, true);
    add(4, 0, 0.6, "BX-G burst (picked)", false, true);
    add(3, 0.1, 2.2, "the empty skin lies (piece)");
    return { bars: b, len: 2.2 };
  }
  if (ty === "spitter") add(1, 0, 0.15, "glow → 0 (weak = dim)", true, true);
  if (path === "pitch") {
    const kE = ty === "brute" ? 0.3 : 0.18;
    const tE = ty === "brute" ? 0.65 : 0.45;
    add(0, 0, kE, ty === "brute" ? "→ kneel" : "→ buckle");
    add(0, kE, tE, "→ fall");
    add(0, tE, ZC.fadeFrom, "→ down", true, true);
    if (ty === "brute") add(4, 0.62, 1.2, "dust from under the chest", true, true);
    if (ty === "runner") add(4, 0.3, 0.6, "skid 0.35 m along its run");
  } else if (path === "flatten") {
    add(0, 0, 0.2, "→ limp");
    add(0, 0.2, ZC.fadeFrom, "→ flat", true, true);
  } else {
    add(0, 0, 0.2, "→ sag (pushed back 0.22 m)");
    add(0, 0.2, ZC.fadeFrom, "→ heap", true, true);
    if (ty === "spitter") add(4, 0.4, 0.9, "dark drool (no glow)");
  }
  add(0, ZC.fadeFrom, ZC.fadeTo, S.corpse === "A" ? "corpse fades (ZC-A)" : "corpse stays (ZC-B)", true);
  if (a !== "fire") {
    add(2, 0.02, 0.32, "pool grows (BL-G)", false, true);
    add(2, 0, 0.13, "6 drops", false);
    add(2, 0, 0.3, "mist", false);
    add(2, 0.32, 2.2, "pool stays to wave end (DC)", true);
  } else {
    add(1, 0, 0.5, "body chars", true);
    add(4, 0, 1.4, "smoke wisps, soot mark", true);
  }
  if (a === "axe") add(3, 0, 0.4, "arm flies, lands 0.4 s", true, true);
  if (a === "saw") add(3, 0, 0.45, ty === "brute" ? "arm off" : ty === "crawler" ? "head off" : "upper half pitches away", true, true);
  if (a === "shotgun") add(3, 0, 0.45, ty === "brute" ? "arm" : "head + lump downrange", true, true);
  if (a === "blast") add(3, 0, 0.55, ty === "brute" ? "both arms" : "6 pieces (low 3) fly, land 0.35–0.55 s", true, true);
  if (a === "axe" || a === "saw" || a === "shotgun" || a === "blast") add(3, 0.55, 2.2, `pieces rest (GL: ${PIECE.restS} s or wave end)`, true);
  return { bars: b, len: 2.2 };
}
function dopeSheet(td: TypeDef, a: ActionId, take: "A" | "B"): { el: HTMLElement; head: (t: number) => void } {
  const { bars, len } = lanesFor(td, a, take);
  const el = $<HTMLDivElement>("div", { class: "dope" });
  const ruler = $<HTMLDivElement>("div", { class: "ruler" });
  ruler.append($("span"));
  const rt = $<HTMLDivElement>("div", { class: "track" });
  for (let s = 0; s <= len + 1e-6; s += 0.2) rt.append($("i", { style: `left:${(s / len) * 100}%` }, `${s.toFixed(1)} s`));
  ruler.append(rt);
  el.append(ruler);
  const heads: HTMLElement[] = [];
  for (const lane of LANES) {
    const lb = bars.filter((x) => x.lane === lane);
    if (!lb.length) continue;
    const row = $<HTMLDivElement>("div", { class: "lane" });
    row.append($("span", {}, lane));
    const tr = $<HTMLDivElement>("div", { class: "track" });
    // stack overlapping bars
    const rows: number[] = [];
    for (const x of lb) {
      let r = rows.findIndex((end) => end <= x.t0 + 1e-6);
      if (r < 0) {
        r = rows.length;
        rows.push(0);
      }
      rows[r] = x.t1;
      const bar = $<HTMLDivElement>("div", { class: `bar2${x.isNew ? " new" : ""}${x.acc ? " acc" : ""}`, title: x.label, style: `left:${(x.t0 / len) * 100}%;width:max(4px,${((x.t1 - x.t0) / len) * 100}%);top:${2 + r * 22}px;bottom:auto;height:20px` }, x.label);
      tr.append(bar);
    }
    tr.style.height = `${4 + rows.length * 22}px`;
    const ph = $<HTMLDivElement>("div", { class: "playhead" });
    tr.append(ph);
    heads.push(ph);
    row.append(tr);
    el.append(row);
  }
  return {
    el,
    head: (t: number) => {
      for (const h of heads) h.style.left = `${Math.min(100, (t / len) * 100)}%`;
    },
  };
}

/* ------------------------------------------------------------------ action goals */
function goalOf(td: TypeDef, a: ActionId): string {
  const n = td.name;
  const G: Record<ActionId, string> = {
    attack: {
      walker: "See WHICH Walker bit you: its reaching hands clamp shut on you and its head darts in, at the moment the 10 damage lands (every 1.0 s while touching).",
      runner: "Feel the speed: the Runner slashes in passing as it leans into you (8 damage, every 1.0 s).",
      crawler: "Look down: something grabbed your ankle (12 damage + 30 % slow for 1 s), and it pulls itself in on the grip.",
      spitter: "Dodge NOW: the 0.6 s rear-back with the blazing mouth is unchanged; the spit is released with a visible snap of the neck, so you see where it came from.",
      brute: "Get out during the 0.5 s wind-up (unchanged); if you didn't, see the blow that throws you 1.5 m (35 damage).",
      bloater: "Run: the 1 s swell (unchanged) ends in a 2.5 m blast; the body gives way along its veins.",
    }[td.type],
    death: `${n} is down for good: read the kill at a glance in a crowd, ≤ ${td.deathS} s, then only the blood stays.`,
    axe: `The Fire Axe is a brutal tool: the blow takes a ${td.type === "brute" ? "Brute's arm" : "limb"} clean off, and the body goes down without it.`,
    saw: "The Chainsaw cuts THROUGH: the body comes apart along the cut, with CS-A's extra blood.",
    shotgun: "Point-blank buckshot: the blast takes the top of the body away downrange.",
    blast: "An explosion tears bodies apart: the pieces fly away from the blast and lie on the street.",
    fire: "Burnt, not bled: the body chars and folds; fire leaves soot, not blood.",
  };
  return G[a];
}

/* ------------------------------------------------------------------ a type's card */
function typeCard(td: TypeDef): HTMLElement {
  const type = td.type;
  const sec = $<HTMLElement>("section", { id: type });
  const C = CODE[type];
  sec.append($("h2", {}, `${td.name} <small style="font-size:14px;color:var(--muted)">(${VARIANTS[type]} looks)</small>`));
  const brief = $<HTMLDivElement>("div", { class: "card brief" });
  brief.append($("p", {}, `<b>Driving idea</b>`), $("div", { class: "idea" }, td.idea));
  const ul = $<HTMLUListElement>("ul", { class: "elements" });
  for (const e of td.elements) ul.append($("li", {}, `<b>${e.name}.</b> ${e.why}`));
  brief.append(ul);
  brief.append($("p", { style: "font-size:13px" }, `<b>Per look:</b> ${td.looks.join(" · ")}`));
  sec.append(brief);

  const card = $<HTMLDivElement>("div", { class: "card" });
  sec.append(card);
  // look + action tabs
  const looks = $<HTMLDivElement>("div", { class: "tabs" });
  const acts = $<HTMLDivElement>("div", { class: "tabs" });
  card.append($("h4", {}, "Look"), looks, $("h4", {}, "Action"), acts);
  let v = 0;
  let action: ActionId = "death";
  const cols = $<HTMLDivElement>("div", { class: "cols" });
  const planBox = $<HTMLDivElement>("div", { class: "plan" });
  const stillBox = $<HTMLDivElement>("div");
  const deco = $<HTMLDetailsElement>("details");
  const numBox = $<HTMLDivElement>("div");
  card.append(cols, planBox, stillBox, deco, numBox);
  const lookBtns: HTMLButtonElement[] = [];
  LOOK_NAMES[type].forEach((n, i) => {
    const b = $<HTMLButtonElement>("button", { "aria-pressed": String(i === 0) }, n);
    b.onclick = () => {
      v = i;
      lookBtns.forEach((x, j) => x.setAttribute("aria-pressed", String(j === i)));
      rebuild();
    };
    lookBtns.push(b);
    looks.append(b);
  });
  const actBtns: HTMLButtonElement[] = [];
  for (const a of ACTIONS) {
    const b = $<HTMLButtonElement>("button", { "aria-pressed": String(a.id === action) }, a.label);
    b.onclick = () => {
      action = a.id;
      actBtns.forEach((x, j) => x.setAttribute("aria-pressed", String(ACTIONS[j]?.id === a.id)));
      rebuild();
    };
    actBtns.push(b);
    acts.append(b);
  }
  const myPlayers: Player[] = [];
  const codeOf = (take: "now" | "A" | "B"): string => {
    if (take === "now") return "Now";
    if (action === "attack") return type === "bloater" ? `AT-${C} (kept)` : `AT-${C}`;
    if (action === "death" || action === "fire") return type === "bloater" ? `DE-${C}` : `DE-${C}-${take}`;
    return `GO-${C}${take === "B" ? " on DE-" + C + "-B" : ""}`;
  };
  const takesFor = (): ("now" | "A" | "B")[] => (action === "attack" || !td.deathB ? ["now", "A"] : ["now", "A", "B"]);
  let built = false;
  function rebuild(): void {
    built = true;
    for (const p of myPlayers) {
      const i = players.indexOf(p);
      if (i >= 0) players.splice(i, 1);
      io.unobserve(p.el);
    }
    myPlayers.length = 0;
    cols.innerHTML = "";
    const seed = 11 + v * 5;
    const ZW = 400;
    const ZH = 300;
    const ZP = 92; // the game-size panel keeps the earlier wide framing (its size below)
    for (const take of takesFor()) {
      const f = $<HTMLElement>("figure", { class: take === "now" ? "now" : "" });
      const cz = make(ZW, ZH);
      const gs = make(Math.round(340 * (36 / ZP)), Math.round(230 * (36 / ZP)));
      const row = $<HTMLDivElement>("div", { class: "gs" });
      row.append(gs, $("span", {}, "game size, 36 px/m"));
      const rec = take === "A" && action !== "attack";
      f.append(cz, row);
      const desc =
        take === "now"
          ? action === "attack"
            ? type === "spitter" || type === "brute" || type === "bloater"
              ? "the game's telegraph, then straight back to the walk frame"
              : "no attack pose: the bite is invisible"
            : type === "bloater"
              ? "gone at once; BX-G burst"
              : "gone the frame the kill arrives; 9.16 blood"
          : action === "attack"
            ? "telegraph kept, the strike added"
            : take === "A"
              ? `${td.deathA}${rec ? " (recommended)" : ""}`
              : `${td.deathB}`;
      f.append($("figcaption", {}, `${take === "now" ? "Now (game)" : `<span class="code${take === "A" ? " rec" : ""}">${codeOf(take)}</span>`}<small>${desc}</small>`));
      cols.append(f);
      const gz = cz.getContext("2d")!;
      const gg = gs.getContext("2d")!;
      const p: Player = {
        el: f,
        visible: false,
        t0: 0,
        len: () => actionLen(td, action),
        draw: (t) => {
          const sc: Scene = { type, v, action, take, t, seed };
          const kill = action !== "attack";
          drawScene(gz, ZW, ZH, ZP, sc, { cam: closeCam(type, action, take, ZW, ZH) });
          drawScene(gg, gs.width, gs.height, 36, sc, { ox: kill ? -0.8 : 0.25 });
          if (take === "A") dope?.head(t);
        },
      };
      myPlayers.push(p);
      addPlayer(p);
    }
    // the plan
    planBox.innerHTML = "";
    planBox.append($("h4", {}, "Action plan"), $("p", { class: "goal" }, `<b>Goal.</b> ${goalOf(td, action)}`));
    const dur = action === "attack" ? { walker: "0.42 s, inside the 1.0 s bite interval", runner: "0.35 s (1.0 s interval)", crawler: "0.45 s (1.0 s interval)", spitter: "windup 0.6 s (kept) + 0.4 s release (3 s interval)", brute: "windup 0.5 s (kept) + 0.45 s blow (1.5 s interval)", bloater: "swell 1.0 s (kept), then the burst" }[type] : `${td.deathS} s to the ground (≤ 0.8 s), corpse ${S.corpse === "A" ? `fades ${ZC.fadeFrom}–${ZC.fadeTo} s (ZC-A)` : "stays to the wave's end (ZC-B)"}`;
    planBox.append($("p", { style: "font-size:13px" }, `<b>Real duration:</b> ${dur}. Big panels and stills are close-ups (a fixed camera per action framing the body and where its pieces land, up to 210 px/m); the small panel is game size. Green bars are new; amber edges are the key moments (release together).`));
    const dope = action === "attack" || action === "death" || action === "fire" || action === "axe" || action === "saw" || action === "shotgun" || action === "blast" ? dopeSheet(td, action, "A") : null;
    if (dope) planBox.append(dope.el);
    // key moments (composed): take A at 4 times
    stillBox.innerHTML = "";
    stillBox.append($("h4", {}, `Composed key moments (${codeOf("A")})`));
    const grid = $<HTMLDivElement>("div", { class: "stills" });
    const L = lanesFor(td, action, "A").len;
    const times = (action === "attack" ? keyTimesAttack(td) : [0.05, 0.2, td.deathS * 0.75, td.deathS, 1.0, L - 0.1]).sort((a, b) => a - b);
    for (const t of times) {
      const c = make(260, 196);
      const st = drawScene(c.getContext("2d")!, 260, 196, 72, { type, v, action, take: "A", t, seed }, { cam: closeCam(type, action, "A", 260, 196, 200) });
      const f = $<HTMLElement>("figure");
      f.append(c, $("figcaption", {}, `<b>${t.toFixed(2)} s</b> · ${st.note}`));
      grid.append(f);
    }
    stillBox.append(grid);
    // decomposition drawer
    deco.innerHTML = "";
    deco.append($("summary", {}, "Decomposition: frames and when they show, consecutive-frame diffs, element inspector, rhythm steps"));
    deco.ontoggle = () => {
      if (deco.open && !deco.dataset.done) {
        deco.dataset.done = "1";
        decompose(td, v, action, deco);
      }
    };
    // numbers
    numBox.innerHTML = "";
    numBox.append(numbersOf(td, v));
  }
  // the gore contact sheet: every kill at its end moment, close-up, every look in one grid (no tabs to press)
  const sheet = $<HTMLDivElement>("div", { class: "card" });
  sec.append(sheet);
  sheet.append($("h4", {}, `Gore contact sheet: ${td.name}, every look × every kill at its end moment (0.75 s: pieces landed, body not yet faded), close-up, Gore Full`));
  const sheetGrid = $<HTMLDivElement>("div", { class: "tw" });
  sheet.append(sheetGrid);
  const sio = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    sio.disconnect();
    contactSheet(td, sheetGrid);
  });
  sio.observe(sheet);
  // build when first seen (the bake runs then)
  const lazy = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting) && !built) {
      lazy.disconnect();
      card.prepend($("p", { class: "loading" }, ""));
      setTimeout(rebuild, 20);
    }
  });
  lazy.observe(card);
  return sec;
}
function contactSheet(td: TypeDef, box: HTMLElement): void {
  const type = td.type;
  const acts: { a: ActionId; t: number; label: string }[] =
    type === "bloater"
      ? [
          { a: "death", t: 0.35, label: "any kill: burst + empty skin" },
          { a: "fire", t: 0.35, label: "burnt: burst, skin charred" },
        ]
      : [
          { a: "axe", t: 0.75, label: "Fire Axe" },
          { a: "saw", t: 0.75, label: "Chainsaw" },
          { a: "shotgun", t: 0.75, label: "Shotgun" },
          { a: "blast", t: 0.75, label: "Explosive" },
          { a: "fire", t: 0.75, label: "Burnt" },
        ];
  const t = $<HTMLTableElement>("table");
  const head = $<HTMLTableRowElement>("tr");
  head.innerHTML = `<th>Look</th>${acts.map((x) => `<th>${x.label}</th>`).join("")}`;
  t.append(head);
  const jobs: (() => void)[] = [];
  for (let v = 0; v < VARIANTS[type]; v++) {
    const tr = $<HTMLTableRowElement>("tr");
    tr.append($("td", {}, `<b>${LOOK_NAMES[type][v]}</b>`));
    for (const x of acts) {
      const td2 = $<HTMLTableCellElement>("td");
      const c = make(200, 150);
      c.style.cssText = "width:200px;height:150px;display:block;border-radius:4px;background:#23282d";
      td2.append(c);
      tr.append(td2);
      jobs.push(() => {
        const keep = S.gore;
        const keepC = S.corpse;
        S.gore = true;
        S.corpse = "A";
        drawScene(c.getContext("2d")!, 200, 150, 72, { type, v, action: x.a, take: "A", t: x.t, seed: 11 + v * 5 }, { cam: closeCam(type, x.a, "A", 200, 150, 200), survivor: false });
        S.gore = keep;
        S.corpse = keepC;
      });
    }
    t.append(tr);
  }
  box.append(t);
  const step = (): void => {
    const j = jobs.shift();
    if (!j) return;
    j();
    setTimeout(step, 0);
  };
  step();
}

function keyTimesAttack(td: TypeDef): number[] {
  const lead = td.type === "spitter" ? 0.6 : td.type === "brute" ? 0.5 : td.type === "bloater" ? 0 : 0;
  if (td.type === "bloater") return [0.2, 0.55, 0.9, 1.03, 1.12, 1.6];
  return [lead ? lead * 0.5 : 0, lead + 0.03, lead + 0.1, lead + 0.25, lead + 0.42].filter((x, i, a) => a.indexOf(x) === i);
}

/* ------------------------------------------------------------------ decomposition */
function frameSeq(td: TypeDef, a: ActionId): string[] {
  const ty = td.type;
  if (a === "attack") return ty === "bloater" ? ["stand", "swell1", "swell2", "swell3"] : ty === "spitter" || ty === "brute" ? ["stand", "windup", "strike", "stand"] : ["stand", "strike", "stand"];
  if (ty === "bloater") return ["stand", "swell3", "pSkin"];
  const cut = a === "axe" ? "NoArm" : a === "shotgun" ? (ty === "brute" ? "NoArm" : "NoHead") : "";
  if (a === "saw" && !(ty === "brute" || ty === "crawler")) return ["stand", "pUpper", "pLower"];
  if (a === "blast" && ty !== "brute") return ["stand", "pHead", "pArmR", "pArmL", "pChunk", ...(td.frames.pLower ? ["pLower"] : [])];
  if (td.deathA === "pitch") return ty === "brute" ? ["stand", "kneel", `fall${cut}`, `down${cut}`] : ["stand", "buckle", `fall${cut}`, `down${cut}`];
  if (td.deathA === "flatten") return ["stand", "limp", `flat${cut}`];
  return ["stand", "sag", `heap${cut}`];
}
function padTo(c: HTMLCanvasElement, n: number, flip = false): HTMLCanvasElement {
  const o = make(n, n);
  const g = o.getContext("2d")!;
  g.translate(n / 2, n / 2);
  if (flip) g.scale(1, -1);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}
function diffOf(a: HTMLCanvasElement, b: HTMLCanvasElement): { c: HTMLCanvasElement; changed: number } {
  const n = Math.max(a.width, b.width);
  const A = padTo(a, n).getContext("2d")!.getImageData(0, 0, n, n).data;
  const B = padTo(b, n).getContext("2d")!.getImageData(0, 0, n, n).data;
  const out = make(n, n);
  const og = out.getContext("2d")!;
  og.drawImage(padTo(a, n), 0, 0);
  const img = og.getImageData(0, 0, n, n);
  let changed = 0;
  for (let i = 0; i < A.length; i += 4) {
    const d = Math.abs((A[i] as number) - (B[i] as number)) + Math.abs((A[i + 1] as number) - (B[i + 1] as number)) + Math.abs((A[i + 2] as number) - (B[i + 2] as number)) + Math.abs((A[i + 3] as number) - (B[i + 3] as number));
    const p = img.data;
    if (d > 24) {
      changed++;
      p[i] = 255;
      p[i + 1] = 0;
      p[i + 2] = 255;
      p[i + 3] = 255;
    } else {
      const gr = ((p[i] as number) + (p[i + 1] as number) + (p[i + 2] as number)) / 3;
      p[i] = p[i + 1] = p[i + 2] = gr * 0.5;
      p[i + 3] = (p[i + 3] as number) * 0.6;
    }
  }
  og.putImageData(img, 0, 0);
  return { c: out, changed };
}
function decompose(td: TypeDef, v: number, a: ActionId, box: HTMLElement): void {
  const type = td.type;
  const seq = frameSeq(td, a);
  box.append($("h4", {}, "Frames the build would show, and when"));
  const strip = $<HTMLDivElement>("div", { class: "strip" });
  const texs = seq.map((k) => tex(type, v, k));
  seq.forEach((k, i) => {
    const t = texs[i];
    if (!t) return;
    const f = $<HTMLElement>("figure");
    const c = make(120, 120);
    const g = c.getContext("2d")!;
    g.fillStyle = "#23282d";
    g.fillRect(0, 0, 120, 120);
    const m = Math.max(t.c.width, t.c.height);
    g.save();
    g.translate(60, 60);
    if (t.flip) g.scale(1, -1);
    g.drawImage(t.c, (-t.c.width / 2) * (118 / m), (-t.c.height / 2) * (118 / m), t.c.width * (118 / m), t.c.height * (118 / m));
    g.restore();
    const def = td.frames[k];
    const when = k === "stand" ? "the game's walk / idle frame (kept)" : k === "windup" ? "the game's windup frame (kept)" : /^swell/.test(k) ? "the game's swell frame (kept)" : (def?.when ?? "");
    f.append(c, $("figcaption", {}, `<b>${k}</b> ${def?.game || k === "stand" || k === "windup" || /^swell/.test(k) ? "" : '<span class="nw">new</span>'} · ${when} · ${t.c.width}² px`));
    strip.append(f);
  });
  box.append(strip);
  box.append($("h4", {}, "Consecutive-frame diffs (magenta = changed; only the moving parts may change; an identical pair is flagged)"));
  const ds = $<HTMLDivElement>("div", { class: "strip" });
  for (let i = 1; i < texs.length; i++) {
    const A = texs[i - 1];
    const B = texs[i];
    if (!A || !B) continue;
    const ac = A.flip ? padTo(A.c, A.c.width, true) : A.c;
    const bc = B.flip ? padTo(B.c, B.c.width, true) : B.c;
    const d = diffOf(ac, bc);
    const f = $<HTMLElement>("figure", { class: `diffc${d.changed === 0 ? " bad" : ""}` });
    const c = make(120, 120);
    c.getContext("2d")!.drawImage(d.c, 0, 0, 120, 120);
    f.append(c, $("figcaption", {}, `${seq[i - 1]} → ${seq[i]}: ${d.changed === 0 ? "IDENTICAL" : `${d.changed} px changed`}`));
    ds.append(f);
  }
  box.append(ds);
  // element inspector (plain drawing, each element cyan) on the last body frame of the sequence
  const lastKey = [...seq].reverse().find((k) => td.frames[k] && !td.frames[k]?.game && !td.frames[k]?.mirror && !k.startsWith("p"));
  if (lastKey) {
    const def = td.frames[lastKey]!;
    box.append($("h4", {}, `Element inspector on “${lastKey}” (plain drawing before the relight; the element in cyan): each part sits where the brief says and moves with its part`));
    const is = $<HTMLDivElement>("div", { class: "strip" });
    for (const el of ["head", "armL", "armR", "trunk", "legs"]) {
      if (el === "legs" && !(def.pose.legs ?? 0)) continue;
      const b = bakePose(`${lastKey}/hl/${el}`, type, v, { ...def.pose, hl: el }, def.ext, false);
      const f = $<HTMLElement>("figure");
      const c = make(120, 120);
      const g = c.getContext("2d")!;
      g.fillStyle = "#23282d";
      g.fillRect(0, 0, 120, 120);
      g.drawImage(b.c, 0, 0, 120, 120);
      f.append(c, $("figcaption", {}, el));
      is.append(f);
    }
    box.append(is);
  }
  // rhythm steps
  box.append($("h4", {}, "Rhythm, step by step (take A, 0.1 s steps): what is drawn"));
  const L = lanesFor(td, a, "A").len;
  const tw = $<HTMLDivElement>("div", { class: "tw" });
  const tb = $<HTMLTableElement>("table");
  tb.innerHTML = "<tr><th>t</th><th>body sprites (frame · alpha)</th><th>pieces</th><th>glow</th><th>marks</th><th>note</th></tr>";
  for (let t = 0; t <= Math.min(L, 1.4) + 1e-6; t += 0.1) {
    const st = planAt(td, a, "A", t, { corpse: S.corpse, gore: S.gore, low: S.low, seed: 11 });
    const tr = $<HTMLTableRowElement>("tr");
    tr.innerHTML = `<td><b>${t.toFixed(1)}</b></td><td>${st.body.map((b) => `${b.frame} ${b.a.toFixed(2)}`).join(", ") || "—"}</td><td>${st.pieces.map((p) => `${p.frame}${(p.z ?? 0) > 0.02 ? ` z${(p.z ?? 0).toFixed(2)}` : ""}`).join(", ") || "—"}</td><td>${type === "spitter" ? st.glow.toFixed(2) : "—"}</td><td>${st.marks.length}</td><td>${st.note}</td>`;
    tb.append(tr);
  }
  tw.append(tb);
  box.append(tw);
}

/* ------------------------------------------------------------------ numbers */
function newFrames(td: TypeDef): string[] {
  return Object.entries(td.frames)
    .filter(([, d]) => !d.game && !d.mirror)
    .map(([k]) => k);
}
function bytesOf(td: TypeDef, v: number): { n: number; full: number; crop: number } {
  let full = 0;
  let crop = 0;
  let n = 0;
  for (const k of newFrames(td)) {
    const d = td.frames[k]!;
    const b = bakePose(k, td.type, v, d.pose, d.ext);
    full += b.c.width * b.c.height * 4;
    crop += b.bw * b.bh * 4;
    n++;
  }
  return { n, full, crop };
}
const KB = (b: number): string => `${(b / 1024).toFixed(0)} KB`;
const MB = (b: number): string => `${(b / 1048576).toFixed(1)} MB`;
function numbersOf(td: TypeDef, v: number): HTMLElement {
  const box = $<HTMLDivElement>("div");
  const b = bytesOf(td, v);
  box.append($("h4", {}, "Numbers for this look"));
  box.append(
    $(
      "p",
      { style: "font-size:13px" },
      `New frames: <b>${b.n}</b> (mirrored left arms and the game's own frames not counted) · GPU memory at the game's density (34 px per radius): <b>${KB(b.full)}</b> uncropped, <b>${KB(b.crop)}</b> cropped to the picture · × ${VARIANTS[td.type]} looks ≈ <b>${MB(b.crop * VARIANTS[td.type])}</b> cropped for the type (half density: ÷ 4). Sprites per death: body 1–2 (crossfade) + pieces ${td.type === "bloater" ? "1 (skin)" : "1–2 (axe, shotgun), 2 halves (saw), 6 (blast; low 3)"}.`,
    ),
  );
  return box;
}

/* ------------------------------------------------------------------ crowd stills */
function crowd(stage: 3 | 5): HTMLElement {
  const W = 640;
  const H = 360;
  const pxm = 36;
  const c = make(W, H);
  const g = c.getContext("2d")!;
  g.drawImage(street(W, H, pxm), 0, 0);
  const put = (type: ZT, v: number, action: ActionId, t: number, x: number, y: number, rot = 0, take: "A" | "now" = "A"): void => {
    g.save();
    g.translate(x * pxm, y * pxm);
    g.rotate(rot);
    g.translate(-W / 2, -H / 2);
    drawScene(g, W, H, pxm, { type, v, action, take, t, seed: 31 + Math.round(x * 7) }, { bg: false, ox: 0, oy: 0, survivor: false });
    g.restore();
  };
  // the living (walk frames) and the dying, all at once, survivors at the left
  const alive = (type: ZT, v: number, x: number, y: number, rot: number): void => {
    const t = tex(type, v, "stand");
    if (t) drawTex(g, t, x * pxm, y * pxm, rot, 1, pxm, { glow: type === "spitter" ? 1 : 0 });
  };
  for (const [w, x, y] of [["plain", 2.2, 4.4], ["shotgun", 2.6, 6.2], ["fire_axe", 4.6, 5.3]] as const) {
    const sv = relitSurvivor(w);
    drawTex(g, { c: sv, mpp: 0.35 / CHAR_PX_PER_R }, x * pxm, y * pxm, 0, 1, pxm);
  }
  put("walker", 0, "death", 0.35, 7.2, 4.0, 0.2);
  put("runner", 1, "death", 0.55, 8.0, 6.4, -0.3);
  put("brute", 0, "death", 0.7, 11.2, 5.0, 0.1);
  put("spitter", 0, "death", 0.3, 9.4, 2.4, 0.4);
  put("crawler", 1, "death", 0.4, 6.6, 7.6, -0.1);
  put("walker", 2, "blast", 0.25, 9.6, 8.0, 0);
  put("walker", 3, "saw", 0.6, 5.9, 5.6, 0);
  put("bloater", 1, "death", 0.12, 13.6, 2.6, 0);
  put("walker", 1, "axe", 0.3, 7.0, 2.2, -0.5);
  alive("walker", 1, 12.2, 7.6, Math.PI + 0.2);
  alive("walker", 3, 10.6, 3.8, Math.PI - 0.3);
  alive("runner", 0, 13.4, 5.6, Math.PI);
  alive("spitter", 1, 15.2, 4.2, Math.PI + 0.1);
  alive("brute", 3, 15.6, 7.6, Math.PI - 0.1);
  alive("crawler", 0, 11.6, 9.0, Math.PI);
  if (stage === 3) {
    // stage 3 heavy rain (CityView: 0.4 drops/m², 0.035 × 0.45 m slanted 0.22, alpha 0.28) and the wet street darkening
    g.fillStyle = "rgba(10,14,20,0.18)";
    g.fillRect(0, 0, W, H);
    let s = 3;
    const rnd = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
    const n = Math.round((W / pxm) * (H / pxm) * 0.4);
    g.strokeStyle = "rgba(200,210,225,0.28)";
    g.lineWidth = Math.max(1, 0.035 * pxm);
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 0.45 * pxm * 0.22, y + 0.45 * pxm);
      g.stroke();
    }
  } else {
    // stage 5: the blackout darkness (DarknessView, alpha from the server's level) with the survivors' lights cut out
    const d = make(W, H);
    const dg = d.getContext("2d")!;
    dg.fillStyle = "rgba(2,3,6,0.86)";
    dg.fillRect(0, 0, W, H);
    dg.globalCompositeOperation = "destination-out";
    for (const [x, y, ang] of [[2.2, 4.4, 0.1], [2.6, 6.2, -0.05], [4.6, 5.3, 0]] as const) {
      const r = 9 * pxm;
      const gr = dg.createRadialGradient(x * pxm, y * pxm, 0, x * pxm, y * pxm, r);
      gr.addColorStop(0, "rgba(0,0,0,0.95)");
      gr.addColorStop(0.6, "rgba(0,0,0,0.55)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      dg.fillStyle = gr;
      dg.beginPath();
      dg.moveTo(x * pxm, y * pxm);
      dg.arc(x * pxm, y * pxm, r, ang - 0.45, ang + 0.45);
      dg.closePath();
      dg.fill();
      const g2 = dg.createRadialGradient(x * pxm, y * pxm, 0, x * pxm, y * pxm, 1.6 * pxm);
      g2.addColorStop(0, "rgba(0,0,0,0.8)");
      g2.addColorStop(1, "rgba(0,0,0,0)");
      dg.fillStyle = g2;
      dg.fillRect(0, 0, W, H);
    }
    g.drawImage(d, 0, 0);
  }
  const f = $<HTMLElement>("figure", { class: "crowd" });
  c.style.maxWidth = `${W}px`;
  f.append(c, $("figcaption", {}, `Stage ${stage} ${stage === 3 ? "heavy rain" : "blackout"} · game size 36 px/m (shown 1:1)<small>Dying at once: Walker crumple (0.35 s), Runner pitch (0.55 s), Brute down + dust (0.7 s), Spitter glow out (0.3 s), Crawler flat, a Walker burst apart by a grenade, a Walker halved by the Chainsaw, a Walker losing an arm to the axe, a Bloater bursting; the living walk among them (right).</small>`));
  return f;
}

/* ------------------------------------------------------------------ page */
function seg(label: string, opts: [string, () => void, boolean][]): HTMLElement {
  const w = $<HTMLSpanElement>("span");
  w.append($("span", { class: "seglabel" }, label));
  const s = $<HTMLSpanElement>("span", { class: "seg" });
  const bs: HTMLButtonElement[] = [];
  for (const [n, fn, on] of opts) {
    const b = $<HTMLButtonElement>("button", { "aria-pressed": String(on) }, n);
    b.onclick = () => {
      bs.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      fn();
    };
    bs.push(b);
    s.append(b);
  }
  w.append(s);
  return w;
}

function todayTable(): HTMLElement {
  const rows: [string, string, string][] = [
    ["Walker", "No attack pose. The bite (10 dmg every 1.0 s on contact) shows only on the player (hit flash, damage). Walk loop 10 frames crossfaded (9.13).", "The image is hidden the same frame `zombie.killed` reaches the horde mirror (ZombieView: not in `aliveIds` → setVisible(false)). 9.16 BL-G: pool 1.2 m (× r/0.35) 0.12 m downrange, grows 0.3→1 in 300 ms after 20 ms, 6 drops land at 130 ms, 4 mist puffs 0.3 s; the pool fades by 10 s (fallback: a 0.35 m circle, ring of 200, 10 s)."],
    ["Runner", "Same as the Walker (8 dmg). Runner shriek when it first enters the view.", "Same: gone at once, BL-G."],
    ["Crawler", "Same (12 dmg + 30 % slow 1 s).", "Same; its BT-G smear and hand prints stay."],
    ["Spitter", "WINDUP state 0.6 s: the `zombie_spitter_windup_*` frame, scale pulse 0.08 at 5 Hz (spitCue.windupScale), gurgle; `spitter.spat` releases the glob; back to the walk frame at once.", "Gone at once; its glow layer and drips vanish with it; BL-G."],
    ["Brute", "WINDUP 0.5 s: the raised-arms frame (arms under the clothes); when the state leaves WINDUP the swing lands (35 dmg, 1.5 m knockback) and it shows the walk frame again: the blow itself has no picture.", "Gone at once; BL-G pool sized × 1.71."],
    ["Bloater", "SWELL 1.0 s: swell frames 1–3 by fuse progress, green tint pulse, fuse ring, swell sound.", "Every death is a burst (sim hook): gone at once, `bloater.burst` → BX-G (flash, bile inside R, the gas rim)."],
  ];
  const t = $<HTMLTableElement>("table");
  t.innerHTML = "<tr><th>Type</th><th>Attack today</th><th>Death today</th></tr>" + rows.map((r) => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("");
  const w = $<HTMLDivElement>("div", { class: "tw" });
  w.append(t);
  return w;
}

function choiceCards(): HTMLElement {
  const g = $<HTMLDivElement>("div", { class: "grid2" });
  const C = (codes: string, title: string, body: string): void => {
    const c = $<HTMLDivElement>("div", { class: "card choice" });
    c.append($("h3", {}, `${codes} ${title}`), $("p", {}, body));
    g.append(c);
  };
  C(`<span class="code rec">AN-A</span><span class="code">AN-B</span>`, "When the bite plays", `<b>AN-A (client only):</b> the strike plays when the bite lands: <code>player.damaged.sourceZombieId</code> names the biting zombie (on the wire today, unused by the client). It is a reaction (0.06 s in), not a lead-in. Bites on <b>buildings</b> send no event: no strike there (the build could add a client guess: touching a barricade and not moving). <b>AN-B (game-side, designer's call):</b> stream each zombie's attack clock (or a "biting" state bit) so the lunge can START 0.15 s before the damage, and play on barricades too. A net change: Epic 9's rule says net unchanged unless you ask.`);
  C(`<span class="code rec">ZC-A</span><span class="code">ZC-B</span>`, "What happens to the body", `<b>ZC-A:</b> the body fades ${ZC.fadeFrom} → ${ZC.fadeTo} s after the kill, leaving the pool and the pieces (Story 9.4's "≤ 0.8 s, then today's splat"). <b>ZC-B:</b> bodies stay until the wave ends, darkened, in the decal ring. B is grimmer, but lying bodies are long and low like a Crawler (readability rule) and cost a sprite each. Toggle it in the bar to see.`);
  C(`<span class="code rec">GL-A</span><span class="code">GL-B</span>`, "How long pieces stay", `<b>GL-A:</b> pieces lie ${PIECE.restS} s, then sink and fade over ${PIECE.fadeS} s; pool of ${CAPS.maxGorePieces} pieces (low ${CAPS.maxGorePieces / 2}), the oldest fades early when full. <b>GL-B:</b> pieces stay until the wave ends like the blood, in the same ring as the decals (they count against its cap).`);
  C(`<span class="code rec">DC-300</span><span class="code">DC-200</span>`, "Blood decals until the wave ends", `9.5 asks for decals until the wave ends, capped at ${CAPS.decalsTry} if the stress test holds, else ${CAPS.decalsKeep}. <b>Finding:</b> today 9.16's pools fade by 10 s (BL.fadeMs) and the cap is <code>maxBloodPools</code> 200 (+ 300 kill drops): "until the wave ends" is a change of BL-G's lifetime (pools and drops stay, the gloss dries at 5 s as now; cleared on <code>wave.ended</code> with a 1 s fade).`);
  C(`<span class="code rec">GB-A</span>`, "Gore: Blood only", `The Story 10.1 setting row (field exists, no row yet: <code>ui/settingsRows.ts</code>). <b>Blood only</b>: no pieces, no severed frames; the body plays its plain death; blood (pools, drops, mist, CS-A) still shows; the Bloater's empty skin still shows (clothes and skin, no meat: confirm). Applies without a reload (read per kill). Toggle it in the bar.`);
  C(`<span class="code rec">FD-A</span>`, "Burnt kills", `Kills by flamethrower, gas torch, molotov or street fire (the weapon on <code>zombie.killed</code>): no blood (the flame cauterises); the body chars to near black over 0.5 s as it crumples, smoke wisps for 1.4 s, a soot mark where it lay. The ignite flames stay the fire family's.`);
  C(`<span class="code rec">CAP-A</span>`, "Death animation cap", `New <code>controls.json › fx.maxDeathAnims</code> = ${CAPS.maxDeathAnims} (<code>?fx=low</code> ${CAPS.maxDeathAnims / 2}), nearest the camera first; beyond the cap a zombie vanishes as today (BL-G blood only). New <code>fx.maxGorePieces</code> = ${CAPS.maxGorePieces} (low ${CAPS.maxGorePieces / 2}). A new key moves <code>balance.version</code> (9.6 B5: re-pin the golden digests).`);
  return g;
}

function findings(): HTMLElement {
  const ul = $<HTMLUListElement>("ul", { class: "finds" });
  const F = [
    "<b>Zombies vanish the frame they die.</b> ZombieView hides any slot not in <code>aliveIds</code>; nothing plays a death. The 9.16 blood is the only trace.",
    "<b>No attack pose for Walker, Runner, Crawler, and no blow for the Brute.</b> The Brute's wind-up ends straight in the walk frame, so the 35-damage hit has no picture.",
    "<b>The client already knows who bit whom.</b> <code>player.damaged.sourceZombieId</code> is on the wire and unused by the client: AN-A needs no net change. Building bites have no event at all (<code>damageBuilding</code> sends none).",
    "<b>A kill direction exists client-side already (9.16 › bloodFx.ts KillDirs):</b> the killing <code>zombie.hit</code> comes in the same tick (kept global by the interest filter); a Chainsaw kill is quiet but its <code>melee.swung</code> follows (SawSwings); everything else gets a seeded turn. Explosion kills: player-weapon blasts are quiet (no <code>zombie.hit</code>), but <code>explosion.happened</code> / <code>bloater.burst</code> carry the centre in the same tick: the build can match kills to the frame's blasts like SawSwings (client only). So 9.5 needs <b>no net or sim change</b>.",
    "<b>Explosive kills can be told apart on the client</b> by the weapon on <code>zombie.killed</code>: <code>grenade_launcher</code>, the hand-grenade item, <code>mine</code>, <code>gas_leak</code>, <code>bloater_blast</code>; burnt: <code>flamethrower</code>, <code>gas_torch</code>, <code>fire</code> (and the molotov's: check the exact string at build). The 9.5 text's \"damage type\" is not on the wire; the weapon is enough.",
    "<b>\"Decals until the wave ends\" is not today's behaviour:</b> BL-G pools fade by 10 s (see DC). The old fallback splats are a ring of 200 circles, 10 s.",
    "<b>Readability clash:</b> a body lying face down is long and low, like a Crawler. Hence the per-type falls (only the Runner and the Brute pitch over), dying bodies darkened and drawn under the living, and ZC-A.",
    "<b>The standing pictures have no legs</b> (top-down: hidden under the trunk). A body lying down needs them: drawn new, in each look's own trousers (the only new body element besides the cut faces).",
    "<b>Fire Axe vs machete:</b> only the axe is \"heavy\" in 9.5's list; the machete keeps the plain death (could take an arm too: say if you want it).",
    "<b>The Bloater can't be dismembered</b>: the sim bursts every dying Bloater. Its gore is the burst; new is the empty skin left behind.",
    "<b>Inspector findings (fixed / open on the page):</b> fixed: fingertips outside the arm boxes stayed on the trunk layer (they would float after an arm is cut): boxes widened; BR1's visor tip stayed behind when the head moved: head region widened. Open: BR5's wrist chain and a small BR1 detail lie outside every part box, so they ride with the trunk instead of the arm; the build cuts parts from the art's own limb paths (no boxes), which removes this.",
    "<b>Page limits:</b> the Bloater burst is sketched from BX-G's pictures and numbers (not its exact view code); the stage-5 darkness and the rain are page approximations (alpha 0.86 with light cones; CityView's rain numbers). Frames are mirrored for left arms (the relit light flips with them, as the game already rotates relit bodies with their heading).",
  ];
  for (const f of F) ul.append($("li", {}, f));
  return ul;
}

function codesTable(): HTMLElement {
  const rows: [string, string, string][] = [];
  for (const ty of TYPES) {
    const td = TYPEDEFS[ty];
    const c = CODE[ty];
    rows.push([`AT-${c}`, `${td.name} attack`, ty === "bloater" ? "the swell, kept as is" : td.elements[0]?.name ?? ""]);
    if (ty === "bloater") rows.push([`DE-${c}`, "Bloater death", "the skin splits, BX-G, the empty skin stays ★"]);
    else {
      rows.push([`DE-${c}-A`, `${td.name} death`, `${td.deathA} ★`]);
      if (td.deathB) rows.push([`DE-${c}-B`, `${td.name} death`, td.deathB]);
      rows.push([`GO-${c}`, `${td.name} gore`, "axe / saw / shotgun / blast as shown ★"]);
    }
  }
  rows.push(["AN-A / AN-B", "attack trigger", "A client only ★ / B stream the attack clock (net)"]);
  rows.push(["ZC-A / ZC-B", "corpse", `A fades ${ZC.fadeFrom}–${ZC.fadeTo} s ★ / B stays to wave end`]);
  rows.push(["GL-A / GL-B", "pieces", `A ${PIECE.restS} s + ${PIECE.fadeS} s fade, cap ${CAPS.maxGorePieces} ★ / B wave end`]);
  rows.push(["DC-300 / DC-200", "decal cap", "300 if the stress test holds ★, else 200"]);
  rows.push(["GB-A", "Blood only", "no pieces, plain death, blood stays ★"]);
  rows.push(["FD-A", "burnt kill", "charred crumple, no blood ★"]);
  rows.push(["CAP-A", "caps", `maxDeathAnims ${CAPS.maxDeathAnims}, maxGorePieces ${CAPS.maxGorePieces} (low ½) ★`]);
  const t = $<HTMLTableElement>("table");
  t.innerHTML = "<tr><th>Code</th><th>What</th><th>Proposal (★ = recommended)</th></tr>" + rows.map((r) => `<tr><td><span class="code">${r[0]}</span></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("");
  const w = $<HTMLDivElement>("div", { class: "tw" });
  w.append(t);
  return w;
}

function memoryTable(): HTMLElement {
  const t = $<HTMLTableElement>("table");
  let html = "<tr><th>Type</th><th>New frames / look</th><th>Cropped / look</th><th>× looks</th><th>Half density</th></tr>";
  let tot = 0;
  for (const ty of TYPES) {
    const td = TYPEDEFS[ty];
    const b = bytesOf(td, 0);
    const all = b.crop * VARIANTS[ty];
    tot += all;
    html += `<tr><td><b>${td.name}</b></td><td>${b.n}</td><td>${KB(b.crop)}</td><td>${MB(all)}</td><td>${MB(all / 4)}</td></tr>`;
  }
  html += `<tr><td><b>All</b></td><td></td><td></td><td><b>${MB(tot)}</b></td><td><b>${MB(tot / 4)}</b></td></tr>`;
  t.innerHTML = html;
  const w = $<HTMLDivElement>("div", { class: "tw" });
  w.append(t, $("p", { style: "font-size:13px;margin-top:6px" }, `Measured from this page's bake (look 1 of each type × its look count; cropped to the picture as 9.6's atlases crop). The 9.13 character sheets today hold every walk / windup / swell picture with glow and sheen layers; these are added on top. Recommendation: bake the death and piece frames at <b>half density</b> (17 px per radius ≈ 49 px/m, still above the 36 px/m the game shows): they are seen for under a second. Bake cost on this page: ${bakedFrames} frames so far.`));
  return w;
}

async function boot(): Promise<void> {
  await Promise.all([loadAtlas("gunfire", gunfireWebp, gunfireJson as never), loadAtlas("matter", matterWebp, matterJson as never), loadAtlas("fire", fireWebp, fireJson as never)]);
  relitZombie("walker", 0, 0);
  app.innerHTML = "";
  app.append($("h1", {}, `Zombie endings: <span>attack, death and gore</span>`));
  app.append($("p", {}, `Stories <b>9.4 + 9.5</b> on one page (designer 2026-11-30: attack, death and gore are one body's ending). For each type: one driving idea, then its attack, its death and how it comes apart, all from the same body. <b>Now</b> is the game's own picture; the takes are drawn from the game's own art code and relit with the game's 9.13 relight (grey see-through outline kept). Every look, every action, real time, at 92 px/m and at game size. Pick by code (★ = recommended).`));
  const bar = $<HTMLDivElement>("div", { class: "bar" });
  const nav = $<HTMLElement>("nav");
  for (const [id, n] of [["today", "Today"], ["choices", "Shared choices"], ...TYPES.map((t) => [t, TYPEDEFS[t].name]), ["crowd", "Crowd at night"], ["numbers", "Numbers"], ["codes", "Codes"]] as const) nav.append($("a", { href: `#${id}` }, n));
  bar.append(nav);
  const pp = $<HTMLButtonElement>("button", { class: "btn" }, S.playing ? "Pause" : "Play");
  pp.onclick = () => {
    S.playing = !S.playing;
    pp.textContent = S.playing ? "Pause" : "Play";
  };
  bar.append(pp);
  bar.append(seg("Speed", [["1×", () => (S.speed = 1), true], ["½×", () => (S.speed = 0.5), false], ["¼×", () => (S.speed = 0.25), false]]));
  bar.append(seg("Gore", [["Full", () => (S.gore = true), true], ["Blood only", () => (S.gore = false), false]]));
  bar.append(seg("Body", [["ZC-A fade", () => (S.corpse = "A"), true], ["ZC-B stays", () => (S.corpse = "B"), false]]));
  bar.append(seg("FX", [["full", () => (S.low = false), true], ["?fx=low", () => (S.low = true), false]]));
  app.append(bar);

  app.append($("h2", { id: "today" }, "What the game does today"));
  app.append($("p", {}, "Read from <code>ZombieView.ts</code>, <code>FxView.ts</code>, <code>GunfireFx.ts</code> / <code>bloodFx.ts</code> (9.16), <code>bloaterFx.ts</code>, <code>spitCue.ts</code>, the sim (<code>damage.ts</code>, <code>zombiePool.ts › killZombie</code>, <code>explosion.ts</code>) and <code>zombies.json</code>."));
  app.append(todayTable());
  app.append($("h4", {}, "Findings and game-side questions"));
  app.append(findings());

  app.append($("h2", { id: "choices" }, "Shared choices (every type)"));
  app.append(choiceCards());

  for (const ty of TYPES) app.append(typeCard(TYPEDEFS[ty]));

  app.append($("h2", { id: "crowd" }, "Seen in a crowd at night"));
  app.append($("p", {}, "Several types dying at once on the game's night street, at game size (stills). Check: the living still read on top of the dying; the Crawler (alive, bottom right) is not confused with the dead; the Spitter's dead glow is out; nothing dying reads as a hazard zone."));
  const cr = $<HTMLDivElement>("div", { class: "grid2" });
  app.append(cr);
  const crowdIo = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) {
      crowdIo.disconnect();
      cr.append(crowd(3), crowd(5));
    }
  });
  crowdIo.observe(cr);

  app.append($("h2", { id: "numbers" }, "Numbers"));
  const nb = $<HTMLDivElement>("div", { class: "card" });
  nb.append(
    $(
      "ul",
      { class: "finds" },
      `<li><b>Death animation:</b> ≤ 0.8 s to the ground (Walker 0.7, Runner 0.6, Crawler 0.45, Spitter 0.7, Brute 0.8, Bloater 0.06 + BX-G); corpse fade ${ZC.fadeFrom}–${ZC.fadeTo} s (ZC-A). Cap ${CAPS.maxDeathAnims} at once (low ${CAPS.maxDeathAnims / 2}); beyond: vanish + BL-G as today.</li>
       <li><b>Pieces per kill:</b> axe 1 (arm), shotgun 2 (head + lump; Brute: arm), saw 2 halves (Brute: arm, Crawler: head), blast 6 (low 3; Brute: 2 arms), Bloater 1 (skin). Fly ${PIECE.flyMin}–${PIECE.flyMax} s, arc ${PIECE.arcMin}–${PIECE.arcMax} m (soft shadow down-right grows with height), slide 0.08 m, a smear where each lands. Lifetime ${PIECE.restS} s + ${PIECE.fadeS} s fade (GL-A); cap ${CAPS.maxGorePieces} (low ${CAPS.maxGorePieces / 2}).</li>
       <li><b>Decals:</b> pools and drops until the wave ends, cap ${CAPS.decalsTry} if the stress test holds, else ${CAPS.decalsKeep} (DC).</li>
       <li><b>Attack strikes:</b> in 0.05–0.06 s, held 0.12–0.2 s, out by 0.35–0.45 s, inside every type's attack interval (1.0 / 1.5 / 3 s). Telegraphs unchanged (Spitter 0.6 s, Brute 0.5 s, Bloater 1.0 s).</li>
       <li><b>Sprites per dying zombie:</b> 1–2 body (crossfade like 9.13's walk), + pieces, + BL-G's (pool, gloss, 6 drops, 4 mist).</li>`,
    ),
  );
  app.append(nb);
  const memBox = $<HTMLDivElement>("div", { class: "card" });
  memBox.append($("p", { class: "loading" }, "Memory per type is measured when you open this section (it bakes one look of each type)."));
  const mb = $<HTMLButtonElement>("button", { class: "btn" }, "Measure now");
  mb.onclick = () => {
    memBox.innerHTML = "";
    memBox.append(memoryTable());
  };
  memBox.append(mb);
  app.append(memBox);

  app.append($("h2", { id: "codes" }, "Choice codes"));
  app.append(codesTable());
  requestAnimationFrame(frameLoop);
}
boot().catch((e) => {
  app.innerHTML = `<p class="warn">Page error: ${String(e?.stack ?? e)}</p>`;
  console.error(e);
});
void CHAR_EXTENT_R;
