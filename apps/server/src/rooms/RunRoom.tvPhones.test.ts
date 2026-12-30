import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CLOSE_RUN_SAVED, NEUTRAL_INPUT, RUN_ROOM_NAME, S2C, skipWave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Database, openPglite } from "../db/client";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, hex, joinOptions, newPlayer, type Player } from "../test/saveKit";
import { listenPhone, phone, seatOptions, sleep, startTv, tvLobby, tvOptions, worldOf, type TvRoom } from "../test/screenKit";
import { sendInput } from "../test/sendInput";
import type { RunRoom } from "./RunRoom";

/**
 * Story 17.6: the phone controllers are gone. A TV room's players are the seats its own TV page opens (they name that
 * TV's guest token, `seat`); a phone that has the code or the link is refused with `tv_controllers` and leaves no trace.
 * And a game saved when phones were the controllers still opens.
 */
let colyseus: ColyseusTestServer;
let database: Database;
beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const refusal = (p: Promise<unknown>): Promise<string> => p.then(() => "joined", (e: { code?: number; message?: string }) => `${e.code} ${e.message}`);
const join = (roomId: string, options: Record<string, unknown>) => colyseus.sdk.joinById<RunStateView>(roomId, options);
const names = (room: RunRoom): string[] => [...room.members.values()].map((m) => m.name).sort();

