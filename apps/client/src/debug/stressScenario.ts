import { NEUTRAL_INPUT, addPlayer, setInput, setLoadout, type WeaponId, COLLAPSE_STYLE_GROUP, changeDecayStage, collapseStyleAt, type CollapseStyle, createFogRadii, fogRadiiOf, isPowerOut, BUILD_GRID_M, MUZZLE_OFFSET_M, activeSlot, igniteMolotov, consumableIndex, molotovTicksAt, lobAimLength, addBuildingAt, buildingStats, footprint, footprintBlocked, type Box, type DistrictMap, type PlayerInput, type World, type ZombieTypeId, spawnInView, type ViewRect } from "@topdown/shared";
import { PerfSummary, TARGET_AVG_FPS, TARGET_MIN_FPS, createPerfSnapshot, perf, type PerfSummaryResult } from "./perfStats";
import { gfxStatus } from "../render/gfx/gfxStatus";

/**
 * The fixed `?stress=N` scenario (Story 1.11, NFR1). It runs in release builds too, because the
 * reference phones test the published link: god mode on, waves paused, N Walkers inside the view.
 * This is a deliberate exception to "no cheats in release": no free-form cheat is reachable, only
 * this one scenario. Pure helpers (no Phaser), so they run in unit tests.
 */

/** Measured run length after the warm-up. */
export const STRESS_DURATION_MS = 60_000;
/** Frames ignored at the start (scene creation, texture uploads, first crowd push). */
export const STRESS_WARMUP_MS = 2_000;
export type { ViewRect } from "@topdown/shared";
export { SPAWN_CLEAR_M, spawnInView } from "@topdown/shared";

/** The view of size w × h centered on (cx, cy), clamped inside the map like the camera bounds. */
export function viewAround(map: DistrictMap, cx: number, cy: number, w: number, h: number, out: ViewRect): ViewRect {
  out.w = w;
  out.h = h;
  out.x = map.widthM > w ? Math.min(map.widthM - w, Math.max(0, cx - w / 2)) : (map.widthM - w) / 2;
  out.y = map.heightM > h ? Math.min(map.heightM - h, Math.max(0, cy - h / 2)) : (map.heightM - h) / 2;
  return out;
}

/**
 * Sets the World up for the stress scenario: god mode, no waves, `walkers` zombies in view —
 * Walkers, or (Story 5.6, `?stress=150&wavemix=walker,spitter`) the given types in turn, so spits
 * fly at the god-mode survivor and puddles pile up (the FPS check with the new effects).
 */
export function setupStressWorld(world: World, walkers: number, view: ViewRect, playerX: number, playerY: number, mix: readonly ZombieTypeId[] | null = null): number {
  world.debug.godMode = true;
  world.waves.paused = true;
  if (!mix || mix.length === 0) return spawnInView(world, "walker", walkers, view, playerX, playerY);
  let spawned = 0;
  for (let i = 0; i < walkers; i++) {
    const n = spawnInView(world, mix[i % mix.length] as ZombieTypeId, 1, view, playerX, playerY);
    if (n === 0) break;
    spawned += n;
  }
  return spawned;
}

/**
 * Story 10.2 B1 (`?stressstage=5`, with `?stress`): moves the stress world to decay stage `stage` through the
 * decay engine's own whole change (`changeDecayStage`: the map's mutations, fires, push-outs, flow fields, the
 * banner), so `?stress=150&stressstage=5&blackout=10` is wave 9's look (fog, power out, rubble, ash). Called
 * BEFORE the Walkers spawn (they spawn round the new map's cover). Returns the stage now in force.
 */
export function applyStressStage(world: World, stage: number): number {
  pinStressCollapseStyle(world, STRESS_COLLAPSE_STYLE);
  changeDecayStage(world, stage);
  return world.decay.stage;
}

/**
 * Story 10.2 B7: the Collapse weather the stress scene uses at stage 5 — the run's pick is random per load (CO1 haze,
 * CO2 fog bank, CO3 ash, CO4 flood), which made two loads of one build differ by a style. CO2 fog bank is the one with
 * the two drifting noise layers: the most work per frame, so the benchmark measures the worst case every time.
 */
