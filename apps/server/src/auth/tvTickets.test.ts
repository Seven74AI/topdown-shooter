import { TV_TICKET_TTL_MS } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { hashGuestToken } from "../run/lobby";
import { ANSWER_KEEP_MS, TvTickets } from "./tvTickets";

describe("Story 17.5a: link and claim tickets (in memory)", () => {
  const clock = () => {
    let t = 1_000_000;
    return { now: () => t, add: (ms: number) => (t += ms) };
  };

  it("a link ticket has a 128-bit id, a 6-digit code and a seat token only the creator gets", () => {
    const tickets = new TvTickets();
    const { ticket, seatToken } = tickets.createLink("Chrome on Windows")!;
    expect(ticket.id).toMatch(/^[0-9a-f]{32}$/);
    expect(ticket.code).toMatch(/^[0-9]{6}$/);
    expect(seatToken).toMatch(/^[0-9a-f]{32}$/);
    expect(ticket.secretHash).toBe(hashGuestToken(seatToken));
    expect(JSON.stringify(ticket)).not.toContain(seatToken); // the clear token is never kept
    expect(tickets.waiting(ticket.id)).toBe(ticket);
    expect(tickets.waitingByCode(ticket.code)).toBe(ticket);
  });

  it("ids and codes do not repeat among live tickets", () => {
    const tickets = new TvTickets();
    const made = Array.from({ length: 500 }, () => tickets.createLink("")!.ticket);
    expect(new Set(made.map((t) => t.id)).size).toBe(500);
    expect(new Set(made.map((t) => t.code)).size).toBe(500);
  });

  it("lives 2 minutes: after that the phone and the TV find nothing, and the code is free", () => {
    const c = clock();
    const tickets = new TvTickets(c.now);
    const { ticket, seatToken } = tickets.createLink("")!;
    c.add(TV_TICKET_TTL_MS - 1);
    expect(tickets.waiting(ticket.id)).not.toBeNull();
    c.add(1);
    expect(tickets.waiting(ticket.id)).toBeNull();
    expect(tickets.waitingByCode(ticket.code)).toBeNull();
    expect(tickets.begin(ticket.id)).toBeNull();
    expect(tickets.forTv(ticket.id, hashGuestToken(seatToken))).toBeNull();
    expect(tickets.size).toBe(0);
  });

  it("is answered once: of two phones at once one gets it; a refused or approved ticket can't be taken again", () => {
    const tickets = new TvTickets();
    const a = tickets.createLink("")!.ticket;
    expect(tickets.begin(a.id)).toBe(a);
    expect(tickets.begin(a.id)).toBeNull(); // busy
    tickets.settle(a, "approved", { remembered: true });
    expect(tickets.begin(a.id)).toBeNull();
    expect(tickets.waiting(a.id)).toBeNull();
    expect(tickets.waitingByCode(a.code)).toBeNull();
    const b = tickets.createLink("")!.ticket;
    tickets.settle(tickets.begin(b.id)!, "refused");
    expect(tickets.begin(b.id)).toBeNull();
  });

  it("a released ticket (the database refused) waits again, but not past its 2 minutes", () => {
    const c = clock();
    const tickets = new TvTickets(c.now);
    const t = tickets.createLink("")!.ticket;
    tickets.release(tickets.begin(t.id)!);
    expect(tickets.begin(t.id)).toBe(t);
    tickets.release(t);
    c.add(TV_TICKET_TTL_MS);
    expect(tickets.begin(t.id)).toBeNull();
  });

  it("the TV sees the answer for a minute after it, only with its own seat token", () => {
    const c = clock();
    const tickets = new TvTickets(c.now);
    const { ticket, seatToken } = tickets.createLink("")!;
    c.add(TV_TICKET_TTL_MS - 1000);
    tickets.settle(tickets.begin(ticket.id)!, "approved", { remembered: false });
    c.add(ANSWER_KEEP_MS - 1);
    expect(tickets.forTv(ticket.id, hashGuestToken(seatToken))?.state).toBe("approved");
    expect(tickets.forTv(ticket.id, hashGuestToken("0".repeat(32)))).toBeNull();
    expect(tickets.forTv(ticket.id, ticket.id)).toBeNull();
    c.add(1);
    expect(tickets.forTv(ticket.id, hashGuestToken(seatToken))).toBeNull();
  });

  it("refuses new tickets over the cap, and takes them again when old ones expired", () => {
    const c = clock();
    const tickets = new TvTickets(c.now, 3);
    for (let i = 0; i < 3; i++) expect(tickets.createLink("")).not.toBeNull();
    expect(tickets.createLink("")).toBeNull();
    expect(tickets.createClaim("h", "g", 1, "")).toBeNull();
    c.add(TV_TICKET_TTL_MS);
    expect(tickets.createLink("")).not.toBeNull();
  });

  it("one live claim per guest seat: a new one replaces the old one", () => {
    const tickets = new TvTickets();
    const a = tickets.createClaim("hash", "guest-1", 120, "")!;
    const b = tickets.createClaim("hash", "guest-1", 120, "")!;
    expect(tickets.waiting(a.id)).toBeNull();
    expect(tickets.waitingByCode(a.code)).toBeNull();
    expect(tickets.waiting(b.id)?.supplies).toBe(120);
    expect(tickets.begin(b.id, "link")).toBeNull(); // a claim is never approved as a sign-in
    expect(tickets.begin(b.id, "claim")).toBe(b);
  });

  it("review L2: a ticket being answered when its 2 minutes end is not thrown away: the TV still gets the answer", () => {
    const c = clock();
    const tickets = new TvTickets(c.now);
    const { ticket } = tickets.createLink("")!;
    c.add(TV_TICKET_TTL_MS - 100);
    const taken = tickets.begin(ticket.id)!; // Yes tapped at 119.9 s; the database write is under way
    c.add(200); // 120.1 s
    tickets.createLink(""); // any other call prunes
    expect(tickets.waiting(ticket.id)).toBeNull(); // nobody else can answer it
    tickets.settle(taken, "approved", { remembered: true });
    expect(tickets.forTv(ticket.id, ticket.secretHash)).toMatchObject({ state: "approved", remembered: true });
    c.add(ANSWER_KEEP_MS + 1);
    expect(tickets.forTv(ticket.id, ticket.secretHash)).toBeNull();
    // …and one whose answer failed past its time is released, then pruned like any expired ticket.
    const other = tickets.createLink("")!.ticket;
    c.add(TV_TICKET_TTL_MS - 100);
    const busy = tickets.begin(other.id)!;
    c.add(200);
    tickets.release(busy);
    expect(tickets.forTv(other.id, other.secretHash)).toBeNull();
    expect(tickets.size).toBe(0);
  });
});