describe("a phone at a TV room's door", () => {
  it("lobby: refused with 526 tv_controllers, with a code, an account, a wrong TV's token or the TV's own token as its player token; nothing of it stays", async () => {
    const t = await tvLobby(colyseus, [phone("Ana")]);
    const other = await tvLobby(colyseus, []);
    const signedIn = await newPlayer(database, "Bo");
    const before = { members: t.room.members.size, clients: t.room.clients.length, players: t.room.state.players.size, locked: t.room.locked };
    for (const options of [
      joinOptions("join", phone("Bo")), // a phone that typed the code or opened the link
      joinOptions("join", signedIn), // signed in: still a phone
      seatOptions(phone("Bo"), other.tvToken), // a seat of another TV
      seatOptions(phone("Bo"), hex()), // a made-up TV
      joinOptions("join", { name: "Bo", accountId: null, token: t.tvToken }), // the TV's token as a player's own proves nothing
      joinOptions("join", t.players[0]!), // the token of a seat that is in the room: a phone that copied it is no seat
    ]) {
      expect(await refusal(join(t.tv.roomId, options))).toBe("526 tv_controllers");
    }
    await sleep(100);
    expect({ members: t.room.members.size, clients: t.room.clients.length, players: t.room.state.players.size, locked: t.room.locked }).toEqual(before);
    expect(names(t.room)).toEqual(["Ana"]);
    expect(t.tvIn.closes).toEqual([]);
    expect(t.inbox[0]!.closes).toEqual([]);
    // the same person from the TV's own page is a player
    const bo = await join(t.tv.roomId, seatOptions(phone("Bo"), t.tvToken));
    listenPhone(bo);
    expect(names(t.room)).toEqual(["Ana", "Bo"]);
  });

  it("review L2: the door asks the ROOM, not the live TV seat: a TV that is away keeps its seats joining and its phones out, and so does a room whose TV seat is already dropped", async () => {
    const t = await tvLobby(colyseus, [phone("Ana")]);
    await t.tv.leave(false); // the TV's line is cut: its seat waits
    await vi.waitFor(() => expect(t.room.screen?.client ?? null).toBeNull());
    expect(await refusal(join(t.tv.roomId, joinOptions("join", phone("Eve"))))).toBe("526 tv_controllers");
    listenPhone(await join(t.tv.roomId, seatOptions(phone("Bo"), t.tvToken)));
    expect(names(t.room)).toEqual(["Ana", "Bo"]);
    // what `closeSaved` does a moment before the room closes: the seat object is gone, the room is still a TV's
    t.room.screen!.endAway("saved");
    t.room.screen = null;
    expect(await refusal(join(t.tv.roomId, joinOptions("join", phone("Eve"))))).toBe("526 tv_controllers");
    expect(await refusal(join(t.tv.roomId, seatOptions(phone("Eve"), hex())))).toBe("526 tv_controllers");
    expect(names(t.room)).toEqual(["Ana", "Bo"]);
  });

  it("in a run (build, wave), and on Results: the same refusal, never a late join, a takeover or a waiting place", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const t = await tvLobby(colyseus, [phone("Ana"), phone("Bo")]);
    await startTv(t);
    const w = worldOf(t.room);
    const door = async (): Promise<void> => {
      expect(await refusal(join(t.tv.roomId, joinOptions("join", phone("Eve"))))).toBe("526 tv_controllers");
      expect(await refusal(join(t.tv.roomId, joinOptions("join", t.players[1]!)))).toBe("526 tv_controllers"); // Bo's token from a phone: no takeover
      expect(t.room.members.size).toBe(2);
      expect(t.room.state.players.size).toBe(2); // nobody waits for the next build phase either
      expect([...w.players.keys()].sort()).toEqual(["p0", "p1"]);
      expect(t.inbox.map((g) => g.closes)).toEqual([[], []]); // nobody was taken over
    };
    await door();
    w.run.phase = "wave";
    t.room.state.phase = "wave";
    await door();
    w.run.phase = "build";
    t.room.state.phase = "build";
    t.room.state.phase = "results";
    await door();
  });

  it("the refusal comes before the room's other answers: a full TV room and a removed seat's token say tv_controllers to a phone", async () => {
    const t = await tvLobby(colyseus, ["Ana", "Bo", "Cy", "Di"].map(phone));
    expect(await refusal(join(t.tv.roomId, joinOptions("join", phone("Eve"))))).toBe("526 tv_controllers");
    expect(await refusal(join(t.tv.roomId, seatOptions(phone("Eve"), t.tvToken)))).toBe("526 run_full"); // a fifth seat keeps its own answer
    t.phones[3]!.onMessage(S2C.PLAYER_REMOVED, () => {});
    t.phones[0]!.send(C2S.HOST_REMOVE, { playerId: "p3" });
    await vi.waitFor(() => expect(t.room.members.size).toBe(3));
    expect(await refusal(join(t.tv.roomId, joinOptions("join", t.players[3]!)))).toBe("526 tv_controllers");
    expect(await refusal(join(t.tv.roomId, seatOptions(t.players[3]!, t.tvToken)))).toBe("526 removed");
  });

  it("an old client (protocol 20) is refused by the version check first, as anywhere", async () => {
    const t = await tvLobby(colyseus, []);
    expect(await refusal(join(t.tv.roomId, joinOptions("join", phone("Old"), { netProtocolVersion: 20 })))).toBe("526 update_required");
    expect(await refusal(colyseus.sdk.create(RUN_ROOM_NAME, tvOptions("create", hex(), { netProtocolVersion: 20 })))).toBe("526 update_required");
  });

  it("a normal room does not care: `seat` is ignored there, and `building.hand` (a phone controller's old message) is an unknown message that reaches nobody", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const a = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, joinOptions("create", phone("Ana")));
    const b = await join(a.roomId, seatOptions(phone("Bo"), hex()));
    const got: string[] = [];
    for (const c of [a, b]) c.onMessage("*", (type) => got.push(String(type)));
    const room = colyseus.getRoomById<RunRoom>(a.roomId) as unknown as RunRoom;
    expect(room.tvRoom).toBe(false);
    expect(names(room)).toEqual(["Ana", "Bo"]);
    for (const c of [a, b]) c.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...room.state.players.values()].every((p) => p.ready)).toBe(true));
    a.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(room.controller?.world.run.phase).toBe("build"), { timeout: 15_000 });
    const t = await tvLobby(colyseus, [phone("Cy")]);
    await startTv(t);
    const tvGot: string[] = [];
    t.tv.onMessage("*", (type) => tvGot.push(String(type)));
    for (const c of [b, t.phones[0]!]) c.send("building.hand", { type: "wood_barricade", gx: 10, gy: 10, rot: 0, look: 0, id: 0 });
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1 });
    await sleep(300);
    expect(got.filter((k) => k.startsWith("building."))).toEqual([]);
    expect(tvGot.filter((k) => k.startsWith("building.") || k === "4")).toEqual([]);
    expect(room.clients).toHaveLength(2);
    expect(t.room.clients).toHaveLength(2);
  });
});

