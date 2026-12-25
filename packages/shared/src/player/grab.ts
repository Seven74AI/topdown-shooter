import { TICK_RATE_HZ } from "../config/constants";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import type { Balance } from "../config/balance";
import type { GrabStats } from "../config/balanceSchema";
import { meleeLineClear } from "../combat/cover";
import { viewTickOfInput, type PlayerInput } from "../net/input";
import type { PlayerState } from "./player";

/**
 * Story 15.7 (Epic 15, designer 2026-12-24): a player in a Grabber's arms (`zombies/grabber.ts` decides whom it reaches for).
 *
 * Online a phone draws the horde a little late, and its own survivor at once. Counting the hold in server ticks or in input
 * numbers would freeze the player before they see the arms close, and pull back whoever got out in time on their own screen.
 * So everything about a hold is timed by the player's **view**: the server tick at which the phone drew the horde when it made
 * an input (`PlayerInput.viewTick`, on every input since Story 2.12). `stepGrab` runs in `movePlayers`, once per applied
 * input, on the server and in the phone's prediction alike:
 *
 * - `grabTick` (T): the arms snatch. On the first input that has seen T the player is caught if they stand within
 *   `reachM`, in the Grabber's front half and with no wall in between, where they are on that input; else they got out.
 * - T + `closeS`: the arms are closed. Still within `missM` with no wall in between: held, wherever they stopped.
 * - `grabEndTick` (E): free. E only ever moves to a tick no phone has seen yet (its Grabber dies, the last friend goes down).
 *
 * The phone never lets its view pass the newest state it has (`NetSimHost`), so it knows T and E before its view gets there:
 * both sides decide on the same input, and the start and the end of a hold correct nothing.
 *
 * Offline (and for bots) the view is the World's own tick. The server never waits longer than `lateS` for a view (a phone
 * that has gone quiet), and until the arms are closed it doesn't believe one that stands still or goes back (`noteView`).
 *
 * Held: no step, no push, no knock, no weapon swap; the aim stays within `aimCos` of straight away from the Grabber. Only
 * + − × ÷ and square roots (the prediction rule).
 */
export const GRAB = { NONE: 0, OFFERED: 1, CAUGHT: 2, HELD: 3 } as const;

/** The hold's direction goes on the wire as a unit vector × 127 (int8 each), so both sides clamp the aim alike. */
const DIR_SCALE = 127;
const MIN_LEN = 1e-6;
/** `grabLead` before the first input (a number that JSON can hold). */
export const NO_LEAD = -1e12;
/** `grabLead` of a player whose input numbers started afresh between the snatch and the closed arms: until that hold is over the present counts. */
const PRESENT = 1e12;
/** Where the Grabber stood, in whole millimetres. */
const MM = 1000;

export function grabStatsOf(balance: Readonly<Balance>): Readonly<GrabStats> | undefined {
  return balance.zombies.types.grabber?.grab;
}

/** A Grabber has this player in its arms: they can't walk or swap. */
export function isGrabbed(p: Readonly<PlayerState>): boolean {
  return p.grabPhase === GRAB.HELD;
}

/** Nothing holds or reaches for the player any more, at once (down, gone, a seat held, no wave). */
export function clearGrab(p: PlayerState): void {
  p.grabWire = "";
  p.grabPhase = GRAB.NONE;
  p.grabBy = 0;
  p.grabX = 0;
  p.grabY = 0;
  p.grabFx = 0;
  p.grabFy = 0;
  p.grabTick = 0;
  p.grabEndTick = 0;
  p.grabDx = 0;
  p.grabDy = 0;
  p.grabHurts = false;
  p.grabServed = 0;
  p.grabSafeTick = 0;
} // (not `grabLead`: it is the line's, not the hold's)

/** A player as plain data without a hold: a run is saved in a build phase or the vote, where nobody is held any more once they have seen it. */
export function withoutGrab(p: Readonly<PlayerState>): Partial<PlayerState> {
  const rest: Partial<PlayerState> = { ...p };
  for (const k of GRAB_FIELDS) delete rest[k];
  return rest;
}
const GRAB_FIELDS = ["grabWire", "grabPhase", "grabBy", "grabX", "grabY", "grabFx", "grabFy", "grabTick", "grabEndTick", "grabDx", "grabDy", "grabHurts", "grabServed", "grabSafeTick", "grabLead"] as const;

