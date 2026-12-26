import { offSplit } from "./split/offSplit";
import * as Phaser from "phaser";
import {
  BOSS_TARGET,
  NO_TARGET,
  TICK_DT_S,
  beginSmartTurrets,
  buildingCentreX,
  buildingCentreY,
  buildingStats,
  footprint,
  leadAim,
  smartTarget,
  turretStats,
  type Box,
  type Building,
  type SimEvent,
  type TurretStats,
  type World,
  isLyingState,
} from "@topdown/shared";
import type { DropSource } from "./BuildingView";
import { barFraction } from "./buildingLook";
import { cityBakesBusy } from "./city/bakesBusy";
import { POWER, type PowerLook } from "./powerLook";
import { TURRET_PX_PER_M } from "./city/turretBoxes";
import { ensureTurretArt, pumpTurretArt, requestTurretSheet, turretSheetReady } from "./city/turretBake";
import { MOUNT, STACK } from "./city/turretDraw";
import { PLAIN_KEY, PLAIN_SCALE, TURRET_ANGLES, lookSheet, partSheet, plainFrame, smartSheet, turretSheetSpec, type TurretPic, type TurretSheetCode } from "./city/turretFrames";
import { fxLow, glowK } from "./fx/fxQuality";
import { Bands, Brass, Chips } from "./TurretLooseParts";
import {
  TURRET,
  UPGRADE_S,
  c01,
  ease,
  flicker,
  kickAt,
  lookOf,
  partOf,
  piecesAt,
  placeLight,
  tryTurn,
  turnX,
  turnY,
  upgradeArm,
  upgradeLift,
  upgradeLight,
  upgradeLook,
  watchTurn,
  wrap,
  wreckAlpha,
  type Hurt,
  type LookId,
  type PartId,
  type Pieces,
} from "./turretPlan";

/** Above the barricades (3) and their cracks, below zombies (≥ 5). Turrets can't overlap much: the later one lies over. */
const FOOT_DEPTH = 3.07; // under the owner's tab (3.25: `PlaceFxView`); the owner's dot lies over the whole turret (4.9)
const TOP_DEPTH = 4;
const SLOT_DEPTH = 0.008;
const SLOTS = 100;
const WRECK_DEPTH = 3.4;
/** A picture's px to metres. */
const PIC_SCALE = 1 / TURRET_PX_PER_M;
const TAU = Math.PI * 2;
const STEP = TAU / TURRET_ANGLES;
/** Drawn when its middle is this near the camera's view (m): the turret, its brass and its light. */
const SEEN_MARGIN_M = 1.8;
/** After a shot along another line than the view's own guess, the shot's line is kept this long (s). */
const TRUST_SHOT_S = 0.35;
const TRUST_SHOT_RAD = 0.2;
/** `Building.aim` before the first shot points right: a turret starts there. */
const NEVER = -1e9;
const MAX_WRECKS = 12;
/** Story 15.6: how bright a turret without power is (main session's choice 23: the page's sketch has a lamp, a plain turret has none). */
const OFF_SHADE = 0.55;
/** Online: older than this (s), it happened while the tab slept: its result is shown, not the moment. */
const FRESH_S = 0.5;
/** Every so many frames the city's own bakes are looked at; quiet twice in a row: time for the basic looks. */
const QUIET_EVERY = 30;
/** Sprites of one turret: foot, two of gun and cover, bracket, cable, part, light. */
const I_BASE = 0, I_GUN = 1, I_MOUNT = 2, I_ARM = 3, I_CABLE = 4, I_PART = 5, I_GLOW = 6, IMAGES = 7;

/** What the view needs to know besides the World (all optional: tests). */
export interface TurretContext {
  /** The drawn tick (`SimHost.renderTick`). */
  tick: number;
  drops: DropSource | null;
  nowMs: number;
  /** The type being placed (null: none): its pictures are baked ahead. */
  placing: string | null;
}

interface Slot {
  id: number;
  smart: boolean;
  look: LookId;
  part: PartId;
  x: number;
  y: number;
  /** Where gun and part point (rad). */
  gun: number;
  brain: number;
  aimX: number;
  aimY: number;
  shotAt: number;
  trustUntil: number;
  trusting: boolean;
  /** The part's turn: from where, since when, how long. */
  turnFrom: number;
  turnAt: number;
  turnS: number;
  /** The zombie it watches (slot and generation; `BOSS_TARGET`, `NO_TARGET`), whether the gun reaches it, where it is, and the gun's line to it. */
  target: number;
  gen: number;
  inRange: boolean;
  tx: number;
  ty: number;
  lead: number;
  light: number;
  frac: number;
  hurt: Hurt;
  /** Story 15.6: how bright it is drawn (0 to 255). */
  shade: number;
  hp: number;
  stepAt: number;
  joltAt: number;
  joltX: number;
  joltY: number;
  placedAt: number;
  upgradedAt: number;
  readonly imgs: (Phaser.GameObjects.Image | null)[];
  /** Per image: the picture shown. */
  readonly shown: (TurretPic | string | null)[];
  brass: Brass | null;
}
interface Wreck {
  at: number;
  x: number;
  y: number;
  gun: number;
  look: LookId;
  part: PartId;
  smart: boolean;
  readonly imgs: Phaser.GameObjects.Image[];
}
/** What `smartTarget` reads of a building, so the view can keep its own "current target" online too. */
type Watcher = Pick<Building, "minX" | "minY" | "maxX" | "maxY" | "targetZombie" | "targetGen">;

