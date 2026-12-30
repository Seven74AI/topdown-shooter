import { isRoomCode } from "@topdown/shared";
import { newGuestToken, type TokenStorage } from "./guestToken";

/**
 * Story 17.3 (NR-1): what the TV page remembers about its seats.
 *
 * - **Chair tokens** (`localStorage`): each of the TV's chairs (4 controllers + the keyboard) has its own guest token, so
 *   a guest on chair 2 is the same guest after a reload and in the next game (its saved run can be resumed).
 * - **This tab's seats** (`sessionStorage`): which chairs sit in which room and what drives them, so a reload of `/tv`
 *   returns every seat to the same run.
 *
 * Every access is guarded: storage can be off or throw; the TV then plays with tokens that live for this page only.
 */

/** Chairs 0–3 are the controllers' (by the order they sat down), 4 the keyboard and mouse's. */
export const TV_CHAIRS = 5;
export const KB_CHAIR = 4;

const TOKENS_KEY = "topdown.tv.chairTokens";
const SEATS_KEY = "topdown.tv.seats";
const SPENT_KEY = "topdown.tv.chairSpent";
const TOKEN_RE = /^[0-9a-f]{32}$/;

/**
 * Story 17.5b: the account a seat plays as (signed in by a phone's scan, or picked from the TV's remembered names).
 * `token` is its play-only token (it can only play: 17.5a), `account` the account's name as the key that tells two
 * seats of one account apart.
 */
export interface SeatAccount {
  readonly token: string;
  readonly name: string;
  readonly account: string;
  readonly remembered: boolean;
}

/**
 * A seat of this tab: the chair, the controller that drives it (the browser's index; −1 = keyboard and mouse) and,
 * for a signed-in seat, its account (Story 17.5b, B10: kept with the tab so a reload returns the same account).
 */
export interface SavedTvSeat {
  readonly chair: number;
  readonly pad: number;
  readonly who?: SeatAccount;
}
export interface SavedTvSeats {
  readonly roomId: string;
  readonly seats: readonly SavedTvSeat[];
}

export interface TvChairStore {
  /** The chair's guest token (made on first use). */
  token(chair: number): string;
  /** Replaces a chair's token (the server's copy after the account call). Ignored unless it is a token. */
  setToken(chair: number, token: string): void;
  /** Story 17.5b: the chair's stored guest token, or null (never makes one). */
  guest(chair: number): string | null;
  /**
   * Story 17.5b (B9): the chair's guest finished a run with a reward (or its reward was claimed): the next time this
   * chair needs a guest it gets a new one. Cleared by `setToken`.
   */
  markSpent(chair: number): void;
  spent(chair: number): boolean;
  saveSeats(seats: SavedTvSeats): void;
  loadSeats(): SavedTvSeats | null;
  clearSeats(): void;
}

const validWho = (w: unknown): w is SeatAccount => {
  const v = w as Partial<SeatAccount> | null;
  return !!v && typeof v.token === "string" && TOKEN_RE.test(v.token) && typeof v.name === "string" && v.name.length <= 64 && typeof v.account === "string" && v.account.length > 0 && v.account.length <= 64 && typeof v.remembered === "boolean";
};
const validSeat = (s: unknown): s is SavedTvSeat => {
  const v = s as Partial<SavedTvSeat> | null;
  return !!v && Number.isInteger(v.chair) && (v.chair as number) >= 0 && (v.chair as number) < TV_CHAIRS && Number.isInteger(v.pad) && (v.pad as number) >= -1 && (v.pad as number) < 4 && (v.who === undefined || validWho(v.who));
};

