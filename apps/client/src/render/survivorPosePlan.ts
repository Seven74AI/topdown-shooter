/**
 * Story 9.3 (SP-A, DN-A, Q1, Q5, Q6): the survivor's action plan as a function of time, ported from the approved page
 * (`docs/art/9-3/src/plan.ts › reloadPlan, firePlan, downPlan, poseAt`). The page played one action from t = 0; the
 * game picks the action from the player's state and the event clock (`PoseClock`, fed by GameScene from the drained
 * events: a teammate's event already arrives on the render tick, so the pose is on the interpolation delay, F5) and
 * samples the same timeline. Pure: no Phaser. Plans are built once per (weapon, reload time) and cached; `poseAt`
 * writes into a caller-owned `PoseNow` (no allocation per frame once warm).
 */
import { SURV_POSE, CYCLE_KEY, KICKS, SWING } from "./survivorPoseAnim";
import { familyOf, keyOf, type Family, type Item, type Key } from "./city/survivorPose";

/** One timeline segment: hold key `a`, or crossfade `a` → `b` over the segment; extra head turn; an item in the hand. */
export interface Seg {
  readonly t0: number;
  readonly t1: number;
  readonly a: string;
  readonly b?: string;
  readonly hd?: number;
  readonly item?: Item;
}
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** An angle difference wrapped to (−π, π] (review M1: facing 170°, walking −170° is 20° off, not −340°). */
export function wrapAngle(a: number): number {
  const t = a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));
  return t === -Math.PI ? Math.PI : t;
}

/** The weapons' numbers the plans need (from the balance: never inlined). */
export interface PoseWeaponStats {
  readonly rateHz?: number;
  readonly magazine?: number;
}

/* ---------------- reload (the page's `reloadPlan`, for the reload time the event carries) ---------------- */
export function reloadSegs(w: string, T: number, stats: PoseWeaponStats | undefined): Seg[] {
  const fam = familyOf(w);
  const E = SURV_POSE.reloadEndS;
  const end: Seg = { t0: r3(T - E), t1: T, a: "hold" };
  if (fam === "pistol") {
    // the page's pistol plan is timed for its 1.0 s reload: scaled to T (a trained reload is shorter)
    const s = T / 1.0;
    const t = (x: number): number => r3(x * s);
    return [
      { t0: 0, t1: t(0.12), a: "chest" },
      { t0: t(0.12), t1: t(0.34), a: "chest", b: "belt" },
      { t0: t(0.34), t1: t(0.56), a: "belt", b: "chest", item: "pmag" },
      { t0: t(0.56), t1: t(0.7), a: "chest", b: "rack" },
      { t0: t(0.7), t1: t(0.82), a: "rack" },
      { t0: t(0.82), t1: r3(T - E), a: "chest" },
      end,
    ];
  }
  if (fam === "smg" || w === "assault_rifle") {
    const s = T / 2.0;
    const t = (x: number): number => r3(x * s);
    return [
      { t0: 0, t1: t(0.15), a: "cant" },
      { t0: t(0.15), t1: t(0.6), a: "cant", b: "belt" },
      { t0: t(0.6), t1: t(1.05), a: "belt", b: "cant", item: "rmag" },
      { t0: t(1.05), t1: t(1.2), a: "cant" },
      { t0: t(1.2), t1: t(1.45), a: "cant", b: "charge" },
      { t0: t(1.45), t1: t(1.65), a: "charge" },
      { t0: t(1.65), t1: r3(T - E), a: "charge", b: "cant" },
      end,
    ];
  }
  if (fam === "rifle" || fam === "launcher") {
    // one round at a time: shotgun shells, hunting rifle rounds, launcher grenades (the sim refills all at the end)
    const n = Math.max(1, stats?.magazine ?? 4);
    const gl = fam === "launcher";
    const a = gl ? "open" : "cant";
    const t0 = 0.12;
    const tail = gl ? 0.32 : w === "shotgun" ? 0.24 : 0.3;
    const per = r3(Math.max(0.02, (T - t0 - E - tail) / n));
    const segs: Seg[] = [{ t0: 0, t1: t0, a }];
    const it: Item = w === "shotgun" ? "shell" : gl ? "grenade" : "round";
    for (let i = 0; i < n; i++) {
      const s0 = r3(t0 + i * per);
      segs.push({ t0: s0, t1: r3(s0 + per / 2), a, b: "belt" }, { t0: r3(s0 + per / 2), t1: r3(s0 + per), a: "belt", b: a, item: it });
    }
    const tEnd = r3(t0 + n * per);
    if (w === "shotgun" || w === "hunting_rifle") segs.push({ t0: tEnd, t1: r3(T - E), a: w === "shotgun" ? "pump" : "lever", hd: 0.22 });
    else segs.push({ t0: tEnd, t1: r3(T - E), a });
    segs.push(end);
    return segs;
  }
  if (fam === "flame_ft") {
    const segs: Seg[] = [{ t0: 0, t1: 0.12, a: "valveA" }];
    let t = 0.12;
    let i = 0;
    while (t + 0.38 <= T - E - 0.26) {
      segs.push({ t0: r3(t), t1: r3(t + 0.38), a: i % 2 ? "valveB" : "valveA", b: i % 2 ? "valveA" : "valveB" });
      t += 0.38;
      i++;
    }
    segs.push({ t0: r3(t), t1: r3(T - E), a: i % 2 ? "valveB" : "valveA" }, end);
    return segs;
  }
  if (fam === "flame_gt") {
    // the page's plan is timed for the torch's 3 s: scaled to T (a trained reload is shorter)
    const s = T / 3.0;
    const t = (x: number): number => r3(x * s);
    const segs: Seg[] = [{ t0: 0, t1: t(0.12), a: "twistA" }];
    for (let i = 0; i < 3; i++) segs.push({ t0: t(0.12 + i * 0.26), t1: t(0.12 + (i + 1) * 0.26), a: i % 2 ? "twistB" : "twistA", b: i % 2 ? "twistA" : "twistB" });
    segs.push({ t0: t(0.9), t1: t(1.38), a: "belt", item: "canister" });
    for (let i = 0; i < 4; i++) segs.push({ t0: t(1.38 + i * 0.32), t1: t(1.38 + (i + 1) * 0.32), a: i % 2 ? "twistB" : "twistA", b: i % 2 ? "twistA" : "twistB" });
    segs.push({ t0: t(1.38 + 4 * 0.32), t1: r3(T - E), a: "twistA" }, end);
    return segs;
  }
  // melee and the chainsaw have no reload: hold
  return [{ t0: 0, t1: T, a: holdKey(fam) }];
}