/**
 * Stories 3.6, 14.6: the turrets, as the approved plan draws them (`docs/art/14-6/plan.html`; its numbers in `turretPlan.ts`). A turret
 * is a stack of pictures: the foot, and what turns (one picture per 15 degrees, lit there; the rest is turned): gun, lid or shield,
 * and on a smart one bracket, cable, camera or dish with its light. The health bar is `BuildingView`'s.
 *
 * Only a view: `Building.aimX/aimY` (solo: the World's; online: set from `turret.fired`) is the line of the last shot, and the gun is on
 * it in the very frame it is known. Between shots a smart turret's part, then its gun, turn to the zombie the same rules would choose
 * now (`smartTarget` on the drawn World). No allocation per frame; turrets off screen cost next to nothing.
 */
export class TurretView {
  private readonly slots: Slot[] = [];
  private n = 0;
  private readonly wrecks: Wreck[] = [];
  private nextWreck = 0;
  private readonly chips: Chips;
  private readonly bands: Bands;
  /** Stops while a solo run is paused. */
  private clock = 0;
  private shownTick = -1;
  private quiet = 0;
  private quietFrame = 0;
  private basicsAsked = false;
  /** `building.placed` / `upgraded` of a turret the list doesn't show yet. */
  private readonly early = new Map<number, { placed: number; upgraded: number }>();
  private readonly far = new Map<string, TurretStats>();
  private readonly pieces: Pieces = { gap: 0, gx: 0, gy: 0, ga: 0, px: 0, py: 0, pa: 0 };
  private readonly watcher: Watcher = { minX: 0, minY: 0, maxX: 0, maxY: 0, targetZombie: NO_TARGET, targetGen: 0 };
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly brassCap: number;
  private readonly chipCount: number;
  private readonly specs = turretSheetSpec;

  /** Story 15.6: which turrets a Lineman switched off, and how dark they are (`LinemanView`). */
  power: PowerLook | null = null;

  constructor(private readonly scene: Phaser.Scene, low = fxLow()) {
    ensureTurretArt(scene);
    this.chips = new Chips(scene);
    this.bands = new Bands(scene);
    this.brassCap = low ? TURRET.brass.max / 2 : TURRET.brass.max;
    this.chipCount = low ? Math.ceil(TURRET.hurt.chips / 2) : TURRET.hurt.chips;
  }

  /* ------------------------------------------------------------------ events */

  /** Before `update`, in the frame they happen. */
  handle(e: SimEvent, world: Readonly<World>): void {
    if ((e.type === "building.upgraded" || e.type === "building.repaired" || e.type === "building.destroyed" || e.type === "building.placed") && (e.ageS ?? 0) >= FRESH_S) {
      const s = this.slotOf(e.buildingId);
      if (s && e.type === "building.upgraded" && turretStats(world.balance, e.toType)?.smart) { // smart already, no show
        s.smart = true;
        s.upgradedAt = NEVER;
      }
      return;
    }
    switch (e.type) {
      case "turret.fired": {
        const s = this.slotOf(e.buildingId);
        if (s && Number.isFinite(e.x)) this.fired(s, e.dirX, e.dirY);
        return;
      }
      case "building.placed":
        if (turretStats(world.balance, e.buildingType)) this.stamp(e.buildingId, "placed", this.clock - (e.ageS ?? 0));
        return;
      case "building.moved":
        if (turretStats(world.balance, e.buildingType)) this.stamp(e.buildingId, "placed", this.clock);
        return;
      case "building.upgraded":
        if (turretStats(world.balance, e.toType)?.smart) {
          this.stamp(e.buildingId, "upgraded", this.clock);
          this.bands.show(this.clock, e.x, e.y, false);
        }
        return;
      case "building.repaired":
        if (this.slotOf(e.buildingId)) this.bands.show(this.clock, e.x, e.y, true);
        return;
      case "building.destroyed":
        this.broke(e, world);
        return;
    }
  }