export function makeTvChairStore(local: () => TokenStorage | null, session: () => (TokenStorage & { removeItem(key: string): void }) | null, random?: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array): TvChairStore {
  /** Tokens of this page (also the fallback when storage is off). */
  const memory: (string | null)[] = new Array<string | null>(TV_CHAIRS).fill(null);
  const read = (): (string | null)[] => {
    try {
      const raw = local()?.getItem(TOKENS_KEY);
      const list: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(list)) for (let i = 0; i < TV_CHAIRS; i++) if (memory[i] === null && typeof list[i] === "string" && TOKEN_RE.test(list[i] as string)) memory[i] = list[i] as string;
    } catch {
      // storage blocked or malformed: this page's tokens
    }
    return memory;
  };
  const write = (): void => {
    try {
      local()?.setItem(TOKENS_KEY, JSON.stringify(memory));
    } catch {
      // not stored: kept for this page
    }
  };
  const spent: boolean[] = new Array<boolean>(TV_CHAIRS).fill(false);
  let spentRead = false;
  const readSpent = (): boolean[] => {
    if (spentRead) return spent;
    spentRead = true;
    try {
      const raw = local()?.getItem(SPENT_KEY);
      const list: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(list)) for (let i = 0; i < TV_CHAIRS; i++) spent[i] = list[i] === true;
    } catch {
      // storage blocked or malformed: nothing is spent
    }
    return spent;
  };
  const writeSpent = (): void => {
    try {
      local()?.setItem(SPENT_KEY, JSON.stringify(spent));
    } catch {
      // not stored: kept for this page
    }
  };
  return {
    guest(chair) {
      return read()[chair] ?? null;
    },
    markSpent(chair) {
      if (chair < 0 || chair >= TV_CHAIRS || readSpent()[chair]) return;
      spent[chair] = true;
      writeSpent();
    },
    spent(chair) {
      return readSpent()[chair] === true;
    },
    token(chair) {
      const list = read();
      const have = list[chair];
      if (typeof have === "string") return have;
      const made = newGuestToken(random);
      if (chair >= 0 && chair < TV_CHAIRS) {
        list[chair] = made;
        write();
      }
      return made;
    },
    setToken(chair, token) {
      if (!TOKEN_RE.test(token) || chair < 0 || chair >= TV_CHAIRS) return;
      read()[chair] = token;
      write();
      if (readSpent()[chair]) {
        spent[chair] = false;
        writeSpent();
      }
    },
    saveSeats(seats) {
      try {
        session()?.setItem(SEATS_KEY, JSON.stringify(seats));
      } catch {
        // a reload simply won't find the seats
      }
    },
    loadSeats() {
      try {
        const raw = session()?.getItem(SEATS_KEY);
        if (!raw) return null;
        const v = JSON.parse(raw) as Partial<SavedTvSeats>;
        if (typeof v.roomId !== "string" || !isRoomCode(v.roomId) || !Array.isArray(v.seats) || v.seats.length > 4) return null;
        const seats = v.seats.filter(validSeat);
        const chairs = new Set(seats.map((s) => s.chair));
        if (seats.length !== v.seats.length || chairs.size !== seats.length) return null;
        return { roomId: v.roomId, seats: seats.map((s) => (s.who ? { chair: s.chair, pad: s.pad, who: { token: s.who.token, name: s.who.name, account: s.who.account, remembered: s.who.remembered } } : { chair: s.chair, pad: s.pad })) };
      } catch {
        return null;
      }
    },
    clearSeats() {
      try {
        session()?.removeItem(SEATS_KEY);
      } catch {
        // nothing to clear
      }
    },
  };
}

const storageOf = <T>(get: () => T): (() => T | null) => () => {
  try {
    return get();
  } catch {
    return null;
  }
};

/** This TV's seats. */
export const tvChairStore: TvChairStore = makeTvChairStore(
  storageOf(() => (typeof localStorage === "undefined" ? (null as unknown as Storage) : localStorage)),
  storageOf(() => (typeof sessionStorage === "undefined" ? (null as unknown as Storage) : sessionStorage)),
);

/** The name on a seat's plate and card (decision B4; 17.5 brings real names). */
export const seatName = (chair: number): string => (chair === KB_CHAIR ? "Keyboard" : `Player ${chair + 1}`);

/**
 * Who a seat is to the server (`tvSeatIdentity.ts`): the token and ticket it joins with, and its name. Story 17.5b:
 * `look` and `account` for a signed-in seat; `gone` = its play-only token was removed (`tv_gone`).
 */
export interface SeatIdentity {
  readonly guestToken: string;
  readonly ticket?: string;
  readonly name: string;
  readonly look?: string;
  readonly account?: string;
  readonly gone?: boolean;
}
