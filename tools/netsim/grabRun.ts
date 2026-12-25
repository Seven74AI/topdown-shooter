/** `npx tsx tools/netsim/grabRun.ts`: the Grabber's hold on several lines, 200 holds each (Story 15.7). */
import { simulateGrabs, type GrabOptions } from "./grabSim";

const base: GrabOptions = { seed: 1, holds: 50, maxS: 1200, oneWayMs: 150, jitterHalfMs: 0, leaveMs: 400 };
const loss = { pct: 1, stallMs: 200 };
const rows: [string, Partial<GrabOptions>][] = [
  ["LAN", { oneWayMs: 5 }],
  ["lag 150 (75 each way)", { oneWayMs: 75, loss }],
  ["lag 150 each way, loss 1", { loss }],
  ["the same, the last 120 ms", { loss, leaveMs: 120 }],
  ["the same, jitter 30", { loss, leaveMs: 120, jitterHalfMs: 30 }],
  ["50 to 250 each way in the warning", { oneWayMs: 50, growMs: 200, leaveMs: 120 }],
  ["the same, loss 1", { oneWayMs: 50, growMs: 200, leaveMs: 120, loss }],
  ["with kills", { loss, jitterHalfMs: 15, kills: 0.6 }],
  ["bad line with kills", { loss: { pct: 5, stallMs: 200 }, jitterHalfMs: 15, kills: 0.6 }],
  ["with drops", { loss, jitterHalfMs: 15, drops: 0.6 }],
  ["no Grabber", { loss, jitterHalfMs: 15, control: true, maxS: 600 }],
  ["no Grabber, jitter 30", { loss, jitterHalfMs: 30, control: true, maxS: 600 }],
  ["view not held back", { loss: { pct: 5, stallMs: 200 }, jitterHalfMs: 15, kills: 0.6, noClamp: true }],
];
const only = process.argv[2];
for (const [name, o] of rows) {
  if (only && !name.includes(only)) continue;
  const all = [1, 2, 3, 4].map((seed) => simulateGrabs({ ...base, ...o, seed }));
  const sum = (k: keyof (typeof all)[number]): number => all.reduce((n, r) => n + r[k], 0);
  const max = (k: keyof (typeof all)[number]): number => Math.max(...all.map((r) => r[k]));
  console.log(
    `${name}: ${sum("snatches")} snatches, held ${sum("ownHeld")} / out ${sum("ownOut")}, server holds ${sum("serverHolds")}, disagree ${sum("disagree")}, unfair ${sum("unfair")}; ` +
      `correction near a hold: start ${max("startMaxM").toFixed(3)} m, end ${max("endMaxM").toFixed(3)} m, over 5 cm ${sum("over5cm")}; elsewhere ${max("elsewhereMaxM").toFixed(3)} m, over 5 cm ${sum("elsewhereOver5cm")}; ` +
      `kills ${sum("killed")}, drops ${sum("drops")}; hold ${Math.min(...all.map((r) => r.shortestS)).toFixed(2)} to ${max("longestS").toFixed(2)} s; end gap ${max("endGapMm").toFixed(3)} mm; hp ${sum("hpLost")}; ${sum("seconds").toFixed(0)} s`,
  );
}