export const STRESS_COLLAPSE_STYLE: CollapseStyle = "fog_bank";

/** Sets the run's variant bits so the map's `collapse_style` group picks `style` (the other groups keep theirs). */
export function pinStressCollapseStyle(world: World, style: CollapseStyle): void {
  const vs = world.map.decayVariants;
  let v = world.decay.variants >>> 0;
  for (let i = 0; i < vs.length && i < 32; i++) {
    const d = vs[i] as { name: string; group: string };
    if (d.group !== COLLAPSE_STYLE_GROUP) continue;
    v = d.name.endsWith(`_${style}`) ? (v | (1 << i)) >>> 0 : (v & ~(1 << i)) >>> 0;
  }
  world.decay.variants = v;
}

/** Story 10.2 B2: what `window.__stress()` reports (read-only; the frame-rate script checks the scene with it). */
export interface StressProbe {
  stage: number;
  blackoutPct: number;
  powerOut: boolean;
  /** The run phase, the fog radius (m; Infinity = no fog) and the Collapse style (−1 below stage 5). */
  phase: string;
  fogRadiusM: number;
  collapseStyle: number;
  alive: number;
  inView: number;
  /** The perf ring over the last `windowMs` (`perf.snapshot`): avg FPS, update / render ms per frame, tick avg ms. */
  fps: number;
  updateMs: number;
  renderMs: number;
  tickMs: number;
}

/**
 * Story 10.2 B2: the read-only stress probe, set on `window.__stress` by GameScene only under `?stress` (release
 * too: it reads, never changes the World; no cheat). Allocates per call, so only the measuring script calls it.
 */
export function stressProbe(world: Readonly<World>, nowMs: number, windowMs: number): StressProbe {
  const snap = perf.snapshot(nowMs, createPerfSnapshot(), windowMs);
  return {
    stage: world.decay.stage,
    blackoutPct: world.lights.blackoutPct,
    powerOut: isPowerOut(world),
    phase: world.run.phase,
    fogRadiusM: fogRadiiOf(world, createFogRadii()).radiusM,
    collapseStyle: collapseStyleAt(world),
    alive: world.zombies.aliveCount,
    inView: perf.inView,
    fps: snap.fps,
    updateMs: snap.updateAvgMs,
    renderMs: snap.renderAvgMs,
    tickMs: snap.tickAvgMs,
  };
}

/** Story 5.9: floor buildings `?stressbuild=traps` lays (every player's whole allowance: 4 × 6). */
export const STRESS_FLOOR_BUILDINGS = 24;
/** Rings (m) round the survivor where they are tried, 16 directions each. */
const STRESS_FLOOR_RINGS_M: readonly number[] = [3, 5, 7, 9, 11];

/**
 * Story 5.9 (`?stressbuild=traps`): lays up to `count` floor buildings round (cx, cy), spike traps and
 * mines alternately, on free lattice spots (the shared `footprintBlocked`, without the cap or money:
 * a benchmark, not a placement). Call before the Walkers spawn. Returns how many were laid.
 */
export function placeStressFloor(world: World, ownerId: string, cx: number, cy: number, count = STRESS_FLOOR_BUILDINGS, types: readonly string[] = ["spike_trap", "mine"]): number {
  const box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let laid = 0;
  for (const r of STRESS_FLOOR_RINGS_M) {
    for (let k = 0; k < 16 && laid < count; k++) {
      const type = types[laid % types.length] as string; // Story 5.14: `?stressbuild=bear` lays bear traps only
      const stats = buildingStats(world.balance, type);
      if (!stats) return laid;
      const a = (k / 16) * Math.PI * 2;
      const gx = Math.round((cx + Math.cos(a) * r - stats.widthM / 2) / BUILD_GRID_M);
      const gy = Math.round((cy + Math.sin(a) * r - stats.depthM / 2) / BUILD_GRID_M);
      if (footprintBlocked(world, footprint(stats, gx, gy, 0, box))) continue;
      if (addBuildingAt(world, { id: world.buildings.nextId, type, ownerId, gx, gy, rot: 0, hp: stats.hp })) laid++;
    }
  }
  return laid;
}

