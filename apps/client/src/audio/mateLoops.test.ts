import { describe, expect, it } from "vitest";
import { MAX_PLAYERS } from "@topdown/shared";
import { MateLoops, mateLoopFor, mateLoopsMuted, type MateLoopId, type MatePlayer } from "./mateLoops";

/** Story 9.10c: teammates' Chainsaw rev and flame loops: one per teammate, started / moved / stopped from their state. */

interface Rec {
  loop: MateLoopId;
  id: number;
  moves: string[];
  stops: number;
}
function fakeAudio() {
  const started: Rec[] = [];
  let ready = true;
  const start = (loop: MateLoopId, x: number, y: number) => {
    if (!ready) return null;
    const r: Rec = { loop, id: started.length, moves: [`${x},${y}`], stops: 0 };
    started.push(r);
    return { move: (nx: number, ny: number) => void r.moves.push(`${nx},${ny}`), stop: () => void r.stops++ };
  };
  return {
    start,
    started,
    setReady: (v: boolean) => (ready = v),
    running: () => started.filter((r) => r.stops === 0),
  };
}
const P = (x: number, y: number, status = "alive"): MatePlayer & { x: number; y: number; status: string } => ({ x, y, status });

describe("Story 9.10c: teammates' loops (designer 2026-12-05 \"a\")", () => {
  it("mateLoopFor: the flame's weapon first, else the Chainsaw while it cuts, else none", () => {
    expect(mateLoopFor("flamethrower", false)).toBe("flamethrower");
    expect(mateLoopFor("gas_torch", true)).toBe("gas_torch");
    expect(mateLoopFor("", true)).toBe("chainsaw");
    expect(mateLoopFor("", false)).toBe("");
  });

  it("review L2: muted while hidden or, online, while my link isn't ok (solo has no link)", () => {
    expect(mateLoopsMuted(false, true, "ok")).toBe(false);
    expect(mateLoopsMuted(true, true, "ok")).toBe(true);
    expect(mateLoopsMuted(false, true, "reconnecting")).toBe(true);
    expect(mateLoopsMuted(false, true, "seat_kept")).toBe(true);
    expect(mateLoopsMuted(false, false, "reconnecting")).toBe(false);
  });

  it("starts one loop per teammate from their state, follows them each frame, stops when their weapon stops; never mine", () => {
    const a = fakeAudio();
    const loops = new MateLoops(a.start);
    const players = new Map([["me", P(0, 0)], ["p1", P(5, 0)], ["p2", P(-3, 4)]]);
    const want: Record<string, MateLoopId | ""> = { me: "chainsaw", p1: "flamethrower", p2: "" };
    const wantOf = (id: string) => want[id] ?? "";
    loops.update(players, "me", wantOf, false);
    expect(a.started.map((r) => r.loop)).toEqual(["flamethrower"]); // my own Chainsaw: 9.10's path, never here
    expect(loops.loopOf("p1")).toBe("flamethrower");
    expect(loops.loopOf("me")).toBe("");
    // p1 moves; p2 starts cutting
    (players.get("p1") as { x: number }).x = 6;
    want.p2 = "chainsaw";
    loops.update(players, "me", wantOf, false);
    expect(a.started.map((r) => r.loop)).toEqual(["flamethrower", "chainsaw"]);
    expect(a.started[0]?.moves).toEqual(["5,0", "6,0"]);
    expect(a.started[1]?.moves).toEqual(["-3,4"]);
    expect(loops.playing).toBe(2);
    // 60 steady frames: no new loop, one move per frame
    for (let i = 0; i < 60; i++) loops.update(players, "me", wantOf, false);
    expect(a.started).toHaveLength(2);
    expect(a.started[0]?.moves).toHaveLength(62);
    // p1 releases the trigger (flame_stopped), p2 swaps from the saw to the gas torch: the saw's loop goes, the torch's starts
    want.p1 = "";
    want.p2 = "gas_torch";
    loops.update(players, "me", wantOf, false);
    expect(a.started.map((r) => [r.loop, r.stops])).toEqual([["flamethrower", 1], ["chainsaw", 1], ["gas_torch", 0]]);
    expect(loops.loopOf("p2")).toBe("gas_torch");
    expect(loops.playing).toBe(1);
  });

  it("stops on downed / out, held or left (off the drawn world), a hidden tab, and Back to lobby (stopAll); nothing leaks", () => {
    const a = fakeAudio();
    const doc = { hidden: false, listeners: new Map<string, () => void>(), addEventListener(ev: string, fn: () => void) { this.listeners.set(ev, fn); }, removeEventListener(ev: string) { this.listeners.delete(ev); } };
    const loops = new MateLoops(a.start, doc as unknown as Document);
    const players = new Map([["p1", P(1, 0)], ["p2", P(2, 0)], ["p3", P(3, 0)]]);
    const on = () => "flamethrower" as const;
    loops.update(players, "p0", on, false);
    expect(loops.playing).toBe(3);
    (players.get("p1") as { status: string }).status = "downed";
    (players.get("p2") as { status: string }).status = "out";
    players.delete("p3"); // held (8.1) or left: not on the drawn world
    loops.update(players, "p0", on, false);
    expect(loops.playing).toBe(0);
    expect(a.started.every((r) => r.stops === 1)).toBe(true);
    // revived and back: they start again (a fresh loop each)
    (players.get("p1") as { status: string }).status = "alive";
    (players.get("p2") as { status: string }).status = "alive";
    players.set("p3", P(3, 0));
    loops.update(players, "p0", on, false);
    expect(loops.playing).toBe(3);
    // hidden: the frame loop sleeps, the visibility event stops them at once; a frame while hidden starts nothing
    doc.hidden = true;
    doc.listeners.get("visibilitychange")?.();
    expect(loops.playing).toBe(0);
    loops.update(players, "p0", on, true);
    expect(loops.playing).toBe(0);
    doc.hidden = false;
    loops.update(players, "p0", on, false);
    expect(loops.playing).toBe(3);
    loops.stopAll(); // Back to lobby / scene shutdown
    expect(loops.playing).toBe(0);
    loops.update(players, "p0", on, false);
    loops.dispose();
    expect(doc.listeners.size).toBe(0);
    // every loop ever started was stopped exactly once
    expect(a.started.length).toBe(12);
    expect(a.started.every((r) => r.stops === 1)).toBe(true);
  });

  it("caps: at most one loop per teammate and MAX_PLAYERS slots; a loop not ready yet is retried, never doubled", () => {
    const a = fakeAudio();
    const loops = new MateLoops(a.start);
    const players = new Map<string, MatePlayer>();
    for (let i = 0; i < MAX_PLAYERS + 2; i++) players.set(`b${i}`, P(i, 0)); // more drawn players than slots (bots)
    a.setReady(false); // audio locked / clip still loading
    loops.update(players, "me", () => "chainsaw", false);
    expect(loops.playing).toBe(0);
    a.setReady(true);
    for (let f = 0; f < 10; f++) loops.update(players, "me", () => "chainsaw", false);
    expect(loops.playing).toBe(MAX_PLAYERS);
    expect(a.started).toHaveLength(MAX_PLAYERS);
    expect(new Set(a.started.map((r) => r.moves[0])).size).toBe(MAX_PLAYERS); // one per teammate
    // one leaves: their slot goes to a waiting one
    players.delete("b0");
    loops.update(players, "me", () => "chainsaw", false); // frees b0's slot
    loops.update(players, "me", () => "chainsaw", false); // the next frame, a waiting one takes it
    expect(loops.playing).toBe(MAX_PLAYERS);
    expect(a.started).toHaveLength(MAX_PLAYERS + 1);
    expect(a.running()).toHaveLength(MAX_PLAYERS);
  });
});
