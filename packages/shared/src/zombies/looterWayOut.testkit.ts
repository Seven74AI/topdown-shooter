import { expect } from "vitest";
import { circleHitsAnything } from "../buildings/collision";
import { loadBalance } from "../config/balance";
import { TICK_DT_S, TICK_RATE_HZ } from "../config/constants";
import { createRng } from "../core/rng";
import { createWorld, step, type World } from "../core/world";
import { applyDecayStage } from "../decay/applyDecayStage";
import type { DistrictMap } from "../map/districtMap";
import { DOWNTOWN_MAP } from "../map/downtown";
import { pickCity } from "../map/gen/pickCity";
import { addPlayer } from "../player/player";
import { startRun } from "./looter";
import { isZombieAlive, spawnZombie } from "./zombiePool";

/**
 * Story 15.3 (`looterWayOut1Sim` and `2Sim`): a Looter that runs never runs on the spot: 200 random cities, and Downtown, from the first stage to the last
 * one (the Ruins). It starts anywhere in the open with one to four players round it, and runs its 12 s: in no whole second
 * does it get less than `MIN_M` from where it was, and no wall stops it for good.
 */
const balance = loadBalance();
/** Turning round at a way out costs it time; standing still would be 0. */
const MIN_M = 1;

const spot = (w: World, rnd: ReturnType<typeof createRng>): { x: number; y: number } => {
  for (let k = 0; k < 500; k++) {
    const x = 2 + rnd.next() * (w.map.widthM - 4);
    const y = 2 + rnd.next() * (w.map.heightM - 4);
    if (!circleHitsAnything(w, x, y, 0.6)) return { x, y };
  }
  throw new Error("no open spot");
};

export const seen = { runs: 0, metres: 0, slowest: Infinity };

export function chase(map: DistrictMap, stage: number, seed: number): void {
  const rnd = createRng(seed);
  const w = createWorld({ balance, seed, map, districtId: map === DOWNTOWN_MAP ? "downtown" : "random", systems: { waves: () => {}, specialEvents: () => {}, decayTimers: () => {} } } as Parameters<typeof createWorld>[0]);
  applyDecayStage(w, stage, w.decay.variants);
  const n = 1 + (seed % 4);
  const c = spot(w, rnd);
  for (let i = 0; i < n; i++) {
    const p = addPlayer(w, `p${i}`, c.x, c.y);
    p.hp = 1e9;
    const s = i === 0 ? c : spot(w, rnd);
    p.x = p.prevX = s.x;
    p.y = p.prevY = s.y;
  }
  const at = spot(w, rnd);
  for (let i = 0; i < 60; i++) step(w, TICK_DT_S);
  const id = spawnZombie(w, "looter", at.x, at.y, true);
  startRun(w, id);
  const z = w.zombies;
  const xs: number[] = [];
  const ys: number[] = [];
  while (isZombieAlive(z, id)) {
    xs.push(z.x[id] as number);
    ys.push(z.y[id] as number);
    step(w, TICK_DT_S);
  }
  expect(xs.length).toBe(balance.zombies.types.looter!.steal!.goneS * TICK_RATE_HZ);
  for (let i = TICK_RATE_HZ; i < xs.length; i++) {
    let far = 0;
    for (let k = i - TICK_RATE_HZ; k <= i; k++) far = Math.max(far, Math.hypot((xs[k] as number) - (xs[i - TICK_RATE_HZ] as number), (ys[k] as number) - (ys[i - TICK_RATE_HZ] as number)));
    seen.slowest = Math.min(seen.slowest, far);
    if (far < MIN_M) throw new Error(`${map.name} stage ${stage} seed ${seed}: ${far.toFixed(2)} m in the second before tick ${i} at (${(xs[i] as number).toFixed(1)}, ${(ys[i] as number).toFixed(1)}), players ${[...w.players.values()].map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}`);
  }
  for (let i = 1; i < xs.length; i++) seen.metres += Math.hypot((xs[i] as number) - (xs[i - 1] as number), (ys[i] as number) - (ys[i - 1] as number));
  seen.runs++;
}

/** Random cities `from` to `from + n − 1`, at the stages in turn. */
export function chaseCities(from: number, n: number): void {
  for (let i = from; i < from + n; i++) chase(pickCity(i * 104729 + 3, balance).map, 1 + (i % 5), i);
}