/** Story 5.10 `?stressbuild=lights`: floodlights and med stations laid round the survivor (AC 11's benchmark). */
export const STRESS_FLOODLIGHTS = 8;
export const STRESS_MED_STATIONS = 4;
const STRESS_LIGHT_RINGS_M = [3, 4.5, 6] as const;

/**
 * Story 5.10: lays `floods` floodlights and `meds` med stations on rings round (cx, cy) on free
 * spots (no placement rules, like `placeStressFloor`), before the Walkers. Returns how many.
 */
export function placeStressLights(world: World, ownerId: string, cx: number, cy: number, floods = STRESS_FLOODLIGHTS, meds = STRESS_MED_STATIONS): number {
  const box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let laidF = 0;
  let laidM = 0;
  for (const r of STRESS_LIGHT_RINGS_M) {
    for (let k = 0; k < 12 && laidF + laidM < floods + meds; k++) {
      const type = laidF < floods && (k % 3 !== 2 || laidM >= meds) ? "floodlight" : "med_station";
      const stats = buildingStats(world.balance, type);
      if (!stats) return laidF + laidM;
      const a = (k / 12) * Math.PI * 2 + r;
      const gx = Math.round((cx + Math.cos(a) * r - stats.widthM / 2) / BUILD_GRID_M);
      const gy = Math.round((cy + Math.sin(a) * r - stats.depthM / 2) / BUILD_GRID_M);
      if (footprintBlocked(world, footprint(stats, gx, gy, 0, box))) continue;
      const b = addBuildingAt(world, { id: world.buildings.nextId, type, ownerId, gx, gy, rot: 0, hp: stats.hp });
      if (!b) continue;
      b.hp = b.maxHp = 1e9; // the benchmark keeps all 12 standing (full HP: no bar)
      if (type === "floodlight") laidF++;
      else laidM++;
    }
  }
  return laidF + laidM;
}

/** Story 5.9: under `?stressbuild=traps` the Walkers can't die on the spikes (the crowd stays 150 for the whole run). */
export function toughenStressZombies(world: World): void {
  const z = world.zombies;
  for (let i = 0; i < z.aliveCount; i++) z.hp[z.aliveIds[i] as number] = 1e9;
}

/**
 * Story 5.3 `?stressfire=1`: aims `input` (mouse aim: no assist) at the zombie nearest to player
 * `playerId` and holds fire; no zombie → fire released. Allocation-free (runs every frame).
 * Returns whether it aimed at one.
 */
export function stressFireInput(world: World, playerId: string, input: PlayerInput): boolean {
  const p = world.players.get(playerId);
  const z = world.zombies;
  let best = -1;
  let bestD2 = Infinity;
  if (p) {
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      const dx = (z.x[id] as number) - p.x;
      const dy = (z.y[id] as number) - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = id;
      }
    }
  }
  if (!p || best < 0 || bestD2 === 0) {
    input.fire = false;
    return false;
  }
  const d = Math.sqrt(bestD2);
  // Story 5.5: a launcher lobs to the nearest zombie's distance (the aim length; FR-A).
  const w = world.balance.weapons[activeSlot(p.loadout).weapon];
  const len = w?.kind === "launcher" ? lobAimLength(w, d - p.radiusM - MUZZLE_OFFSET_M) : 1;
  input.aimX = (((z.x[best] as number) - p.x) / d) * len;
  input.aimY = (((z.y[best] as number) - p.y) / d) * len;
  input.fire = true;
  input.isMouse = true;
  return true;
}

/**
 * Story 9.6 (AC 6) `?stressfx=1`: the effects benchmark's two bot survivors (the Flamethrower and the Grenade Launcher),
 * one each side of mine, so the fire, explosion, smoke and blood effects keep coming through the whole run.
 */