describe("a TV game saved when phones were its controllers", () => {
  /** Ana, Bo and Cy (accounts, as their phones had) play one wave on a TV and the host saves. Then, a save has no word about what held the controller. */
  async function oldSave(players: Player[]): Promise<{ id: string; wallets: number[] }> {
    const t = await tvLobby(colyseus, players);
    await startTv(t);
    const w = worldOf(t.room);
    w.debug.bossWaves = [];
    for (const c of t.phones) c.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"));
    skipWave(w);
    await vi.waitFor(() => expect(t.room.state.phase).toBe("build"));
    players.forEach((_, i) => (w.players.get(`p${i}`)!.wallet = 1000 * (i + 1)));
    const id = t.room.bank!.runId;
    t.phones[0]!.send(C2S.RUN_SAVE_QUIT, {});
    for (const got of [t.tvIn, ...t.inbox]) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]));
    return { id, wallets: players.map((_, i) => 1000 * (i + 1)) };
  }
  const open = async (t: TvRoom, id: string): Promise<void> => {
    t.phones[0]!.send(C2S.LOBBY_RESUME, { savedRunId: id });
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(1), { timeout: 5000 });
  };

  it("opens on the TV: a seat signed in as one of its players gets that survivor back; a survivor nobody signs in as is left out of the run; a phone still can't come in for it", async () => {
    const [ana, bo, cy] = await Promise.all(["Ana", "Bo", "Cy"].map((n) => newPlayer(database, n)));
    const { id } = await oldSave([ana!, bo!, cy!]);
    // Game night with controllers: Cy's seat is signed in as Cy (17.5), Player 2 is a guest. Bo and Ana are not there.
    const t = await tvLobby(colyseus, [cy!, phone("Player 2")]);
    const refused: unknown[] = [];
    t.phones[0]!.onMessage(S2C.LOBBY_RESUME_REFUSED, (m: unknown) => refused.push(m));
    await open(t, id);
    expect(refused).toEqual([]);
    expect(Object.fromEntries([...t.room.members.values()].map((m) => [m.name, m.playerId]))).toEqual({ Cy: "p2", "Player 2": "p3" }); // Cy in its saved place, the guest where no saved survivor is
    // Bo's phone has the code: it has a survivor in this save, and is still told the TV is played with controllers
    expect(await refusal(join(t.tv.roomId, joinOptions("join", bo!)))).toBe("526 tv_controllers");
    await startTv(t);
    const w = worldOf(t.room);
    expect(w.waves.number).toBe(1);
    expect([...w.players.keys()].sort()).toEqual(["p2", "p3"]); // Ana's and Bo's survivors are not in the fight
    expect(w.players.get("p2")!.wallet).toBeGreaterThanOrEqual(3000); // Cy's own money
    expect(t.room.state.players.has("p0")).toBe(false);
    expect(t.room.state.players.has("p1")).toBe(false);
    // …and their places are kept, as for anyone who is not there when a saved run starts (8.6): a seat signed in as Bo takes his later
    expect(await refusal(join(t.tv.roomId, seatOptions(phone("Player 3"), t.tvToken)))).toBe("526 run_full");
    const boSeat = await join(t.tv.roomId, seatOptions(bo!, t.tvToken));
    const got = listenPhone(boSeat);
    await vi.waitFor(() => expect(got.joined.at(-1)).toMatchObject({ playerId: "p1", slot: 1 }));
    await vi.waitFor(() => expect(w.players.get("p1")?.wallet).toBeGreaterThanOrEqual(2000));
  });

  it("nobody of the old game at the TV: the save does not open there (it is not theirs), and stays for its players", async () => {
    const [ana, bo] = await Promise.all(["Ana", "Bo"].map((n) => newPlayer(database, n)));
    const { id } = await oldSave([ana!, bo!]);
    const guest = await newPlayer(database, "Player 1");
    const t = await tvLobby(colyseus, [guest]);
    const refused: { reason: string }[] = [];
    t.phones[0]!.onMessage(S2C.LOBBY_RESUME_REFUSED, (m: { reason: string }) => refused.push(m));
    t.phones[0]!.send(C2S.LOBBY_RESUME, { savedRunId: id });
    await vi.waitFor(() => expect(refused).toEqual([{ reason: "save_gone" }]));
    expect(t.room.state.resumeWave).toBe(0);
    // Ana, signed in on a seat of another evening's TV, still opens it
    const later = await tvLobby(colyseus, [ana!]);
    await open(later, id);
  });
});
