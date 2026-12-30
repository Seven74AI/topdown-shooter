import type { TvSeatSession } from "@topdown/shared";
import { newGuestToken } from "./guestToken";
import { seatName, tvChairStore, type SeatAccount, type SeatIdentity, type TvChairStore } from "./tvChairStore";
import { seatSession, type TvLinkResult } from "./tvLinkStore";

/**
 * Story 17.3 (AC 3, 8) / Story 17.5b: **who is this seat.** The ONE place that answers it.
 *
 * - **A signed-in seat** (`as`: the account a phone's scan or a remembered name gave it): a fresh join ticket for its
 *   play-only token (`tvLinkStore.seatSession(token)`): the account's name and look. `tv_gone` (removed on the phone's
 *   Account screen, or run out) answers `gone: true`; the caller refuses a new seat with it, and a seat RETURNING to a
 *   run still joins with the token alone (the server knows its seat by the token and lets it finish, 17.5a B6).
 * - **A guest seat:** the chair's own guest (`tvChairStore`), made by the server (`seatSession()`).
 *   **The rule (17.5b B9): a chair's guest is the same from the moment it sits until the run it played reaches
 *   Results** (so a reload, a lost controller and a saved game find the same guest); once that run paid it
 *   (`markSpent`) **only a call with `renew` makes a new guest, and only the lobby's swap after Results asks with it**
 *   (review M1, L1: a seat coming back to its run, a reload, a controller found again and a new sit of the chair all
 *   keep the guest, whatever "spent" says: a survivor is never left behind, and a reward not claimed yet stays with the
 *   chair). If the server can't make one (its limit of new guests per hour, or no answer) the chair keeps the guest it
 *   has; if that guest is gone (its reward was claimed) a call makes a new one, **except for a seat coming BACK to
 *   its run (`back`, re-review RL1): it joins with the token alone, and the server gives it its seat by the token** (a
 *   new guest there would be a late joiner beside its own orphaned survivor). Else the seat plays unsaved with a token
 *   of this page.
 *
 * Every call goes out WITHOUT the device's cookie (`tvLinkStore`: `credentials: "omit"`), so a seat is never the
 * account of whoever is logged in on this computer (NR-2). Never throws.
 */
export type { SeatIdentity };

export interface SeatIdentityDeps {
  session: (token?: string) => Promise<TvLinkResult<TvSeatSession>>;
  store: TvChairStore;
  now: () => number;
  random?: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array;
}

/** As `account.ts › TICKET_REUSE_MS`: a ticket lives 10 min on the server; a rejoin within 9 reuses it. */
const TICKET_REUSE_MS = 9 * 60_000;

const defaults = (): SeatIdentityDeps => ({ session: (token) => seatSession(token), store: tvChairStore, now: Date.now });

export { seatName };

interface Kept {
  token: string;
  ticket: string;
  name: string;
  look: string | undefined;
  atMs: number;
}
const tickets = new Map<number, Kept>();

/** Tests only. */
export function forgetSeatTickets(): void {
  tickets.clear();
}

const lookOf = (s: TvSeatSession): string | undefined => s.progress?.look ?? undefined;

export async function seatIdentity(chair: number, as?: SeatAccount, over: Partial<SeatIdentityDeps> & { renew?: boolean; back?: boolean } = {}): Promise<SeatIdentity> {
  const deps = { ...defaults(), ...over };
  const kept = tickets.get(chair);
  const fresh = (token: string): Kept | null => (kept && kept.token === token && deps.now() - kept.atMs < TICKET_REUSE_MS ? kept : null);
  const keep = (s: TvSeatSession, name: string): Kept => {
    const k: Kept = { token: s.token, ticket: s.ticket, name, look: lookOf(s), atMs: deps.now() };
    tickets.set(chair, k);
    return k;
  };
  const out = (k: Kept, account?: string): SeatIdentity => ({ guestToken: k.token, ticket: k.ticket, name: k.name, ...(k.look === undefined ? {} : { look: k.look }), ...(account === undefined ? {} : { account }) });

  if (as) {
    // Always asked anew (no ticket kept from an earlier join): the account's owner may have removed this TV on their
    // phone a minute ago, and a seat must not sit under their name with a ticket from before.
    const r = await deps.session(as.token);
    if (r.ok && r.value.kind === "account") return out(keep(r.value, r.value.account.username ?? as.name), as.account);
    tickets.delete(chair);
    // a guest's token under an account's name can't be; `tv_gone`: removed or run out
    const gone = r.ok || r.error === "tv_gone";
    return { guestToken: as.token, name: as.name, account: as.account, ...(gone ? { gone: true } : {}) };
  }

  const name = seatName(chair);
  const stored = deps.store.guest(chair);
  let dead = false;
  if (stored !== null && !(over.renew === true && deps.store.spent(chair))) {
    const have = fresh(stored);
    if (have) return out(have);
    const r = await deps.session(stored);
    if (r.ok && r.value.kind === "guest") return out(keep(r.value, name));
    if (!r.ok && r.error !== "tv_gone") {
      tickets.delete(chair);
      return { guestToken: stored, name }; // no answer: the same guest, unsaved for now (P3)
    }
    dead = true; // unknown to the server, or its reward was claimed
    if (over.back === true) {
      tickets.delete(chair);
      return { guestToken: stored, name }; // back to its run: the server knows the seat by this token
    }
  }
  const made = await deps.session();
  if (made.ok && made.value.kind === "guest") {
    deps.store.setToken(chair, made.value.token); // also clears "spent"
    return out(keep(made.value, name));
  }
  tickets.delete(chair);
  if (stored !== null && !dead) {
    // B9: no new guest to be had: the chair keeps the one it has
    const r = await deps.session(stored);
    if (r.ok && r.value.kind === "guest") return out(keep(r.value, name));
    if (!r.ok && r.error !== "tv_gone") return { guestToken: stored, name };
  }
  // nothing the server knows: a token of this page, unsaved play
  const local = newGuestToken(deps.random);
  deps.store.setToken(chair, local);
  return { guestToken: deps.store.guest(chair) ?? local, name };
}
