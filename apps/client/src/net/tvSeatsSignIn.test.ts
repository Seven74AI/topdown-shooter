import { C2S, S2C, loadBalance, type RunStateView } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { FakeGamepad, PAD } from "../input/fakeGamepad";
import { makeTvChairStore, seatName, type SeatAccount, type SeatIdentity } from "./tvChairStore";
import { fakeLink, session, tok } from "./tvLinkFake";
import { CARD_TEXT } from "./tvSeatCard";
import { TV_SEAT_TEXT, TvSeats, type SeatJoinResult, type SeatRoom } from "./tvSeats";

const balance = loadBalance();
const CFG = { ...balance.controls.tvSeats, cardGuardS: 0.1, linkRenewals: 1, claimRenewals: 1 };

class FakeRoom implements SeatRoom {
  readonly sent: [string | number, unknown][] = [];
  readonly handlers = new Map<string | number, (m: unknown) => void>();
  left: boolean | null = null;
  reconnection = { enabled: true };
  constructor(
    readonly roomId: string,
    readonly slot: number,
    readonly who: SeatIdentity,
    private readonly gone: (room: FakeRoom) => void,
  ) {}
  send(type: string | number, message?: unknown): void {
    this.sent.push([type, message === undefined ? undefined : structuredClone(message)]);
  }
  sendBytes(): void {}
  onMessage(type: string | number, cb: (m: unknown) => void): void {
    this.handlers.set(type, cb);
    if (type === S2C.RUN_JOINED) queueMicrotask(() => this.handlers.get(S2C.RUN_JOINED)?.({ playerId: `p${this.slot}`, slot: this.slot, tickRateHz: 20, controller: true }));
  }
  onLeave(): void {}
  leave(consented = true): void {
    this.left = consented;
    this.gone(this);
  }
  /** The server's words to this seat. */
  tell(type: string, m: unknown): void {
    this.handlers.get(type)?.(m);
  }
}

function setup() {
  const local = new Map<string, string>();
  const session_ = new Map<string, string>();
  const mem = (m: Map<string, string>) => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  const store = makeTvChairStore(() => mem(local), () => mem(session_));
  const link = fakeLink();
  const rooms: FakeRoom[] = [];
  const state = { phase: "lobby", hostSlot: 0, players: new Map<string, { ready: boolean }>() };
  const ctl = { fail: null as Extract<SeatJoinResult, { ok: false }> | null, gone: new Set<string>(), guests: 0, noNewGuest: false, slow: null as Promise<void> | null };
  const asked: (SeatAccount | undefined)[] = [];
  const renews: [number, boolean][] = [];
  const hows: ("renew" | "back" | undefined)[] = [];
  /** The room's slots, as the server deals them: the lowest free one. */
  const join = async (id: string, who: SeatIdentity): Promise<SeatJoinResult> => {
    if (ctl.fail) return ctl.fail;
    let slot = 0;
    while (state.players.has(`p${slot}`)) slot++;
    state.players.set(`p${slot}`, { ready: false });
    const room = new FakeRoom(id, slot, who, (r) => state.players.delete(`p${r.slot}`));
    rooms.push(room);
    return { ok: true, room };
  };
  /** As `tvSeatIdentity.ts`: an account's token, or the chair's guest (a new one once the old one is spent). */
  const identity = async (chair: number, as?: SeatAccount, how?: "renew" | "back"): Promise<SeatIdentity> => {
    const renew = how === "renew";
    asked.push(as);
    hows.push(how);
    renews.push([chair, renew]);
    if (ctl.slow) await ctl.slow;
    if (as) return { guestToken: as.token, name: as.name, account: as.account, ticket: "T", ...(ctl.gone.has(as.token) ? { gone: true } : {}) };
    let token = store.guest(chair);
    if (token === null || (renew && store.spent(chair) && !ctl.noNewGuest)) {
      token = (++ctl.guests).toString(16).padStart(32, "0");
      store.setToken(chair, token);
    }
    return { guestToken: token, name: seatName(chair), ticket: "T" };
  };
  const pads: (FakeGamepad | null)[] = [null, null, null, null];
  let now = 1000;
  const make = (): TvSeats => {
    const seats = new TvSeats();
    seats.configure({ identity, join, store, cfg: CFG, pad: balance.controls.pad, dawnEndsAtMs: () => 0, signIn: link.deps, wait: async () => {} });
    seats.open("ABCD", () => state as unknown as RunStateView);
    return seats;
  };
  const env = {
    seats: make(),
    store,
    link,
    rooms,
    state,
    ctl,
    pads,
    asked,
    renews,
    hows,
    reload: (): TvSeats => (env.seats = make()),
    frame: async (dtS = 1 / 60): Promise<void> => {
      now += dtS * 1000;
      env.seats.frame(now, dtS, pads);
      for (let i = 0; i < 30; i++) await Promise.resolve();
      env.seats.frame(now, 0, pads); // the next picture: what the answers changed is on screen
      for (let i = 0; i < 30; i++) await Promise.resolve();
    },
    /** A press, after the guard of whatever is on screen has passed. */
    press: async (i: number, b: (typeof PAD)[keyof typeof PAD]): Promise<void> => {
      await env.frame(0.15);
      pads[i]!.press(b);
      await env.frame();
      pads[i]!.release(b);
      await env.frame();
    },
    /** A press right now. */
    mash: async (i: number, b: (typeof PAD)[keyof typeof PAD]): Promise<void> => {
      pads[i]!.press(b);
      await env.frame();
      pads[i]!.release(b);
      await env.frame();
    },
    plug: (i: number): void => void (pads[i] = new FakeGamepad(i)),
    view: (k = 0) => env.seats.get().seats[k]!,
  };
  return env;
}
const approve = async (e: ReturnType<typeof setup>, wait: number, name: string, remembered = false): Promise<void> => {
  const w = e.link.waits[wait]!;
  w.answer({ status: "approved", remembered, session: session(w.seatToken, name) });
  await e.frame();
};