  private slotOf(id: number): Slot | null {
    for (let i = 0; i < this.n; i++) if ((this.slots[i] as Slot).id === id) return this.slots[i] as Slot;
    return null;
  }
  private stamp(id: number, what: "placed" | "upgraded", at: number): void {
    const s = this.slotOf(id);
    if (!s) {
      const o = this.early.get(id) ?? { placed: NEVER, upgraded: NEVER };
      o[what] = at;
      this.early.set(id, o);
    } else if (what === "placed") s.placedAt = at;
    else if (at - s.upgradedAt > UPGRADE_S) s.upgradedAt = at; // else: the list showed the new type first, it plays already
  }
  /** The shot leaves along the barrel: the gun is on its line at once. */
  private fired(s: Slot, dx: number, dy: number): void {
    const a = Math.atan2(dy, dx);
    s.shotAt = this.clock;
    s.aimX = dx;
    s.aimY = dy;
    this.toShot(s, a);
    if (!s.brass) s.brass = new Brass(this.scene, this.brassCap);
    s.brass.add(this.clock, a);
  }
  private toShot(s: Slot, a: number): void {
    s.gun = a;
    s.placedAt = Math.min(s.placedAt, this.clock - 9); // a shot cuts the first try short
    // the rules saw something else than this view (a moment earlier or later): the shot is right
    if (s.target === NO_TARGET || !s.inRange || Math.abs(wrap(a - s.lead)) > TRUST_SHOT_RAD) s.trustUntil = this.clock + TRUST_SHOT_S;
  }

  private broke(e: Extract<SimEvent, { type: "building.destroyed" }>, world: Readonly<World>): void {
    const stats = buildingStats(world.balance, e.buildingType);
    if (!stats?.turret) return;
    const b = footprint(stats, e.gx, e.gy, (e.rot & 3) as 0 | 1 | 2 | 3, this.box);
    let w = this.wrecks[this.nextWreck];
    if (!w) {
      const imgs: Phaser.GameObjects.Image[] = [];
      for (let i = 0; i < 6; i++) imgs.push(this.scene.add.image(0, 0, PLAIN_KEY, plainFrame(0, 0)).setVisible(false));
      w = this.wrecks[this.nextWreck] = { at: 0, x: 0, y: 0, gun: 0, look: 0, part: 0, smart: false, imgs };
    }
    w.at = this.clock;
    w.x = (b.minX + b.maxX) / 2;
    w.y = (b.minY + b.maxY) / 2;
    w.look = lookOf(e.buildingId);
    w.part = partOf(e.buildingId);
    w.smart = stats.turret.smart !== undefined;
    w.gun = 0;
    // its last line: the slot is still there, or was let go of a moment ago (online the list is ahead of the events)
    for (const s of this.slots) if (s.id === e.buildingId || s.id === -e.buildingId) w.gun = s.gun;
    this.layWreck(w, this.nextWreck);
    this.nextWreck = (this.nextWreck + 1) % MAX_WRECKS;
  }

  /* ------------------------------------------------------------------ frame */

