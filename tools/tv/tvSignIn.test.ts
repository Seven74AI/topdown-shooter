/* eslint-disable @typescript-eslint/no-explicit-any -- the client's browser-only store is loaded at run time (see `load`) */
import { DOWNTOWN_MAP, NET_PROTOCOL_VERSION, TV_TICKET_TTL_MS, skipWave } from "@topdown/shared";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DUALSENSE_ID, PAD } from "../../apps/client/src/input/fakeGamepad";
import type { PadButton } from "../../apps/client/src/input/gamepads";
import type { SeatAccount, SeatIdentity, TvChairStore } from "../../apps/client/src/net/tvChairStore";
import type { CardView, ClaimView, SignInDeps, TvLinkApi } from "../../apps/client/src/net/tvSeatCard";
import type { Seat } from "../../apps/client/src/net/tvSeats";
import { mintGuestToken } from "../../apps/server/src/auth/guestSession";
import { accountsRepo } from "../../apps/server/src/db/accountsRepo";
import { type Database, openPglite } from "../../apps/server/src/db/client";
import { progressRepo } from "../../apps/server/src/db/progressRepo";
import { savedRunStatus } from "../../apps/server/src/db/testQueries";
import { serverBalance } from "../../apps/server/src/rooms/RunRoom";
import { hashGuestToken } from "../../apps/server/src/run/lobby";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { SAVE_SECRET } from "../../apps/server/src/test/saveKit";
import { sleep, startSeatsRig, until, type SeatsRig } from "./tvSeatsRig";

/**
 * Story 17.5b: "sign in on the TV with your phone", the TV seat's side, on a REAL server with accounts (PGlite): the
 * game's own `TvSeats` + `seatIdentity` + `tvLinkStore` (their HTTP calls go to the test server), fake controllers, and
 * a "phone" that calls the phone's routes with an account's cookie.
 *
 * The client's `tvLinkStore` / `tvSeatIdentity` are browser modules (`import.meta.env`, `location`): the tools' type
 * check does not compile them, so they are loaded at run time (`load`) and every call is given the test's `over`.
 */
const load = (path: string): Promise<any> => import(/* @vite-ignore */ path);
const STORE = ["..", "..", "apps", "client", "src", "net", "tvLinkStore"].join("/");
const IDENTITY = ["..", "..", "apps", "client", "src", "net", "tvSeatIdentity"].join("/");
/** The seats' card guard here (the real 0.4 s is unit-tested: `tvSeatCard.test.ts`, `tvSeatsSignIn.test.ts`). */
const GUARD_S = 0.08;
const GUARD_MS = GUARD_S * 1000 + 60;

let database: Database;
let server: Awaited<ReturnType<typeof bootTestServer>>;
let store: any;
let identityModule: any;
let rig: SeatsRig | null = null;

beforeAll(async () => {
  vi.stubEnv("DEV_NO_WAVES", "");
  database = openPglite();
  server = await bootTestServer({ database, sessionSecret: SAVE_SECRET });
  store = await load(STORE);
  identityModule = await load(IDENTITY);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rig?.stop();
  rig = null;
  identityModule.forgetSeatTickets();
  store.forgetProfilesMemory();
  await server.colyseus.cleanup();
});
afterAll(async () => {
  await server.colyseus.shutdown();
});

