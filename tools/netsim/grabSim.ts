/**
 * Network harness for a Grabber's hold (Story 15.7): the real server `RunController` and the real phone parts (Predictor,
 * ServerClock, AdaptiveDelay, the horde stream, StepPacing), joined by `hitsSim`'s simulated line.
 *
 * One player runs about without a pause; a friend stands far off. A Grabber is put near the player again and again. While it
 * opens its arms (as the phone draws it) the player runs to and fro in front of it, and at a random moment in the last `leaveMs` before the
 * snatch they turn and run, half of the times. So many are just in and many just out of its reach when the arms close. In a hold the player
 * keeps the stick pushed, and now and then the Grabber is killed, or the line really drops and comes back.
 *
 * It counts, for each snatch, what the player's own screen decided and what the server decided, and how far the prediction
 * was corrected round the start and the end of each hold.
 */
import { GRAB, HordeStreamDecoder, INPUT_BYTES, NEUTRAL_INPUT, NO_SYSTEMS, PLACEHOLDER_MAP, TICK_DT_S, TICK_RATE_HZ, ZOMBIE_STATE, addPlayer, createRng, headingToRad, createWorld, grabStatsOf, isWindupState, isZombieAlive, killZombie, loadBalance, quantizeInput, spawnZombie, type PlayerInput } from "@topdown/shared";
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
const FRIEND = "p1";
/** Reconciles this long after a hold's start or end reached the player still count for it. */
const NEAR_MS = 1000;

export interface GrabOptions {
  seed: number;
  /** Stop after this many holds (or `maxS`). */
  holds: number;
  maxS: number;
  oneWayMs: number;
  jitterHalfMs: number;
  loss?: { pct: number; stallMs: number };
  /** The player turns away at a random moment this long before the snatch (ms, on their screen). */
  leaveMs: number;
  /** Share of the holds in which the line drops (a real drop, 0.5 to 2.5 s) in the middle. */
  drops?: number;
  /** Share of the holds whose Grabber is killed at a random moment. */
  kills?: number;
  /** The line gets this much slower each way while the arms open (ms), and as fast again after the grab. */
  growMs?: number;
  /** No Grabber at all: how much the line alone corrects. */
  control?: boolean;
  /** The view may pass the newest state (what `NetSimHost` forbids): shows why it must not. */
  noClamp?: boolean;
}

export interface GrabResult {
  snatches: number;
  /** The player's own screen: caught or out. */
  ownHeld: number;
  ownOut: number;
  /** The own screen and the server disagree. */
  disagree: number;
  /** Out of reach on the own screen when the arms snatched (positions as drawn), yet held. */
  unfair: number;
  serverHolds: number;
  /** Largest correction (m) within a second of a hold's start / end, and how many were over 5 cm. */
  startMaxM: number;
  endMaxM: number;
  over5cm: number;
  /** Corrections of 5 cm and more at any other time, and the largest: the line's own. */
  elsewhereOver5cm: number;
  elsewhereMaxM: number;
  drops: number;
  killed: number;
  /** Hold lengths as the player lived them (s): shortest and longest without a kill or a drop. */
  shortestS: number;
  longestS: number;
  hpLost: number;
  /** Where both stand once every input has arrived (mm apart). */
  endGapMm: number;
  seconds: number;
}

interface Down {
  tick: number;
  queued: number;
  ack: number;
  x: number;
  y: number;
  grab: string;
  horde: Uint8Array;
}