describe("Story 17.5b: a TV seat signs in (the seats, fake rooms)", () => {
  it("B1, B2: A opens the seat's card, not a room; mashing A joins nobody; B plays as a guest and that B does not leave the seat", async () => {
    const e = setup();
    e.plug(0);
    await e.mash(0, PAD.a);
    expect(e.rooms).toHaveLength(0);
    expect(e.view()).toMatchObject({ chair: 0, state: "card", slot: -1, name: "Player 1", signedIn: false, card: { mode: "scan", code: "100001" } });
    expect(e.view().card!.link).toMatch(/\/tv-link\/0{31}1$/);
    expect(JSON.stringify(e.seats.get())).not.toContain(e.link.waits[0]!.seatToken); // no token in what the TV draws
    for (let i = 0; i < 6; i++) await e.mash(0, PAD.a);
    await e.press(0, PAD.a);
    expect(e.rooms).toHaveLength(0);
    expect(e.store.loadSeats()).toBeNull(); // a card is not a seat of the room yet
    await e.mash(0, PAD.b); // B: guest…
    await e.mash(0, PAD.b); // …and a second B right behind it
    expect(e.rooms).toHaveLength(1);
    expect(e.rooms[0]!.left).toBeNull();
    expect(e.view()).toMatchObject({ state: "in", slot: 0, card: null, signedIn: false });
    expect(e.link.waits[0]!.signal!.aborted).toBe(true);
    expect(e.seats.tokenOf(0)).toBe(e.store.guest(0));
    await e.press(0, PAD.a);
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_SET_READY, { ready: true }]]);
    await e.press(0, PAD.b); // after the guard B leaves, as before
    expect(e.rooms[0]!.left).toBe(true);
  });

  it("a scan: the seat joins as the account (its token, its name), and a reload returns it as the same account", async () => {
    const e = setup();
    e.plug(1);
    await e.mash(1, PAD.a);
    await approve(e, 0, "Ana");
    expect(e.rooms).toHaveLength(1);
    expect(e.rooms[0]!.who).toMatchObject({ guestToken: e.link.waits[0]!.seatToken, name: "Ana", account: "ana" });
    expect(e.view()).toMatchObject({ state: "in", name: "Ana", signedIn: true, card: null });
    expect(e.link.log).toEqual(["ticket"]); // not remembered: no profile
    expect(e.store.loadSeats()!.seats).toEqual([{ chair: 0, pad: 1, who: { token: e.link.waits[0]!.seatToken, name: "Ana", account: "ana", remembered: false } }]);
    expect(e.store.guest(0)).toBeNull(); // no guest was made for this chair
    // the TV page reloads
    e.state.phase = "wave";
    e.reload();
    await e.frame();
    await e.frame();
    expect(e.rooms).toHaveLength(2);
    expect(e.rooms[1]!.who).toMatchObject({ guestToken: e.link.waits[0]!.seatToken, account: "ana" });
    expect(e.seats.get().seats[0]).toMatchObject({ name: "Ana", signedIn: true });
  });

  it("B10: leaving the seat ends a sign-in that was not remembered (the server forgets the token); a remembered one stays", async () => {
    const e = setup();
    e.plug(0);
    await e.mash(0, PAD.a);
    await approve(e, 0, "Ana");
    await e.press(0, PAD.b);
    expect(e.seats.seats).toHaveLength(0);
    expect(e.link.log).toEqual(["ticket", `forget:${e.link.waits[0]!.seatToken[0]}`]);
    await e.mash(0, PAD.a);
    await approve(e, 1, "Bo", true);
    await e.press(0, PAD.b);
    expect(e.link.log.slice(2)).toEqual(["ticket", "save:Bo"]);
    expect(e.link.profiles.map((p) => p.name)).toEqual(["Bo"]);
  });

  it("B3: with a remembered name the card is a list on Guest; ▲ ▲ A picks the name (the left stick moves it too)", async () => {
    const e = setup();
    e.link.profiles.push({ token: tok("a"), name: "Ana", username: "Ana", savedAt: 0 });
    e.plug(0);
    await e.mash(0, PAD.a);
    expect(e.view().card).toMatchObject({ mode: "list", focus: 2 });
    await e.frame(0.15);
    e.pads[0]!.axes[1] = -1; // the left stick up, held: one step
    await e.frame();
    await e.frame();
    expect(e.view().card!.focus).toBe(1);
    e.pads[0]!.axes[1] = 0;
    await e.frame();
    await e.press(0, PAD.up);
    expect(e.view().card!.focus).toBe(0);
    await e.press(0, PAD.a);
    expect(e.rooms[0]!.who).toMatchObject({ guestToken: tok("a"), name: "Ana", account: "ana" });
    expect(e.store.loadSeats()!.seats[0]!.who).toMatchObject({ remembered: true });
  });

  it("B7: one account, one seat: the name is dimmed on the second card; a second scan by it is refused; the server's own refusal is shown", async () => {
    const e = setup();
    e.link.profiles.push({ token: tok("a"), name: "Ana", username: "Ana", savedAt: 0 });
    e.plug(0);
    e.plug(1);
    await e.mash(0, PAD.a);
    await e.press(0, PAD.up);
    await e.press(0, PAD.up);
    await e.press(0, PAD.a); // seat 1 is Ana
    expect(e.rooms).toHaveLength(1);
    await e.mash(1, PAD.a);
    expect(e.view(1).card!.items[0]).toMatchObject({ label: "Ana", taken: true });
    await e.press(1, PAD.up);
    await e.press(1, PAD.up);
    await e.press(1, PAD.a);
    expect(e.rooms).toHaveLength(1);
    expect(e.view(1).card!.note).toBe(CARD_TEXT.taken("Ana"));
    // …and by a scan
    await e.press(1, PAD.down);
    await e.press(1, PAD.a); // Scan to sign in
    await approve(e, 0, "ANA");
    expect(e.rooms).toHaveLength(1);
    expect(e.view(1)).toMatchObject({ state: "card", signedIn: false, card: { mode: "scan", note: CARD_TEXT.taken("ANA") } });
    // another account, but the SERVER says it already plays here (a phone, another TV)
    e.ctl.fail = { ok: false, reason: "gone", message: "already_joined" };
    await approve(e, 1, "Bo");
    expect(e.rooms).toHaveLength(1);
    expect(e.view(1)).toMatchObject({ state: "card", signedIn: false, card: { note: CARD_TEXT.inGame("Bo") } });
    expect(e.seats.seats).toHaveLength(2);
  });

  it("B13: a remembered name whose token the server refuses is dropped with a note, and the card comes back", async () => {
    const e = setup();
    e.link.profiles.push({ token: tok("a"), name: "Ana", username: "Ana", savedAt: 0 });
    e.ctl.gone.add(tok("a"));
    e.plug(0);
    await e.mash(0, PAD.a);
    await e.press(0, PAD.up);
    await e.press(0, PAD.up);
    await e.press(0, PAD.a);
    expect(e.rooms).toHaveLength(0);
    expect(e.link.log).toContain("drop:a");
    expect(e.view()).toMatchObject({ state: "card", card: { mode: "scan", note: CARD_TEXT.removed("Ana") } }); // nobody is remembered now
    // …but a seat RETURNING to its run joins with the token alone
    await e.press(0, PAD.b);
    expect(e.rooms).toHaveLength(1);
  });

  it("an open card goes with its controller, and when the game starts; its code is no longer asked about", async () => {
    const e = setup();
    e.plug(0);
    e.plug(1);
    await e.mash(0, PAD.a);
    await e.mash(1, PAD.a);
    expect(e.seats.seats.map((s) => s.state)).toEqual(["card", "card"]);
    e.pads[0] = null;
    await e.frame(0.6);
    expect(e.seats.seats.map((s) => s.pad)).toEqual([1]);
    expect(e.link.waits[0]!.signal!.aborted).toBe(true);
    e.state.phase = "build";
    await e.frame();
    expect(e.seats.seats).toHaveLength(0);
    expect(e.link.waits[1]!.signal!.aborted).toBe(true);
    // B8: in a run a new seat is a guest at once, no card
    await e.mash(1, PAD.a);
    expect(e.rooms).toHaveLength(1);
    expect(e.view()).toMatchObject({ state: "in", card: null });
  });

  it("the keyboard seat has its card too (Enter opens it, Backspace is a guest)", async () => {
    const e = setup();
    e.seats.sitKeyboard();
    await e.frame();
    expect(e.view()).toMatchObject({ pad: -1, state: "card", card: { mode: "scan" } });
    await e.frame(0.15);
    e.seats.key(1); // Backspace = B
    await e.frame();
    expect(e.rooms).toHaveLength(1);
    expect(e.view().name).toBe("Keyboard");
  });

  it("GU A, B9: on Results a paid guest seat shows its claim; back in the lobby paid guests get a new guest, in seat order, same colours", async () => {
    const e = setup();
    for (const i of [0, 1, 2]) {
      e.plug(i);
      await e.mash(i, PAD.a);
    }
    await approve(e, 0, "Ana"); // an account (the host: the first in)
    await e.press(1, PAD.b); // guest
    await e.press(2, PAD.b); // guest
    expect(e.seats.seats.map((s) => s.slot)).toEqual([0, 1, 2]);
    const first = [e.seats.tokenOf(0), e.seats.tokenOf(1), e.seats.tokenOf(2)];
    e.state.phase = "wave";
    await e.frame();
    for (const r of e.rooms) r.tell(S2C.RUN_STARTED, { runId: "run-1" });
    // the run ends: Ana and seat 2 (guest) were paid, seat 3 (guest) got nothing
    e.rooms[0]!.tell(S2C.RUN_REWARDS, { runId: "run-1", status: "saved", total: 200 });
    e.rooms[1]!.tell(S2C.RUN_REWARDS, { runId: "run-1", status: "saved", total: 180 });
    e.rooms[2]!.tell(S2C.RUN_REWARDS, { runId: "run-1", status: "saved", total: 0 });
    expect(e.store.spent(1)).toBe(true);
    expect(e.store.spent(0)).toBe(false); // an account's chair is not a guest
    e.state.phase = "results";
    await e.frame();
    expect(e.view(1).claim).toMatchObject({ state: "show", total: 180 });
    expect(e.view(0).claim).toBeNull();
    expect(e.view(2).claim).toBeNull();
    expect(e.link.log.filter((l) => l === "claim")).toHaveLength(1);
    const claimWait = e.link.waits.at(-1)!;
    expect(claimWait.seatToken).toBe(first[1]);
    await e.frame();
    expect(e.link.log.filter((l) => l === "claim")).toHaveLength(1); // made once
    // back to the lobby
    e.state.phase = "lobby";
    await e.frame();
    await e.frame();
    expect(claimWait.signal!.aborted).toBe(true);
    expect(e.view(1).claim).toBeNull();
    expect(e.rooms).toHaveLength(4);
    expect(e.rooms[1]!.left).toBe(true); // the old guest left on purpose
    expect(e.rooms[0]!.left).toBeNull(); // Ana stayed
    expect(e.rooms[2]!.left).toBeNull(); // the unpaid guest stayed (nothing to carry)
    expect(e.seats.tokenOf(1)).not.toBe(first[1]);
    expect(e.rooms[3]!.who.guestToken).toBe(e.seats.tokenOf(1));
    expect(e.seats.seats.map((s) => [s.chair, s.slot, s.state])).toEqual([[0, 0, "in"], [1, 1, "in"], [2, 2, "in"]]); // the same colour
    expect(e.store.spent(1)).toBe(false);
    expect([e.seats.tokenOf(0), e.seats.tokenOf(2)]).toEqual([first[0], first[2]]);
    expect(e.renews.filter(([, renew]) => renew)).toEqual([[1, true]]); // only the swap asks for a new guest
  });

  /** Guests on the first `n` controllers; a run that paid each of them; Results. */
  const paidGuests = async (n: number, run = "run-1") => {
    const e = setup();
    for (let i = 0; i < n; i++) {
      e.plug(i);
      await e.mash(i, PAD.a);
      await e.press(i, PAD.b);
    }
    const pay = async (id: string): Promise<void> => {
      e.state.phase = "wave";
      await e.frame();
      for (const s of e.seats.seats) (s.room as unknown as FakeRoom).tell(S2C.RUN_REWARDS, { runId: id, status: "saved", total: 50 });
      e.state.phase = "results";
      await e.frame();
    };
    const lobby = async (): Promise<void> => {
      e.state.phase = "lobby";
      await e.frame();
      await e.frame();
    };
    await pay(run);
    return { e, pay, lobby, first: e.seats.seats.map((s) => s.token) };
  };

  it("review M3: a guest HOST keeps its guest (and so the host role) while somebody else stays in the room; when every member swaps, all do, in seat order", async () => {
    // a phone is in the room too: it would be the longest-connected member once the host's seat left
    const a = await paidGuests(2);
    a.e.state.players.set("phone", { ready: false });
    await a.lobby();
    expect(a.e.seats.tokenOf(0)).toBe(a.first[0]); // the host's seat: untouched
    expect(a.e.rooms[0]!.left).toBeNull();
    expect(a.e.store.spent(0)).toBe(true); // asked again after the next Results
    expect(a.e.seats.tokenOf(1)).not.toBe(a.first[1]); // the other guest: a new one
    expect(a.e.seats.seats.map((s) => [s.slot, s.state, s.busy])).toEqual([[0, "in", false], [1, "in", false]]);
    // review L3: the host kept its guest; the next Results show no code for a run that paid it nothing
    a.e.state.phase = "wave";
    await a.e.frame();
    a.e.state.phase = "results";
    await a.e.frame();
    expect(a.e.view(0).claim).toBeNull();
    expect(a.e.seats.seats[0]!.paid).toBe(0);

    // only this TV's guests in the room: every seat swaps, the first seat first (it is the longest-connected again)
    const b = await paidGuests(3);
    await b.lobby();
    expect(b.e.seats.seats.map((s, i) => s.token !== b.first[i])).toEqual([true, true, true]);
    expect(b.e.rooms.slice(3).map((r) => r.slot)).toEqual([0, 1, 2]);
    expect(b.e.renews.filter(([, renew]) => renew).map(([chair]) => chair)).toEqual([0, 1, 2]);
  });

  it("review M2: a guest that still has a saved game keeps its guest (it could not open it as another guest); no answer about it keeps it too", async () => {
    const a = await paidGuests(2);
    a.e.link.ctl.saved.add(a.first[1]!);
    a.e.state.players.set("phone", { ready: false }); // (the host stays for M3; seat 2 is the one looked at)
    await a.lobby();
    expect(a.e.seats.tokenOf(1)).toBe(a.first[1]);
    expect(a.e.rooms[1]!.left).toBeNull();
    expect(a.e.store.spent(1)).toBe(true);
    expect(a.e.seats.seats[1]!.busy).toBe(false);
    expect(a.e.renews.some(([, renew]) => renew)).toBe(false);
    // the saved game of a NON-host guest keeps the host from swapping alone too (it would lose the role to that seat)
    const b = await paidGuests(2);
    b.e.link.ctl.saved.add(b.first[1]!);
    await b.lobby();
    expect(b.e.seats.seats.map((s) => s.token)).toEqual(b.first);
    // no answer: nothing is swapped
    const c = await paidGuests(1);
    c.e.link.link.seatSavedRuns = async () => ({ ok: false, error: "offline" });
    await c.lobby();
    expect(c.e.seats.tokenOf(0)).toBe(c.first[0]);
  });

  it("review M1: a paid guest seat whose swap got no new guest comes back to its next run as the SAME guest (a controller lost and found)", async () => {
    const a = await paidGuests(1);
    a.e.ctl.noNewGuest = true; // the server's limit at the swap
    await a.lobby();
    expect(a.e.seats.tokenOf(0)).toBe(a.first[0]);
    expect(a.e.store.spent(0)).toBe(true);
    a.e.ctl.noNewGuest = false; // …free again during the next run
    a.e.state.phase = "wave";
    await a.e.frame();
    a.e.pads[0] = null; // the controller is lost: its connection is cut, the server holds the survivor
    for (let i = 0; i < 20 && a.e.seats.seats[0]?.state === "in"; i++) await a.e.frame(1);
    expect(a.e.seats.seats[0]!.state).toBe("lost");
    a.e.state.players.delete("p0"); // (the fake room frees nothing on an unconsented leave; the slot is the server's to keep)
    a.e.plug(0);
    await a.e.frame(1);
    await a.e.frame(1);
    expect(a.e.seats.seats[0]!.state).toBe("in");
    expect(a.e.seats.tokenOf(0)).toBe(a.first[0]); // the same guest takes its survivor back
    expect(a.e.rooms.at(-1)!.who.guestToken).toBe(a.first[0]);
    // …and a reload mid-run too
    const seats = a.e.reload();
    await a.e.frame(1);
    await a.e.frame(1);
    expect(seats.tokenOf(0)).toBe(a.first[0]);
  });

  it("re-review RM1: the host's Start waits for the swap (a note answers the press); a swap that finds the run started leaves nobody and keeps the chair's guest", async () => {
    const a = await paidGuests(2);
    a.e.state.players.set("phone", { ready: false }); // the host's seat stays (M3); seat 2 swaps
    let go = (): void => {};
    a.e.ctl.slow = new Promise<void>((r) => (go = r)); // the new-guest call is on its way
    await a.lobby();
    expect(a.e.seats.seats[1]!.busy).toBe(true);
    await a.e.press(0, PAD.start);
    expect(a.e.rooms[0]!.sent.filter(([t]) => t === C2S.RUN_START)).toEqual([]);
    expect(a.e.seats.get().note).toBe(TV_SEAT_TEXT.seatsBusy);
    // the run starts all the same (say the phone's host started it): the seat does not leave it
    a.e.state.phase = "build";
    go();
    a.e.ctl.slow = null;
    await a.e.frame();
    await a.e.frame();
    expect(a.e.rooms[1]!.left).toBeNull();
    expect(a.e.seats.seats.map((s) => [s.state, s.busy, s.token])).toEqual([["in", false, a.first[0]], ["in", false, a.first[1]]]);
    expect(a.e.store.guest(1)).toBe(a.first[1]); // the chair's guest is the one that sits there…
    expect(a.e.store.spent(1)).toBe(true); // …still owed a new one
    // once nobody is on the way, Start starts
    const b = await paidGuests(1);
    b.e.ctl.noNewGuest = true;
    await b.lobby();
    await b.e.press(0, PAD.start);
    expect(b.e.rooms[0]!.sent.filter(([t]) => t === C2S.RUN_START)).toHaveLength(1);
  });

  it("re-review RL1: a code answered after the Results closed (the kept guest is the claimer's now): the next swap takes the host too; a seat back in its run is asked for as 'back'", async () => {
    const a = await paidGuests(2);
    a.e.state.players.set("phone", { ready: false });
    await a.lobby(); // the host kept its guest (M3)
    expect(a.e.seats.tokenOf(0)).toBe(a.first[0]);
    a.e.link.link.seatSavedRuns = async (token) => (token === a.first[0] ? { ok: false, error: "tv_gone" } : { ok: true, value: [] });
    await a.pay("run-2");
    await a.lobby();
    expect(a.e.rooms[0]!.left).toBe(true); // …it is swapped now, host or not
    expect(a.e.seats.tokenOf(0)).not.toBe(a.first[0]);
    expect(a.e.seats.seats.map((s) => s.state)).toEqual(["in", "in"]);
    // a lost controller found again in a wave: asked for as a seat coming back; in the lobby: not
    a.e.hows.length = 0;
    a.e.state.phase = "wave";
    await a.e.frame();
    a.e.pads[1] = null;
    for (let i = 0; i < 20 && a.e.seats.seats[1]?.state === "in"; i++) await a.e.frame(1);
    a.e.state.players.delete(`p${a.e.seats.seats[1]!.slot}`);
    a.e.plug(1);
    await a.e.frame(1);
    await a.e.frame(1);
    expect(a.e.hows).toEqual(["back"]);
  });

  it("re-review RL2: another tab took the TV: this tab's seats go, their sign-ins are NOT ended; the stored seats of another room are", async () => {
    const e = setup();
    e.plug(0);
    await e.mash(0, PAD.a);
    await approve(e, 0, "Ana");
    const ana = e.seats.tokenOf(0);
    e.seats.close(false, true);
    expect(e.seats.seats).toEqual([]);
    expect(e.link.log.filter((l) => l.startsWith("forget"))).toEqual([]);
    // a reload that lands in another room: the seats kept for the old one are over, and Ana's token with them
    const f = setup();
    f.plug(0);
    await f.mash(0, PAD.a);
    await approve(f, 0, "Ana");
    const seats = new TvSeats();
    seats.configure({ identity: async () => ({ guestToken: "x", name: "x" }), join: async () => ({ ok: false, reason: "network", message: "" }), store: f.store, cfg: CFG, pad: balance.controls.pad, dawnEndsAtMs: () => 0, signIn: f.link.deps });
    seats.open("WXYZ", () => f.state as unknown as RunStateView);
    expect(f.link.log).toContain(`forget:${ana[0]}`);
    expect(f.store.loadSeats()).toBeNull();
  });

  it("review L2: a sign-in that was not remembered is forgotten on the server however its seat ends: its controller gone in the lobby, the room closed", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.plug(i);
      await e.mash(i, PAD.a);
    }
    await approve(e, 0, "Ana");
    await approve(e, 1, "Ben");
    const [ana, ben] = [e.seats.tokenOf(0), e.seats.tokenOf(1)];
    e.pads[0] = null; // Ana's controller is gone: after the lobby's wait her seat is freed
    for (let i = 0; i < 12 && e.seats.seats.length === 2; i++) await e.frame(1);
    expect(e.seats.seats.map((s) => s.chair)).toEqual([1]);
    expect(e.link.log).toContain(`forget:${ana[0]}`);
    expect(e.link.log).not.toContain(`forget:${ben[0]}`);
    e.seats.close(true); // the TV's room is over
    expect(e.link.log).toContain(`forget:${ben[0]}`);
  });

  it("B9: a claimed reward says who took it; no new guest to be had → an unclaimed seat keeps its guest", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.plug(i);
      await e.mash(i, PAD.a);
      await e.press(i, PAD.b);
    }
    const first = [e.seats.tokenOf(0), e.seats.tokenOf(1)];
    for (const r of e.rooms) r.tell(S2C.RUN_REWARDS, { runId: "run-1", status: "saved", total: 50 });
    e.state.phase = "results";
    await e.frame();
    e.link.waits.find((w) => w.seatToken === first[0])!.answer({ status: "claimed", name: "Ana" });
    await e.frame();
    expect(e.view(0).claim).toMatchObject({ state: "saved", name: "Ana" });
    expect(e.view(1).claim).toMatchObject({ state: "show" });
    e.ctl.noNewGuest = true; // the server's limit of new guests
    e.state.phase = "lobby";
    await e.frame();
    await e.frame();
    expect(e.seats.tokenOf(1)).toBe(first[1]);
    expect(e.rooms[1]!.left).toBeNull(); // kept its guest and its place
    expect(e.store.spent(1)).toBe(true); // still owed a new one
    // the claimed seat must not play on as the claimed guest: it left and came back (here with what identity gave it)
    expect(e.rooms[0]!.left).toBe(true);
    expect(e.seats.seats.map((s) => s.state)).toEqual(["in", "in"]);
  });

  it("a failed join of a guest from its card closes the seat with the usual note", async () => {
    const e = setup();
    e.plug(0);
    await e.mash(0, PAD.a);
    e.ctl.fail = { ok: false, reason: "network", message: "" };
    await e.press(0, PAD.b);
    expect(e.seats.seats).toHaveLength(0);
    expect(e.seats.get().note).toBe(TV_SEAT_TEXT.failed);
  });
});