/** The key a family rests in. */
export const holdKey = (fam: Family): string => (fam === "machete" || fam === "axe" ? "guard" : "hold");
/** The key a swap lowers the weapon to (an existing reload key; families without one keep their hold). */
export const LOW_KEY: Readonly<Record<Family, string>> = { pistol: "chest", smg: "cant", rifle: "cant", machete: "guard", axe: "guard", chainsaw: "hold", flame_ft: "hold", flame_gt: "twistA", launcher: "open" };

/** Melee after a hit (s since the hit): the page's swing segments. */
function swingSegs(fam: "machete" | "axe", backhand: boolean, cycleS: number): Seg[] {
  if (fam === "axe") {
    const a = SWING.axe;
    return [{ t0: 0, t1: a.mid, a: "mid" }, { t0: a.mid, t1: a.end, a: "end" }, { t0: a.end, t1: a.back, a: "mid" }];
  }
  const m = SWING.machete;
  if (backhand) return [{ t0: 0, t1: m.back, a: "mid" }];
  return [{ t0: 0, t1: m.mid, a: "mid" }, { t0: m.mid, t1: cycleS, a: "end" }, { t0: cycleS, t1: r3(cycleS + m.mid), a: "mid" }];
}

/* ---------------- the clock the view keeps per player (fed from events) ---------------- */
export interface PoseClock {
  /** Last shot / swing (s, the scene clock), its weapon, and whether that swing was a machete backhand. */
  shotAt: number;
  shotWeapon: string;
  /** Review L8: the shot before (its kick may still be running). */
  prevShotAt: number;
  prevShotWeapon: string;
  backhand: boolean;
  /** Reload start (s) and its length (the event's `reloadS`: the training-adjusted time); 0 = none. */
  reloadAt: number;
  reloadS: number;
  reloadWeapon: string;
  /** Swap start (s), −∞ = none. */
  swapAt: number;
  /** Flame: on now, when it last came on, and when it last went off (Q1). */
  flameOn: boolean;
  flameAt: number;
  flameOffAt: number;
  /** Chainsaw running now, and when it started / stopped. */
  sawOn: boolean;
  sawAt: number;
  /** Revive started (s), −∞ = none. */
  reviveAt: number;
}
export function newPoseClock(): PoseClock {
  return { shotAt: -1e9, shotWeapon: "", prevShotAt: -1e9, prevShotWeapon: "", backhand: false, reloadAt: -1e9, reloadS: 0, reloadWeapon: "", swapAt: -1e9, flameOn: false, flameAt: -1e9, flameOffAt: -1e9, sawOn: false, sawAt: -1e9, reviveAt: -1e9 };
}
/** A shot / swing event: a machete swing within its cycle of a forehand is the backhand (page: chained swings). */
export function clockShot(c: PoseClock, weapon: string, nowS: number, rateHz: number): void {
  const cyc = 1 / Math.max(0.1, rateHz);
  c.backhand = weapon === "machete" && c.shotWeapon === "machete" && !c.backhand && nowS - c.shotAt < cyc + 0.05;
  c.prevShotAt = c.shotAt;
  c.prevShotWeapon = c.shotWeapon;
  c.shotAt = nowS;
  c.shotWeapon = weapon;
  if (c.reloadS > 0 && nowS > c.reloadAt) c.reloadS = 0; // firing ends a reload's pose
}
export function clockReload(c: PoseClock, weapon: string, reloadS: number, nowS: number): void {
  c.reloadAt = nowS;
  c.reloadS = reloadS;
  c.reloadWeapon = weapon;
}
export function clockReloadEnd(c: PoseClock): void {
  c.reloadS = 0;
}
export function clockSwap(c: PoseClock, nowS: number): void {
  c.swapAt = nowS;
  c.reloadS = 0; // swapping away cancels the reload
}
/**
 * WK-B: how far the shoes turn from the facing for travel angle `d` (rad, wrapped). Half the travel angle up to a
 * sideways step; past it the backwards half folds back (re-review R1-L2), so a backpedal keeps the toes on the facing
 * instead of flipping +90° ↔ −90° each time the aim crosses straight behind. `asin(sin d)` is the continuous fold:
 * equal to `d` for |d| ≤ π/2, `±π − d` beyond, 0 straight back — no jump at a strafe (±π/2) or a backpedal (±π).
 */