/** The Grabber's arms snatch at player `p` at tick `tick` from (x, y), looking along (fx, fy). They hold until `endTick` at most. */
export function offerGrab(p: PlayerState, by: number, x: number, y: number, fx: number, fy: number, tick: number, endTick: number): void {
  p.grabPhase = GRAB.OFFERED;
  p.grabBy = by;
  p.grabX = Math.round(x * MM) / MM;
  p.grabY = Math.round(y * MM) / MM;
  p.grabFx = Math.round(fx * DIR_SCALE) + 0; // + 0: never −0 on the wire
  p.grabFy = Math.round(fy * DIR_SCALE) + 0;
  p.grabTick = tick;
  p.grabEndTick = endTick;
  p.grabDx = 0;
  p.grabDy = 0;
  p.grabHurts = true;
  p.grabServed = 0;
  p.grabWire = wireOf(p);
}

/** The text a hold goes out as: whole numbers with commas (the room's state has few fields left). Built on a change only. */
const wireOf = (p: Readonly<PlayerState>): string =>
  `${p.grabPhase},${p.grabBy},${Math.round(p.grabX * MM)},${Math.round(p.grabY * MM)},${p.grabFx},${p.grabFy},${p.grabTick},${p.grabEndTick},${p.grabDx},${p.grabDy}`;

const parsed = new Float64Array(10);

/** The phone's side: puts what `wire` says on player `p` (no text is cut up: this runs on every patch of a hold). */
export function readGrab(p: PlayerState, wire: string): void {
  clearGrab(p);
  if (wire === "") return;
  let k = 0;
  let v = 0;
  let sign = 1;
  parsed.fill(0);
  for (let i = 0; i < wire.length && k < parsed.length; i++) {
    const c = wire.charCodeAt(i);
    if (c === 45) sign = -1; // "-"
    else if (c === 44) {
      parsed[k++] = sign * v;
      v = 0;
      sign = 1;
    } else v = v * 10 + (c - 48);
  }
  if (k < parsed.length) parsed[k] = sign * v;
  p.grabWire = wire;
  if (parsed[0] === GRAB.NONE) {
    p.grabSafeTick = parsed[7] as number;
    return;
  }
  p.grabPhase = parsed[0] as number;
  p.grabBy = parsed[1] as number;
  p.grabX = (parsed[2] as number) / MM;
  p.grabY = (parsed[3] as number) / MM;
  p.grabFx = parsed[4] as number;
  p.grabFy = parsed[5] as number;
  p.grabTick = parsed[6] as number;
  p.grabEndTick = parsed[7] as number;
  p.grabDx = parsed[8] as number;
  p.grabDy = parsed[9] as number;
}

/** The hold ends when the player sees tick `tick`, if it didn't end before (never later than it was going to). */
export function endGrabAt(p: PlayerState, tick: number): void {
  if (p.grabPhase === GRAB.NONE || tick >= p.grabEndTick) return;
  p.grabEndTick = tick;
  p.grabWire = wireOf(p);
}

/** (x, y) is in the front half of a body at (gx, gy) looking along (fx, fy), within `m`, with no wall in between. */
export function inGrabReach(world: Readonly<World>, gx: number, gy: number, fx: number, fy: number, x: number, y: number, m: number): boolean {
  const dx = x - gx;
  const dy = y - gy;
  return dx * dx + dy * dy <= m * m && dx * fx + dy * fy >= 0 && meleeLineClear(world, gx, gy, x, y);
}

/**
 * The tick this input has seen. `serverSide`: the server and solo, which know the time (no view: the present; never more than
 * `lateS` behind it, nor ahead); the phone's prediction knows only its own view (-1: none, nothing moves on).
 */
function viewOf(world: Readonly<World>, p: Readonly<PlayerState>, input: Readonly<PlayerInput> | undefined, g: Readonly<GrabStats>, serverSide: boolean, fresh: boolean): number {
  const view = input ? viewTickOfInput(input) : -1;
  if (!serverSide) return view;
  const oldest = world.tick - ticksFor(g.lateS);
  if (!fresh) return oldest; // no new input this tick: only time runs
  if (view < 0 || !input) return world.tick;
  const due = p.grabPhase === GRAB.HELD ? oldest : Math.max(world.tick - ticksFor(g.viewLateS), input.seq + p.grabLead - g.viewSlackS * TICK_RATE_HZ);
  return Math.min(world.tick, Math.max(oldest, due, view));
}

/**
 * How far this player's view is ahead of their input numbers, noted on every input outside a hold. A phone makes an input per tick of its own
 * time, so its view goes on one tick per input however slow or stuck the line is; `grabLead` follows a lead that grows at once, and one that shrinks (the
 * line gets slower, the phone draws later) by `viewDrift` ticks an input. From the snatch on it stands: a view more than `viewSlackS` behind it isn't
 * believed. Without this a player whose view stood still walked out of the arms, or shot on, for `lateS`.
 * What this can't tell is a changed phone that claims a slow line all along (or slides into one by `viewDrift`): it is believed as an honest one would
 * be, up to `viewLateS`, and so has up to about 0.75 s more than a phone on a normal line (accepted, `deferred-work.md`).
 */
