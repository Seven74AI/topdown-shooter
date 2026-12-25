/**
 * Story 16.1 spike (throwaway): thumb-to-picture delay of a phone controlling a survivor drawn on ANOTHER screen.
 * A real game server, two clients, each on its own lagged line. The "phone" flips its stick at random moments; the
 * "TV" draws at 60 fps with several smoothing rules on the same data. Both clients share one clock (one process).
 *   npx tsx docs/art/tv-mode/spike/delay.ts <rttMs> <jitterMs> <lossPct> <flips>
 */
import { BYTES, C2S, INPUT_BYTES, NEUTRAL_INPUT, encodeInput } from "@topdown/shared";
import { bootTestServer } from "../../../../apps/server/src/test/bootTestServer";
import { AdaptiveDelay } from "../../../../apps/client/src/net/adaptiveDelay";
import { ServerClock } from "../../../../apps/client/src/net/serverClock";
import { SnapshotRing } from "../../../../apps/client/src/net/snapshots";
import { BotClient } from "../../../../tools/bots/botClient";
import { startLagLine } from "../../../../tools/netaudit/lagLine";

process.env.DEV_NO_WAVES = "1";
const [rtt = 0, jitter = 0, loss = 0, flips = 40] = process.argv.slice(2).map(Number);
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const now = (): number => performance.now();
const { colyseus, port } = await bootTestServer();
const mk = () => startLagLine({ listen: 0, target: port, rttMs: rtt, jitterMs: jitter, lossPct: loss, stallMs: 200 });
const [l1, l2] = [await mk(), await mk()];
const log = (): void => {};
const phone = await BotClient.connect({ url: `http://127.0.0.1:${l1.port}`, name: "Phone", log });
const tv = await BotClient.connect({ url: `http://127.0.0.1:${l2.port}`, name: "TV", roomId: phone.roomId, log });
const room = colyseus.getRoomById(phone.roomId) as any;
while (![...room.members.values()].every((m: any) => room.state.players.get(m.playerId)?.ready)) await wait(50);
phone.room.send(C2S.RUN_START, {});
while (room.state.phase === "lobby") await wait(20);
await wait(400);
for (const b of [phone, tv] as any[]) clearInterval(b.timer); // no bot play: this script holds the stick

