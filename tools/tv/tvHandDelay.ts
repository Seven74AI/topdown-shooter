/**
 * Story 16.7 (AC 5, 6): the building a controller carries, on the TV, with the game's own code on lagged lines.
 * 1. Thumb to picture: the thumb flips the stick, so the building jumps to the survivor's other side; the delay ends with
 *    the first drawn frame where it is past half the way.
 * 2. What I see is what I place: walking about, Place at random moments; the cell the server got against the cell the TV
 *    drew at the tap (off by at most one lattice step when the building was just changing cells).
 *   npx tsx tools/tv/tvHandDelay.ts <rttMs> <jitterMs> <lossPct> <flips> <places> <type>
 */
import { BUILD_GRID_M, buildingStats, buildingTypeIds, footprint } from "@topdown/shared";
import { loadavg } from "node:os";
import { glideGhost, newGhostGlide } from "../../apps/client/src/render/ghostGlide";
import { sleep, startTvRig, until } from "./tvRig";

process.env.DEV_NO_WAVES = "1";
const [rttMs = 50, jitterMs = 10, lossPct = 0, flips = 40, places = 60] = process.argv.slice(2, 7).map(Number);
const TYPE = process.argv[7] ?? "wood_barricade";
const rig = await startTvRig(4, { rttMs, jitterMs, lossPct }, true);
const w = rig.world();
const b = w.balance;
w.run.buildTicksLeft = 20 * 600;
for (const p of w.players.values()) p.wallet = 1_000_000;
const ids = buildingTypeIds(b);
const stats = buildingStats(b, TYPE)!;
const hands = rig.host.tvHands!;
const glide = newGhostGlide();
const box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
const game = rig.phones[0]!.game!;
const walk = (g: typeof game, dx: number, dy: number): void => {
  if (!g.sticks.move) g.pointerDown(1, 150, 280);
  g.pointerMove(1, 150 + dx * 55, 280 + dy * 55);
};
let flipAt = Number.NaN;
let half = 0;
let dir = 1;
const delays: number[] = [];
let last = performance.now();
const drawn: [number, number, number][] = [];
rig.onFrame = (t) => {
  const h = hands.live(0);
  if (h && h.typeIdx === ids.indexOf(TYPE)) {
    const f = footprint(stats, h.gx, h.gy, h.rot, box);
    glideGhost(glide, h.typeIdx, h.rot, (f.minX + f.maxX) / 2, (f.minY + f.maxY) / 2, t - last, b.controls.tv.handGlideS * 1000);
  }
  last = t;
  drawn.push([t, glide.x, glide.y]);
  if (!Number.isNaN(flipAt) && (glide.x - half) * dir > 0) {
    delays.push(t - flipAt);
    flipAt = Number.NaN;
  }
};
const pick = async (g: typeof game): Promise<void> => {
  await sleep(350);
  g.press("build");
  await sleep(60);
  g.pickBuilding(TYPE);
  await sleep(350);
};
await sleep(2500); // the round trips are known
await Promise.all(rig.phones.map((p) => pick(p.game!)));
walk(game, 1, 0);
await sleep(500);
for (let i = 0; i < flips; i++) {
  await sleep(450 + Math.random() * 100);
  half = rig.drawn(0).x;
  dir = -dir;
  rig.phones.forEach((p) => walk(p.game!, dir, 0));
  flipAt = performance.now();
}
await sleep(400);
delays.sort((x, y) => x - y);
const q = (p: number): number => Math.round(delays[Math.min(delays.length - 1, Math.floor(delays.length * p))] ?? -1);

let same = 0;
let oneOff = 0;
let more = 0;
let still = 0;
let stillSame = 0;
/** How many would match a picture this much later (ms): the best one at 0 = `handShowMs` is right. */
const SHIFTS = [-60, -45, -30, -15, 0, 15, 30, 45, 60];
const shifted: number[] = [];
const got: { gx: number; gy: number; rot: number }[] = [];
const place = rig.server.onPlaceBuilding.bind(rig.server);
rig.server.onPlaceBuilding = (c, m) => {
  if (rig.server.members.get(c.sessionId)?.slot === 0) got.push({ gx: m.gx, gy: m.gy, rot: m.rot });
  void place; // not built: the ground stays free and the run of places never ends at the limit
};
for (let i = 0; i < places; i++) {
  if (!game.build.carrying) await pick(game);
  const a = Math.random() * Math.PI * 2;
  const me = w.players.get("p0")!;
  const back = Math.hypot(me.x - 24, me.y - 16) > 8 ? Math.atan2(16 - me.y, 24 - me.x) : a;
  walk(game, Math.cos(back), Math.sin(back));
  const stands = i % 4 === 3;
  await sleep(300 + Math.random() * 250);
  if (stands) {
    game.pointerUp(1);
    await sleep(250);
  }
  const h = { ...hands.live(0)! };
  const n = got.length;
  const tapAt = performance.now();
  game.press("place");
  await until("the place", () => got.length > n, 3000).catch(() => {});
  const g = got[n];
  if (!g) continue;
  await sleep(100);
  const f = footprint(stats, g.gx, g.gy, g.rot, box);
  /** Lattice steps between the picture `ms` after the tap and what was placed. */
  const steps = (ms: number): number => {
    const d = drawn.findLast((e) => e[0] <= tapAt + ms)!;
    return Math.max(Math.round(Math.abs((f.minX + f.maxX) / 2 - d[1]) / BUILD_GRID_M), Math.round(Math.abs((f.minY + f.maxY) / 2 - d[2]) / BUILD_GRID_M));
  };
  const off = steps(0);
  if (!stands) SHIFTS.forEach((ms, k) => (shifted[k] = (shifted[k] ?? 0) + (steps(ms) === 0 ? 1 : 0)));
  if (stands) {
    still++;
    if (off === 0 && g.rot === h.rot) stillSame++;
  } else if (off === 0 && g.rot === h.rot) same++;
  else if (off <= 1 && g.rot === h.rot) oneOff++;
  else more++;
  if (i % 4 === 0) {
    game.press("cancel");
    await sleep(50);
  }
}
console.log(JSON.stringify({ rttMs, jitterMs, lossPct, flips, seen: delays.length, median: q(0.5), p95: q(0.95), max: q(1), walking: { same, oneOff, more }, matchesLater: Object.fromEntries(SHIFTS.map((ms, k) => [ms, shifted[k]])), standing: { still, stillSame }, stepM: BUILD_GRID_M, load: loadavg()[0]?.toFixed(1) }));
process.exit(0);
