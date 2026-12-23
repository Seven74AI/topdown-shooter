/**
 * Story 11.5: do fights in a random city feel as dense as in Downtown? Seeded bot runs of waves 1–2 on Downtown and on
 * one random city per seed: seconds from a wave's start to its first zombie within 10 m of a player (first contact), and
 * the average number of zombies within 15 m of the team's centre while the wave runs.
 *
 *   npx tsx tools/sims/cityDensity.ts --seeds 8 --players 4 [--set <edgeNearestShare>]
 */
import { bundledBalanceFiles, loadBalance, pickCity, runHeadless, DOWNTOWN_MAP, TICK_RATE_HZ, type DistrictMap } from "@topdown/shared";

const arg = (n: string, d: string): string => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? (process.argv[i + 1] ?? d) : d;
};
const files = structuredClone(bundledBalanceFiles()) as unknown as Record<string, Record<string, Record<string, Record<string, number>>>>;
const share = arg("set", "");
if (share) files.districts!.random!.spawns!.edgeNearestShare = Number(share);
const balance = loadBalance(files as unknown as Parameters<typeof loadBalance>[0]);
const SEEDS = Number(arg("seeds", "8"));
const players = Number(arg("players", "4"));
const WAVES = Number(arg("waves", "2"));
/** Contact: a zombie this close to a player (the bots shoot most of them before 5 m). */
const CONTACT_M = 10;

function measure(map: DistrictMap, seed: number): { contactS: number[]; near: number[] } {
  const contactS: number[] = [];
  const near: number[] = [];
  let wave = 0;
  let start = 0;
  let sum = 0;
  let ticks = 0;
  const close = (): void => {
    if (wave > 0) near[wave - 1] = sum / Math.max(1, ticks);
  };
  runHeadless({
    balance, seed, players, map, god: true, maxTicks: WAVES * 200 * TICK_RATE_HZ,
    onTick: (w) => {
      if (w.waves.number > WAVES) {
        if (wave === WAVES) close();
        wave = -1;
        w.run.phase = "results";
        return;
      }
      if (w.run.phase !== "wave") return;
      if (w.waves.number !== wave) {
        close();
        wave = w.waves.number;
        start = w.tick;
        sum = ticks = 0;
      }
      let cx = 0, cy = 0;
      for (const p of w.players.values()) { cx += p.x / w.players.size; cy += p.y / w.players.size; }
      const z = w.zombies;
      for (let i = 0; i < z.aliveCount; i++) {
        const id = z.aliveIds[i] as number;
        const x = z.x[id] as number, y = z.y[id] as number;
        if (Math.hypot(x - cx, y - cy) <= 15) sum++;
        if (contactS[wave - 1] === undefined) for (const p of w.players.values()) if (Math.hypot(x - p.x, y - p.y) <= CONTACT_M) contactS[wave - 1] = (w.tick - start) / TICK_RATE_HZ;
      }
      ticks++;
    },
  });
  return { contactS, near };
}
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
for (const [name, mapOf] of [["downtown", () => DOWNTOWN_MAP], ["random", (s: number) => pickCity(s, balance).map]] as const) {
  const r = Array.from({ length: SEEDS }, (_, i) => measure(mapOf(i + 1), i + 1));
  for (let w = 0; w < WAVES; w++) console.log(`${name} wave ${w + 1}: first contact ${mean(r.map((x) => x.contactS[w] ?? NaN)).toFixed(1)} s, zombies within 15 m ${mean(r.map((x) => x.near[w] ?? NaN)).toFixed(1)}`);
}
