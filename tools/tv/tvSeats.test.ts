import { MAX_PLAYERS, createSlot, downPlayer, isZombieAlive, skipWave, spawnZombie } from "@topdown/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signTicket } from "../../apps/server/src/auth/ticket";
import { accountsRepo } from "../../apps/server/src/db/accountsRepo";
import { openPglite } from "../../apps/server/src/db/client";
import { savedRunStatus } from "../../apps/server/src/db/testQueries";
import { hashGuestToken } from "../../apps/server/src/run/lobby";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { SAVE_SECRET } from "../../apps/server/src/test/saveKit";
import { DUALSENSE_ID, PAD } from "../../apps/client/src/input/fakeGamepad";
import { SEAT_BTN } from "../../apps/client/src/net/tvSeats";
import { SEAT_MENU } from "../../apps/client/src/net/tvSeatRun";
import { sleep, startSeatsRig, until, type SeatsRig, type SeatsRigOptions } from "./tvSeatsRig";

/**
 * Story 17.3: the real `TvSeats` (one room connection per seat) on a real server, driven by fake controllers, with the
 * game's own TV host. The server is unchanged: these check that a TV page's worth of connections plays a whole game.
 */
let rig: SeatsRig | null = null;
afterEach(async () => {
  await rig?.stop();
  rig = null;
  vi.unstubAllEnvs();
});
const start = async (opts: SeatsRigOptions = {}, waves = false): Promise<SeatsRig> => {
  if (!waves) vi.stubEnv("DEV_NO_WAVES", "1");
  return (rig = await startSeatsRig(opts));
};
const members = (r: SeatsRig): string[] => [...r.server.members.values()].map((m) => m.playerId).sort();
const seated = (r: SeatsRig): number[] => r.seats.seats.filter((s) => s.room !== null && s.slot >= 0).map((s) => s.slot).sort();
/** `n` controllers sit down, one after the other (the colours follow the order). */
async function sit(r: SeatsRig, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    r.plug(i, i === 1 ? DUALSENSE_ID : undefined);
    await r.press(i, PAD.a);
    await until(`seat ${i} in the room`, () => seated(r).length === i + 1 && r.server.members.size === i + 1);
  }
}
/** Everyone readies and the host's seat starts; the TV's Game scene comes up. */
async function play(r: SeatsRig, n: number, shops = false): Promise<void> {
  for (let i = 0; i < n; i++) await r.press(i, PAD.a);
  await until("everyone ready", () => [...r.server.members.values()].every((m) => r.server.state.players.get(m.playerId)?.ready === true));
  await r.press(0, PAD.start);
  await until("the run", () => r.server.controller?.world.run.phase === "build", 20_000);
  await r.enterRun();
  await until("every survivor played on the TV", () => r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]!.ready && r.host!.tvSurvivors[s.slot]!.local));
  if (!shops) await r.closeShops(); // Story 17.4: every seat's shop opens by itself when a build phase starts
}
/** Story 17.4: Ready takes A only after the seat's build buttons have been quiet. */
const quiet = (r: SeatsRig): Promise<void> => sleep(r.world().balance.controls.pad.build.readyQuietMs + 80);
/** A seat's menu: its lines and the ringed one. */
const menuOf = (r: SeatsRig, i: number): { ring: string; rows: string[] } => ({ ring: r.seat(i).ring, rows: (r.seat(i).panel?.kind === "menu" ? r.seat(i).panel!.rows : []).map((x) => x.key) });
const gap = (r: SeatsRig, slot: number): number => Math.hypot(r.truth(slot).x - r.drawn(slot).x, r.truth(slot).y - r.drawn(slot).y);

