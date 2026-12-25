/**
 * Story 15.4: one Stalker running at a player's back, on the real server `RunController` and the real client parts (horde encoder →
 * stream → `HordeBuffer` → `mirrorZombies`, `ServerClock`, `AdaptiveDelay`, the binary input), joined by a simulated line in virtual
 * time (as `hitsSim.ts`): `?lag=<2 × oneWay>&loss=<pct>&stall=<ms>`. The player turns to it on one 20 Hz step and holds that aim.
 */
import {
  HordeStreamDecoder,
  INPUT_BYTES,
  NEUTRAL_INPUT,
  NO_SYSTEMS,
  PLACEHOLDER_MAP,
  TICK_DT_S,
  ZOMBIE_STATE,
  createRng,
  createWorld,
  isFrozenState,
  loadBalance,
  quantizeInput,
  spawnZombie,
  type Balance,
  type PlayerInput,
} from "@topdown/shared";
import { RunController } from "../../apps/server/src/run/RunController";
import { HordeEncoder, newHordeStats } from "../../apps/server/src/net/hordeEncoder";
import { AdaptiveDelay } from "../../apps/client/src/net/adaptiveDelay";
import { HordeBuffer, HordeSample } from "../../apps/client/src/net/hordeBuffer";
import { HordeDecoder } from "../../apps/client/src/net/hordeDecoder";
import { mirrorZombies } from "../../apps/client/src/net/mirrorZombies";
import { ServerClock } from "../../apps/client/src/net/serverClock";

const BALANCE = loadBalance();
const TICK_MS = TICK_DT_S * 1000;
const FRAME_MS = 1000 / 60;
const ID = "p0";
/** The line settles before the Stalker comes (the client's clock and delay). */
const SETTLE_MS = 3000;

export interface LineOptions {
  seed: number;
  oneWayMs: number;
  jitterHalfMs?: number;
  loss?: { pct: number; stallMs: number };
  /** Ms after the Stalker appears at which the player turns to it (Infinity: never). */
  turnAtMs: number;
  /** From the moment its arms open on their screen the player goes straight away from it, with the stick pushed this far (1: running). */
  runsAway?: number;
  /** How far behind the player it appears. */
  fromM?: number;
  balance?: Balance;
  /** Frames the server never sends (each with this chance in %): the body's way to its freeze must not be drawn as a slide. */
  skipFramesPct?: number;
}

export interface LineResult {
  /** On the player's screen at the moment they turned (`turnAtMs`; it is sent with the next 20 Hz step): the arms were still closed and no blow had come. */
  inTime: boolean;
  /** Ms after the start at which the arms opened on the player's screen (−1: never). */
  armsAtMs: number;
  hits: number;
  /** Ms from the turn to the picture that stands still, and how far it came meanwhile on the screen. */
  stopMs: number;
  stopM: number;
  /** Longest way between two frames that both showed it frozen (a slide), and frames shown frozen. */
  slideM: number;
  frozenFrames: number;
  /** Where the screen froze it against where the server did (m). */
  offM: number;
}

class Link<T> {
  private readonly items: { due: number; v: T }[] = [];
  private lastDue = -Infinity;
  constructor(
    private readonly o: LineOptions,
    private readonly rng: { range(a: number, b: number): number },
  ) {}
  send(now: number, v: T): void {
    const { oneWayMs, jitterHalfMs = 0, loss } = this.o;
    const stall = loss && this.rng.range(0, 100) < loss.pct ? loss.stallMs : 0;
    this.lastDue = Math.max(this.lastDue, now + oneWayMs + stall + (jitterHalfMs > 0 ? this.rng.range(-jitterHalfMs, jitterHalfMs) : 0));
    this.items.push({ due: this.lastDue, v });
  }
  take(now: number, out: T[]): T[] {
    out.length = 0;
    while (this.items.length > 0 && this.items[0]!.due <= now) out.push(this.items.shift()!.v);
    return out;
  }
}

