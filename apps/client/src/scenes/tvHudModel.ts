import { MAX_PLAYERS, TICK_RATE_HZ, type PlayerState, type PlayerStateView } from "@topdown/shared";
import { clock } from "../ui/connectionModel";

/** How long a sign stands on a TV (ms): an event's, and any other. */
export const TV_EVENT_SIGN_MS = 5000;
export const TV_SIGN_MS = 3000;

/** Story 16.6: what a player's plate on the TV says beside the name. */
export const SEAT = { FINE: 0, READY: 1, SHOPPING: 2, EXTRACT: 3, STAY: 4, VOTING: 5, DOWN: 6, HELD: 7, LOST: 8, OUT: 9, JOINS: 10 } as const;

export interface TvSeat {
  /** Somebody has this seat (slot = its place in the list). */
  on: boolean;
  name: string;
  /** 0–1; 0 for who has no body or lies down. */
  hp: number;
  state: number;
  /** Whole seconds of a state that counts down. */
  secs: number;
  /** Story 17.3: a seat at the TV's own computer (a controller or the keyboard). */
  local: boolean;
  /** Story 17.3: what that seat can press now, in its controller's words ("✕ Ready"); "" = the state's own word. */
  prompt: string;
}

/** Story 16.6 part B: what only the TV's display needs, filled by the Game scene every frame (nothing allocated). */
export interface TvModel {
  readonly seats: readonly TvSeat[];
  /** The news beside the wave plate ("" none): the event that goes on ("Car alarm"), the wave's twist, the side objective. */
  event: string;
  twist: string;
  objective: string;
}

export const newTvModel = (): TvModel => ({
  seats: Array.from({ length: MAX_PLAYERS }, () => ({ on: false, name: "", hp: 0, state: SEAT.FINE as number, secs: 0, local: false, prompt: "" })),
  event: "",
  twist: "",
  objective: "",
});

export function clearTvModel(m: TvModel): void {
  for (const s of m.seats) s.on = false;
  m.event = m.twist = m.objective = "";
}

/** One seat of the room → its plate. `p`: its survivor in the World (none while the phone is gone or joins later); `grabSecs`: left in a Grabber's arms (0 none). */
export function fillSeat(out: TvSeat, seat: Readonly<Pick<PlayerStateView, "name" | "heldUntilTick" | "waiting">>, p: Readonly<Pick<PlayerState, "hp" | "maxHp" | "status" | "downedTicksLeft" | "buildReady" | "vote">> | undefined, phase: string, roomTick: number, grabSecs: number): void {
  out.on = true;
  if (out.name !== seat.name) out.name = seat.name;
  out.hp = 0;
  out.secs = 0;
  if (seat.heldUntilTick > 0) {
    out.state = SEAT.LOST;
    out.secs = Math.max(0, Math.ceil((seat.heldUntilTick - roomTick) / TICK_RATE_HZ));
  } else if (!p || seat.waiting === true) out.state = SEAT.JOINS;
  else if (p.status === "out") out.state = SEAT.OUT;
  else if (p.status === "downed") {
    out.state = SEAT.DOWN;
    out.secs = Math.ceil(p.downedTicksLeft / TICK_RATE_HZ);
  } else {
    out.hp = p.maxHp > 0 ? Math.min(1, Math.max(0, p.hp / p.maxHp)) : 0;
    out.secs = grabSecs;
    if (phase === "vote") out.state = p.vote === 1 ? SEAT.EXTRACT : p.vote === 2 ? SEAT.STAY : SEAT.VOTING;
    else if (phase === "build") out.state = p.buildReady ? SEAT.READY : SEAT.SHOPPING;
    else out.state = grabSecs > 0 ? SEAT.HELD : SEAT.FINE;
  }
}

/** The word on the plate (built on a change only). `local`: a seat at the TV's own computer (Story 17.3). */
export function seatText(state: number, secs: number, local = false): string {
  switch (state) {
    case SEAT.READY:
      return "Ready";
    case SEAT.SHOPPING:
      return "Shopping";
    case SEAT.EXTRACT:
      return "Extract";
    case SEAT.STAY:
      return "Stay";
    case SEAT.VOTING:
      return "Voting…";
    case SEAT.DOWN:
      return `Down ${secs} s`;
    case SEAT.HELD:
      return `Held ${secs} s`;
    case SEAT.LOST:
      return local ? "Reconnect controller" : `Phone lost ${clock(secs)}`; // (no clock: the words fill the plate, and the TV keeps trying)
    case SEAT.OUT:
      return "Out this wave";
    case SEAT.JOINS:
      return "Joins soon";
    default:
      return "";
  }
}

const sentences = new Map<string, string>();
/** "Next: DOUBLE EVENT" → "Next: Double event" (the few there are, kept: no string per frame). */
export function sentence(s: string): string {
  if (s === "") return s;
  let t = sentences.get(s);
  if (t === undefined) sentences.set(s, (t = s.replace(/[A-Z]{2,}(?: [A-Z]+)*/g, (w) => w.charAt(0) + w.slice(1).toLowerCase())));
  return t;
}

/** "CAR ALARM · shoot it to set it off" → "Car alarm": the event's name beside the wave plate once its sign has gone. */
export function eventName(banner: string): string {
  const dot = banner.indexOf(" · ");
  const s = (dot > 0 ? banner.slice(0, dot) : banner).replace(/!$/, "").toLowerCase();
  return s === "" ? "" : s.charAt(0).toUpperCase() + s.slice(1);
}

/** The wave plate's two parts: "WAVE 12" | "84 LEFT"; a build phase counts down to the next wave. */
export function tvWaveBits(m: { wave: number; remaining: number; buildSecs: number; endless: boolean; voting: boolean; extracting: boolean }, out: { a: string; b: string; amber: boolean }): void {
  const word = m.endless ? "ENDLESS" : "WAVE";
  out.amber = true;
  if (m.extracting) {
    out.a = `WAVE ${m.wave}`;
    out.b = "EXTRACTION";
  } else if (m.voting) {
    out.a = `WAVE ${m.wave}`;
    out.b = "EVAC VOTE";
  } else if (m.buildSecs >= 0) {
    out.a = `${word} ${m.wave + 1}`;
    out.b = `IN ${m.buildSecs} S`;
  } else {
    out.amber = false;
    out.a = m.wave > 0 ? `${word} ${m.wave}` : "GET READY";
    out.b = m.wave > 0 ? `${m.remaining} LEFT` : "";
  }
}
