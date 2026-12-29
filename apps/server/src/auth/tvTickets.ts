/**
 * Story 17.5a (AC 1, 2, 4, 8; B1, B2, B9, B10): the link and claim tickets, in this process's memory (2 minutes each;
 * one game server per process, like `devicesInRooms`). A restart drops them: the TV shows a new code.
 *
 * A ticket has a public id (128 random bits, in the QR link), a 6-digit code (unique among live tickets) and the
 * SHA-256 of the secret only the TV holds: a link ticket's seat token (minted here, returned once, never kept), a claim
 * ticket's guest token. It is answered at most once: `begin` moves it from `waiting` to `busy` synchronously (two
 * phones at once: one gets it), `settle` stores the answer, `release` gives it back when the database refused. An
 * answered ticket stays `ANSWER_KEEP_MS` so the TV's next poll sees the answer, then goes.
 */
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { TV_CODE_LENGTH, TV_TICKET_TTL_MS } from "@topdown/shared";
import { hashGuestToken } from "../run/lobby";

/** Live tickets at most (B1); beyond it creating is refused. */
export const TV_MAX_LIVE_TICKETS = 2000;
/** How long an answered ticket stays for the TV's poll. */
export const ANSWER_KEEP_MS = 60_000;

export type TvTicketState = "waiting" | "busy" | "approved" | "refused" | "claimed";

export interface TvTicket {
  readonly id: string;
  readonly kind: "link" | "claim";
  readonly code: string;
  /** SHA-256 hex of the TV's secret (seat token / guest token). */
  readonly secretHash: string;
  readonly label: string;
  readonly expiresAtMs: number;
  state: TvTicketState;
  /** Dropped at this time (the expiry, or a little after the answer). */
  goneAtMs: number;
  /** link, approved. */
  remembered?: boolean;
  /** claim, claimed: who took the rewards. */
  name?: string;
  /** claim: the guest account and what the run paid it. */
  readonly guestId?: string;
  readonly supplies?: number;
}

const sameHash = (a: string, b: string): boolean => {
  const x = Buffer.from(a, "utf8");
  const y = Buffer.from(b, "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
};

export class TvTickets {
  private readonly byId = new Map<string, TvTicket>();
  private readonly byCode = new Map<string, TvTicket>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly max = TV_MAX_LIVE_TICKETS,
  ) {}

  get size(): number {
    this.prune();
    return this.byId.size;
  }

  /** Tests: as after a restart. */
  reset(): void {
    this.byId.clear();
    this.byCode.clear();
  }

  private prune(): void {
    const now = this.now();
    for (const t of this.byId.values()) {
      // Review L2: a ticket being answered right now stays until `settle` or `release` (its answer must reach the TV).
      if (t.goneAtMs > now || t.state === "busy") continue;
      this.byId.delete(t.id);
      if (this.byCode.get(t.code) === t) this.byCode.delete(t.code);
    }
  }

  private add(kind: "link" | "claim", secretHash: string, label: string, extra: { guestId?: string; supplies?: number }): TvTicket | null {
    this.prune();
    if (this.byId.size >= this.max) return null;
    let code: string;
    do code = String(randomInt(0, 10 ** TV_CODE_LENGTH)).padStart(TV_CODE_LENGTH, "0");
    while (this.byCode.has(code));
    const expiresAtMs = this.now() + TV_TICKET_TTL_MS;
    const t: TvTicket = { id: randomBytes(16).toString("hex"), kind, code, secretHash, label, expiresAtMs, state: "waiting", goneAtMs: expiresAtMs, ...extra };
    this.byId.set(t.id, t);
    this.byCode.set(code, t);
    return t;
  }

  /** A sign-in ticket and the seat token only the TV gets; null = too many live tickets. */
  createLink(label: string): { ticket: TvTicket; seatToken: string } | null {
    const seatToken = randomBytes(16).toString("hex");
    const ticket = this.add("link", hashGuestToken(seatToken), label, {});
    return ticket ? { ticket, seatToken } : null;
  }

  /** A claim ticket for a guest seat (the caller proved it holds the guest's token). One live claim per guest: an older one goes. */
  createClaim(guestTokenHash: string, guestId: string, supplies: number, label: string): TvTicket | null {
    this.prune();
    for (const t of this.byId.values()) {
      if (t.kind !== "claim" || t.guestId !== guestId || t.state !== "waiting") continue;
      this.byId.delete(t.id);
      this.byCode.delete(t.code);
    }
    return this.add("claim", guestTokenHash, label, { guestId, supplies });
  }

  /** The phone's lookups: only a ticket still waiting and inside its 2 minutes. */
  waiting(id: string): TvTicket | null {
    this.prune();
    const t = this.byId.get(id);
    return t && t.state === "waiting" && t.expiresAtMs > this.now() ? t : null;
  }

  waitingByCode(code: string): TvTicket | null {
    this.prune();
    const t = this.byCode.get(code);
    return t && t.state === "waiting" && t.expiresAtMs > this.now() ? t : null;
  }

  /** The TV's poll: the ticket, only with its own secret (a photo of the QR code is not enough). */
  forTv(id: string, secretHash: string): TvTicket | null {
    this.prune();
    const t = this.byId.get(id);
    return t && sameHash(t.secretHash, secretHash) ? t : null;
  }

  /** Takes a waiting ticket for one answer (synchronous: of two calls, one gets it). */
  begin(id: string, kind?: "link" | "claim"): TvTicket | null {
    const t = this.waiting(id);
    if (!t || (kind !== undefined && t.kind !== kind)) return null;
    t.state = "busy";
    return t;
  }

  /** The answer did not happen (the database refused): the ticket waits again until its expiry. */
  release(t: TvTicket): void {
    if (t.state === "busy") t.state = "waiting";
  }

  settle(t: TvTicket, state: "approved" | "refused" | "claimed", extra: { remembered?: boolean; name?: string } = {}): void {
    t.state = state;
    if (extra.remembered !== undefined) t.remembered = extra.remembered;
    if (extra.name !== undefined) t.name = extra.name;
    t.goneAtMs = Math.max(t.expiresAtMs, this.now() + ANSWER_KEEP_MS);
    if (this.byCode.get(t.code) === t) this.byCode.delete(t.code); // the code is free again
  }
}