  update(world: Readonly<World>, frameDtS: number, ctx: Readonly<TurretContext> | null = null): void {
    const dt = Math.max(0, frameDtS);
    this.clock += dt;
    this.bakeAhead(world, ctx);
    const list = world.buildings.list;
    const tick = Math.floor(ctx?.tick ?? this.shownTick + 1); // online it moves every frame; NaN before the first state
    const think = tick !== this.shownTick && !Number.isNaN(tick) && world.run.phase === "wave";
    this.shownTick = tick;
    if (think) beginSmartTurrets(world);
    const view = this.scene.cameras?.main?.worldView;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i] as Building;
      const t = turretStats(world.balance, b.type);
      if (!t) continue;
      const s = this.take(n, b, t.smart !== undefined);
      n++;
      const seen = !view || view.width <= 0 || (s.x > view.x - SEEN_MARGIN_M && s.x < view.right + SEEN_MARGIN_M && s.y > view.y - SEEN_MARGIN_M && s.y < view.bottom + SEEN_MARGIN_M && !offSplit(s.x, s.y, SEEN_MARGIN_M));
      this.health(s, b, world, seen);
      const ax = b.aimX;
      const ay = b.aimY;
      if (ax !== s.aimX || ay !== s.aimY) { // a shot no event told of (a tab that slept): the line is right all the same
        s.aimX = ax;
        s.aimY = ay;
        this.toShot(s, Math.atan2(ay, ax));
      }
      if (s.smart) {
        const off = b.off !== null; // Story 15.6: it watches nobody, and its camera or dish stands still
        if (world.run.phase !== "wave" || off) this.watch(s, NO_TARGET, false);
        else if (think && seen) this.choose(world, b, t, s);
        this.follow(world, s);
        if (off) this.turnAnew(s, TURRET.part.calmS);
        else this.turnPart(s, dt);
      }
      s.brass?.update(this.clock, s.x, s.y, seen);
      if (seen) this.draw(s, n - 1, dt, ctx?.drops?.dropOf(b.id, ctx.nowMs) ?? 0);
      else this.hide(s);
    }
    for (let i = n; i < this.n; i++) this.release(this.slots[i] as Slot);
    this.n = n;
    this.chips.update(this.clock);
    this.bands.update(this.clock);
    for (const w of this.wrecks) if (w.at > NEVER) this.drawWreck(w);
    if (this.early.size > 0) for (const [id, o] of this.early) if (this.clock - Math.max(o.placed, o.upgraded) > 2) this.early.delete(id);
    pumpTurretArt();
  }

  /** The slot at place `i` for building `b`: slots keep to their building while the list only grows; else they change places. */
  private take(i: number, b: Building, smart: boolean): Slot {
    let s = this.slots[i];
    if (!s || s.id !== b.id) {
      let at = -1;
      for (let k = i + 1; k < this.n; k++) if ((this.slots[k] as Slot).id === b.id) at = k;
      if (at < 0) { // new: a free slot, the one here if nobody has it any more
        for (at = Math.max(i, this.n); at < this.slots.length && (this.slots[at] as Slot).id > 0; at++);
        if (at >= this.slots.length) this.slots.push(newSlot());
        this.start(this.slots[at] as Slot, b, smart);
        if (at >= this.n) this.n = at + 1;
      }
      const o = this.slots[at] as Slot;
      this.slots[at] = this.slots[i] as Slot;
      this.slots[i] = o;
      s = o;
    }
    if (smart !== s.smart) {
      s.smart = smart;
      if (smart && this.clock - s.upgradedAt > UPGRADE_S) s.upgradedAt = this.clock;
    }
    s.x = buildingCentreX(b);
    s.y = buildingCentreY(b);
    return s;
  }
  private start(s: Slot, b: Building, smart: boolean): void {
    const early = this.early.get(b.id);
    this.early.delete(b.id);
    s.id = b.id;
    s.smart = smart;
    s.look = lookOf(b.id);
    s.part = partOf(b.id);
    s.gun = s.lead = Math.atan2(b.aimY, b.aimX);
    s.aimX = b.aimX;
    s.aimY = b.aimY;
    s.brain = s.turnFrom = s.gun;
    s.target = NO_TARGET;
    s.inRange = s.trusting = false;
    s.light = 0;
    s.shotAt = s.trustUntil = s.turnAt = s.stepAt = s.joltAt = NEVER;
    s.placedAt = early?.placed ?? NEVER;
    s.upgradedAt = early?.upgraded ?? NEVER;
    s.hp = b.hp;
    s.frac = -1;
    s.hurt = hurtOf(barFraction(b));
  }
  private release(s: Slot): void {
    this.hide(s);
    s.brass?.clear();
    s.id = -Math.abs(s.id); // remembered for a `building.destroyed` that comes after
  }
  private hide(s: Slot): void {
    for (const i of s.imgs) if (i?.visible) i.setVisible(false);
  }

  private health(s: Slot, b: Building, world: Readonly<World>, seen: boolean): void {
    if (b.hp === s.hp && s.frac >= 0) return;
    if (b.hp < s.hp && seen) this.bitten(s, world);
    s.hp = b.hp;
    s.frac = barFraction(b); // as the bar's: picture and bar change together
    const h = hurtOf(s.frac);
    if (h > s.hurt) {
      s.stepAt = this.clock;
      if (seen) this.chips.burst(this.clock, s.x, s.y, this.chipCount, s.id * 7 + h);
    }
    s.hurt = h;
  }
  /** A small shake, away from the nearest zombie. */
  private bitten(s: Slot, world: Readonly<World>): void {
    const z = world.zombies;
    let best = Infinity;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (isLyingState(z.state[id] as number)) continue; // Story 15.2
      const x = s.x - (z.x[id] as number);
      const y = s.y - (z.y[id] as number);
      const d = x * x + y * y;
      if (d < best) { best = d; dx = x; dy = y; }
    }
    const d = Math.sqrt(best);
    if (!(d > 0.01 && d < 4)) return;
    s.joltAt = this.clock;
    s.joltX = dx / d;
    s.joltY = dy / d;
  }

  /* ------------------------------------------------------------------ the smart part */

  /** Once per drawn tick: whom the rules would choose now; with nobody in range, whom they would choose out to 12 m. */
  private choose(world: Readonly<World>, b: Building, t: Readonly<TurretStats>, s: Slot): void {
    if (!t.smart) return;
    const w = this.watcher;
    w.minX = b.minX; w.minY = b.minY; w.maxX = b.maxX; w.maxY = b.maxY;
    const known = b.targetZombie !== NO_TARGET; // solo: the World's own
    w.targetZombie = known ? b.targetZombie : s.target;
    w.targetGen = known ? b.targetGen : s.gen;
    let id = smartTarget(world, w as Building, t, t.smart, s.x, s.y, TICK_DT_S);
    const near = id !== NO_TARGET;
    if (!near) {
      let f = this.far.get(b.type);
      if (!f || f.damage !== t.damage) this.far.set(b.type, (f = { ...t, rangeM: Math.max(t.rangeM, TURRET.part.followM) }));
      id = smartTarget(world, w as Building, f, t.smart, s.x, s.y, TICK_DT_S);
    }
    this.watch(s, id, near, id >= 0 ? (world.zombies.generation[id] as number) : 0);
    if (id === NO_TARGET) return;
    this.aimAt(world, t, s, id);
    if (near && Math.abs(wrap(s.lead - s.gun)) <= TRUST_SHOT_RAD) s.trustUntil = Math.min(s.trustUntil, this.clock); // rules and view agree again
  }
  private aimAt(world: Readonly<World>, t: Readonly<TurretStats>, s: Slot, id: number): void {
    const boss = id === BOSS_TARGET;
    const z = world.zombies;
    const x = boss ? world.boss.x : (z.x[id] as number);
    const y = boss ? world.boss.y : (z.y[id] as number);
    s.lead = Math.atan2(y - s.y, x - s.x);
    if (boss) return;
    const aim = leadAim(t, s.x, s.y, x, y, z.prevX[id] as number, z.prevY[id] as number, TICK_DT_S);
    if (aim.lenM > 0.01) s.lead = Math.atan2(aim.y, aim.x);
  }
  private watch(s: Slot, target: number, inRange: boolean, gen = 0): void {
    s.inRange = inRange;
    if (target === s.target && gen === s.gen) return;
    s.target = target;
    s.gen = gen;
    this.turnAnew(s, target === NO_TARGET ? TURRET.part.calmS : TURRET.part.turnS);
  }
  private turnAnew(s: Slot, seconds: number): void {
    s.turnFrom = s.brain;
    s.turnAt = this.clock;
    s.turnS = seconds;
  }
  private follow(world: Readonly<World>, s: Slot): void {
    if (s.target === NO_TARGET) return;
    if (s.target === BOSS_TARGET) { s.tx = world.boss.x; s.ty = world.boss.y; return; }
    s.tx = world.zombies.x[s.target] as number;
    s.ty = world.zombies.y[s.target] as number;
  }
  private turnPart(s: Slot, dt: number): void {
    const now = this.clock;
    const trusting = now < s.trustUntil;
    if (trusting !== s.trusting) {
      s.trusting = trusting;
      this.turnAnew(s, trusting || s.target !== NO_TARGET ? TURRET.part.turnS : TURRET.part.calmS);
    }
    let to: number;
    if (trusting) to = s.gun; // it looks where the gun shoots
    else if (s.target !== NO_TARGET) to = Math.atan2(s.ty - s.y, s.tx - s.x);
    else to = s.gun + watchTurn(s.part, now + (s.id % 17) * 0.71);
    const up = now - s.upgradedAt;
    if (up < UPGRADE_S && s.target === NO_TARGET) {
      s.brain = s.turnFrom = s.gun + upgradeLook(up);
      s.turnAt = s.upgradedAt + TURRET.upgrade.endS;
      s.turnS = TURRET.part.calmS;
      if (up >= TURRET.upgrade.endS) s.brain = s.turnFrom + wrap(to - s.turnFrom) * ease((now - s.turnAt) / s.turnS);
    } else s.brain = s.turnFrom + wrap(to - s.turnFrom) * ease((now - s.turnAt) / s.turnS);
    // the gun comes after the part, while it reloads
    if (!trusting && s.target !== NO_TARGET && s.inRange && now - s.turnAt >= TURRET.part.turnS) s.gun += wrap(s.lead - s.gun) * (1 - Math.exp(-TURRET.gunTurnRate * dt));
  }
  private lightOf(s: Slot, dt: number): number {
    const L = TURRET.light;
    const now = this.clock;
    const up = now - s.upgradedAt;
    const goal = s.hurt === 2 ? L.bad : s.inRange || now < s.trustUntil || now - s.shotAt < TRUST_SHOT_S ? L.chosen : L.watch;
    if (up < UPGRADE_S) return (s.light = upgradeLight(up));
    s.light = s.light < goal ? Math.min(goal, s.light + dt / L.riseS) : Math.max(goal, s.light - (dt / L.fallS) * (L.chosen - L.watch));
    const down = now - s.placedAt - TURRET.place.dropS;
    return s.light * flicker(now - s.stepAt, TURRET.hurt.flickS) * (down < 1 ? placeLight(down) : 1);
  }

  /* ------------------------------------------------------------------ drawing */

  /** The sheet to show: the wanted one, or while it is baked the nearest that is in (null: none, the plain turret). */
  private sheet(want: TurretSheetCode, less: TurretSheetCode, least: TurretSheetCode): TurretSheetCode | null {
    if (turretSheetReady(want)) return want;
    if (turretSheetReady(less)) return less;
    return turretSheetReady(least) ? least : null;
  }

  private draw(s: Slot, slot: number, dt: number, liftM: number): void {
    const now = this.clock;
    const j = TURRET.hurt.jolt * (1 - ease((now - s.joltAt) / TURRET.hurt.joltS));
    const x = s.x + s.joltX * j;
    const y = s.y + s.joltY * j - liftM;
    const down = now - s.placedAt - TURRET.place.dropS;
    const level = this.power?.level(s.id) ?? 1;
    const p = this.power;
    const risen = now - s.shotAt < POWER.riseS && p?.isOff(s.id) === false; // Story 15.6 (review F3): it has fired since it came back
    const gun = (down < 1 ? s.gun + tryTurn(down) : s.gun) + (p && !risen ? POWER.sinkRad * p.sunk(s.id) : 0);
    this.dim(s, level);
    const kick = kickAt(now - s.shotAt);
    const kx = x - Math.cos(gun) * kick;
    const ky = y - Math.sin(gun) * kick;
    const less = s.hurt === 2 ? 1 : 0;
    const code = this.sheet(lookSheet(s.look, s.hurt), lookSheet(s.look, less), lookSheet(s.look, 0));
    const whole = turretSheetReady(lookSheet(s.look, 0));
    const top = TOP_DEPTH + (slot % SLOTS) * SLOT_DEPTH;
    const foot = FOOT_DEPTH + (slot % SLOTS) * 0.001;
    if (code && whole) {
      const L = this.specs(code).layers;
      this.put(s, I_BASE, code, L.base as readonly TurretPic[], 0, x, y, foot);
      this.put(s, I_MOUNT, code, L.mount as readonly TurretPic[], gun, x, y, top + this.over(s.look, "mount"));
      const g0 = lookSheet(s.look, 0);
      this.put(s, I_GUN, g0, this.specs(g0).layers.gun as readonly TurretPic[], gun, kx, ky, top + this.over(s.look, "gun"));
    } else {
      this.plain(s, I_BASE, s.look, 0, 0, x, y, foot);
      this.plain(s, I_MOUNT, s.look, 1, gun, kx, ky, top + 0.001);
      this.off(s, I_GUN);
    }
    if (!s.smart) {
      for (let i = I_ARM; i < IMAGES; i++) this.off(s, i);
      return;
    }
    const up = now - s.upgradedAt;
    const fresh = up < UPGRADE_S;
    const arm = fresh ? upgradeArm(up) : 1;
    const pin = turnX(gun, MOUNT[0], MOUNT[1]);
    const piny = turnY(gun, MOUNT[0], MOUNT[1]);
    if (arm > 0) { // it slides out from where it is bolted
      const k = 1 - arm;
      const ax = x + (turnX(gun, -0.08, -0.08) - pin) * k;
      const ay = y + (turnY(gun, -0.08, -0.08) - piny) * k;
      const ss = smartSheet(s.look);
      if (turretSheetReady(ss) && whole) {
        const L = this.specs(ss).layers;
        this.put(s, I_ARM, ss, L.arm as readonly TurretPic[], gun, ax, ay, top + this.over(s.look, "arm"));
        if (!fresh || up >= TURRET.upgrade.plugS) this.put(s, I_CABLE, ss, L.cable as readonly TurretPic[], gun, x, y, top + this.over(s.look, "cable"));
        else this.off(s, I_CABLE);
      } else {
        this.plain(s, I_ARM, s.look, 2, gun, ax, ay, top + 0.0025);
        this.off(s, I_CABLE);
      }
      (s.imgs[I_ARM] as Phaser.GameObjects.Image).setAlpha(c01(arm * 3));
    } else {
      this.off(s, I_ARM);
      this.off(s, I_CABLE);
    }
    const lift = fresh ? upgradeLift(up) : 0;
    const light = this.lightOf(s, dt) * level;
    if (lift < 0) {
      this.off(s, I_PART);
      this.off(s, I_GLOW);
      return;
    }
    const pc = this.sheet(partSheet(s.part, s.hurt), partSheet(s.part, less), partSheet(s.part, 0));
    if (!pc) {
      this.plain(s, I_PART, s.part, 3, s.brain, x + pin, y + piny - lift, top + 0.006);
      this.off(s, I_GLOW);
      return;
    }
    this.put(s, I_PART, pc, this.specs(pc).layers.part as readonly TurretPic[], s.brain, x + pin, y + piny - lift, top + 0.006);
    const gc = pc[1] === "1" ? partSheet(s.part, 0) : pc;
    if (light <= 0 || !turretSheetReady(gc)) this.off(s, I_GLOW);
    else {
      this.put(s, I_GLOW, gc, this.specs(gc).layers.glow as readonly TurretPic[], 0, x + pin, y + piny - lift, top + 0.007);
      // light has no light side: one picture, turned freely. The glow setting dims it, but the lamp itself says who is chosen
      (s.imgs[I_GLOW] as Phaser.GameObjects.Image).setRotation(s.brain).setAlpha(light * (0.5 + 0.5 * glowK()));
    }
  }
  /** Story 15.6: a turret without power is dull, all of it (a plain one has no lamp to go out). */
  private dim(s: Slot, level: number): void {
    const c = Math.round(255 * (OFF_SHADE + (1 - OFF_SHADE) * level));
    if (c === s.shade) return;
    s.shade = c;
    for (let i = 0; i < IMAGES; i++) this.tint(s, i);
  }
  private tint(s: Slot, i: number): void {
    const img = s.imgs[i];
    if (!img || i === I_GLOW) return;
    if (s.shade >= 255) img.clearTint();
    else img.setTint(s.shade * 0x10101).setTintMode(Phaser.TintModes.MULTIPLY);
  }
  /** What lies on what, per look (`STACK`). */
  private over(look: LookId, layer: "gun" | "mount" | "arm" | "cable"): number {
    return STACK[look].indexOf(layer) * 0.001;
  }
  private image(s: Slot, i: number, depth: number): Phaser.GameObjects.Image {
    let img = s.imgs[i];
    if (!img) {
      img = this.scene.add.image(0, 0, PLAIN_KEY, plainFrame(0, 0));
      if (i === I_GLOW) img.setBlendMode(Phaser.BlendModes.ADD);
      s.imgs[i] = img;
      s.shown[i] = null;
      if (s.shade < 255) this.tint(s, i);
    }
    if (img.depth !== depth) img.setDepth(depth);
    if (!img.visible) img.setVisible(true);
    return img;
  }
  /** The picture nearest to angle `a`, its middle at (x, y); the last few degrees turn the picture itself. */
  private put(s: Slot, i: number, code: TurretSheetCode, pics: readonly TurretPic[], a: number, x: number, y: number, depth: number): void {
    const img = this.image(s, i, depth);
    const k = Math.round(a / STEP);
    const pic = pics[pics.length === 1 ? 0 : ((k % TURRET_ANGLES) + TURRET_ANGLES) % TURRET_ANGLES] as TurretPic;
    if (s.shown[i] !== pic) {
      s.shown[i] = pic;
      showPic(img, this.specs(code).key, pic);
    }
    img.setPosition(x, y).setRotation(pics.length === 1 ? 0 : a - k * STEP);
  }
  private plain(s: Slot, i: number, row: 0 | 1, col: 0 | 1 | 2 | 3, a: number, x: number, y: number, depth: number): void {
    const img = this.image(s, i, depth);
    const f = PLAIN[row][col] as string;
    if (s.shown[i] !== f) {
      s.shown[i] = f;
      img.setTexture(PLAIN_KEY, f).setOrigin(0.5).setScale(PLAIN_SCALE);
    }
    img.setPosition(x, y).setRotation(a);
  }
  private off(s: Slot, i: number): void {
    const img = s.imgs[i];
    if (img?.visible) img.setVisible(false);
  }

  /* ------------------------------------------------------------------ the wreck */

  /** Images: the foot's two halves, then what turned, bottom to top, then the part. Not baked yet: only the chips of `GunfireFx` say it. */
  private layWreck(w: Wreck, no: number): void {
    const code = lookSheet(w.look, 2);
    const d = WRECK_DEPTH + no * 0.005;
    for (const i of w.imgs) i.setVisible(false).setRotation(0);
    const a = w.gun + 0.62;
    const show = (i: number, c: TurretSheetCode, pics: readonly TurretPic[] | undefined, angle: number): void => {
      if (!pics || !turretSheetReady(c)) return;
      const pic = pics[pics.length < TURRET_ANGLES ? 0 : nearest(angle)] as TurretPic;
      showPic(w.imgs[i] as Phaser.GameObjects.Image, this.specs(c).key, pic).setDepth(d + i * 0.0005).setVisible(true);
    };
    const L = this.specs(code).layers;
    show(0, code, L.halves?.slice(0, 1), 0);
    show(1, code, L.halves?.slice(1), 0);
    let i = 2;
    for (const l of STACK[w.look]) {
      if (l === "mount") show(i++, code, L.mount, a);
      else if (l === "gun") show(i++, lookSheet(w.look, 0), this.specs(lookSheet(w.look, 0)).layers.gun, a);
      else if (l === "arm" && w.smart) show(i++, smartSheet(w.look), this.specs(smartSheet(w.look)).layers.arm, a);
    }
    if (w.smart) {
      const pc = turretSheetReady(partSheet(w.part, 2)) ? partSheet(w.part, 2) : partSheet(w.part, 0);
      show(5, pc, this.specs(pc).layers.part, w.gun - 1.9);
    }
  }
  private drawWreck(w: Wreck): void {
    const age = this.clock - w.at;
    if (age > TURRET.destroy.chipsS + TURRET.destroy.stayS) {
      for (const i of w.imgs) i.setVisible(false);
      w.at = NEVER;
      return;
    }
    const alpha = wreckAlpha(age);
    const p = piecesAt(this.pieces, w.gun, age);
    for (let i = 0; i < 6; i++) {
      const img = w.imgs[i] as Phaser.GameObjects.Image;
      if (!img.visible) continue;
      img.setAlpha(alpha);
      if (i < 2) {
        const q = i === 0 ? -1 : 1;
        img.setPosition(w.x + p.gap * q, w.y + p.gap * q * 0.35).setRotation(q * p.gap * 0.9);
      } else if (i < 5) img.setPosition(w.x + p.gx, w.y + p.gy).setRotation(p.ga - nearest(w.gun + 0.62) * STEP);
      else img.setPosition(w.x + p.px, w.y + p.py).setRotation(p.pa - nearest(w.gun - 1.9) * STEP);
    }
  }

  /* ------------------------------------------------------------------ baking */

  /** What is in play, whole ones first; what the player is about to put down or buy, ahead. */
  private bakeAhead(world: Readonly<World>, ctx: Readonly<TurretContext> | null): void {
    if (ctx?.placing && turretStats(world.balance, ctx.placing)) { // which look comes is known only once it is down
      requestTurretSheet("a0");
      requestTurretSheet("b0");
    } else if (!this.basicsAsked && world.run.phase !== "lobby") { // from the first build phase on, in the city's bakes' first quiet moment, one after the other
      if (this.quiet < 2 && ++this.quietFrame % QUIET_EVERY === 0) this.quiet = cityBakesBusy() ? 0 : this.quiet + 1;
      if (this.quiet >= 2) {
        requestTurretSheet("a0");
        if (turretSheetReady("a0")) {
          requestTurretSheet("b0");
          this.basicsAsked = true;
        }
      }
    }
    for (let i = 0; i < this.n; i++) requestTurretSheet(lookSheet((this.slots[i] as Slot).look, 0));
    for (let i = 0; i < this.n; i++) {
      const s = this.slots[i] as Slot;
      requestTurretSheet(smartSheet(s.look));
      requestTurretSheet(partSheet(s.part, 0));
    }
    // the damaged ones wait for the first wave with that look: nothing is hurt before
    if (world.run.phase !== "wave") return;
    for (let i = 0; i < this.n; i++) {
      const s = this.slots[i] as Slot;
      requestTurretSheet(lookSheet(s.look, 1));
      requestTurretSheet(lookSheet(s.look, 2));
      if (!s.smart) continue;
      requestTurretSheet(partSheet(s.part, 1));
      requestTurretSheet(partSheet(s.part, 2));
    }
  }

  /** Counts for checks and tests. */
  counts(): { turrets: number; brass: number; chips: number } {
    let brass = 0;
    for (let i = 0; i < this.n; i++) brass += (this.slots[i] as Slot).brass?.count ?? 0;
    return { turrets: this.n, brass, chips: this.chips.count };
  }

  destroy(): void {
    for (const s of this.slots) {
      for (const i of s.imgs) i?.destroy();
      s.brass?.destroy();
    }
    this.slots.length = this.n = 0;
    for (const w of this.wrecks) for (const i of w.imgs) i.destroy();
    this.wrecks.length = 0;
    this.chips.destroy();
    this.bands.destroy();
  }
}

