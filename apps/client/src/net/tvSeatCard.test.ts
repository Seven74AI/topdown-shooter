import type { TvProfile } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { CARD_BTN, CARD_TEXT, SeatCard, SeatClaim, type CardResult } from "./tvSeatCard";
import { fakeLink, session, tok } from "./tvLinkFake";

const CFG = { cardGuardS: 0.4, linkRenewals: 2, claimRenewals: 1, fullNoteS: 3 };
const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
function open(f: ReturnType<typeof fakeLink>, taken: (a: string) => boolean = () => false) {
  const results: CardResult[] = [];
  let changes = 0;
  let now = 1000;
  const card = new SeatCard(f.deps, CFG, { changed: () => changes++, done: (r) => results.push(r), taken }, now);
  return {
    card,
    results,
    changes: () => changes,
    /** A press after the guard has passed. */
    press: (b: (typeof CARD_BTN)[keyof typeof CARD_BTN]): void => {
      now += 500;
      card.press(b, now);
    },
    /** A press right now (inside the guard if the card just changed). */
    mash: (b: (typeof CARD_BTN)[keyof typeof CARD_BTN]): void => card.press(b, now),
    pass: (ms: number): void => {
      now += ms;
      card.tick(now);
    },
  };
}
const PROFILE = (c: string, name: string): TvProfile => ({ token: tok(c), name, username: name, savedAt: 0 });