// ── the TV ──
const ring = new SnapshotRing(), clock = new ServerClock(), adaptive = new AdaptiveDelay();
let lastTick = -1;
tv.room.onStateChange((s: any) => {
  if (s.tick === lastTick) return;
  lastTick = s.tick;
  const t = now();
  clock.sample(t, s.tick);
  adaptive.sample(t, s.tick, clock.rawOffsetMs);
  ring.push(s);
});
const RULES = ["today", "floor50", "newest", "relay"] as const;
// relay: the server forwards the phone's input to the TV the moment it arrives; the TV walks the survivor itself
// (x only: open street, no corrections) and draws it moving toward that target at walking speed, a little faster
// when it is behind by more than one step.
let target = Number.NaN, relayX = Number.NaN, lastFrame = 0, relayStill = 0;
const STEP_M = 4.5 * 0.05;
const onInput = room.onInput.bind(room);
room.onInput = (c: any, input: any) => {
  onInput(c, input);
  if (c.sessionId !== phone.room.sessionId) return;
  room.clients.find((k: any) => k.sessionId === tv.room.sessionId)?.send("spike.input", input.moveX);
};
tv.room.onMessage("spike.input", (mx: number) => { if (Number.isNaN(target)) { target = relayX = 0; } target += Math.sign(mx) * STEP_M; });
type Rule = (typeof RULES)[number];
const out = { x: 0, y: 0, heading: 0, grab: "" };
const drawn: Record<Rule, number> = { today: 0, floor50: 0, newest: 0, relay: 0 };
const peak: Record<Rule, number> = { today: 0, floor50: 0, newest: 0, relay: 0 };
const got: Record<Rule, number[]> = { today: [], floor50: [], newest: [], relay: [] };
const server: number[] = [], delays: number[] = [];
let dir = 1, flipAt = 0, open = new Set<string>(), serverPeak = 0, slow = Number.NaN, frozen = 0, frames = 0;
const me = () => room.controller.world.players.get(phone.playerId);
const seen = (k: string, x: number, peakX: number): boolean => open.has(k) && (peakX - x) * -dir > 0.02;
const frame = setInterval(() => {
  const t = now(), est = clock.estimateTick(t);
  if (Number.isNaN(est)) return;
  const at: Record<Rule, number> = { today: adaptive.advance(t, est, ring.latestTick), floor50: 0, newest: ring.latestTick, relay: 0 };
  // floor50: 95 % of packets' lateness + 10 ms instead of + 50 ms and a 100 ms floor; monotonic
  const want = est - Math.min(250, Math.max(50, adaptive.lateP95Ms + 10)) / 50;
  slow = Number.isNaN(slow) ? want : Math.max(slow, want);
  at.floor50 = slow;
  frames++;
  if (slow > ring.latestTick) frozen++;
  delays.push(adaptive.delayMs);
  const dt = lastFrame ? (t - lastFrame) / 1000 : 0;
  lastFrame = t;
  const gap = target - relayX, v = 4.5 * (Math.abs(gap) > STEP_M ? 1.25 : 1) * dt;
  if (Math.abs(gap) < v * 0.5) relayStill++;
  relayX += Math.max(-v, Math.min(v, gap)) || 0;
  for (const r of RULES) {
    if (r === "relay") out.x = relayX;
    else if (!ring.sample(phone.slot, at[r], out)) continue;
    drawn[r] = out.x;
    if (seen(r, out.x, peak[r])) { got[r].push(t - flipAt); open.delete(r); }
    peak[r] = open.has(r) ? (dir < 0 ? Math.max(peak[r], out.x) : Math.min(peak[r], out.x)) : out.x;
  }
}, 1000 / 60);
const watch = setInterval(() => {
  const x = me()?.x ?? 0;
  if (seen("server", x, serverPeak)) { server.push(now() - flipAt); open.delete("server"); }
  serverPeak = open.has("server") ? (dir < 0 ? Math.max(serverPeak, x) : Math.min(serverPeak, x)) : x;
}, 2);

// ── the phone: one input per 50 ms step with the stick as it is then, like the real client ──
let seq = (phone as any).seq as number;
const bytes = new Uint8Array(INPUT_BYTES);
let next = now();
let stop = false;
const phoneStep = (): void => {
  if (stop) return;
  encodeInput({ ...NEUTRAL_INPUT, seq: ++seq, moveX: dir } as never, bytes);
  phone.room.sendBytes(BYTES.INPUT, bytes);
  next += 50;
  setTimeout(phoneStep, Math.max(0, next - now()));
};
phoneStep();
await wait(500);
let missed = 0;
for (let i = -6; i < flips; i++) {
  await wait(650 + Math.random() * 100);
  if (open.size && i > 0) missed++;
  if (i === 0) { for (const r of RULES) got[r].length = 0; server.length = 0; delays.length = 0; frames = frozen = relayStill = 0; }
  dir = -dir;
  flipAt = now();
  open = new Set(["server", ...RULES]);
}
await wait(700);
stop = true;
clearInterval(frame); clearInterval(watch);
const q = (a: number[], p: number): number => Math.round([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? -1);
const row = (a: number[]) => ({ n: a.length, median: q(a, 0.5), p95: q(a, 0.95) });
console.log(JSON.stringify({ rtt, jitter, loss, flips, missed, serverActs: row(server), ...Object.fromEntries(RULES.map((r) => [r, row(got[r])])), smoothingMs: q(delays, 0.5), floor50DryPct: +((100 * frozen) / frames).toFixed(1), relayStillPct: +((100 * relayStill) / frames).toFixed(1) }));
process.exit(0);
