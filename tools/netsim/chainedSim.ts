/**
 * Network harness for the Chained's line (Story 15.8): the real server `RunController` and the real phone parts (Predictor,
 * ServerClock, AdaptiveDelay, the horde stream, StepPacing), joined by `hitsSim`'s simulated line.
 *
 * One player among a pair that never dies and walks by its own rules (now and then put near the player again). The player runs
 * about, turns at random moments, stands, or runs from the line as they see it coming. For each of their inputs the harness
 * keeps how near the line came to them AS DRAWN on their own screen (the interpolated bodies, the smoothed survivor), and
 * compares it with the knocks of the server.
 */
import { HordeStreamDecoder, INPUT_BYTES, NEUTRAL_INPUT, NO_SYSTEMS, PLACEHOLDER_MAP, TICK_DT_S, addPlayer, createRng, createWorld, knockPlayerDir, lineTight, linkPair, loadBalance, nearestOnLine, quantizeInput, spawnZombie, type PlayerInput } from "@topdown/shared";
import { AdaptiveDelay } from "../../apps/client/src/net/adaptiveDelay";
import { HordeBuffer, HordeSample } from "../../apps/client/src/net/hordeBuffer";
import { HordeDecoder } from "../../apps/client/src/net/hordeDecoder";
import { mirrorZombies } from "../../apps/client/src/net/mirrorZombies";
import { Predictor } from "../../apps/client/src/net/prediction";
import { ServerClock } from "../../apps/client/src/net/serverClock";
import { StepPacing } from "../../apps/client/src/net/stepPacing";
import { viewTickOf } from "../../apps/client/src/net/viewTick";
import { HordeEncoder, newHordeStats } from "../../apps/server/src/net/hordeEncoder";
import { RunController } from "../../apps/server/src/run/RunController";
import { Link } from "./hitsSim";

const TICK_MS = TICK_DT_S * 1000;
const FRAME_MS = 1000 / 60;
const ME = "p0";

export interface ChainedOptions {
  seed: number;
  seconds: number;
  oneWayMs: number;
  jitterHalfMs: number;
  loss?: { pct: number; stallMs: number };
  /** The control: the server decides on its own tick, as if nobody had a view. */
  noView?: boolean;
  /** The measure: every hit throws them as a Brute does instead. */
  brute?: boolean;
  /** An owner and a dog in place of two people. */
  dog?: boolean;
}

export interface ChainedResult {
  knocks: number;
  /** Per knock: the least room (m) between the drawn line and the drawn body round that input (0 or less: it touched them). */
  roomP95: number;
  roomMax: number;
  /** Knocks with over 5 cm of room on their own screen. */
  unfair: number;
  /** The drawn line went at least 10 cm into them while it moved, they could be knocked, and no knock came. */
  missed: number;
  /** Knocks sooner than `againS` after the last. */
  early: number;
  /** Knocks whose way isn't the drawn line's. */
  wrongWay: number;
  snaps: number;
  /** Largest correction of the prediction in the second after a knock's news, and at any other time. */
  knockMaxM: number;
  elsewhereMaxM: number;
  /** After everything arrived (mm). */
  endGapMm: number;
}

interface Down {
  tick: number;
  queued: number;
  ack: number;
  x: number;
  y: number;
  k: number;
  dx: number;
  dy: number;
  mm: number;
  horde: Uint8Array;
}
/** What the screen showed from one input to the next. */
interface Shown {
  room: number;
  /** The deepest the moving line stood in the body (m). */
  deep: number;
  nx: number;
  ny: number;
}