function noteView(world: Readonly<World>, p: PlayerState, input: Readonly<PlayerInput>, g: Readonly<GrabStats>): void {
  const view = viewTickOfInput(input);
  const lead = p.grabLead === PRESENT ? NO_LEAD : p.grabLead;
  p.grabLead = Math.max((view < 0 ? world.tick : Math.min(world.tick, view)) - input.seq, lead - g.viewDrift);
}

/** This player's input numbers start afresh (a new tab, a drop and return): the old lead says nothing about them. Snatched at already: judged by the present from here on. */
export function restartGrabLead(p: PlayerState): void {
  p.grabLead = p.grabPhase === GRAB.OFFERED || p.grabPhase === GRAB.CAUGHT ? PRESENT : NO_LEAD;
}

/** One applied input of player `p`, before it moves them (`fresh` false: a tick without a new one). True: they are held on it. */
export function stepGrab(world: Readonly<World>, p: PlayerState, input: Readonly<PlayerInput> | undefined, serverSide: boolean, fresh = !p.weaponsPaused): boolean {
  if (p.grabPhase === GRAB.NONE && !serverSide) return false;
  const g = grabStatsOf(world.balance);
  if (p.grabPhase === GRAB.NONE) {
    if (g && input && fresh) noteView(world, p, input, g);
    return false;
  }
  if (!g || p.status !== "alive") {
    clearGrab(p);
    return false;
  }
  const before = p.grabPhase;
  const view = viewOf(world, p, input, g, serverSide, fresh);
  const now = serverSide ? world.tick : Math.floor(view);
  if (view >= p.grabEndTick) return letGo(p, g, now);
  if (p.grabPhase === GRAB.OFFERED && view >= p.grabTick) {
    if (!inGrabReach(world, p.grabX, p.grabY, p.grabFx, p.grabFy, p.x, p.y, g.reachM)) return letGo(p, g, now);
    p.grabPhase = GRAB.CAUGHT;
  }
  if (p.grabPhase === GRAB.CAUGHT && view >= p.grabTick + ticksFor(g.closeS)) {
    const dx = p.x - p.grabX;
    const dy = p.y - p.grabY;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > g.missM || !meleeLineClear(world, p.grabX, p.grabY, p.x, p.y)) return letGo(p, g, now);
    p.grabPhase = GRAB.HELD;
    p.grabDx = d < MIN_LEN ? p.grabFx : Math.round((dx / d) * DIR_SCALE) + 0;
    p.grabDy = d < MIN_LEN ? p.grabFy : Math.round((dy / d) * DIR_SCALE) + 0;
  }
  if (p.grabPhase !== before) p.grabWire = wireOf(p);
  return p.grabPhase === GRAB.HELD;
}

/** Out of its arms at tick `now`: whoever was held can't be grabbed again for `safeS`. The phones hear until when (the warning's ring). */
function letGo(p: PlayerState, g: Readonly<GrabStats>, now: number): false {
  const held = p.grabPhase === GRAB.HELD;
  clearGrab(p);
  if (held) {
    p.grabSafeTick = now + ticksFor(g.safeS);
    p.grabWire = `${GRAB.NONE},0,0,0,0,0,0,${p.grabSafeTick},0,0`;
  }
  return false;
}

/** Torn out of its arms by something stronger (the Behemoth's charge), or put somewhere else (an objective's prop has turned solid round them). */
export function breakGrab(world: Readonly<World>, p: PlayerState): void {
  const g = grabStatsOf(world.balance);
  if (g && p.grabPhase !== GRAB.NONE) letGo(p, g, world.tick);
}

/** `clampGrabAim`'s result (one record, reused). */
export const grabAim = { x: 0, y: 0 };

/** The aim (x, y) of held player `p`, turned to the nearest edge of its fan when it points outside; its length stays. */
export function clampGrabAim(p: Readonly<PlayerState>, x: number, y: number, g: Readonly<GrabStats>): void {
  grabAim.x = x;
  grabAim.y = y;
  const len = Math.sqrt(x * x + y * y);
  const dl = Math.sqrt(p.grabDx * p.grabDx + p.grabDy * p.grabDy);
  if (len < MIN_LEN || dl < MIN_LEN) return;
  const dx = p.grabDx / dl;
  const dy = p.grabDy / dl;
  if (x * dx + y * dy >= g.aimCos * len) return;
  const s = Math.sqrt(1 - g.aimCos * g.aimCos) * (dx * y - dy * x >= 0 ? 1 : -1);
  grabAim.x = (dx * g.aimCos - dy * s) * len;
  grabAim.y = (dy * g.aimCos + dx * s) * len;
}