const PLAIN = [0, 1].map((r) => ([0, 1, 2, 3] as const).map((c) => plainFrame(r, c))) as unknown as readonly [readonly string[], readonly string[]];
const nearest = (a: number): number => ((Math.round(a / STEP) % TURRET_ANGLES) + TURRET_ANGLES) % TURRET_ANGLES;
const hurtOf = (frac: number): Hurt => (frac > 0.6 ? 0 : frac > 0.3 ? 1 : 2);
function showPic(img: Phaser.GameObjects.Image, key: string, pic: TurretPic): Phaser.GameObjects.Image {
  return img.setTexture(key, pic.frame).setOrigin(pic.ox, pic.oy).setScale(PIC_SCALE);
}
function newSlot(): Slot {
  return {
    id: 0, smart: false, look: 0, part: 0, x: 0, y: 0, gun: 0, brain: 0, aimX: 1, aimY: 0, shotAt: NEVER, trustUntil: NEVER, trusting: false, turnFrom: 0, turnAt: NEVER, turnS: 1,
    target: NO_TARGET, gen: 0, inRange: false, tx: 0, ty: 0, lead: 0, light: 0, frac: -1, hurt: 0, shade: 255, hp: 0, stepAt: NEVER, joltAt: NEVER, joltX: 0, joltY: 0, placedAt: NEVER, upgradedAt: NEVER,
    imgs: Array.from({ length: IMAGES }, () => null), shown: Array.from({ length: IMAGES }, () => null), brass: null,
  };
}