export const STRESS_FX_BOTS: readonly (readonly [id: string, weapon: WeaponId])[] = [
  ["stress_fx_flame", "flamethrower"],
  ["stress_fx_launcher", "grenade_launcher"],
];
/** How far each bot stands from my survivor (m, left / right). */
export const STRESS_FX_BOT_OFFSET_M = 1.2;
/**
 * Story 9.16 (AC 10) `?stressfx=gun`: the gunfire firefight's four bots (SMG, Shotgun, Assault Rifle, Chainsaw), two
 * each side of mine (1.2 and 2.4 m).
 */
export const STRESS_GUN_BOTS: readonly (readonly [id: string, weapon: WeaponId])[] = [
  ["stress_gun_smg", "smg"],
  ["stress_gun_shotgun", "shotgun"],
  ["stress_gun_rifle", "assault_rifle"],
  ["stress_gun_saw", "chainsaw"],
];

/**
 * Adds the `?stressfx` bots round (x, y) with their weapons (before the Walkers spawn). Each frame `drive` aims each
 * at the zombie nearest to it and holds fire (`stressFireInput`; a launcher lobs to that distance) and hands its input
 * to the World. Allocation-free after construction (one input object per bot, reused).
 */
export class StressFxBots {
  private readonly inputs: { -readonly [K in keyof PlayerInput]: PlayerInput[K] }[] = [];
  readonly ids: readonly string[];

  /** Story 9.16 review L3 (`?stressfx=gunkill`): the crowd topped back up to `walkers` in `view` each frame (null: off). */
  refill: { walkers: number; view: ViewRect; x: number; y: number } | null = null;

  constructor(world: World, x: number, y: number, bots: readonly (readonly [id: string, weapon: WeaponId])[] = STRESS_FX_BOTS) {
    const ids: string[] = [];
    bots.forEach(([id, weapon], i) => {
      // left, right, then further left / right (Story 9.16's four bots)
      const off = STRESS_FX_BOT_OFFSET_M * (1 + (i >> 1)) * (i % 2 === 0 ? -1 : 1);
      const p = addPlayer(world, id, x + off, y, {});
      setLoadout(world.balance, p.loadout, [weapon, null]);
      ids.push(id);
      this.inputs.push({ ...NEUTRAL_INPUT });
    });
    this.ids = ids;
  }

  /** Aims and fires every bot for the next steps. Returns how many aimed at a zombie. */
  drive(world: World): number {
    const r = this.refill;
    if (r && world.zombies.aliveCount < r.walkers) spawnInView(world, "walker", r.walkers - world.zombies.aliveCount, r.view, r.x, r.y);
    let aimed = 0;
    for (let i = 0; i < this.ids.length; i++) {
      const id = this.ids[i] as string;
      const input = this.inputs[i] as PlayerInput;
      if (!world.players.has(id)) continue;
      if (stressFireInput(world, id, input)) aimed++;
      setInput(world, id, input);
    }
    return aimed;
  }
}

export type StressPhase = "idle" | "warmup" | "running" | "done" | "interrupted";

export interface StressState {
  phase: StressPhase;
  walkers: number;
  /** Measured seconds left while running. */
  secondsLeft: number;
  result: PerfSummaryResult | null;
  /** Copy-ready report once done. */
  report: string;
}

type Listener = (s: StressState) => void;

/** Drives one stress run: warm-up, 60 s of measurement into `perf.summary`, then the report. */
export class StressRun {
  readonly state: StressState = { phase: "idle", walkers: 0, secondsLeft: 0, result: null, report: "" };
  private readonly listeners = new Set<Listener>();
  private warmupUntilMs = 0;
  private summary: PerfSummary | null = null;

  constructor(private readonly env: () => StressEnv = browserEnv) {}

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private publish(): void {
    for (const l of this.listeners) l(this.state);
  }

  start(nowMs: number, walkers: number): void {
    this.state.phase = "warmup";
    this.state.walkers = walkers;
    this.state.result = null;
    this.state.report = "";
    this.state.secondsLeft = STRESS_DURATION_MS / 1000;
    this.warmupUntilMs = nowMs + STRESS_WARMUP_MS;
    this.summary = null;
    perf.summary = null;
    perf.overlayOn = true;
    this.publish();
  }