describe("Story 17.5b: a TV seat's card", () => {
  it("B2: no remembered name → the code at once; the link holds the ticket id only; A does nothing; B is a guest", async () => {
    const f = fakeLink();
    const c = open(f);
    expect(c.card.view()).toMatchObject({ mode: "scan", link: "", back: false });
    await settle();
    const v = c.card.view();
    expect(v).toMatchObject({ mode: "scan", link: `https://tv.example/tv-link/${"1".padStart(32, "0")}`, code: "100001", expiresAtMs: 5_120_000, ranOut: false });
    expect(JSON.stringify(v)).not.toContain(tok("1")); // the seat token is never in what the TV draws
    for (let i = 0; i < 10; i++) c.press(CARD_BTN.a); // a masher of A
    expect(c.results).toEqual([]);
    expect(f.log).toEqual(["ticket"]);
    c.press(CARD_BTN.b);
    expect(c.results).toEqual([{ kind: "guest" }]);
    expect(f.waits[0]!.signal!.aborted).toBe(true); // the asking stopped
    expect(c.card.view().mode).toBe("busy");
    c.press(CARD_BTN.b); // nothing more
    expect(c.results.length).toBe(1);
  });

  it("B4: a press inside the guard after the card appeared or changed is ignored", async () => {
    const f = fakeLink();
    const c = open(f);
    await settle();
    c.mash(CARD_BTN.b); // the same instant the card opened
    expect(c.results).toEqual([]);
    c.pass(399);
    c.mash(CARD_BTN.b);
    expect(c.results).toEqual([]);
    c.pass(2);
    c.mash(CARD_BTN.b);
    expect(c.results).toEqual([{ kind: "guest" }]);
  });

  it("Yes on the phone: the seat is that account; with Remember the profile is saved, without it is not", async () => {
    const f = fakeLink();
    const c = open(f);
    await settle();
    f.waits[0]!.answer({ status: "approved", remembered: false, session: session(tok("1"), "Ana") });
    await settle();
    expect(c.results).toEqual([{ kind: "account", account: { token: tok("1"), name: "Ana", account: "ana", remembered: false } }]);
    expect(f.log).toEqual(["ticket"]);
    expect(c.card.view()).toMatchObject({ mode: "busy", title: CARD_TEXT.busy, link: "", code: "" });

    const g = fakeLink();
    const d = open(g);
    await settle();
    g.waits[0]!.answer({ status: "approved", remembered: true, session: session(tok("1"), "Bo") });
    await settle();
    expect(g.log).toEqual(["ticket", "save:Bo"]);
    expect(d.results[0]).toMatchObject({ kind: "account", account: { remembered: true, account: "bo" } });
  });

  it("No on the phone: a note and a new code. B5: a code that runs out is replaced, then the card asks for a press", async () => {
    const f = fakeLink();
    const c = open(f);
    await settle();
    f.waits[0]!.answer({ status: "refused" });
    await settle();
    expect(c.card.view()).toMatchObject({ note: CARD_TEXT.refused, code: "100002" });
    c.pass(3001);
    expect(c.card.view().note).toBe("");
    // linkRenewals = 2: two more codes by themselves…
    f.waits[1]!.answer({ status: "gone" });
    await settle();
    f.waits[2]!.answer({ status: "gone" });
    await settle();
    expect(c.card.view()).toMatchObject({ code: "100004", ranOut: false });
    f.waits[3]!.answer({ status: "gone" });
    await settle();
    // …then no more
    expect(c.card.view()).toMatchObject({ code: "", link: "", ranOut: true });
    expect(f.log.filter((l) => l === "ticket").length).toBe(4);
    c.press(CARD_BTN.a); // here A asks for a new code
    await settle();
    expect(c.card.view()).toMatchObject({ code: "100005", ranOut: false });
  });

  it("the server can't be reached: a note, and A tries again", async () => {
    const f = fakeLink();
    f.ctl.ticketFails = true;
    const c = open(f);
    await settle();
    expect(c.card.view()).toMatchObject({ note: CARD_TEXT.offline, ranOut: true, code: "" });
    f.ctl.ticketFails = false;
    c.press(CARD_BTN.a);
    await settle();
    expect(c.card.view().code).toBe("100001");
  });

  it("B3: with remembered names the card opens on a list, the focus on Guest; mashing A is a guest, never an account", () => {
    const f = fakeLink();
    f.profiles.push(PROFILE("a", "Ana"), PROFILE("b", "Bo"));
    const c = open(f);
    const v = c.card.view();
    expect(v.mode).toBe("list");
    expect(v.items.map((i) => i.label)).toEqual(["Ana", "Bo", CARD_TEXT.scan, CARD_TEXT.guest]);
    expect(v.focus).toBe(3);
    expect(f.log).toEqual([]); // no code is asked for until "Scan to sign in"
    c.mash(CARD_BTN.a);
    c.mash(CARD_BTN.a);
    expect(c.results).toEqual([]); // inside the guard
    c.press(CARD_BTN.a);
    expect(c.results).toEqual([{ kind: "guest" }]);
  });

  it("a remembered name is picked with ▲ and A; B closes the seat; a name that already has a seat can't be picked", () => {
    const f = fakeLink();
    f.profiles.push(PROFILE("a", "Ana"), PROFILE("b", "Bo"));
    const c = open(f, (a) => a === "bo");
    expect(c.card.view().items.map((i) => i.taken)).toEqual([false, true, false, false]);
    c.press(CARD_BTN.up); // Scan
    c.press(CARD_BTN.up); // Bo
    c.press(CARD_BTN.a);
    expect(c.results).toEqual([]);
    expect(c.card.view().note).toBe(CARD_TEXT.taken("Bo"));
    c.press(CARD_BTN.x); // review L4: a name that is playing here can't be forgotten from another seat's card
    expect(c.card.view().mode).toBe("list");
    expect(f.log.filter((l) => l.startsWith("forget"))).toEqual([]);
    c.press(CARD_BTN.up); // Ana
    c.press(CARD_BTN.a);
    expect(c.results).toEqual([{ kind: "account", account: { token: tok("a"), name: "Ana", account: "ana", remembered: true } }]);

    const d = open(f);
    d.press(CARD_BTN.down); // wraps to the first
    expect(d.card.view().focus).toBe(0);
    d.press(CARD_BTN.b);
    expect(d.results).toEqual([{ kind: "close" }]);
  });

  it("the list's Scan to sign in shows the code; there B goes back to the list (and stops the asking)", async () => {
    const f = fakeLink();
    f.profiles.push(PROFILE("a", "Ana"));
    const c = open(f);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.a);
    await settle();
    expect(c.card.view()).toMatchObject({ mode: "scan", back: true, code: "100001" });
    c.press(CARD_BTN.b);
    expect(c.card.view()).toMatchObject({ mode: "list", focus: 2 });
    expect(f.waits[0]!.signal!.aborted).toBe(true);
    expect(c.results).toEqual([]);
  });

  it("B6: X on a name asks to forget it, on Keep; A there keeps; Forget removes it here and on the server", async () => {
    const f = fakeLink();
    f.profiles.push(PROFILE("a", "Ana"));
    const c = open(f);
    c.press(CARD_BTN.x); // on Guest: nothing to forget
    expect(c.card.view().mode).toBe("list");
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.x);
    expect(c.card.view()).toMatchObject({ mode: "confirm", title: CARD_TEXT.forgetTitle("Ana"), focus: 0 });
    expect(c.card.view().items.map((i) => i.label)).toEqual([CARD_TEXT.keep, CARD_TEXT.forget]);
    c.mash(CARD_BTN.a); // the press that asked does not answer
    expect(c.card.view().mode).toBe("confirm");
    c.press(CARD_BTN.a); // Keep
    expect(f.log).toEqual([]);
    expect(c.card.view().mode).toBe("list");
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.x);
    c.press(CARD_BTN.down);
    c.press(CARD_BTN.a); // Forget
    expect(f.log).toEqual(["forget:a", "ticket"]); // nobody is remembered now: the card shows the code
    await settle();
    expect(c.card.view()).toMatchObject({ mode: "scan", back: false });
    expect(c.results).toEqual([]);
  });

  it("B7: a scan answered by an account that already has a seat here is refused, its new token forgotten, a new code shown", async () => {
    const f = fakeLink();
    const c = open(f, (a) => a === "ana");
    await settle();
    f.waits[0]!.answer({ status: "approved", remembered: true, session: session(tok("1"), "Ana") });
    await settle();
    expect(c.results).toEqual([]);
    expect(f.log).toEqual(["ticket", "forget:1", "ticket"]); // not saved as a profile
    expect(c.card.view()).toMatchObject({ mode: "scan", note: CARD_TEXT.taken("Ana"), code: "100002" });
  });

  it("B13: the picked account could not sit: gone drops the profile with a note; already / failed keep it", () => {
    const f = fakeLink();
    f.profiles.push(PROFILE("a", "Ana"), PROFILE("b", "Bo"));
    const c = open(f);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.a); // Bo
    c.card.rejected("gone");
    expect(f.log).toEqual(["drop:b"]);
    expect(c.card.view()).toMatchObject({ mode: "list", note: CARD_TEXT.removed("Bo") });
    expect(c.card.view().items.map((i) => i.label)).toEqual(["Ana", CARD_TEXT.scan, CARD_TEXT.guest]);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.up);
    c.press(CARD_BTN.a); // Ana
    c.card.rejected("already");
    expect(c.card.view()).toMatchObject({ mode: "list", note: CARD_TEXT.inGame("Ana"), focus: 2 });
    expect(f.profiles.length).toBe(1);
  });

  it("dispose stops the asking: no new code, no answer acted on", async () => {
    const f = fakeLink();
    const c = open(f);
    await settle();
    c.card.dispose();
    expect(f.waits[0]!.signal!.aborted).toBe(true);
    await settle();
    c.press(CARD_BTN.b);
    expect(c.results).toEqual([]);
    expect(f.log).toEqual(["ticket"]);
  });
});