/** One run (see the top of the file). */
export function simulateGrabs(o: GrabOptions): GrabResult {
  const balance = loadBalance();
  const rng = createRng(o.seed);
  const g = grabStatsOf(balance);
  if (!g) throw new Error("no grabber");
  const ctrl = new RunController({ balance, seed: o.seed, players: [{ playerId: ME, slot: 0 }, { playerId: FRIEND, slot: 1 }], systems: { waves: () => {} }, map: PLACEHOLDER_MAP });
  const world = ctrl.world;
  world.run.phase = "wave";
  const sp = world.players.get(ME);
  const friend = world.players.get(FRIEND);
  if (!sp || !friend) throw new Error("no player");
  const { widthM, heightM } = world.map;
  sp.x = sp.prevX = widthM / 2;
  sp.y = sp.prevY = heightM / 2;
  friend.x = friend.prevX = 1;
  friend.y = friend.prevY = 1;
  ctrl.setRtt(ME, 2 * o.oneWayMs);
  const z = world.zombies;
  const enc = new HordeEncoder();
  const encStats = newHordeStats();
  let frame = new Uint8Array(0);
  const socket = { state: 1, ref: { bufferedAmount: 0 }, sendBytes: (_t: number, b: Uint8Array) => void (frame = b.slice()) };
  let up = new Link<PlayerInput>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);
  let down = new Link<Down>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);

  // The phone.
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

  const r: GrabResult = { snatches: 0, ownHeld: 0, ownOut: 0, disagree: 0, unfair: 0, serverHolds: 0, startMaxM: 0, endMaxM: 0, over5cm: 0, elsewhereOver5cm: 0, elsewhereMaxM: 0, drops: 0, killed: 0, shortestS: Infinity, longestS: 0, hpLost: 0, endGapMm: 0, seconds: 0 };
  /** By snatch tick: what the own screen and the server made of it. */
  const own = new Map<number, boolean>();
  const server = new Map<number, boolean>();
  let grabber = -1;
  let gen = 0;
  let nextSpawnMs = 1500;
  let killAtMs = Infinity;
  let dropAtMs = Infinity;
  let backAtMs = Infinity;
  let offline = false;
  let spoiled = false;
  let startMs = -Infinity;
  let endMs = -Infinity;
  let lastPhase: number = GRAB.NONE;
  let lastServerPhase: number = GRAB.NONE;
  let serverTickT = 0;
  let ownT = 0;
  let outAsDrawn = false;
  let heading = 0;
  let way = 1;
  let turnAtMs = 0;
  let leaveAtMs = Infinity;
  let sawWindup = -1;
  let accMs = 0;
  let seq = 0;
  let nextServerMs = Math.floor(rng.range(0, TICK_MS));
  let nextFrameMs = 0;
  let lastFrameMs = 0;
  let settleMs = Infinity;
  let slower = 0;
  const ins: PlayerInput[] = [];
  const downs: Down[] = [];

  for (let t = 0; t < o.maxS * 1000; t++) {
    r.seconds = t / 1000;
    if (settleMs === Infinity && r.ownHeld >= o.holds && sp.grabPhase === GRAB.NONE && lastPhase === GRAB.NONE && !offline) settleMs = t + 3000; // the stick is let go: everything arrives
    if (t >= settleMs) break;
    if (t >= dropAtMs) {
      dropAtMs = Infinity;
      backAtMs = t + rng.range(500, 2500);
      offline = true;
      r.drops++;
      spoiled = true;
      ctrl.dropPlayer(ME);
      up = new Link<PlayerInput>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);
      down = new Link<Down>(o.oneWayMs, o.jitterHalfMs, rng, o.loss);
    }
    if (t >= backAtMs) {
      backAtMs = Infinity;
      offline = false;
      ctrl.cancelDrop(ME);
      enc.resetHordeStream(socket);
    }
    if (t >= nextServerMs) {
      nextServerMs += TICK_MS;
      up.take(t, ins);
      if (!offline) for (const i of ins) ctrl.queueInput(ME, i);
      if (t >= killAtMs && grabber >= 0 && sp.grabPhase !== GRAB.NONE && isZombieAlive(z, grabber)) {
        killAtMs = Infinity;
        spoiled = true;
        r.killed++;
        killZombie(world, grabber, FRIEND, "pistol");
      }
      if (sp.hp < 50) sp.hp = 100;
      const hp = sp.hp;
      ctrl.tick();
      r.hpLost += Math.max(0, hp - sp.hp);
      if (sp.grabPhase !== GRAB.NONE) serverTickT = sp.grabTick;
      if (sp.grabPhase === GRAB.HELD && lastServerPhase !== GRAB.HELD) {
        server.set(serverTickT, true);
        r.serverHolds++;
      }
      if (sp.grabPhase === GRAB.NONE && lastServerPhase !== GRAB.NONE && lastServerPhase !== GRAB.HELD) server.set(serverTickT, false);
      lastServerPhase = sp.grabPhase;
      if (o.growMs) {
        const opens = grabber >= 0 && isZombieAlive(z, grabber) && isWindupState(z.state[grabber] as number);
        const perTick = o.growMs / (g.openS * TICK_RATE_HZ);
        if (opens) slower = Math.min(o.growMs, slower + perTick);
        else if (sp.grabPhase === GRAB.NONE) slower = Math.max(0, slower - perTick);
      }
      // A new Grabber beside the running player; an old one is taken away once it is done with them.
      const alive = grabber >= 0 && isZombieAlive(z, grabber) && z.generation[grabber] === gen;
      if (!o.control && alive && z.state[grabber] === ZOMBIE_STATE.SLIP && sp.grabPhase === GRAB.NONE) {
        killZombie(world, grabber, null, "pistol");
        nextSpawnMs = t + rng.range(300, 1500);
        sp.grabSafeTick = 0; // the harness doesn't wait out the 3 s
      } else if (!o.control && !alive && t >= nextSpawnMs && settleMs === Infinity && sp.grabPhase === GRAB.NONE && sp.grabSafeTick <= world.tick) {
        const a = rng.range(0, 2 * Math.PI);
        grabber = spawnZombie(world, "grabber", Math.min(widthM - 1, Math.max(1, sp.x + Math.cos(a) * 0.9)), Math.min(heightM - 1, Math.max(1, sp.y + Math.sin(a) * 0.9)));
        gen = z.generation[grabber] as number;
      } else if (alive && z.state[grabber] === ZOMBIE_STATE.CHASE && Math.hypot((z.x[grabber] as number) - sp.x, (z.y[grabber] as number) - sp.y) > 2) {
        z.x[grabber] = Math.min(widthM - 1, Math.max(1, sp.x + 1)); // the run left it behind: put beside them again
        z.y[grabber] = sp.y;
      }
      enc.prepare(world);
      enc.send(world, socket as never, encStats, sp.x, sp.y);
      if (!offline) down.send(t + slower, { tick: world.tick, queued: ctrl.queuedAtTick(ME), ack: ctrl.ackSeq(ME), x: Math.fround(sp.x), y: Math.fround(sp.y), grab: sp.grabWire, horde: frame });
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
      predictor.reconcile(d.ack, d.x, d.y, "alive", 0, 0, 0, 0, 0, 0, 0, d.grab);
      const e = predictor.stats.lastErrorM;
      const nearStart = t - startMs < NEAR_MS;
      const nearEnd = t - endMs < NEAR_MS;
      const held = predictor.me?.grabPhase === GRAB.HELD;
      if (nearStart || held) r.startMaxM = Math.max(r.startMaxM, e);
      else if (nearEnd) r.endMaxM = Math.max(r.endMaxM, e);
      else r.elsewhereMaxM = Math.max(r.elsewhereMaxM, e);
      if (e > 0.05) {
        if (nearStart || nearEnd || held) r.over5cm++;
        else r.elsewhereOver5cm++;
      }
    }
    if (!clock.ready || offline) continue;
    const renderTick = delay.advance(t, clock.estimateTick(t), newest);
    buffer.sample(renderTick, sample);
    mirrorZombies(sample, mirror);
    // The Grabber as drawn.
    const mz = mirror.zombies;
    let gx = 0;
    let gy = 0;
    let look = 0;
    let windup = false;
    let seen = false;
    let near = false;
    for (let i = 0; i < mz.aliveCount; i++) {
      const id = mz.aliveIds[i] as number;
      gx = mz.x[id] as number;
      gy = mz.y[id] as number;
      windup = isWindupState(mz.state[id] as number);
      look = headingToRad(mz.heading[id] as number);
      seen = true;
      near = mz.state[id] === ZOMBIE_STATE.CHASE;
    }
    if (windup && sawWindup < 0) {
      sawWindup = t;
      leaveAtMs = rng.range(0, 1) < 0.5 ? Infinity : t + g.openS * 1000 - rng.range(0, o.leaveMs);
    }
    if (!windup) sawWindup = -1;
    if (near) leaveAtMs = Infinity;
    accMs += dtMs * pacing.frame();
    while (accMs >= TICK_MS) {
      accMs -= TICK_MS;
      const px = predictor.x;
      const py = predictor.y;
      if (t >= turnAtMs) {
        turnAtMs = t + rng.range(150, 900);
        heading = rng.range(0, 2 * Math.PI);
      }
      let mx = Math.cos(heading);
      let my = Math.sin(heading);
      const cx = widthM / 2 - px;
      const cy = heightM / 2 - py;
      if (Math.hypot(cx, cy) > 6) {
        mx = cx / Math.hypot(cx, cy);
        my = cy / Math.hypot(cx, cy);
      }
      if (seen && t < leaveAtMs && (windup || near)) {
        // Round it, a little inside its reach.
        const ox = px - gx;
        const oy = py - gy;
        const d = Math.hypot(ox, oy) || 1;
        const pull = (0.95 - d) * 2;
        // To and fro in front of it: turned round at 50 degrees off its look.
        const hx = Math.cos(look);
        const hy = Math.sin(look);
        const side = (hx * oy - hy * ox) / d;
        if (side > 0.77) way = -1;
        else if (side < -0.77) way = 1;
        mx = (-oy / d) * way + (ox / d) * pull;
        my = (ox / d) * way + (oy / d) * pull;
      }
      const m = settleMs < Infinity ? Infinity : Math.max(1, Math.hypot(mx, my));
      const aim = rng.range(0, 2 * Math.PI);
      const view = viewTickOf(o.noClamp ? renderTick : Math.min(renderTick, newest));
      const input: PlayerInput = { ...NEUTRAL_INPUT, seq: ++seq, moveX: mx / m, moveY: my / m, aimX: Math.cos(aim), aimY: Math.sin(aim), viewTick: view };
      quantizeInput(input, scratch);
      up.send(t + slower, { ...input });
      predictor.applyLocal(input);
      const me = predictor.me;
      if (!me) continue;
      if (me.grabPhase !== GRAB.NONE) ownT = me.grabTick;
      if (me.grabPhase !== lastPhase) {
        if (lastPhase === GRAB.OFFERED && me.grabPhase !== GRAB.NONE && outAsDrawn) r.unfair++;
        if (me.grabPhase === GRAB.HELD) {
          own.set(ownT, true);
          r.ownHeld++;
          startMs = t;
          spoiled = false;
          if (rng.range(0, 1) < (o.kills ?? 0)) killAtMs = t + rng.range(0, 4000);
          else if (rng.range(0, 1) < (o.drops ?? 0)) dropAtMs = t + rng.range(200, 4000);
        } else if (me.grabPhase === GRAB.NONE && lastPhase === GRAB.HELD) {
          endMs = t;
          if (!spoiled) {
            r.shortestS = Math.min(r.shortestS, (t - startMs) / 1000);
            r.longestS = Math.max(r.longestS, (t - startMs) / 1000);
          }
        } else if (me.grabPhase === GRAB.NONE) {
          own.set(ownT, false);
          r.ownOut++;
        }
        lastPhase = me.grabPhase;
      }
    }
    // Out of reach on this screen (positions as drawn) at the frame in which the arms snatch.
    const alpha = accMs / TICK_MS;
    const dx = predictor.renderX(alpha) - gx;
    const dy = predictor.renderY(alpha) - gy;
    outAsDrawn = Math.hypot(dx, dy) > g.reachM + 0.02;
    predictor.frame(dtMs / 1000);
    r.snatches = own.size;
  }
  for (const [tick, held] of own) if (server.has(tick) && server.get(tick) !== held) r.disagree++;
  r.endGapMm = Math.hypot(predictor.x - sp.x, predictor.y - sp.y) * 1000;
  return r;
}