export function shoeTurn(d: number): number {
  return 0.5 * Math.asin(Math.max(-1, Math.min(1, Math.sin(d))));
}

/** Review L5: switch the reach side only once the reviver is clearly on the other side (±`SURV_POSE.reviveSideHyst` rad
 * past straight ahead or straight behind), so a reviver in front or behind never flips reach ↔ reachL. */
export function reviverSideOf(prev: number, a: number): number {
  const h = SURV_POSE.reviveSideHyst;
  if (prev > 0) return a < -h && a > -(Math.PI - h) ? -1 : 1;
  if (prev < 0) return a > h && a < Math.PI - h ? 1 : -1;
  return a < 0 ? -1 : 1;
}

/** The flame / the chainsaw state this frame (from `host.flames` / the saw cue): transitions are timed. */
export function clockFlame(c: PoseClock, on: boolean, nowS: number): void {
  if (on === c.flameOn) return;
  c.flameOn = on;
  if (on) c.flameAt = nowS;
  else c.flameOffAt = nowS;
}
export function clockSaw(c: PoseClock, on: boolean, nowS: number): void {
  if (on === c.sawOn) return;
  c.sawOn = on;
  c.sawAt = nowS;
}
export function clockRevive(c: PoseClock, reviving: boolean, nowS: number): void {
  if (!reviving) c.reviveAt = -1e9;
  else if (c.reviveAt < -1e8) c.reviveAt = nowS;
}
/**
 * Revived (Q5: straight to the holding pose). Review L4: a reload that began before going down keeps its pose for the
 * time it has left, as the sim keeps counting it while downed (the pose follows control).
 */
export function clockReset(c: PoseClock): void {
  c.swapAt = -1e9;
  c.shotAt = -1e9;
  c.backhand = false;
}

