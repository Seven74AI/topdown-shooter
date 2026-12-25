import { describe, expect, it } from "vitest";
import { GRAB, NEUTRAL_INPUT, TICK_RATE_HZ, VIEW_TICK_SCALE, isWindupState, isZombieAlive, loadBalance, offerGrab, spawnZombie } from "@topdown/shared";
import { RunController } from "./RunController";

/** Story 15.7, review M1: a phone that says it has seen less than it has. Through the real input queue; its screen is `LAG` ticks behind. */
const balance = loadBalance();
const LAG = 4;
type Cheat = "none" | "stops at the snatch" | "stops at the warning" | "goes back at the snatch" | "none, sends no view" | "always 29 ticks late" | "slides back" | "new tab at the snatch" | "new tab as the arms close" | "drops and returns at the snatch";

/** The server ticks from the snatch to the hold (or to being out), and whether they were held. */
function grab(cheat: Cheat, seed: number): { ticks: number; held: boolean } {
  const c = new RunController({ balance, seed, players: [{ playerId: "p0", slot: 0 }, { playerId: "p1", slot: 1 }], systems: { waves: () => {} } });
  const w = c.world;
  w.run.phase = "wave";
  const p = w.players.get("p0")!;
  p.hp = p.maxHp = 1e6;
  const z = w.zombies;
  let id = -1;
  let seq = 0;
  let stopped = -1;
  let from = -1;
  let tabbed = false;
  // (one that slides back gets the time to, as if the Grabber came from afar; past 2 s the server refuses its inputs, and it can do nothing)
  const comes = cheat === "slides back" ? 170 : 40;
  for (let i = 0; i < comes + 160; i++) {
    if (i === comes) id = spawnZombie(w, "grabber", p.x - 0.5 - (seed % 10) * 0.04, p.y);
    const offered = p.grabPhase !== GRAB.NONE;
    if (offered && from < 0) {
      from = w.tick;
      if (cheat === "new tab at the snatch" || cheat === "drops and returns at the snatch") seq = 0;
      if (cheat === "new tab at the snatch") c.resetInputs("p0");
      if (cheat === "drops and returns at the snatch") {
        expect(c.dropPlayer("p0")).toBe("dropping");
        expect(c.cancelDrop("p0")).toBe(true);
      }
    }
    if (cheat === "new tab as the arms close" && p.grabPhase === GRAB.CAUGHT && !tabbed) {
      tabbed = true;
      seq = 0;
      c.resetInputs("p0");
    }
    if (from >= 0 && p.grabPhase === GRAB.HELD) {
      expect(tabbed).toBe(cheat === "new tab as the arms close");
      return { ticks: w.tick - from, held: true };
    }
    if (from >= 0 && !offered) return { ticks: w.tick - from, held: false };
    const now = Math.max(0, w.tick - LAG);
    const stops = cheat === "stops at the warning" ? id >= 0 && isZombieAlive(z, id) && isWindupState(z.state[id] as number) : offered;
    if (stops && stopped < 0 && (cheat.startsWith("stops") || seq === 0)) stopped = now;
    const view = cheat === "none, sends no view" ? -1 : cheat === "goes back at the snatch" && offered ? Math.max(0, now - 20) : cheat === "always 29 ticks late" ? Math.max(0, w.tick - 29) : cheat === "slides back" ? Math.max(0, now - Math.min(30, Math.floor(Math.max(0, i - 40) * 0.24))) : stopped >= 0 ? stopped : now;
    c.queueInput("p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: 1, viewTick: view < 0 ? -1 : view * VIEW_TICK_SCALE });
    c.tick();
  }
  throw new Error("no grab");
}
const all = (cheat: Cheat) => Array.from({ length: 40 }, (_, k) => grab(cheat, k + 1));

describe("Story 15.7: a view that stands still or goes back", () => {
  const g = balance.zombies.types.grabber!.grab!;
  const slack = g.viewSlackS * TICK_RATE_HZ;
  const most = (cheat: Cheat): number => {
    const r = all(cheat);
    expect(r.filter((x) => x.held).length, cheat).toBe(40);
    return Math.max(...r.map((x) => x.ticks));
  };
  it("gains `viewSlackS` before the arms are closed, and not `lateS`; one that stood still from the warning on what `viewDrift` lets through besides", () => {
    const honest = most("none");
    expect(honest).toBe(LAG + g.closeS * TICK_RATE_HZ + 1);
    for (const cheat of ["stops at the snatch", "goes back at the snatch"] as const) expect(most(cheat) - honest, cheat).toBe(slack);
    const early = most("stops at the warning") - honest;
    expect(early).toBeGreaterThan(slack);
    expect(early).toBeLessThanOrEqual(slack + g.openS * TICK_RATE_HZ * g.viewDrift);
    expect(slack + g.openS * TICK_RATE_HZ * g.viewDrift).toBeLessThan((g.lateS * TICK_RATE_HZ) / 3);
  });
  it("what is accepted (re-review, `deferred-work.md`): one that always claims a slow line, or slides into one, is believed up to `viewLateS`: about 0.8 s more, not `lateS`", () => {
    const honest = most("none");
    for (const cheat of ["always 29 ticks late", "slides back"] as const) {
      const gain = most(cheat) - honest;
      expect(gain, cheat).toBeGreaterThan(slack);
      expect(gain, cheat).toBeLessThanOrEqual(g.viewLateS * TICK_RATE_HZ - LAG);
    }
  });
  it("whose input numbers start afresh in the snatch (a new tab, also as the arms close; a drop and return) is judged by the present: nothing is gained", () => {
    const honest = most("none");
    for (const cheat of ["new tab at the snatch", "new tab as the arms close", "drops and returns at the snatch"] as const) expect(most(cheat), cheat).toBeLessThanOrEqual(honest);
  });
  it("after that the lead is counted anew: the old numbers say nothing about the next hold", () => {
    const c = new RunController({ balance, seed: 1, players: [{ playerId: "p0", slot: 0 }], systems: { waves: () => {} } });
    const w = c.world;
    w.run.phase = "wave";
    const p = w.players.get("p0")!;
    const play = (n: number, first: number): void => {
      for (let i = 0; i < n; i++) {
        c.queueInput("p0", { ...NEUTRAL_INPUT, seq: first + i, viewTick: Math.max(0, w.tick - LAG) * VIEW_TICK_SCALE });
        c.tick();
      }
    };
    play(30, 1);
    const old = p.grabLead;
    c.resetInputs("p0");
    play(5, 5000); // a phone that goes on counting from anywhere
    expect(p.grabLead).toBeLessThan(old - 4900);
    offerGrab(p, 5, p.x - 1, p.y, 1, 0, w.tick, w.tick + 40);
    c.resetInputs("p0");
    const judged = p.grabLead;
    play(60, 1);
    expect(p.grabPhase).toBe(GRAB.NONE);
    expect(p.grabLead).toBeLessThan(judged);
    expect(Math.abs(p.grabLead - (w.tick - LAG - 60))).toBeLessThan(4);
  });
  it("sending none at all is judged by the present: nothing is gained", () => {
    expect(most("none, sends no view")).toBeLessThan(most("none"));
  });
});
