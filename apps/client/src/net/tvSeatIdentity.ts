import { ACCOUNT_SESSION_PATH, accountSessionResponseSchema } from "@topdown/shared";
import { serverUrl } from "./serverUrl";
import { seatName, tvChairStore, type SeatIdentity, type TvChairStore } from "./tvChairStore";

/**
 * Story 17.3 (AC 3, 8; decision B3): **who is this seat.** The ONE place that answers it (Story 17.5b replaces the body
 * with the signed-in player of that seat). Today every chair of the TV is its own guest: a guest token kept on this
 * computer (`tvChairStore`), a session ticket for it (so the seat earns, saves and resumes like a phone guest) and a name.
 *
 * The account call goes out WITHOUT the device's cookie (`credentials: "omit"`): the server then takes the token in the
 * body, so a seat is never the account of whoever is logged in on this computer, and the device's own stores
 * (`guestTokens`, `accountStore`) are not touched. Never throws: no answer = a seat without a ticket (unsaved play, P3).
 */
export type { SeatIdentity };

export interface SeatIdentityDeps {
  fetch: typeof fetch;
  url: () => string;
  store: TvChairStore;
  timeoutMs: number;
  now: () => number;
}

/** As `account.ts › TICKET_REUSE_MS`: a ticket lives 10 min on the server; a rejoin within 9 reuses it. */
const TICKET_REUSE_MS = 9 * 60_000;
const TIMEOUT_MS = 3000;

const defaults = (): SeatIdentityDeps => ({ fetch: (...a) => globalThis.fetch(...a), url: () => `${serverUrl()}${ACCOUNT_SESSION_PATH}`, store: tvChairStore, timeoutMs: TIMEOUT_MS, now: Date.now });

export { seatName };

const tickets = new Map<number, { token: string; ticket: string; atMs: number }>();

/** Tests only. */
export function forgetSeatTickets(): void {
  tickets.clear();
}

export async function seatIdentity(chair: number, over: Partial<SeatIdentityDeps> = {}): Promise<SeatIdentity> {
  const deps = { ...defaults(), ...over };
  const name = seatName(chair);
  const token = deps.store.token(chair);
  const kept = tickets.get(chair);
  if (kept && kept.token === token && deps.now() - kept.atMs < TICKET_REUSE_MS) return { guestToken: token, ticket: kept.ticket, name };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deps.timeoutMs);
  try {
    const res = await deps.fetch(deps.url(), { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify({ deviceToken: token }), signal: abort.signal });
    if (!res.ok) return { guestToken: token, name };
    const parsed = accountSessionResponseSchema.safeParse(await res.json());
    if (!parsed.success) return { guestToken: token, name };
    deps.store.setToken(chair, parsed.data.deviceToken); // the server's copy names the account from now on
    const guestToken = deps.store.token(chair);
    if (!parsed.data.saved) {
      tickets.delete(chair);
      return { guestToken, name };
    }
    tickets.set(chair, { token: guestToken, ticket: parsed.data.ticket, atMs: deps.now() });
    return { guestToken, ticket: parsed.data.ticket, name };
  } catch {
    return { guestToken: token, name };
  } finally {
    clearTimeout(timer);
  }
}