describe("Story 17.3: controller seats on the TV", () => {
  it("four controllers sit down in colour order, a fifth is told the game is full; A readies, B leaves, the host starts with Start", async () => {
    const r = await start();
    await sit(r, 4);
    expect(members(r)).toEqual(["p0", "p1", "p2", "p3"]);
    expect(r.seats.seats.map((s) => [s.chair, s.pad, s.slot])).toEqual([[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3]]);
    expect(r.server.state.hostSlot).toBe(0); // the first seat is host
    expect(r.seats.get().seats.map((s) => s.family)).toEqual(["xbox", "playstation", "xbox", "xbox"]);
    expect([...r.server.state.players.values()].map((p) => p.name)).toEqual(["Player 1", "Player 2", "Player 3", "Player 4"]);
    // every seat is its own guest
    expect(new Set([0, 1, 2, 3].map((c) => r.chairs.token(c))).size).toBe(4);
    // a fifth: the keyboard
    expect(r.seats.sitKeyboard()).toBe(true);
    await until("the TV says the game is full", () => r.seats.get().full);
    expect(r.server.members.size).toBe(MAX_PLAYERS);
    expect(r.seats.seats).toHaveLength(4);
    await until("the line goes away", () => !r.seats.get().full, 3000);

    // A readies (and un-readies), per seat
    await r.press(2, PAD.a);
    await until("seat 3 ready", () => r.server.state.players.get("p2")?.ready === true);
    expect([0, 1, 3].map((s) => r.server.state.players.get(`p${s}`)?.ready)).toEqual([false, false, false]);
    await r.press(2, PAD.a);
    await until("seat 3 not ready again", () => r.server.state.players.get("p2")?.ready === false);
    // Start on a seat that is not host does nothing; nor the host's while somebody is not ready
    for (const i of [0, 1, 2, 3]) await r.press(i, PAD.a);
    await until("all ready", () => [...r.server.state.players.values()].every((p) => p.ready));
    await r.press(3, PAD.start);
    await sleep(200);
    expect(r.server.state.phase).toBe("lobby");
    // B leaves: the slot is free again, the next press takes it
    await r.press(1, PAD.b);
    await until("seat 2 left", () => r.server.members.size === 3);
    expect(members(r)).toEqual(["p0", "p2", "p3"]);
    expect(r.seats.seats.map((s) => s.chair)).toEqual([0, 2, 3]);
    await r.press(1, PAD.a);
    await until("seat 2 again", () => r.server.members.size === 4 && seated(r).length === 4);
    expect(r.seats.seats.find((s) => s.pad === 1)?.slot).toBe(1);
    // the host leaves: the next seat is host and can start
    await r.press(0, PAD.b);
    await until("the host moved", () => r.server.members.size === 3 && r.server.state.hostSlot !== 0);
    const host = r.seats.hostSeat()!;
    expect(host.slot).toBe(r.server.state.hostSlot);
    await r.press(1, PAD.a);
    await until("all ready again", () => [...r.server.state.players.values()].every((p) => p.ready));
    await r.press(host.pad, PAD.start);
    await until("the run started", () => r.server.state.phase !== "lobby", 20_000);
    expect(r.server.controller!.world.players.size).toBe(3);
  });

  it("the keyboard holds one seat (Enter joins, Enter readies, Backspace leaves) beside the controllers", async () => {
    const r = await start();
    await sit(r, 1);
    expect(r.seats.sitKeyboard()).toBe(true);
    await until("the keyboard's seat", () => r.server.members.size === 2 && seated(r).length === 2);
    expect(r.seats.sitKeyboard()).toBe(false); // one seat only
    await until("its row", () => r.seats.get().seats[1]?.slot === 1);
    expect(r.seats.get().seats[1]).toMatchObject({ chair: 4, pad: -1, family: "kb", slot: 1 });
    expect(r.server.state.players.get("p1")?.name).toBe("Keyboard");
    r.seats.key(SEAT_BTN.a);
    await until("ready by Enter", () => r.server.state.players.get("p1")?.ready === true);
    r.seats.key(SEAT_BTN.b);
    await until("left by Backspace", () => r.server.members.size === 1);
    expect(r.seats.get().kbFree).toBe(true);
  });

  it("in a run each survivor follows only its own controller, is drawn where the server has it, and its shots kill", async () => {
    const r = await start();
    await sit(r, 4);
    await play(r, 4);
    const w = r.world();
    w.debug.godMode = true;
    const from = [0, 1, 2, 3].map((s) => ({ x: r.truth(s).x, y: r.truth(s).y }));
    // only controller 2 pushes its stick
    r.pads[1]!.left(1, 0);
    await sleep(900);
    r.pads[1]!.left(0, 0);
    await until("at rest on the server's place", () => [0, 1, 2, 3].every((s) => gap(r, s) < 0.02), 4000);
    expect(r.truth(1).x - from[1]!.x).toBeGreaterThan(2);
    for (const s of [0, 2, 3]) expect(Math.hypot(r.truth(s).x - from[s]!.x, r.truth(s).y - from[s]!.y)).toBeLessThan(0.01);
    // nobody's survivor jumped: it was predicted from the seat's own inputs
    for (const s of [0, 1, 2, 3]) expect(r.host!.tvSurvivors[s]!.predictor.stats.snaps).toBe(0);
    // each seat's inputs went out on its own connection, one per step
    const sent = r.server.state.players.get("p1")!.ackSeq;
    expect(sent).toBeGreaterThan(15);

    // controller 4 fires at a zombie in front of its survivor: drawn at once, and the server kills it
    const p3 = r.truth(3);
    const z = spawnZombie(w, "walker", p3.x + 3, p3.y, true);
    r.pads[3]!.right(1, 0);
    await until("the kill", () => !isZombieAlive(w.zombies, z), 8000);
    r.pads[3]!.right(0, 0);
    expect(r.events.some((e) => e.type === "weapon.fired" && e.playerId === "p3")).toBe(true);
    expect(r.events.some((e) => e.type === "weapon.fired" && e.playerId !== "p3")).toBe(false);
    expect(r.host!.tvSurvivors[3]!.fireClock.shotsFired).toBeGreaterThan(0);
    // hurt: only that seat's controller rumbles
    r.seats.hurt("p2", performance.now());
    expect(r.pads.map((p) => p!.effects.length)).toEqual([0, 0, 1, 0]);
  });

  it("the swap button and the ping of one seat reach the server for that seat only", async () => {
    const r = await start();
    await sit(r, 2);
    await play(r, 2);
    for (const s of [0, 1]) r.truth(s).loadout.slots[1] = createSlot(r.world().balance, "shotgun");
    await until("the second weapon on the TV", () => r.drawn(1).loadout.slots[1] !== null);
    const active = r.truth(1).loadout.active;
    await r.press(1, PAD.rb);
    await until("seat 2 swapped", () => r.truth(1).loadout.active !== active || r.truth(1).loadout.swapTicks > 0);
    expect(r.truth(0).loadout.swapTicks).toBe(0);
    // hold LT, push the right stick up: "Help!"
    const pings: unknown[] = [];
    r.tv.onMessage("ping.shown", (m: unknown) => pings.push(m));
    r.pads[0]!.press(PAD.lt);
    await sleep(60);
    expect(r.seats.promptOf(0)).toContain("Help");
    r.pads[0]!.right(0, -1);
    await until("the ping", () => pings.length === 1);
    r.pads[0]!.right(0, 0);
    r.pads[0]!.release(PAD.lt);
    expect((pings[0] as number[]).slice(0, 2)).toEqual([0, 0]); // [slot, kind]: seat 1, "Help!"
    expect(r.events.some((e) => e.type === "weapon.fired")).toBe(false); // the stick picked a ping, it did not fire
  });

  it("A readies between waves and A / X vote, each after its quiet moment: by controllers only", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    const w = r.world();
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    await until("the plates' prompts", () => r.seats.promptOf(0) === "A Ready" && r.seats.promptOf(1) === "✕ Ready", 3000);
    await r.press(0, PAD.a); // 17.4: right after the shop closed, A is not Ready yet
    await sleep(200);
    expect(r.truth(0).buildReady).toBe(false);
    await quiet(r);
    await r.press(0, PAD.a);
    await until("seat 1 ready", () => r.truth(0).buildReady);
    expect(r.server.state.phase).toBe("build"); // one is not everyone
    expect(r.seats.promptOf(0)).toBe("");
    await r.press(1, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    skipWave(w);
    await until("the build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build" && !r.drawn(0).buildReady && !r.drawn(1).buildReady);
    w.waves.number = 9;
    await r.closeShops();
    await quiet(r);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 10", () => r.server.state.phase === "wave" && w.waves.number === 10);
    skipWave(w);
    await until("the vote", () => r.tv.state.phase === "vote");
    await until("the vote's prompt", () => r.seats.promptOf(1) === "✕ Extract · □ Stay");
    // 17.4-B9: the vote takes no press in its first moments (A was being mashed for Ready, or to fire)
    await r.press(1, PAD.a);
    await sleep(150);
    expect(r.truth(1).vote).toBe(0);
    await sleep(r.world().balance.controls.pad.menu.openGuardMs + 60);
    await r.press(0, PAD.x);
    await until("seat 1: stay", () => r.truth(0).vote === 2);
    await r.press(0, PAD.a);
    await until("seat 1 changed to extract", () => r.truth(0).vote === 1);
    // review M3: seat 2 opens and closes its menu during the vote, A mashed: closing the menu votes nothing
    await r.press(1, PAD.start);
    expect(menuOf(r, 1).ring).toBe(SEAT_MENU.back);
    for (let k = 0; k < 5; k++) await r.press(1, PAD.a); // the first closes the menu, the rest are the same mash
    expect(r.seats.get().seats[1]!.panel).toBeNull();
    await sleep(150);
    expect(r.truth(1).vote).toBe(0);
    await sleep(r.world().balance.controls.pad.menu.openGuardMs + 60);
    await r.press(1, PAD.a);
    await until("the extraction", () => r.tv.state.phase === "extract", 5000);
  });

  it("17.4 review L9: Results after an extraction voted by controllers", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    const w = r.world();
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    w.waves.number = 9;
    await quiet(r);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 10", () => r.server.state.phase === "wave" && w.waves.number === 10);
    skipWave(w);
    await until("the vote's prompt", () => r.tv.state.phase === "vote" && r.seats.promptOf(1) === "✕ Extract · □ Stay");
    await sleep(r.world().balance.controls.pad.menu.openGuardMs + 60);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("the extraction", () => r.tv.state.phase === "extract", 5000);
    w.extract.landTicksLeft = Math.min(w.extract.landTicksLeft, 1); // (the helicopter is down at once: the test's time)
    for (const p of w.players.values()) Object.assign(p, { x: w.extract.padX, y: w.extract.padY });
    await until("everyone is aboard", () => w.extract.boarded.size === 2, 8000);
    if (w.extract.beatTicksLeft > 1) w.extract.beatTicksLeft = 1;
    await until("Results", () => r.tv.state.phase === "results", 12_000);
    expect(r.tv.state.resultEnding).toBe("extracted");
  });

  it("A on Results goes back to the lobby, not in its first 3 s, and a second run starts: by controllers only", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    const w = r.world();
    // 17.4 review H1: the run goes past its first build phase (the seats then hold a shop offer of a later build)
    w.debug.godMode = true;
    await quiet(r);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    skipWave(w);
    await until("the second build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build" && w.waves.number >= 1);
    await until("the second build phase's shops", () => r.seats.get().seats.every((s) => s.panel?.layer === "shop"));
    w.debug.godMode = false;
    for (const p of w.players.values()) downPlayer(w, p); // the team is wiped
    await until("Results", () => r.tv.state.phase === "results", 10_000);
    expect(r.tv.state.resultEnding).toBe("wiped");
    await sleep(600); // (no dawn in this rig)
    await r.press(1, PAD.a); // review M3: one tap this soon does not take the room off Results
    await sleep(300);
    expect(r.tv.state.phase).toBe("results");
    await sleep(r.world().balance.controls.tvSeats.resultsBackS * 1000 - 900);
    await r.press(1, PAD.a);
    await until("back in the lobby", () => r.tv.state.phase === "lobby");
    r.leaveRun();
    expect(r.server.members.size).toBe(2);
    expect(seated(r)).toEqual([0, 1]);
    // a second run in the same room
    await play(r, 2, true);
    expect(r.world()).not.toBe(w);
    // review H1: every seat's shop has its cards at once (the first run's offer is forgotten, the new one is taken)
    await until("the second run's shops have their cards", () => r.seats.get().seats.every((s) => s.panel?.layer === "shop" && s.panel.rows.some((x) => x.key === "card:0")), 3000);
    await r.closeShops();
    const x = r.truth(0).x;
    r.pads[0]!.left(1, 0);
    await sleep(500);
    r.pads[0]!.left(0, 0);
    expect(r.truth(0).x - x).toBeGreaterThan(1);
  });

  it("a controller lost in a wave: the survivor is held, the plate says so, and the same controller comes back to the same seat", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    r.world().debug.godMode = true;
    await quiet(r);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("the wave", () => r.server.state.phase === "wave");
    r.world().waves.paused = true;
    const kept = r.pads[1]!;
    r.pads[1] = null; // the battery died
    await until("the server holds the seat", () => r.server.state.players.get("p1")!.heldUntilTick > 0, 8000);
    expect(r.seats.get().seats[1]).toMatchObject({ slot: 1, state: "lost" });
    expect(r.seats.localLost(1)).toBe(true);
    expect(r.server.members.size).toBe(2); // the seat is kept
    // the other seat plays on
    const x = r.truth(0).x;
    r.pads[0]!.left(1, 0);
    await sleep(400);
    r.pads[0]!.left(0, 0);
    expect(r.truth(0).x - x).toBeGreaterThan(1);
    // back
    r.pads[1] = kept;
    await until("the hold is over", () => r.server.state.players.get("p1")!.heldUntilTick === 0 && r.seats.get().seats[1]?.state === "in", 8000);
    expect(r.seats.seats[1]).toMatchObject({ chair: 1, slot: 1 });
    await until("played on the TV again", () => r.host!.tvSurvivors[1]!.ready && r.host!.tvSurvivors[1]!.local);
    const x1 = r.truth(1).x;
    kept.left(1, 0);
    await sleep(500);
    kept.left(0, 0);
    expect(r.truth(1).x - x1).toBeGreaterThan(1);
    await until("drawn where the server has it", () => gap(r, 1) < 0.02, 4000);
  });

  it("a lost controller's seat is taken by ANY controller that presses A (in a build phase too)", async () => {
    const r = await start();
    await sit(r, 2);
    await play(r, 2);
    r.pads[0] = null;
    await until("the server holds the seat", () => r.server.state.players.get("p0")!.heldUntilTick > 0, 8000);
    const other = r.plug(3); // re-paired: the browser gives it another index
    await sleep(200);
    expect(r.server.state.players.get("p0")!.heldUntilTick).toBeGreaterThan(0); // seeing a controller is not sitting down
    await r.press(3, PAD.a);
    await until("the seat is back", () => r.server.state.players.get("p0")!.heldUntilTick === 0 && r.seats.get().seats[0]?.state === "in", 8000);
    expect(r.seats.seats[0]).toMatchObject({ chair: 0, pad: 3, slot: 0 });
    expect(r.server.members.size).toBe(2); // no third seat was opened
    await until("played on the TV again", () => r.host!.tvSurvivors[0]!.ready);
    const x = r.truth(0).x;
    other.left(1, 0);
    await sleep(500);
    other.left(0, 0);
    expect(r.truth(0).x - x).toBeGreaterThan(1);
  });

  it("a controller lost in the lobby: its seat is freed after the wait, and kept if it is back in time", async () => {
    const r = await start({ cfg: { lostGraceS: 0.1, lobbyFreeS: 1 } });
    await sit(r, 2);
    const pad = r.pads[1]!;
    r.pads[1] = null;
    await until("its row says so", () => r.seats.get().seats[1]?.state === "lost");
    expect(r.server.members.size).toBe(2);
    r.pads[1] = pad; // back in time
    await until("fine again", () => r.seats.get().seats[1]?.state === "in");
    await sleep(1200);
    expect(r.server.members.size).toBe(2);
    r.pads[1] = null;
    await until("the seat is freed", () => r.server.members.size === 1, 4000);
    expect(r.seats.seats).toHaveLength(1);
  });

  it("a press of A during a run opens a new seat by the server's late-join rule", async () => {
    const r = await start();
    await sit(r, 1);
    await play(r, 1);
    r.plug(2);
    await r.press(2, PAD.a);
    await until("the late seat", () => r.server.members.size === 2 && seated(r).length === 2);
    await until("its survivor", () => r.world().players.has("p1"));
    await until("played on the TV", () => r.host!.tvSurvivors[1]!.ready && r.host!.tvSurvivors[1]!.local);
    await r.closeShops(); // 17.4: a seat that sits down between waves gets its shop
    const x = r.truth(1).x;
    r.pads[2]!.left(1, 0);
    await sleep(500);
    r.pads[2]!.left(0, 0);
    expect(r.truth(1).x - x).toBeGreaterThan(1);
  });

  it("a TV reload in a wave returns every seat to the same run and the same survivor", async () => {
    const r = await start({}, true);
    await sit(r, 3);
    await play(r, 3);
    r.world().debug.godMode = true;
    await quiet(r);
    for (const i of [0, 1, 2]) await r.press(i, PAD.a);
    await until("the wave", () => r.server.state.phase === "wave");
    r.world().waves.paused = true;
    const tokens = [0, 1, 2].map((c) => r.chairs.token(c));
    const code = r.tv.roomId;
    const pads = [...r.pads];
    r.pads.fill(null); // a fresh page sees no controller until a button is pressed
    await r.reload();
    expect(r.tv.roomId).toBe(code);
    expect(r.seats.get().seats.map((s) => [s.chair, s.pad, s.state])).toEqual([[0, 0, "lost"], [1, 1, "lost"], [2, 2, "lost"]]);
    await r.enterRun();
    await until("the server holds all three", () => [0, 1, 2].every((s) => r.server.state.players.get(`p${s}`)!.heldUntilTick > 0), 8000);
    // the controllers show up again (any button)
    pads.forEach((p, i) => (r.pads[i] = p));
    await until("all three are back", () => [0, 1, 2].every((s) => r.server.state.players.get(`p${s}`)!.heldUntilTick === 0) && r.seats.get().seats.every((s) => s.state === "in"), 10_000);
    expect(r.seats.seats.map((s) => [s.chair, s.slot])).toEqual([[0, 0], [1, 1], [2, 2]]);
    expect([0, 1, 2].map((c) => r.chairs.token(c))).toEqual(tokens);
    expect(r.server.members.size).toBe(3);
    await until("played on the new page", () => [0, 1, 2].every((s) => r.host!.tvSurvivors[s]!.ready && r.host!.tvSurvivors[s]!.local));
    const x = r.truth(2).x;
    r.pads[2]!.left(1, 0);
    await sleep(500);
    r.pads[2]!.left(0, 0);
    expect(r.truth(2).x - x).toBeGreaterThan(1);
  });

  it("Start opens that seat's own menu: its survivor stands still, the others play on; Leave the game frees the seat", async () => {
    const r = await start();
    await sit(r, 2);
    await play(r, 2);
    await r.press(1, PAD.start);
    expect(r.seats.get().seats.map((s) => s.panel?.kind ?? "")).toEqual(["", "menu"]);
    expect(menuOf(r, 1)).toEqual({ ring: SEAT_MENU.back, rows: [SEAT_MENU.back, SEAT_MENU.leave] }); // Save and quit is the host's
    const x = [r.truth(0).x, r.truth(1).x];
    r.pads[0]!.left(1, 0);
    r.pads[1]!.left(1, 0);
    await sleep(500);
    r.pads[0]!.left(0, 0);
    r.pads[1]!.left(0, 0);
    expect(r.truth(0).x - x[0]!).toBeGreaterThan(1);
    expect(Math.abs(r.truth(1).x - x[1]!)).toBeLessThan(0.01);
    await r.press(1, PAD.b);
    expect(r.seats.get().seats[1]!.panel).toBeNull();
    // the host's menu in a build phase has Save and quit
    await r.press(0, PAD.start);
    expect(menuOf(r, 0).rows).toEqual([SEAT_MENU.back, SEAT_MENU.leave, SEAT_MENU.save]);
    await r.press(0, PAD.start);
    // seat 2 leaves by its menu
    await r.press(1, PAD.start);
    await r.press(1, PAD.down);
    expect(menuOf(r, 1).ring).toBe(SEAT_MENU.leave);
    await r.press(1, PAD.a);
    // review M2: it asks once, on the safe line; that line (and B) keeps the seat
    // 17.4 review M4: Stay is where Leave was (a second press on the same line stays), and the question takes no press at first
    expect(menuOf(r, 1)).toEqual({ ring: SEAT_MENU.stay, rows: [SEAT_MENU.leave, SEAT_MENU.stay] });
    await r.press(1, PAD.up); // the ring on "Leave the game"
    for (let k = 0; k < 6; k++) await r.press(1, PAD.a); // mashed: every press starts the wait again
    expect(menuOf(r, 1).rows).toEqual([SEAT_MENU.leave, SEAT_MENU.stay]);
    expect(r.server.members.size).toBe(2);
    await r.press(1, PAD.down);
    await sleep(r.world().balance.controls.pad.menu.openGuardMs + 60);
    await r.press(1, PAD.a);
    expect(r.seats.get().seats[1]!.panel).toBeNull();
    expect(r.server.members.size).toBe(2);
    // review M2: Start with the left stick already pulled down opens on "Back to game", not one line lower
    r.pads[1]!.left(0, 1);
    await r.press(1, PAD.start);
    expect(menuOf(r, 1).ring).toBe(SEAT_MENU.back);
    await sleep(300); // 17.4: and it stays there however long the stick is held
    expect(menuOf(r, 1).ring).toBe(SEAT_MENU.back);
    r.pads[1]!.left(0, 0);
    await sleep(60); // (the stick is let go for a frame before the d-pad is pressed)
    await r.press(1, PAD.down);
    await r.press(1, PAD.a);
    await r.press(1, PAD.up); // "Leave the game", above Stay
    await sleep(r.world().balance.controls.pad.menu.openGuardMs + 60);
    await r.press(1, PAD.a);
    await until("the seat left the game", () => r.server.members.size === 1);
    expect(r.seats.seats).toHaveLength(1);
    expect(r.host!.tvSurvivors[1]!.local).toBe(false);
  });

  it("the host's seat saves the run from its menu, and opens it again in a new TV room: same seats, same survivors", async () => {
    vi.stubEnv("DEV_NO_WAVES", "");
    const database = openPglite();
    const server = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false });
    const accounts = new Map<number, string>();
    const r = (rig = await startSeatsRig({
      server,
      // each chair is its own guest account (as `/api/account/session` makes one per chair token)
      ticket: async (chair, token) => {
        let id = accounts.get(chair);
        if (id === undefined) accounts.set(chair, (id = (await accountsRepo(database).createGuest(hashGuestToken(`device-${chair}-${token}`), `Player ${chair + 1}`)).id));
        return signTicket(id, hashGuestToken(token), SAVE_SECRET);
      },
    }));
    try {
      await sit(r, 2);
      await play(r, 2);
      const w = r.world();
      w.debug.bossWaves = [];
      w.debug.godMode = true;
      await quiet(r);
      for (const i of [0, 1]) await r.press(i, PAD.a);
      await until("wave 1", () => r.server.state.phase === "wave");
      r.truth(1).wallet = 4321;
      skipWave(w);
      await until("the build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build");
      const id = r.server.bank!.runId;
      let tvClosed = 0;
      r.tv.onLeave((code) => (tvClosed = code));
      // the host's menu: Back to game / Leave the game / Save and quit
      await sleep(60); // (17.4 review L1: a press in the very frame the phase changes is dropped)
      await r.press(0, PAD.start);
      await r.press(0, PAD.down);
      await r.press(0, PAD.down);
      await r.press(0, PAD.a);
      await until("the run is saved and the room closed", () => tvClosed !== 0, 8000);
      await until("saved", async () => (await savedRunStatus(database, id)) === "saved");
      await until("the seats are over", () => r.seats.seats.length === 0);
      // the TV opens a new room; the same controllers sit down again and the host's seat opens the saved game
      await r.newRoom();
      await sit(r, 2);
      // Story 17.4-B11: by the host seat's controller: Y opens its saved games (the ring on Close), ▼ the game, A opens it
      r.seats.setSaves([id]);
      await r.press(0, PAD.y);
      expect(r.seats.get()).toMatchObject({ savesOpen: true, savesRing: 0 });
      await r.press(0, PAD.down);
      await r.press(0, PAD.a);
      expect(r.seats.get().savesOpen).toBe(false);
      await until("the saved game in the lobby", () => r.server.state.resumeWave === 1, 8000);
      await until("the seats know their places", () => seated(r).join() === "0,1");
      await play(r, 2);
      expect(r.world().waves.number).toBe(1);
      expect(r.truth(1).wallet).toBeGreaterThanOrEqual(4321); // seat 2's own money (plus the wave's pay), not seat 1's
      expect(r.truth(0).wallet).toBeLessThan(4000);
      const x = r.truth(1).x;
      r.pads[1]!.left(1, 0);
      await sleep(500);
      r.pads[1]!.left(0, 0);
      expect(r.truth(1).x - x).toBeGreaterThan(1);
    } finally {
      await r.stop();
      rig = null;
      await server.colyseus.shutdown();
    }
  });

  it("review H1: the TV page stands still for 4 s in a wave (a hidden tab): the server holds every seat and stops the World; when the page is back the seats play on, no snap, and shots still kill", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    const w = r.world();
    w.debug.godMode = true;
    await quiet(r);
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("the wave", () => r.tv.state.phase === "wave");
    w.waves.paused = true;
    r.pads[0]!.left(1, 0);
    await sleep(400);
    r.stalled = true;
    await until("every seat is held and the World stands still", () => r.tv.state.frozen === true && [0, 1].every((s) => r.server.state.players.get(`p${s}`)!.heldUntilTick > 0), 6000);
    await sleep(500);
    r.stalled = false;
    await until("the holds end and the World runs", () => r.tv.state.frozen !== true && [0, 1].every((s) => r.server.state.players.get(`p${s}`)!.heldUntilTick === 0), 8000);
    await until("both survivors are back on the map", () => w.players.has("p0") && w.players.has("p1") && r.host!.tvSurvivors[0]!.ready && r.host!.tvSurvivors[1]!.ready, 4000);
    const x = r.truth(0).x;
    await until("seat 1 walks again", () => r.truth(0).x - x > 1.5, 5000);
    r.pads[0]!.left(0, 0);
    await until("drawn where the server has them", () => [0, 1].every((s) => gap(r, s) < 0.02), 4000);
    for (const s of [0, 1]) expect(r.host!.tvSurvivors[s]!.predictor.stats.snaps).toBe(0);
    // shots after the stall: judged at the screen's view, they still kill what the TV shows
    const p1 = r.truth(1);
    const z = spawnZombie(w, "walker", p1.x + 3, p1.y, true);
    r.pads[1]!.right(1, 0);
    await until("the kill", () => !isZombieAlive(w.zombies, z), 8000);
    r.pads[1]!.right(0, 0);
    expect(r.server.members.size).toBe(2);
  });

  it("review M1: the host's menu stands on Save and quit when the wave begins: the focus goes to Back to game, and A leaves nobody", async () => {
    const r = await start({}, true);
    await sit(r, 2);
    await play(r, 2);
    r.world().debug.godMode = true;
    await quiet(r);
    await r.press(1, PAD.a); // seat 2 is ready
    await r.press(0, PAD.start);
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    expect(menuOf(r, 0)).toEqual({ ring: SEAT_MENU.save, rows: [SEAT_MENU.back, SEAT_MENU.leave, SEAT_MENU.save] });
    r.world().run.buildTicksLeft = 1; // the build phase runs out under the open menu
    await until("the wave", () => r.tv.state.phase === "wave" && r.host!.world.run.phase === "wave");
    await sleep(100);
    expect(menuOf(r, 0)).toEqual({ ring: SEAT_MENU.back, rows: [SEAT_MENU.back, SEAT_MENU.leave] });
    await r.press(0, PAD.a);
    expect(r.seats.get().seats[0]!.panel).toBeNull();
    expect(r.server.members.size).toBe(2);
    expect(r.tv.state.phase).toBe("wave");
  });

  it("re-review M-a: /tv opened in a second tab takes the TV: the first tab's seats let go, and the second tab's controllers sit", async () => {
    const r = await start();
    await sit(r, 2);
    const before = [...r.server.members.keys()].sort();
    const tab1 = r.seats;
    await r.duplicate();
    expect(tab1.seats).toHaveLength(0);
    await until("the first tab's seat connections are closed and their seats free", () => r.server.members.size === 0);
    // (the rig's two tabs share one seat list, which the first tab just cleared: the second tab's players press A)
    for (const i of [0, 1]) {
      await r.press(i, PAD.a);
      await until(`seat ${i} sits from the second tab`, () => seated(r).length === i + 1 && r.server.members.size === i + 1, 8000);
    }
    expect(r.seats.seats.every((s) => s.state === "in")).toBe(true);
    expect([...r.server.members.keys()].sort()).not.toEqual(before);
    expect(members(r)).toEqual(["p0", "p1"]);
    await r.press(0, PAD.a);
    await until("it readies from the second tab", () => r.server.state.players.get(r.seats.seats.find((s) => s.pad === 0)!.playerId)?.ready === true);
  });
});