  /** Called once per rendered frame (after the frame was recorded). */
  frame(nowMs: number): void {
    const s = this.state;
    if (s.phase === "warmup" && nowMs >= this.warmupUntilMs) {
      s.phase = "running";
      this.summary = new PerfSummary();
      perf.summary = this.summary;
      this.publish();
    } else if (s.phase === "running" && this.summary) {
      const elapsed = this.summary.elapsedMs();
      s.secondsLeft = Math.max(0, Math.ceil((STRESS_DURATION_MS - elapsed) / 1000));
      if (elapsed >= STRESS_DURATION_MS) {
        perf.summary = null;
        s.result = this.summary.result();
        s.report = formatStressReport(s.result, s.walkers, this.env());
        s.phase = "done";
        this.summary = null;
        this.publish();
      }
    }
  }

  /**
   * The page went to the background (screen dimmed, notification, app switch): the run's numbers
   * would be wrong, so it stops with a message instead of a report.
   */
  interrupt(): void {
    if (this.state.phase === "warmup" || this.state.phase === "running") {
      this.state.phase = "interrupted";
      this.state.result = null;
      this.state.report = INTERRUPTED_REPORT;
      perf.summary = null;
      this.summary = null;
      this.publish();
    }
  }

  /** Stops a run without a report (scene shut down). */
  cancel(): void {
    if (this.state.phase === "warmup" || this.state.phase === "running") {
      this.state.phase = "idle";
      perf.summary = null;
      this.summary = null;
      this.publish();
    }
  }
}

export const INTERRUPTED_REPORT =
  "Run interrupted: the game went to the background (screen dimmed, a notification or an app switch). Keep the screen on and reload the page to measure again.";

export interface StressEnv {
  userAgent: string;
  /** CSS viewport size and the render DPR. */
  viewport: string;
  dpr: number;
  /** Story 4.13: the renderer line (`gfxStatus.line()`, e.g. "renderer WebGL"); absent in old callers. */
  renderer?: string;
}

function browserEnv(): StressEnv {
  if (typeof window === "undefined") return { userAgent: "unknown", viewport: "?", dpr: 1 };
  return {
    renderer: gfxStatus.line(),
    userAgent: navigator.userAgent,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  };
}

const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);

/** Plain-text report plus a ready-made row for the results table in docs/perf/epic-1-stress.md. */
export function formatStressReport(r: PerfSummaryResult, walkers: number, env: StressEnv): string {
  const verdict = r.targetMet ? "met" : "missed";
  return [
    `Stress test: ${walkers} Walkers, ${f1(r.durationS)} s, ${r.frames} frames`,
    `avg FPS ${f1(r.avgFps)} · min FPS ${f1(r.minFps)} (worst second ${r.worstSecondFps})`,
    `frames < 30 FPS: ${f2(r.pctUnder30)} %`,
    `tick avg ${f2(r.tickAvgMs)} ms · max ${f2(r.tickMaxMs)} ms`,
    `render avg ${f2(r.renderAvgMs)} ms · update avg ${f2(r.updateAvgMs)} ms · frame avg ${f2(r.frameAvgMs)} ms`,
    `target (avg ${TARGET_AVG_FPS}, never < ${TARGET_MIN_FPS}): ${verdict} · bottleneck: ${r.bottleneck}`,
    `viewport ${env.viewport} @ dpr ${env.dpr}`,
    ...(env.renderer ? [env.renderer] : []),
    `UA ${env.userAgent}`,
    "",
    "| device | browser | avg FPS | min FPS | % < 30 | tick avg / max ms | render ms | bottleneck |",
    `| (device) | ${env.userAgent} | ${f1(r.avgFps)} | ${f1(r.minFps)} | ${f2(r.pctUnder30)} | ${f2(r.tickAvgMs)} / ${f2(r.tickMaxMs)} | ${f2(r.renderAvgMs)} | ${r.bottleneck} |`,
  ].join("\n");
}

/** The one stress run of the page. */
export const stressRun = new StressRun();

