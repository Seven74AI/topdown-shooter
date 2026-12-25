/**
 * Story 16.4 (AC 8): thumb-to-picture delay on the TV with the game's own code, the spike's way (`docs/art/tv-mode/spike/delay.ts`):
 * a phone flips its stick at random moments; the delay ends with the first drawn frame at least 2 cm back. "Still" = frames
 * between flips where the survivor should walk but moved less than half a frame's walk.
 *   npx tsx tools/tv/tvDelay.ts <rttMs> <jitterMs> <lossPct> <flips>
 */
import { loadavg } from "node:os";
import { sleep, startTvRig } from "./tvRig";

process.env.DEV_NO_WAVES = "1";
const [rttMs = 50, jitterMs = 10, lossPct = 0, flips = 60] = process.argv.slice(2).map(Number);
const rig = await startTvRig(4, { rttMs, jitterMs, lossPct });
const truth = rig.truth(0);
const speed = rig.world().balance.player.speedMps;
let dir = 1;
let flipAt = 0;
let open = false;
let peak = 0;
let lastX = Number.NaN;
let lastT = 0;
let frames = 0;
let still = 0;
const got: number[] = [];
rig.phones.forEach((p) => (p.stick.moveX = 1));
rig.onFrame = (t) => {
  const x = rig.drawn(0).x;
  const dt = (t - lastT) / 1000;
  if (!open && !Number.isNaN(lastX)) {
    frames++;
    if (Math.abs(x - lastX) < speed * dt * 0.5) still++;
  }
  if (open && (peak - x) * -dir > 0.02) {
    got.push(t - flipAt);
    open = false;
  }
  peak = open ? (dir < 0 ? Math.max(peak, x) : Math.min(peak, x)) : x;
  lastX = x;
  lastT = t;
};
await sleep(600);
for (let i = -6; i < flips; i++) {
  await sleep(650 + Math.random() * 100);
  if (i === 0) got.length = frames = still = 0;
  dir = -dir;
  for (const p of rig.phones) p.stick.moveX = dir;
  flipAt = performance.now();
  open = true;
}
await sleep(500);
got.sort((a, b) => a - b);
const q = (p: number): number => Math.round(got[Math.min(got.length - 1, Math.floor(got.length * p))] ?? -1);
const s = rig.survivor(0);
console.log(JSON.stringify({ rttMs, jitterMs, lossPct, flips, seen: got.length, median: q(0.5), p95: q(0.95), stillPct: +((100 * still) / frames).toFixed(1), starved: s.starved, corrections: s.predictor.stats.corrections, serverStatus: truth.status, load: loadavg()[0]?.toFixed(1) }));
process.exit(0);