/* ---------------- the pose now ---------------- */
export interface PoseNow {
  fam: Family | "down";
  a: Key;
  b: Key | null;
  mix: number;
  tw: number;
  lean: number;
  hd: number;
  hx: number;
  wx: number;
  wy: number;
  wa: number;
  kick: number;
  item: Item | null;
  noCan: boolean;
  running: boolean;
}
export function newPoseNow(): PoseNow {
  const a = keyOf("pistol", "hold");
  return { fam: "pistol", a, b: null, mix: 0, tw: 0, lean: 0, hd: 0, hx: 0, wx: 0, wy: 0, wa: 0, kick: 0, item: null, noCan: false, running: false };
}
/** A kick's envelope `d` s after its shot (0–1): linear rise, quadratic fall (the page's `poseAt`). */
function kickEnv(rise: number, fall: number, d: number): number {
  if (d < 0) return 0;
  if (d < rise) return d / rise;
  const v = Math.max(0, 1 - (d - rise) / fall);
  return v * v;
}
const smooth = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Writes keys `a` (→ `b` by `mix`) of `fam` into `o` (twist, lean, head, weapon placement interpolated). */
function setKeys(o: PoseNow, fam: Family | "down", a: string, b: string | null, mix: number, hd = 0, item: Item | null = null): PoseNow {
  const ka = keyOf(fam, a);
  const kb = b ? keyOf(fam, b) : null;
  const m = kb ? mix : 0;
  o.fam = fam;
  o.a = ka;
  o.b = kb;
  o.mix = m;
  const k2 = kb ?? ka;
  o.tw = lerp(ka.tw, k2.tw, m);
  o.lean = lerp(ka.lean, k2.lean, m);
  o.hd = lerp(ka.hd, k2.hd, m) + hd;
  o.hx = lerp(ka.hx, k2.hx, m);
  o.wx = lerp(ka.w.x, k2.w.x, m);
  o.wy = lerp(ka.w.y, k2.w.y, m);
  o.wa = lerp(ka.w.a, k2.w.a, m);
  o.kick = 0;
  o.item = item;
  o.noCan = (m < 0.5 ? ka : k2).noCan === true;
  o.running = false;
  return o;
}
function evalSegs(o: PoseNow, fam: Family | "down", segs: readonly Seg[], t: number): PoseNow {
  let s = segs[segs.length - 1] as Seg;
  for (let i = 0; i < segs.length; i++) {
    const x = segs[i] as Seg;
    if (t >= x.t0 && t < x.t1) {
      s = x;
      break;
    }
  }
  const m = s.b ? smooth((t - s.t0) / Math.max(1e-6, s.t1 - s.t0)) : 0;
  return setKeys(o, fam, s.a, s.b ?? null, m, s.hd ?? 0, s.item ?? null);
}

/** Review M2: plans cached by numbers in nested maps (no key string per frame). */
const reloadCache = new Map<string, Map<number, Seg[]>>();
const swingCache = new Map<number, Seg[]>();
export function cachedReload(w: string, T: number, st: PoseWeaponStats | undefined): Seg[] {
  let byT = reloadCache.get(w);
  if (!byT) {
    byT = new Map();
    reloadCache.set(w, byT);
  }
  const k = Math.round(T * 1000) * 1000 + Math.min(999, st?.magazine ?? 0);
  let s = byT.get(k);
  if (!s) {
    s = reloadSegs(w, T, st);
    byT.set(k, s);
  }
  return s;
}
export function cachedSwing(fam: "machete" | "axe", back: boolean, cyc: number): Seg[] {
  const k = Math.round(cyc * 1000) * 4 + (fam === "axe" ? 2 : 0) + (back ? 1 : 0);
  let s = swingCache.get(k);
  if (!s) {
    s = swingSegs(fam, back, cyc);
    swingCache.set(k, s);
  }
  return s;
}

/** What the view knows this frame. */
export interface PoseInput {
  readonly weapon: string;
  readonly status: "alive" | "downed" | "out";
  readonly nowS: number;
  /** The scene clock in ms (the downed wave rides the ring's pulse, which uses it). */
  readonly timeMs: number;
  readonly stats: PoseWeaponStats | undefined;
  readonly swapS: number;
  readonly downedLeftS: number;
  /** A reviver: −1 on the left, +1 on the right, 0 none; and their angle from the facing (rad). */
  readonly reviverSide: number;
  readonly reviverAngle: number;
  readonly pulsePeriodS: number;
}

/**
 * The pose now (the page's `poseAt` on the game's state). Priority: downed (revive reach, late slump, wave) > swap >
 * reload > fire / swing > the hold. The chainsaw cuts while running; a flame weapon turns the head while burning (Q1).
 */
