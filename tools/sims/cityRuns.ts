/**
 * Story 11.5: full 10-wave bot runs on random cities: does each reach the Behemoth, the vote and the extraction? Logs
 * the share of extraction walks ended by the cut, and the money lost to decay (for the balance pass).
 *
 *   npx tsx tools/sims/cityRuns.ts --seeds 1-8 --players 4
 */
import { TICK_RATE_HZ, cityCode, loadBalance, pickCity, runHeadless } from "@topdown/shared";

const arg = (n: string, d: string): string => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? (process.argv[i + 1] ?? d) : d;
};
const [a, b] = arg("seeds", "1-8").split("-").map(Number);
const players = Number(arg("players", "4"));
const balance = loadBalance();
for (let seed = a as number; seed <= (b ?? (a as number)); seed++) {
  const city = pickCity(seed, balance);
  let boss = false;
  let lifted = false;
  let cut = false;
  let boarded = 0;
  let lost = 0;
  const r = runHeadless({
    balance, seed, players, map: city.map, god: true, maxTicks: 60 * 60 * TICK_RATE_HZ,
    setup: (w) => {
      w.events.subscribe((e) => {
        if (e.type === "boss.arrived") boss = true;
        if (e.type === "run.lifted") lifted = true;
        if (e.type === "run.extract_cut") {
          cut = true;
          boarded = w.extract.boarded.size;
        }
        if (e.type === "building.destroyed" && e.cause !== undefined) lost += balance.buildings.types[e.buildingType]?.price ?? 0;
      });
    },
  });
  console.log(`${cityCode(city.citySeed)} (tries ${city.tries}) seed ${seed}: ${r.ending}, cleared ${r.wavesCleared}, boss ${boss}, votes ${r.votes.join()}, lifted ${lifted}, ${cut ? `walk cut (${boarded}/${players} had boarded)` : "all walked aboard"}, lost to decay ${lost}, ${(r.ticks / TICK_RATE_HZ / 60).toFixed(1)} min, earned ${r.earned.join("/")}`);
}
