/**
 * Story 11.5: what one 20 Hz tick costs on a 70 × 70 m city against Downtown, with 150 zombies alive and four players
 * walking about (every step makes the flow fields refresh). Record the machine load with the numbers.
 *
 *   npx tsx tools/sims/cityTickCost.ts
 */
import os from "node:os";
import { DOWNTOWN_MAP, addPlayer, applyDecayStage, createWorld, loadBalance, pickCity, spawnZombie, step, type DistrictMap } from "@topdown/shared";

const TICKS = 1200;
const WARM = 200;
const balance = loadBalance();
function run(label: string, map: DistrictMap, stage: number): void {
  const w = createWorld({ balance, seed: 7, map, systems: { waves: () => {} } });
  applyDecayStage(w, stage, 0);
  const pad = map.eventSpots.find((s) => s.kind === "evac_pad");
  const cx = pad?.x ?? map.widthM / 2;
  const cy = pad?.y ?? map.heightM / 2;
  for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, cx + (i % 2), cy + (i >> 1));
  w.debug.godMode = true;
  w.run.phase = "wave";
  const open = map.spawnPoints.filter((s) => s.minStage <= stage);
  for (let i = 0; i < 150; i++) {
    const s = open[i % open.length];
    if (s) spawnZombie(w, "walker", s.x, s.y);
  }
  const ms: number[] = [];
  for (let t = 0; t < TICKS; t++) {
    let k = 0;
    for (const p of w.players.values()) {
      const a = (t / 60 + k++) % 4;
      p.x = cx + (a < 1 ? a : a < 2 ? 1 : a < 3 ? 3 - a : 0) * 3;
      p.y = cy;
    }
    const t0 = performance.now();
    step(w, 1 / 20);
    if (t >= WARM) ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  const at = (q: number): string => (ms[Math.floor(q * (ms.length - 1))] ?? 0).toFixed(2);
  if (w.zombies.aliveCount < 100) throw new Error(`${label}: only ${w.zombies.aliveCount} zombies alive`);
  process.stdout.write(`${label} stage ${stage}: alive ${w.zombies.aliveCount}, tick avg ${(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2)} ms, median ${at(0.5)}, p95 ${at(0.95)}, max ${at(1)}\n`);
}
process.stdout.write(`load ${os.loadavg()[0]?.toFixed(1)}\n`);
for (const stage of [1, 5]) {
  run("Downtown", DOWNTOWN_MAP, stage);
  for (const seed of [1, 2]) run(`Random city (seed ${seed})`, pickCity(seed, balance).map, stage);
}