export function runAtBack(o: LineOptions): LineResult {
  const balance = o.balance ?? BALANCE;
  const rng = createRng(o.seed);
  const ctrl = new RunController({ balance, seed: o.seed, players: [{ playerId: ID, slot: 0 }], systems: { waves: () => {} }, map: PLACEHOLDER_MAP });
  const w = ctrl.world;
  const p = w.players.get(ID)!;
  p.x = p.prevX = 24;
  p.y = p.prevY = 16;
  ctrl.setRtt(ID, 2 * o.oneWayMs);
  const up = new Link<PlayerInput>(o, rng);
  const down = new Link<{ tick: number; horde: Uint8Array }>(o, rng);
  const enc = new HordeEncoder();
  const stats = newHordeStats();
  let bytes = new Uint8Array(0);
  const socket = { state: 1, ref: { bufferedAmount: 0 }, sendBytes: (_t: number, b: Uint8Array) => void (bytes = b.slice()) };
  const mirror = createWorld({ balance, seed: 0, map: PLACEHOLDER_MAP, systems: NO_SYSTEMS });
  const clock = new ServerClock();
  const delay = new AdaptiveDelay();
  const buffer = new HordeBuffer();
  const stream = new HordeStreamDecoder();
  const sink = new HordeDecoder(buffer, stream);
  const sample = new HordeSample();
  const scratch = new Uint8Array(INPUT_BYTES);
  const inputs: PlayerInput[] = [];
  const frames: { tick: number; horde: Uint8Array }[] = [];
  const r: LineResult = { inTime: false, armsAtMs: -1, hits: 0, stopMs: -1, stopM: 0, slideM: 0, frozenFrames: 0, offM: 0 };
  w.events.subscribe((e) => {
    if (e.type === "player.damaged") r.hits++;
  });
  let id = -1;
  let newest = -1;
  let seq = 0;
  let acc = 0;
  let nextServer = Math.floor(rng.range(0, TICK_MS));
  let nextFrame = 0;
  let last = 0;
  let decided = false;
  let turned = false;
  let turnX = 0;
  let aimX = 1;
  let shown = -1; // the state on the screen
  let shownX = 0;
  let shownY = 0;
  let quiet = 0;
  for (let t = 0; t < SETTLE_MS + 9000; t++) {
    const at = t - SETTLE_MS;
    if (at === 0) id = spawnZombie(w, "stalker", 24 - (o.fromM ?? 9), 16 + rng.range(-2, 2));
    if (t >= nextServer) {
      nextServer += TICK_MS;
      for (const i of up.take(t, inputs)) ctrl.queueInput(ID, i);
      p.hp = p.maxHp;
      ctrl.tick();
      if (!(o.skipFramesPct && at > 0 && rng.range(0, 100) < o.skipFramesPct)) {
        enc.prepare(w);
        enc.send(w, socket as never, stats, p.x, p.y);
        down.send(t, { tick: w.tick, horde: bytes });
      }
    }
    if (at >= o.turnAtMs && !decided) {
      decided = true;
      r.inTime = r.armsAtMs < 0;
    }
    if (t < nextFrame) continue;
    nextFrame += FRAME_MS;
    const dt = t - last;
    last = t;
    for (const f of down.take(t, frames)) {
      stream.decode(f.horde, sink);
      clock.sample(t, f.tick);
      delay.sample(t, f.tick, clock.rawOffsetMs);
      newest = f.tick;
    }
    if (clock.ready) {
      buffer.sample(delay.advance(t, clock.estimateTick(t), newest), sample);
      mirrorZombies(sample, mirror);
      const z = mirror.zombies;
      if (z.aliveCount > 0) {
        const k = z.aliveIds[0] as number;
        const state = z.state[k] as number;
        const x = z.x[k] as number;
        const y = z.y[k] as number;
        if (r.armsAtMs < 0 && (state === ZOMBIE_STATE.WINDUP || state === ZOMBIE_STATE.RUSH_WINDUP)) r.armsAtMs = at;
        if (isFrozenState(state)) {
          r.frozenFrames++;
          if (isFrozenState(shown)) r.slideM = Math.max(r.slideM, Math.hypot(x - shownX, y - shownY));
          else if (turned && r.stopMs < 0) {
            r.stopMs = at - o.turnAtMs;
            r.stopM = Math.abs(x - turnX);
            r.offM = Math.hypot(x - (w.zombies.x[id] as number), y - (w.zombies.y[id] as number));
          }
        }
        shown = state;
        shownX = x;
        shownY = y;
      }
    }
    acc += dt;
    while (acc >= TICK_MS) {
      acc -= TICK_MS;
      if (!turned && at >= o.turnAtMs && shown >= 0) {
        turned = true;
        turnX = shownX;
        aimX = -1;
      }
      const input: PlayerInput = { ...NEUTRAL_INPUT, seq: ++seq, aimX, aimY: 0, moveX: r.armsAtMs >= 0 ? (o.runsAway ?? 0) : 0 };
      quantizeInput(input, scratch);
      up.send(t, input);
    }
    // over: a second after it froze or hit
    if (r.stopMs >= 0 || r.hits > 0 || (o.turnAtMs === Infinity && r.armsAtMs >= 0)) if ((quiet += dt) > 1000) break;
  }
  return r;
}