export function simulateChained(o: ChainedOptions): ChainedResult {
  const balance = loadBalance();
  const tie = balance.zombies.types.chained!.tie!;
  const rng = createRng(o.seed);
  const ctrl = new RunController({ balance, seed: o.seed, players: [{ playerId: ME, slot: 0 }], systems: { waves: () => {} }, map: PLACEHOLDER_MAP });
  const world = ctrl.world;
  world.run.phase = "wave";
  const sp = world.players.get(ME)!;
  const { widthM, heightM } = world.map;
  sp.x = sp.prevX = widthM / 2;
  sp.y = sp.prevY = heightM / 2;
  ctrl.setRtt(ME, 2 * o.oneWayMs);
  const z = world.zombies;
  const a = spawnZombie(world, "chained", sp.x - 6, sp.y);
  const b = spawnZombie(world, o.dog ? "chained_dog" : "chained", sp.x - 6, sp.y + 0.8);
  linkPair(world, a, b);
  const enc = new HordeEncoder();
  const encStats = newHordeStats();
  let frame = new Uint8Array(0);
  const socket = { state: 1, ref: { bufferedAmount: 0 }, sendBytes: (_t: number, bytes: Uint8Array) => void (frame = bytes.slice()) };
  const up = new Link<PlayerInput>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);
  const down = new Link<Down>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);

  const mirror = createWorld({ balance, seed: 0, map: PLACEHOLDER_MAP, systems: NO_SYSTEMS });
  addPlayer(mirror, ME, 0, 0);
  const predictor = new Predictor(balance, PLACEHOLDER_MAP, ME);
  const clock = new ServerClock();
  const delay = new AdaptiveDelay();
  const pacing = new StepPacing();
  const sample = new HordeSample();
  const buffer = new HordeBuffer();
  const stream = new HordeStreamDecoder();
  const sink = new HordeDecoder(buffer, stream);
  const scratch = new Uint8Array(INPUT_BYTES);
  let newest = -1;

  const shown = new Map<number, Shown>();
  const knocks: { seq: number; tick: number; dirX: number; dirY: number }[] = [];
  world.events.subscribe((e) => {
    if (e.type !== "chained.swept") return;
    const { hitKnockbackM, knockbackS } = balance.zombies.types.brute!;
    if (o.brute) knockPlayerDir(sp, e.dirX, e.dirY, hitKnockbackM, knockbackS);
    knocks.push({ seq: ctrl.ackSeq(ME), tick: world.tick, dirX: e.dirX, dirY: e.dirY });
  });
  let row: Shown = { room: Infinity, deep: 0, nx: 0, ny: 0 };
  const last = { ok: false, ax: 0, ay: 0, bx: 0, by: 0 };
  let heading = 0;
  let turnAtMs = 0;
  let stand = false;
  let flee = false;
  let accMs = 0;
  let seq = 0;
  let nextServerMs = Math.floor(rng.range(0, TICK_MS));
  let nextFrameMs = 0;
  let lastFrameMs = 0;
  let knockNewsMs = -Infinity;
  let knockMaxM = 0;
  let elsewhereMaxM = 0;
  const endMs = o.seconds * 1000;
  const ins: PlayerInput[] = [];
  const downs: Down[] = [];

  for (let t = 0; t < endMs + 3000; t++) {
    const over = t >= endMs; // the stick is let go: everything arrives
    if (t >= nextServerMs) {
      nextServerMs += TICK_MS;
      up.take(t, ins);
      for (const i of ins) ctrl.queueInput(ME, o.noView ? { ...i, viewTick: -1 } : i);
      sp.hp = 100;
      if (over) clearLine(z, a, b);
      else if (Math.hypot(z.x[a]! - sp.x, z.y[a]! - sp.y) > 9) {
        // Left behind: they come from another side.
        const w = rng.range(0, 2 * Math.PI);
        const x = Math.min(widthM - 2, Math.max(1, sp.x + Math.cos(w) * 5));
        const y = Math.min(heightM - 2, Math.max(1, sp.y + Math.sin(w) * 5));
        z.x[a] = z.prevX[a] = z.x[b] = z.prevX[b] = x;
        z.y[a] = z.prevY[a] = y;
        z.y[b] = z.prevY[b] = y + 0.8;
      }
      ctrl.tick();
      enc.prepare(world);
      enc.send(world, socket as never, encStats, sp.x, sp.y);
      down.send(t, { tick: world.tick, queued: ctrl.queuedAtTick(ME), ack: ctrl.ackSeq(ME), x: Math.fround(sp.x), y: Math.fround(sp.y), k: sp.knockTicks, dx: sp.knockDx, dy: sp.knockDy, mm: sp.knockStepMm, horde: frame });
    }
    if (t < nextFrameMs) continue;
    nextFrameMs += FRAME_MS;
    const dtMs = t - lastFrameMs;
    lastFrameMs = t;
    down.take(t, downs);
    for (const d of downs) {
      stream.decode(d.horde, sink);
      newest = d.tick;
      clock.sample(t, d.tick);
      delay.sample(t, d.tick, clock.rawOffsetMs);
      pacing.onPatch(d.queued);
      if (d.k > 0) knockNewsMs = t;
      predictor.reconcile(d.ack, d.x, d.y, "alive", 0, 0, d.k, d.dx, d.dy, d.mm);
      if (t - knockNewsMs < 1000) knockMaxM = Math.max(knockMaxM, predictor.stats.lastErrorM);
      else elsewhereMaxM = Math.max(elsewhereMaxM, predictor.stats.lastErrorM);
    }
    if (!clock.ready) continue;
    const renderTick = delay.advance(t, clock.estimateTick(t), newest);
    buffer.sample(renderTick, sample);
    mirrorZombies(sample, mirror);
    const mz = mirror.zombies;
    const known = mz.alivePos[a]! >= 0 && mz.alivePos[b]! >= 0;
    const [ax, ay, bx, by] = [mz.x[a]!, mz.y[a]!, mz.x[b]!, mz.y[b]!];
    accMs += dtMs * pacing.frame();
    while (accMs >= TICK_MS) {
      accMs -= TICK_MS;
      if (t >= turnAtMs) {
        turnAtMs = t + rng.range(120, 900);
        heading = rng.range(0, 2 * Math.PI);
        stand = rng.range(0, 1) < 0.35;
        flee = rng.range(0, 1) < 0.4;
      }
      let mx = stand ? 0 : Math.cos(heading);
      let my = stand ? 0 : Math.sin(heading);
      const cx = widthM / 2 - predictor.x;
      const cy = heightM / 2 - predictor.y;
      if (!stand && Math.hypot(cx, cy) > 6) {
        mx = cx / Math.hypot(cx, cy);
        my = cy / Math.hypot(cx, cy);
      }
      if (flee && known) {
        const u = nearestOnLine(ax, ay, bx, by, predictor.x, predictor.y);
        const ox = predictor.x - ax - (bx - ax) * u;
        const oy = predictor.y - ay - (by - ay) * u;
        const d = Math.hypot(ox, oy);
        if (d < 1.1 && d > 0) {
          mx = ox / d;
          my = oy / d;
        }
      }
      const input: PlayerInput = { ...NEUTRAL_INPUT, seq: ++seq, moveX: over ? 0 : mx, moveY: over ? 0 : my, aimX: 1, aimY: 0, viewTick: viewTickOf(Math.min(renderTick, newest)) };
      quantizeInput(input, scratch);
      up.send(t, { ...input });
      predictor.applyLocal(input);
      shown.set(seq, row); // what was drawn up to this input
      row = { room: Infinity, deep: 0, nx: 0, ny: 0 };
    }
    // This frame, as drawn.
    const alpha = accMs / TICK_MS;
    const px = predictor.renderX(alpha);
    const py = predictor.renderY(alpha);
    if (known && lineTight(mirror, ax, ay, bx, by)) {
      const u = nearestOnLine(ax, ay, bx, by, px, py);
      const lx = ax + (bx - ax) * u;
      const ly = ay + (by - ay) * u;
      const room = Math.hypot(px - lx, py - ly) - sp.radiusM;
      row.room = Math.min(row.room, room);
      if (last.ok) {
        const mx = lx - last.ax - (last.bx - last.ax) * u;
        const my = ly - last.ay - (last.by - last.ay) * u;
        const len = Math.hypot(bx - ax, by - ay);
        const across = (mx * -(by - ay) + my * (bx - ax)) / len;
        const perTick = Math.abs(across) * (TICK_MS / dtMs);
        if (perTick > tie.moveM / 2) {
          // (also a line that is just turning: it knocks the way it has begun to go)
          row.nx = (-(by - ay) / len) * Math.sign(across);
          row.ny = ((bx - ax) / len) * Math.sign(across);
        }
        if (perTick > tie.moveM * 1.5) row.deep = Math.max(row.deep, -room);
      }
      Object.assign(last, { ok: true, ax, ay, bx, by });
    } else last.ok = false;
    predictor.frame(dtMs / 1000);
  }

  const rooms: number[] = [];
  let unfair = 0;
  let early = 0;
  let wrongWay = 0;
  knocks.forEach((k, i) => {
    let room = Infinity;
    let dot = -2;
    for (let q = k.seq - 1; q <= k.seq + 1; q++) {
      const s = shown.get(q);
      if (!s) continue;
      room = Math.min(room, s.room);
      if (s.nx !== 0 || s.ny !== 0) dot = Math.max(dot, s.nx * k.dirX + s.ny * k.dirY);
    }
    rooms.push(room);
    if (room > 0.05) unfair++;
    if (dot > -2 && dot < 0.8) wrongWay++;
    if (i > 0 && k.tick - knocks[i - 1]!.tick < tie.againS / TICK_DT_S) early++;
  });
  let missed = 0;
  let next = 0;
  let freeAt = 0;
  for (let q = 1; q <= seq; q++) {
    while (next < knocks.length && knocks[next]!.seq <= q + 3) freeAt = knocks[next++]!.seq + Math.ceil(tie.againS / TICK_DT_S) + 4;
    if (q >= freeAt && (shown.get(q)?.deep ?? 0) > 0.1) {
      missed++;
      freeAt = q + 30;
    }
  }
  rooms.sort((p, q) => p - q);
  return { knocks: knocks.length, roomP95: rooms[Math.floor(rooms.length * 0.95)] ?? 0, roomMax: rooms[rooms.length - 1] ?? 0, unfair, missed, early, wrongWay, snaps: predictor.stats.snaps, knockMaxM, elsewhereMaxM, endGapMm: Math.hypot(predictor.x - sp.x, predictor.y - sp.y) * 1000 };
}

function clearLine(z: { x: Float32Array; y: Float32Array }, a: number, b: number): void {
  z.x[a] = z.x[b] = 1;
  z.y[a] = 1;
  z.y[b] = 2;
}