/** Story 5.12: zones kept burning by `?stressbuild=molotov` (the cap), on a ring this far round the survivor. */
export const STRESS_MOLOTOVS = 8;
const STRESS_MOLOTOV_RING_M = 5;

/**
 * Story 5.12 (`?stressbuild=molotov`): relights molotov zones on a ring round (cx, cy) until
 * `STRESS_MOLOTOVS` burn (call every frame; nothing is allocated while they burn). Returns how many
 * were lit now.
 */
export function keepStressMolotovs(world: World, playerId: string, cx: number, cy: number, count = STRESS_MOLOTOVS): number {
  const item = consumableIndex(world.balance, "molotovs");
  const cap = Math.min(count, world.balance.consumables.maxLiveMolotovZones);
  // `?stress` holds the waves (and so the fire pass that ages the zones): end them here on their life in ticks.
  const a0 = world.molotovs.areas;
  const life = molotovTicksAt(world.balance, item).durationTicks;
  for (let i = 0; i < a0.capacity; i++) {
    if (a0.active[i] === 1 && world.tick - (a0.bornTick[i] as number) >= life) {
      a0.active[i] = 0;
      a0.count--;
    }
  }
  let lit = 0;
  for (let k = 0; world.molotovs.areas.count < cap && k < cap; k++) {
    const a = ((world.molotovs.nextId + k) % cap) * ((2 * Math.PI) / cap);
    // Story 9.18 (AC 18): each cone points outward from the 5 m ring (it covers 4.2–9.5 m out, about the band the 5.12
    // 3 m circles covered, 2–8 m): pointed inward they would burn the whole crowd hugging the survivor, a heavier
    // scene than master's (burn cues and kills), not a measure of the drawing.
    if (igniteMolotov(world, item, cx + Math.cos(a) * STRESS_MOLOTOV_RING_M, cy + Math.sin(a) * STRESS_MOLOTOV_RING_M, playerId, Math.cos(a), Math.sin(a)) >= 0) lit++;
  }
  return lit;
}

/**
 * Photoreal group 3 (`?stressbuild=fort`): a closed fort of standing barricades round (cx, cy), braces inside: the
 * north wall wood (rot 2, its braced inside toward the camera), the west and east walls reinforced (rot 1 / 3), the
 * south wall metal (rot 0, its outside toward the camera). The corner squares stay open (the corner pieces fill
 * them). Returns how many were laid.
 * Story 12.1 (AC 15, X5): a debug-only layout. It is laid with `addBuildingAt` and only `footprintBlocked`
 * (no `placementError`, so no `seals_path`), never reaches the server, and stays closed for the 9.11 /
 * 9.12 look checks and readability sheet item 63: a sealed fort is still a legal World (old saves and
 * replays can hold one, 12.1 AC 10); only new placements and moves are refused.
 */
export function placeStressFort(world: World, ownerId: string, cx: number, cy: number): number {
  const box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const pieces: readonly [string, number, number, number][] = [
    ["wood_barricade", cx - 2, cy - 3, 2],
    ["wood_barricade", cx, cy - 3, 2],
    ["reinforced_barricade", cx - 2.5, cy - 2.5, 1],
    ["reinforced_barricade", cx - 2.5, cy - 0.5, 1],
    ["reinforced_barricade", cx + 2, cy - 2.5, 3],
    ["reinforced_barricade", cx + 2, cy - 0.5, 3],
    ["metal_barricade", cx - 2, cy + 1.5, 0],
    ["metal_barricade", cx, cy + 1.5, 0],
  ];
  let laid = 0;
  for (const [type, x, y, rot] of pieces) {
    const stats = buildingStats(world.balance, type);
    if (!stats) continue;
    const gx = Math.round(x / BUILD_GRID_M);
    const gy = Math.round(y / BUILD_GRID_M);
    if (footprintBlocked(world, footprint(stats, gx, gy, rot, box))) continue;
    const b = addBuildingAt(world, { id: world.buildings.nextId, type, ownerId, gx, gy, rot: rot as 0 | 1 | 2 | 3, hp: stats.hp });
    if (b) laid++;
  }
  return laid;
}