export function poseAt(c: PoseClock, i: PoseInput, o: PoseNow): PoseNow {
  if (i.status === "downed") {
    if (i.reviverSide !== 0) {
      const id = i.reviverSide < 0 ? "reachL" : "reach";
      const t = i.nowS - c.reviveAt;
      setKeys(o, "down", t < SURV_POSE.reachInS ? "waveA" : id, t < SURV_POSE.reachInS ? id : null, smooth(t / SURV_POSE.reachInS));
      o.hd = Math.max(-SURV_POSE.reviveHeadMax, Math.min(SURV_POSE.reviveHeadMax, i.reviverAngle));
      return o;
    }
    const waveS = SURV_POSE.wavePulses * i.pulsePeriodS;
    const ph = i.timeMs / 1000 / waveS;
    const n = Math.floor(ph);
    const f = ph - n;
    const odd = n % 2 !== 0;
    if (i.downedLeftS <= SURV_POSE.lateS) {
      // weak = dim: the last wave slows and the arm falls to the lap
      const t = SURV_POSE.lateS - i.downedLeftS;
      if (t < 1.6) return setKeys(o, "down", "waveA", "waveB", smooth(t / 1.6));
      if (t < 3.2) return setKeys(o, "down", "waveB", "slump", smooth((t - 1.6) / 1.6));
      return setKeys(o, "down", "slump", null, 0);
    }
    return setKeys(o, "down", odd ? "waveB" : "waveA", odd ? "waveA" : "waveB", smooth(f));
  }
  const w = i.weapon;
  const fam = familyOf(w);
  const hold = holdKey(fam);
  const rate = i.stats?.rateHz ?? 1;
  const cyc = 1 / Math.max(0.1, rate);
  const tSwap = i.nowS - c.swapAt;
  if (tSwap >= 0 && tSwap < i.swapS) return setKeys(o, fam, LOW_KEY[fam], null, 0);
  const tRel = i.nowS - c.reloadAt;
  if (c.reloadS > 0 && c.reloadWeapon === w && tRel >= 0 && tRel < c.reloadS) return evalSegs(o, fam, cachedReload(w, c.reloadS, i.stats), tRel);
  const tShot = c.shotWeapon === w ? i.nowS - c.shotAt : 1e9;
  if (fam === "machete" || fam === "axe") {
    // review M2: the swing plan is looked up only while a swing can still be playing (idle holders build nothing)
    if (tShot >= 0 && tShot < cyc + SWING.axe.back) {
      const segs = cachedSwing(fam, c.backhand, cyc);
      if (tShot < (segs[segs.length - 1] as Seg).t1) return evalSegs(o, fam, segs, tShot);
    }
    return setKeys(o, fam, hold, null, 0);
  }
  if (fam === "chainsaw") {
    // ease into the cut and out of it (the page's 80 ms crossfades: the hands stay on the saw)
    const t = i.nowS - c.sawAt;
    const e = SURV_POSE.sawEaseS;
    const m = c.sawOn ? smooth(t / e) : 1 - smooth(t / e);
    setKeys(o, fam, "hold", "cut", m);
    o.running = c.sawOn;
    return o;
  }
  const cycle = CYCLE_KEY[w];
  if (cycle && tShot >= cycle.t0 && tShot < cycle.t1) setKeys(o, fam, cycle.key, null, 0);
  else setKeys(o, fam, hold, null, 0);
  const kd = KICKS[w];
  if (kd && tShot >= 0) {
    // review L8: the largest of the kicks still running (the page's max): this shot's and the one before it
    const e = Math.max(kickEnv(kd.rise, kd.fall, tShot), c.prevShotWeapon === w ? kickEnv(kd.rise, kd.fall, i.nowS - c.prevShotAt) : 0);
    o.kick = kd.amp * e;
    o.tw += kd.tw * e;
  }
  if (fam === "flame_ft" || fam === "flame_gt") {
    const burning = c.flameOn || i.nowS - c.flameOffAt < SURV_POSE.flameHoldS;
    if (burning) o.hd += SURV_POSE.flameHead;
    if (c.flameOn) o.kick = SURV_POSE.flameBrace * smooth((i.nowS - c.flameAt) / SURV_POSE.flameBraceRiseS);
  }
  o.hx -= o.kick * SURV_POSE.headKick;
  return o;
}