class Memory {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

interface Tv {
  r: SeatsRig;
  /** Every call the TV made: [path, body]. */
  calls: [string, string][];
  /** The TV's remembered names (its localStorage). */
  profiles: Memory;
  over: Record<string, unknown>;
}

/** A TV page with the real sign-in: its cards, its claims, its identity calls, all against the test server. */
async function tv(cfg: Partial<typeof serverBalance.controls.tvSeats> = {}, profiles = new Memory()): Promise<Tv> {
  const calls: [string, string][] = [];
  const base = `http://127.0.0.1:${server.port}`;
  const over = {
    fetch: (url: string, init?: { body?: unknown }) => {
      calls.push([String(url).slice(base.length), String(init?.body ?? "")]);
      return fetch(url, init as RequestInit);
    },
    base: () => base,
    timeoutMs: 5000,
    storage: profiles,
    now: () => Date.now(),
    // the TV asks every 1.5 s; here faster, and stopped by the same signal
    sleep: (ms: number, signal?: AbortSignal) =>
      new Promise<void>((resolve) => {
        const t = setTimeout(resolve, Math.min(ms, 120));
        signal?.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
      }),
  };
  const link: TvLinkApi = {
    createTicket: (label) => store.createTicket(label, over),
    waitForTicket: (t, o) => store.waitForTicket(t, o, over),
    listProfiles: () => store.listProfiles(over),
    saveProfile: (s) => store.saveProfile(s, over),
    forgetProfile: (t) => store.forgetProfile(t, over),
    dropProfile: (t) => store.dropProfile(t, over),
    createClaim: (g, run) => store.createClaim(g, run, over),
    waitForClaim: (c, g, o) => store.waitForClaim(c, g, o, over),
    seatSavedRuns: (t) => store.seatSavedRuns(t, over),
  };
  const signIn: SignInDeps = { link, linkUrl: (id) => `https://tv.test/tv-link/${id}`, now: () => Date.now() };
  const identity =
    (chairs: TvChairStore) =>
    (chair: number, as?: SeatAccount, how?: "renew" | "back"): Promise<SeatIdentity> =>
      identityModule.seatIdentity(chair, as, {
        session: async (token?: string) => {
          if (guests.slowMs > 0) await sleep(guests.slowMs);
          return guests.none && token === undefined ? { ok: false, error: "rate_limited" } : store.seatSession(token, over);
        },
        store: chairs,
        now: () => Date.now(),
        renew: how === "renew",
        back: how === "back",
      });
  const r = (rig = await startSeatsRig({ server, signIn, identity, cfg: { cardGuardS: GUARD_S, resultsBackS: 0.3, ...cfg } }));
  return { r, calls, profiles, over };
}

/** `none`: the server has no new guest to give (its limit of 20 an hour per address). */
const guests = { none: false, slowMs: 0 };

let n = 0;
interface Phone {
  token: string;
  id: string;
  username: string;
}
/** A phone that is logged in to a full account (no Argon2 here). */
async function phone(supplies = 0): Promise<Phone> {
  const token = mintGuestToken();
  const a = await accountsRepo(database).createGuest(hashGuestToken(token), "");
  const username = `sofa_${++n}`;
  expect(await accountsRepo(database).setCredentials(a.id, { username, passwordHash: "p", recoveryCodeHash: "r" })).toBe("ok");
  if (supplies > 0) await progressRepo(database).addSupplies(randomUUID(), a.id, () => ({ supplies, breakdown: {} }));
  return { token, id: a.id, username };
}
async function post(path: string, body: unknown, cookie?: string): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cookie !== undefined) headers.cookie = `__Host-tdg=${cookie}`;
  const res = await fetch(`http://127.0.0.1:${server.port}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
/** The phone types the 6-digit code and says Yes (a sign-in) / takes the rewards (a claim). */
async function typeCode(who: Phone, code: string, remember = false): Promise<{ status: number; body: any }> {
  const found = await post("/account/tv/find", { code }, who.token);
  if (found.status !== 200) return found;
  return found.body.kind === "claim" ? post("/account/tv/accept", { ticketId: found.body.ticketId }, who.token) : post("/account/tv/approve", { ticketId: found.body.ticketId, remember }, who.token);
}
const supplies = async (who: Phone): Promise<number> => (await post("/account/session", {}, who.token)).body.progress.supplies;

const seatOf = (r: SeatsRig, chair: number): Seat | undefined => r.seats.seats.find((s) => s.chair === chair);
const cardOf = (r: SeatsRig, chair: number): CardView | null => r.seats.get().seats.find((s) => s.chair === chair)?.card ?? null;
const claimOf = (r: SeatsRig, chair: number): ClaimView | null => r.seats.get().seats.find((s) => s.chair === chair)?.claim ?? null;
const nameOf = (r: SeatsRig, chair: number): string => r.seats.get().seats.find((s) => s.chair === chair)?.name ?? "";
const member = (r: SeatsRig, slot: number) => [...r.server.members.values()].find((m) => m.slot === slot);
const seated = (r: SeatsRig, chair: number): boolean => {
  const s = seatOf(r, chair);
  return s !== undefined && s.state === "in" && s.slot >= 0 && member(r, s.slot) !== undefined;
};
const press = async (r: SeatsRig, i: number, b: PadButton): Promise<void> => {
  await sleep(GUARD_MS);
  await r.press(i, b);
};
/** A / ✕ on a controller without a seat: its card opens. */
async function open(r: SeatsRig, i: number): Promise<CardView> {
  if (!r.pads[i]) r.plug(i, i === 1 ? DUALSENSE_ID : undefined);
  await r.press(i, PAD.a);
  await until(`seat ${i}'s card`, () => cardOf(r, i) !== null);
  return cardOf(r, i) as CardView;
}
/** …and the code it shows (from the list: "Scan to sign in" first). */
async function codeOf(r: SeatsRig, i: number): Promise<string> {
  if ((await open(r, i)).mode === "list") {
    await press(r, i, PAD.up); // from "Guest" to "Scan to sign in"
    await press(r, i, PAD.a);
  }
  await until(`seat ${i}'s code`, () => cardOf(r, i)?.mode === "scan" && cardOf(r, i)?.code !== "");
  return (cardOf(r, i) as CardView).code;
}
/** The seat plays as a guest: B on the code, or A on the list's "Guest". */
async function guest(r: SeatsRig, i: number): Promise<void> {
  const list = (await open(r, i)).mode === "list";
  await press(r, i, list ? PAD.a : PAD.b);
  await until(`guest seat ${i} in the room`, () => seated(r, i));
}
/** The seat signs in with `who`'s phone. */
async function scan(r: SeatsRig, i: number, who: Phone, remember = false): Promise<void> {
  expect((await typeCode(who, await codeOf(r, i), remember)).status).toBe(200);
  await until(`seat ${i} in the room as ${who.username}`, () => seated(r, i));
}
/** Everyone readies, the host's seat starts, the TV's Game scene comes up. */
async function play(r: SeatsRig, pads: number[], host = pads[0] as number): Promise<void> {
  for (const i of pads) await press(r, i, PAD.a);
  await until("everyone ready", () => [...r.server.members.values()].every((m) => r.server.state.players.get(m.playerId)?.ready === true));
  await r.press(host, PAD.start);
  await until("the run", () => r.server.controller?.world.run.phase === "build", 12_000);
  await r.enterRun();
  await until("every survivor played on the TV", () => r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]!.ready && r.host!.tvSurvivors[s.slot]!.local));
  // Story 17.4: every seat's shop opens by itself when a build phase starts, and Ready takes A only after a quiet moment
  await r.closeShops();
  await sleep(r.world().balance.controls.pad.build.readyQuietMs + 80);
}
/** One cleared wave (the run pays), then the run ends: Results. */
async function toResults(r: SeatsRig, pads: number[]): Promise<void> {
  const w = r.world();
  w.debug.bossWaves = [];
  w.debug.godMode = true;
  for (const i of pads) await r.press(i, PAD.a);
  await until("wave 1", () => r.server.state.phase === "wave");
  skipWave(w);
  await until("the build phase", () => r.server.state.phase === "build");
  (r.server as unknown as { endRun(c: unknown, wave: number): void }).endRun(r.server.controller, 1);
  await until("Results on the TV", () => r.tv.state.phase === "results");
}
const polls = (t: Tv): number => t.calls.filter(([path]) => path === "/account/tv/poll").length;