describe("Story 17.5b: a guest seat's claim on Results", () => {
  const make = (f: ReturnType<typeof fakeLink>) => {
    const got: string[] = [];
    const claim = new SeatClaim(f.deps, CFG, tok("g"), "run-1", 180, { changed: () => got.push(claim?.view().state ?? "making"), claimed: (n) => got.push(`claimed:${n}`) });
    return { claim, got };
  };
  it("shows a code, renews it when it runs out, and says who took it — once", async () => {
    const f = fakeLink();
    const { claim, got } = make(f);
    expect(claim.view()).toMatchObject({ state: "making", total: 180 });
    await settle();
    expect(claim.view()).toMatchObject({ state: "show", code: "100001", link: `https://tv.example/tv-link/${"1".padStart(32, "0")}`, expiresAtMs: 5_120_000 });
    expect(f.waits[0]!.seatToken).toBe(tok("g"));
    expect(JSON.stringify(claim.view())).not.toContain(tok("g"));
    f.waits[0]!.answer({ status: "gone" });
    await settle();
    expect(claim.view()).toMatchObject({ state: "show", code: "100002" });
    f.waits[1]!.answer({ status: "claimed", name: "Ana" });
    await settle();
    expect(claim.view()).toMatchObject({ state: "saved", name: "Ana", code: "", link: "" });
    expect(got).toContain("claimed:Ana");
    expect(f.log).toEqual(["claim", "claim"]);
  });
  it("runs out after its renewals; nothing to claim shows no code; dispose stops the asking", async () => {
    const f = fakeLink();
    const a = make(f);
    await settle();
    f.waits[0]!.answer({ status: "gone" });
    await settle();
    f.waits[1]!.answer({ status: "gone" });
    await settle();
    expect(a.claim.view().state).toBe("out"); // claimRenewals = 1
    expect(f.log.length).toBe(2);

    const g = fakeLink();
    g.ctl.claimFails = true;
    const b = make(g);
    await settle();
    expect(b.claim.view().state).toBe("out");

    const h = fakeLink();
    const c = make(h);
    await settle();
    c.claim.dispose();
    expect(h.waits[0]!.signal!.aborted).toBe(true);
    await settle();
    expect(h.log).toEqual(["claim"]);
    expect(c.claim.view().state).toBe("show");
  });
});