describe("Story 17.5b: sign in on the TV with your phone (the TV seat's side, a real server)", () => {
  it("ticket → the phone says Yes → the seat joins as that account (its name, its unlocks); a guest seat beside it; a TV seat can't spend", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone(5000);
    expect((await post("/account/unlock", { unlockId: "assault_rifle", requestId: randomUUID() }, mia.token)).status).toBe(200);
    const had = await supplies(mia);

    const card = await open(r, 0);
    expect(card.mode).toBe("scan"); // B2: no remembered names: the code at once
    expect(r.server.members.size).toBe(0); // B1: an open card is nobody in the room
    await until("the code", () => cardOf(r, 0)?.code !== "");
    const shown = cardOf(r, 0) as CardView;
    expect(shown.code).toMatch(/^\d{6}$/);
    expect(shown.link).toMatch(/^https:\/\/tv\.test\/tv-link\/[A-Za-z0-9_-]+$/);
    expect(shown.expiresAtMs - Date.now()).toBeGreaterThan(TV_TICKET_TTL_MS - 5000);
    // security: the seat token of the ticket is in no link and in nothing the screens are given
    const made = JSON.parse(t.calls.find(([path]) => path === "/account/tv/poll")![1]) as { ticketId: string; seatToken: string };
    expect(shown.link).toContain(made.ticketId);
    expect(JSON.stringify(r.seats.get())).not.toContain(made.seatToken);
    // A does nothing on the code (B2); the phone answers
    await press(r, 0, PAD.a);
    await sleep(150);
    expect(r.server.members.size).toBe(0);
    expect((await typeCode(mia, shown.code)).status).toBe(200);
    await until("seat 1 in the room", () => seated(r, 0));
    expect(member(r, 0)).toMatchObject({ accountId: mia.id, name: mia.username });
    expect(nameOf(r, 0)).toBe(mia.username);
    await until("the TV's own list of seats", () => r.seats.get().seats[0]?.slot === 0);
    expect(r.seats.get().seats[0]).toMatchObject({ signedIn: true, card: null, name: mia.username });
    expect(JSON.stringify(r.seats.get())).not.toContain(r.seats.tokenOf(0));
    const before = polls(t);
    await sleep(400);
    expect(polls(t)).toBe(before); // the asking stopped with the answer
    expect(t.profiles.map.size).toBe(0); // not "remember me": nothing kept on this TV

    await guest(r, 1);
    expect(member(r, 1)!.name).toBe("Player 2");
    expect(member(r, 1)!.accountId).not.toBeNull(); // a guest seat is saved too (its own guest, made without a cookie)
    expect(member(r, 1)!.accountId).not.toBe(mia.id);

    // AC 5: the seat's token can only play: the shop refuses it and the account is untouched
    const spend = await post("/account/unlock", { unlockId: "assault_rifle", requestId: randomUUID() }, r.seats.tokenOf(0));
    expect(spend.status).toBe(401);
    expect((await post("/account/look", { look: "" }, r.seats.tokenOf(0))).status).toBe(401);
    expect(await supplies(mia)).toBe(had);

    await play(r, [0, 1]);
    const starter = r.truth(1).unlocks;
    expect(r.truth(0).unlocks).not.toBe(starter); // the account's assault rifle is in this seat's kit
    expect(r.truth(0).unlocks & starter).toBe(starter);
  }, 25_000);

  it("a code runs out: it can't be approved any more, the card shows a new one by itself, then says so and A asks for another", async () => {
    const t = await tv({ linkRenewals: 1 });
    const { r } = t;
    const mia = await phone();
    const first = await codeOf(r, 0);
    const real = Date.now();
    let ahead = TV_TICKET_TTL_MS + 1000;
    const t0 = performance.now();
    vi.spyOn(Date, "now").mockImplementation(() => Math.round(real + ahead + (performance.now() - t0))); // the clock jumps past the code's 2 minutes
    await until("a new code by itself", () => cardOf(r, 0)?.code !== "" && cardOf(r, 0)?.code !== first, 6000);
    const second = (cardOf(r, 0) as CardView).code;
    expect((await typeCode(mia, first)).status).not.toBe(200); // the old code is dead
    expect(r.server.members.size).toBe(0);
    ahead += TV_TICKET_TTL_MS + 1000;
    await until("the card says the code ran out", () => cardOf(r, 0)?.ranOut === true, 6000);
    expect(cardOf(r, 0)).toMatchObject({ code: "", link: "" });
    expect((await typeCode(mia, second)).status).not.toBe(200);
    const before = polls(t);
    await sleep(400);
    expect(polls(t)).toBe(before); // nobody is asked while no code is shown
    await press(r, 0, PAD.a); // A: a new code
    await until("a third code", () => (cardOf(r, 0)?.code ?? "") !== "");
    expect((await typeCode(mia, (cardOf(r, 0) as CardView).code)).status).toBe(200);
    await until("seat 1 in the room", () => seated(r, 0));
    expect(member(r, 0)!.accountId).toBe(mia.id);
  }, 20_000);

  it("the asking stops when the seat closes: B (guest), a controller that is gone, and the page leaving", async () => {
    const t = await tv();
    const { r } = t;
    await codeOf(r, 0);
    await codeOf(r, 1);
    await codeOf(r, 2);
    await until("the cards are asking", () => polls(t) >= 6);
    await press(r, 0, PAD.b); // guest
    await until("seat 1 in", () => seated(r, 0));
    r.pads[1] = null; // unplugged: the open card is forgotten after the grace
    await until("seat 2's card is gone", () => seatOf(r, 1) === undefined);
    const third = (cardOf(r, 2) as CardView).link.split("/").pop() as string;
    const asked = (): number => t.calls.filter(([path, body]) => path === "/account/tv/poll" && !body.includes(third)).length;
    await sleep(200); // (a call on its way lands)
    const before = asked();
    await sleep(500);
    expect(asked()).toBe(before); // only seat 3's card still asks
    r.seats.close(); // the page leaves
    await sleep(200);
    const end = polls(t);
    await sleep(500);
    expect(polls(t)).toBe(end);
  }, 15_000);

  it("remember me: next time the name is in the list and A plays as it without a phone; a second seat can't be the same account; Forget me asks first and kills the token", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    await scan(r, 0, mia, true);
    const token = r.seats.tokenOf(0);
    expect(store.listProfiles(t.over)).toMatchObject([{ token, name: mia.username, username: mia.username }]);

    // a second controller: the list, the focus on "Guest"; mia is playing: her name can't be picked
    const list = await open(r, 1);
    expect(list.mode).toBe("list");
    expect(list.items.map((i) => [i.kind, i.label, i.taken])).toEqual([["profile", mia.username, true], ["scan", "Scan to sign in", false], ["guest", "Guest", false]]);
    expect(list.items[list.focus]!.kind).toBe("guest"); // B3: mashing A makes a guest, never somebody's account
    await press(r, 1, PAD.up);
    await press(r, 1, PAD.up);
    await press(r, 1, PAD.a); // A on mia's name
    await sleep(300);
    expect(cardOf(r, 1)?.mode).toBe("list");
    expect(r.server.members.size).toBe(1);
    // …and scanning with mia's phone for this second seat is refused on the TV, with a note (B7)
    await press(r, 1, PAD.down);
    await press(r, 1, PAD.a);
    await until("seat 2's code", () => cardOf(r, 1)?.mode === "scan" && cardOf(r, 1)?.code !== "");
    expect((await typeCode(mia, (cardOf(r, 1) as CardView).code)).status).toBe(200);
    await until("the note", () => (cardOf(r, 1)?.note ?? "") !== "");
    expect(cardOf(r, 1)!.note).toMatch(/already/i);
    expect(r.server.members.size).toBe(1);
    expect(seatOf(r, 1)!.state).toBe("card");
    await press(r, 1, PAD.b); // back to the list
    await press(r, 1, PAD.b); // B closes the seat
    await until("seat 2 closed", () => seatOf(r, 1) === undefined);

    // mia leaves the lobby and sits down again: her name, A, no phone
    await press(r, 0, PAD.b);
    await until("seat 1 left", () => r.seats.seats.length === 0 && r.server.members.size === 0);
    expect((await post("/account/tv/session", { token })).status).toBe(200); // remembered: leaving did not forget her
    await open(r, 0);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.up);
    expect(cardOf(r, 0)!.items[cardOf(r, 0)!.focus]).toMatchObject({ kind: "profile", label: mia.username, taken: false });
    await press(r, 0, PAD.a);
    await until("mia is back", () => seated(r, 0));
    expect(member(r, 0)).toMatchObject({ accountId: mia.id, name: mia.username });
    await press(r, 0, PAD.b);
    await until("seat 1 left again", () => r.seats.seats.length === 0);

    // Forget me: X on the name asks, the question opens on "Keep"
    await open(r, 0);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.x);
    const ask = cardOf(r, 0) as CardView;
    expect(ask.mode).toBe("confirm");
    expect(ask.title).toContain(mia.username);
    expect(ask.items[ask.focus]!.kind).toBe("keep");
    await press(r, 0, PAD.a); // A where it opened: nothing is forgotten
    expect(store.listProfiles(t.over)).toHaveLength(1);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.x);
    await press(r, 0, PAD.down);
    await press(r, 0, PAD.a); // Forget
    await until("forgotten on this TV", () => store.listProfiles(t.over).length === 0);
    await until("…and on the server", async () => (await post("/account/tv/session", { token })).status === 401);
    expect(cardOf(r, 0)!.mode).toBe("scan"); // no names left: the code
  }, 30_000);

  it("the phone removed this TV (tv_gone): the remembered name is dropped with a note, and the seat is nobody yet", async () => {
    const profiles = new Memory();
    const t = await tv({}, profiles);
    const { r } = t;
    const mia = await phone();
    await scan(r, 0, mia, true);
    await press(r, 0, PAD.b);
    await until("seat 1 left", () => r.seats.seats.length === 0);
    // on her phone: Account › TVs › Remove
    const tvs = await post("/account/tv/list", {}, mia.token);
    expect(tvs.body.tvs).toHaveLength(1);
    expect((await post("/account/tv/remove", { id: tvs.body.tvs[0].id }, mia.token)).status).toBe(200);
    await open(r, 0);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.a);
    await until("the note", () => (cardOf(r, 0)?.note ?? "") !== "");
    expect(cardOf(r, 0)!.note).toMatch(/sign in again|signed out|removed/i);
    expect(store.listProfiles(t.over)).toHaveLength(0);
    expect(r.server.members.size).toBe(0);
    expect(seatOf(r, 0)!.state).toBe("card");
    await press(r, 0, PAD.b);
    await until("a guest then", () => seated(r, 0));
    expect(member(r, 0)!.accountId).not.toBe(mia.id);
  }, 15_000);

  it("the same account already sits in the room (Story 17.6: only another seat of this TV can; a phone is refused at the door): the server refuses the TV seat, the TV says so and the seat's token is forgotten", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    const mine = await post("/account/session", {}, mia.token);
    const own = await server.colyseus.sdk.joinById(r.tv.roomId, { intent: "join", name: "mia", balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, seat: r.tvToken, guestToken: mia.token, ticket: mine.body.ticket });
    try {
      expect((await typeCode(mia, await codeOf(r, 0))).status).toBe(200);
      await until("the note", () => (cardOf(r, 0)?.note ?? "") !== "");
      expect(cardOf(r, 0)!.note).toMatch(/already/i);
      expect(seatOf(r, 0)!.state).toBe("card");
      expect(r.server.members.size).toBe(1);
      // the token the Yes made is not kept: this TV has no seat of hers
      // (asked slowly: the phone's calls are limited per account)
      await until("her phone lists no TV", async () => {
        await sleep(300);
        return (await post("/account/tv/list", {}, mia.token)).body.tvs.length === 0;
      });
    } finally {
      await own.leave();
    }
  }, 15_000);

  it("Results: a guest seat shows its code once, the phone takes the rewards, 'Saved to <name>'; then the lobby gives that chair a NEW guest; the signed-in seat shows no code and stays itself", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    const nora = await phone();
    await scan(r, 0, mia);
    await guest(r, 1);
    const guestAccount = member(r, 1)!.accountId;
    const guestToken = r.seats.tokenOf(1);
    await play(r, [0, 1]);
    await toResults(r, [0, 1]);
    await until("the guest seat's code", () => claimOf(r, 1)?.state === "show");
    const claim = claimOf(r, 1) as ClaimView;
    expect(claim.code).toMatch(/^\d{6}$/);
    expect(claim.total).toBeGreaterThan(0);
    expect(claim.link).toMatch(/^https:\/\/tv\.test\/tv-link\//);
    expect(JSON.stringify(r.seats.get())).not.toContain(guestToken);
    expect(claimOf(r, 0)).toBeNull(); // mia's rewards are on her account already
    expect(await supplies(mia)).toBe(claim.total);
    const took = await typeCode(nora, claim.code);
    expect(took.status).toBe(200);
    await until("Saved to nora", () => claimOf(r, 1)?.state === "saved");
    expect(claimOf(r, 1)).toMatchObject({ name: nora.username, code: "", link: "" });
    expect(await supplies(nora)).toBe(claim.total);
    expect((await typeCode(await phone(), claim.code)).status).not.toBe(200); // once
    const before = polls(t);
    await sleep(400);
    expect(polls(t)).toBe(before);
    expect(t.calls.filter(([path]) => path === "/account/tv/claim")).toHaveLength(1); // one code per Results

    // back to the lobby (A after the guard): the guest chair gets a new guest, in its own seat
    await sleep(400);
    await r.press(0, PAD.a);
    await until("the lobby", () => r.tv.state.phase === "lobby");
    r.leaveRun();
    await until("the guest chair is a new guest", () => seated(r, 1) && r.seats.tokenOf(1) !== guestToken && r.server.members.size === 2, 8000);
    expect(member(r, seatOf(r, 1)!.slot)!.accountId).not.toBe(guestAccount);
    expect(member(r, seatOf(r, 1)!.slot)!.accountId).not.toBe(nora.id);
    expect(member(r, seatOf(r, 0)!.slot)!.accountId).toBe(mia.id);
    expect([seatOf(r, 0)!.slot, seatOf(r, 1)!.slot]).toEqual([0, 1]); // the colours did not change
    expect(claimOf(r, 1)).toBeNull();
  }, 30_000);

  it("a TV reload in a wave: the signed-in seat is the same account, the guest seat the same guest, both on their survivors", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    await scan(r, 0, mia); // (not remembered: the page's own seat list brings her back)
    await guest(r, 1);
    const guestAccount = member(r, 1)!.accountId;
    await play(r, [0, 1]);
    const w = r.world();
    w.debug.godMode = true;
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    const at = [r.truth(0).x, r.truth(1).x];
    await r.reload();
    await r.enterRun();
    await until("both seats are back", () => seated(r, 0) && seated(r, 1) && r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]?.local === true), 10_000);
    expect(member(r, 0)).toMatchObject({ accountId: mia.id, playerId: "p0" });
    expect(member(r, 1)).toMatchObject({ accountId: guestAccount, playerId: "p1" });
    expect(nameOf(r, 0)).toBe(mia.username);
    expect(r.seats.get().seats.map((s) => [s.signedIn, s.card])).toEqual([[true, null], [false, null]]);
    expect(Math.abs(r.truth(0).x - at[0]!)).toBeLessThan(40);
    // each controller still moves its own survivor
    const x = r.truth(1).x;
    r.pads[1]!.left(1, 0);
    await sleep(500);
    r.pads[1]!.left(0, 0);
    expect(r.truth(1).x - x).toBeGreaterThan(1);
  }, 30_000);

  it("save and quit, then a new TV room: the host's saved games are its ACCOUNT's, and the game resumes with the same account and the same guest", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    await scan(r, 0, mia, true);
    await guest(r, 1);
    const guestAccount = member(r, 1)!.accountId;
    await play(r, [0, 1]);
    const w = r.world();
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    r.truth(1).wallet = 4321;
    skipWave(w);
    await until("the build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build");
    const id = r.server.bank!.runId;
    let closed = 0;
    r.tv.onLeave((code) => (closed = code));
    await sleep(60); // (Story 17.4: a press in the frame the phase changes is dropped)
    await r.press(0, PAD.start); // the host's menu: Back to game / Leave the game / Save and quit
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    await r.press(0, PAD.a);
    await until("the run is saved and the room closed", () => closed !== 0, 8000);
    await until("saved", async () => (await savedRunStatus(database, id)) === "saved");
    await until("the seats are over", () => r.seats.seats.length === 0);

    await r.newRoom();
    await open(r, 0); // the list: mia is remembered
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.up);
    await press(r, 0, PAD.a);
    await until("mia sits", () => seated(r, 0));
    await guest(r, 1); // the same guest: its run never reached Results (the rule, B9)
    expect(member(r, 0)!.accountId).toBe(mia.id);
    expect(member(r, 1)!.accountId).toBe(guestAccount);
    // the host seat's saved games: asked with the seat's own token (B17), not with whoever is logged in on the TV's computer
    const mine = await store.seatSavedRuns(r.seats.tokenOf(0), t.over);
    expect(mine).toMatchObject({ ok: true });
    expect(mine.value.map((s: { id: string }) => s.id)).toEqual([id]);
    expect((await store.seatSavedRuns(mintGuestToken(), t.over)).ok).toBe(false); // nobody's token: no list
    expect(r.seats.resumeSaved(id)).toBe(true);
    await until("the saved game in the lobby", () => r.server.state.resumeWave === 1, 8000);
    await play(r, [0, 1]);
    expect(r.world().waves.number).toBe(1);
    expect(r.truth(1).wallet).toBeGreaterThanOrEqual(4321); // the guest's own money
    expect(r.truth(0).wallet).toBeLessThan(4000);
  }, 30_000);
  /** Results are over: A after the guard, the lobby, the TV's Game scene gone. */
  const backToLobby = async (r: SeatsRig): Promise<void> => {
    await sleep(400);
    await r.press(0, PAD.a);
    await until("the lobby", () => r.tv.state.phase === "lobby");
    r.leaveRun();
  };
  const savedCalls = (t: Tv): number => t.calls.filter(([path]) => path === "/account/tv/saved-runs").length;

  it("review M1: no new guest to be had at the swap (the server's limit); in the next run a TV reload returns each seat as the SAME guest, on its survivor", async () => {
    const t = await tv();
    const { r } = t;
    await guest(r, 0);
    await guest(r, 1);
    const accounts = [member(r, 0)!.accountId, member(r, 1)!.accountId];
    const tokens = [r.seats.tokenOf(0), r.seats.tokenOf(1)];
    await play(r, [0, 1]);
    await toResults(r, [0, 1]);
    guests.none = true;
    try {
      await backToLobby(r);
      await until("the swap asked about both seats and gave up", () => savedCalls(t) >= 2 && r.seats.seats.every((s) => !s.busy));
    } finally {
      guests.none = false; // the hour is over
    }
    expect([r.seats.tokenOf(0), r.seats.tokenOf(1)]).toEqual(tokens); // both kept their guest
    await play(r, [0, 1]);
    r.world().debug.godMode = true;
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    await r.reload();
    await r.enterRun();
    await until("both seats are back", () => seated(r, 0) && seated(r, 1) && r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]?.local === true), 10_000);
    expect(member(r, 0)).toMatchObject({ accountId: accounts[0], playerId: "p0" });
    expect(member(r, 1)).toMatchObject({ accountId: accounts[1], playerId: "p1" });
    expect(r.server.members.size).toBe(2); // nobody new, no survivor left behind
    expect([r.seats.tokenOf(0), r.seats.tokenOf(1)]).toEqual(tokens);
  }, 30_000);

  it("review M3, L3, L2: a guest host keeps its guest and the host role while a signed-in seat stays; the other guest is swapped; no old code on the next Results; a sign-in that was not remembered dies with its controller", async () => {
    const t = await tv({ lobbyFreeS: 0.4 });
    const { r } = t;
    const mia = await phone();
    await guest(r, 0); // the host: the first in
    await scan(r, 1, mia);
    await guest(r, 2);
    const tokens = [0, 1, 2].map((c) => r.seats.tokenOf(c));
    const hostAccount = member(r, 0)!.accountId;
    await play(r, [0, 1, 2]);
    await toResults(r, [0, 1, 2]);
    await until("both guests' codes", () => claimOf(r, 0)?.state === "show" && claimOf(r, 2)?.state === "show");
    await backToLobby(r);
    await until("seat 3 is a new guest", () => seated(r, 2) && r.seats.tokenOf(2) !== tokens[2] && r.server.members.size === 3 && r.seats.seats.every((s) => !s.busy), 8000);
    expect(r.seats.tokenOf(0)).toBe(tokens[0]);
    expect(member(r, 0)!.accountId).toBe(hostAccount);
    expect(r.server.state.hostSlot).toBe(0); // still the host
    expect([0, 1, 2].map((c) => seatOf(r, c)!.slot)).toEqual([0, 1, 2]);
    // L3: the next Results (a run that paid nothing: no wave cleared) show no code of the run before
    await play(r, [0, 1, 2]);
    (r.server as unknown as { endRun(c: unknown, wave: number): void }).endRun(r.server.controller, 0);
    await until("Results on the TV", () => r.tv.state.phase === "results");
    await sleep(300);
    expect([claimOf(r, 0), claimOf(r, 2)]).toEqual([null, null]);
    expect(t.calls.filter(([path]) => path === "/account/tv/claim")).toHaveLength(2);
    await backToLobby(r);
    // L2: mia's controller is gone in the lobby: her seat is freed, and her token (kept nowhere) is dead on the server
    expect((await store.seatSession(tokens[1], t.over)).ok).toBe(true);
    r.pads[1] = null;
    await until("mia's seat is freed", () => seatOf(r, 1) === undefined, 8000);
    await until("her token is forgotten", async () => !(await store.seatSession(tokens[1], t.over)).ok);
  }, 30_000);

  it("review M2: a guest host with a saved game plays another run to Results: it keeps its guest, and its saved game is still its own", async () => {
    const t = await tv();
    const { r } = t;
    await guest(r, 0);
    await guest(r, 1);
    const tokens = [r.seats.tokenOf(0), r.seats.tokenOf(1)];
    await play(r, [0, 1]);
    const w = r.world();
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    skipWave(w);
    await until("the build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build");
    const id = r.server.bank!.runId;
    let closed = 0;
    r.tv.onLeave((code) => (closed = code));
    await sleep(60); // (Story 17.4: a press in the frame the phase changes is dropped)
    await r.press(0, PAD.start);
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    await r.press(0, PAD.a);
    await until("the run is saved and the room closed", () => closed !== 0, 8000);
    await until("saved", async () => (await savedRunStatus(database, id)) === "saved");
    await until("the seats are over", () => r.seats.seats.length === 0);
    // another evening: a new game instead of the saved one, played to Results
    await r.newRoom();
    await guest(r, 0);
    await guest(r, 1);
    expect([r.seats.tokenOf(0), r.seats.tokenOf(1)]).toEqual(tokens);
    await play(r, [0, 1]);
    await toResults(r, [0, 1]);
    const before = savedCalls(t);
    await backToLobby(r);
    await until("the swap asked about both seats", () => savedCalls(t) >= before + 2 && r.seats.seats.every((s) => !s.busy));
    await sleep(300);
    expect([r.seats.tokenOf(0), r.seats.tokenOf(1)]).toEqual(tokens); // both are in the saved game: both keep their guest
    const mine = await store.seatSavedRuns(r.seats.tokenOf(0), t.over);
    expect(mine.value.map((s: { id: string }) => s.id)).toEqual([id]);
    expect(r.server.state.hostSlot).toBe(seatOf(r, 0)!.slot);
  }, 30_000);
  it("re-review RM1: the host's Start during the guest swap starts nothing (a note says why); after it the run starts with every seat, nobody joins late", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    await guest(r, 0); // the host
    await scan(r, 1, mia);
    await guest(r, 2);
    const old = r.seats.tokenOf(2);
    await play(r, [0, 1, 2]);
    await toResults(r, [0, 1, 2]);
    guests.slowMs = 2500; // a slow line: the swap of seat 3 takes a while
    try {
      await backToLobby(r);
      for (const i of [0, 1]) await press(r, i, PAD.a); // the two seats that stay are Ready
      await until("the host and mia are ready", () => [0, 1].every((c) => r.server.state.players.get(`p${seatOf(r, c)!.slot}`)?.ready === true));
      expect(r.seats.seats.some((s) => s.busy || s.state === "joining")).toBe(true); // seat 3 is on its way
      await r.press(0, PAD.start);
      await sleep(300);
      expect(r.server.state.phase).toBe("lobby");
      expect(r.seats.get().note).toBe("Getting seats ready…");
    } finally {
      guests.slowMs = 0;
    }
    await until("seat 3 is a new guest", () => seated(r, 2) && r.seats.tokenOf(2) !== old && r.seats.seats.every((s) => !s.busy), 8000);
    await press(r, 2, PAD.a);
    await until("everyone ready", () => [...r.server.members.values()].every((m) => r.server.state.players.get(m.playerId)?.ready === true));
    await r.press(0, PAD.start);
    await until("the run", () => r.server.controller?.world.run.phase === "build", 12_000);
    expect(r.server.members.size).toBe(3);
    expect([0, 1, 2].map((c) => seatOf(r, c)!.slot)).toEqual([0, 1, 2]);
    expect(r.server.state.players.size).toBe(3);
  }, 30_000);

  it("re-review RL1, RL2: a code typed after the Results closed, on a host that kept its guest: after a reload in the next run the seat is back on ITS survivor (no new guest); another tab taking the TV does not end a sign-in", async () => {
    const t = await tv();
    const { r } = t;
    const mia = await phone();
    const nora = await phone();
    await guest(r, 0); // the host: kept after Results (M3)
    await scan(r, 1, mia);
    const token = r.seats.tokenOf(0);
    await play(r, [0, 1]);
    await toResults(r, [0, 1]);
    await until("the host's code", () => claimOf(r, 0)?.state === "show");
    const code = (claimOf(r, 0) as ClaimView).code;
    await backToLobby(r);
    await until("nobody on the way", () => r.seats.seats.every((s) => s.state === "in" && !s.busy));
    expect(r.seats.tokenOf(0)).toBe(token);
    expect((await typeCode(nora, code)).status).toBe(200); // the code is still good on the server: the guest is nora's now
    expect((await store.seatSession(token, t.over)).ok).toBe(false);
    await play(r, [0, 1]);
    r.world().debug.godMode = true;
    for (const i of [0, 1]) await r.press(i, PAD.a);
    await until("wave 1", () => r.server.state.phase === "wave");
    await r.reload();
    await r.enterRun();
    await until("both seats are back", () => seated(r, 0) && seated(r, 1) && r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]?.local === true), 10_000);
    expect(r.server.members.size).toBe(2); // no late joiner, no survivor left behind
    expect(member(r, 0)).toMatchObject({ playerId: "p0" });
    expect(member(r, 1)).toMatchObject({ accountId: mia.id, playerId: "p1" });
    expect(r.seats.tokenOf(0)).toBe(token);
    // RL2: another tab is the TV now: this tab's seats go, mia's sign-in (the other tab holds it too) lives on
    const hers = r.seats.tokenOf(1);
    r.seats.close(false, true);
    await sleep(300);
    expect((await store.seatSession(hers, t.over)).ok).toBe(true);
  }, 30_000);
});
