/**
 * Story 17.5b: a TV seat's card in the lobby ("who are you?") and a guest seat's claim on Results.
 *
 * **The card** (`SeatCard`) opens when a controller presses A / ✕ on `/tv` in the lobby, BEFORE the seat joins the room:
 * - no remembered names on this TV → "scan": a QR code of the sign-in link, the 6-digit code and the time left;
 *   **B plays as a guest; A does nothing** (B2);
 * - remembered names → "list": the names, "Scan to sign in", "Guest", **the focus on "Guest"** (B3); A picks, B closes
 *   the seat, X on a name asks "Forget <name> on this TV?" which opens on "Keep" (B6);
 * - "busy" while the picked identity joins the room.
 * A code lives 2 minutes; it is replaced by itself `linkRenewals` times, then the card says so and A asks for a new
 * one (B5). **Every press is ignored for `cardGuardS` after the card changed** (B4): a press never acts on what just
 * appeared under it.
 *
 * **The claim** (`SeatClaim`, GU A): on Results a guest seat that banked a reward shows a code that puts it on the
 * account that scans it, once; "Saved to <name>" then. No button.
 *
 * The seat token of a ticket stays inside this module: the link (and so the QR code) holds the ticket id only, and
 * nothing here is logged. Every wait has an `AbortController`: `dispose()` stops the asking at once (the seat closed,
 * the Results closed, the page left). Phaser-free; the server calls are injected (`tvLinkStore`).
 */
import type { TvClaimResponse, TvProfile, TvSeatSession, TvTicketResponse } from "@topdown/shared";
import type { SeatAccount } from "./tvChairStore";

/** `tvLinkStore`'s answers, as far as this module reads them (its own copy: this file must not pull the browser-only store into the tools' type check). */
type TvLinkResult<T> = { ok: true; value: T } | { ok: false; error: string };
type TvWaitResult = { status: "approved"; remembered: boolean; session: TvSeatSession } | { status: "refused" } | { status: "claimed"; name: string } | { status: "gone" } | { status: "cancelled" };

/** What the card and the claim need of `tvLinkStore`. */
export interface TvLinkApi {
  createTicket(label?: string): Promise<TvLinkResult<TvTicketResponse>>;
  waitForTicket(ticket: { ticketId: string; seatToken: string; expiresInMs?: number }, opts: { signal?: AbortSignal }): Promise<TvWaitResult>;
  listProfiles(): TvProfile[];
  saveProfile(session: Pick<TvSeatSession, "token" | "account">): TvProfile[];
  forgetProfile(token: string): Promise<TvProfile[]>;
  dropProfile(token: string): TvProfile[];
  createClaim(guestToken: string, runId: string): Promise<TvLinkResult<TvClaimResponse>>;
  waitForClaim(claim: { ticketId: string; expiresInMs?: number }, guestToken: string, opts: { signal?: AbortSignal }): Promise<TvWaitResult>;
  /** The saved games a seat's token can take up again (review M2: a guest with one keeps its guest). */
  seatSavedRuns(token: string): Promise<TvLinkResult<readonly unknown[]>>;
}

export interface SignInDeps {
  link: TvLinkApi;
  /** The link a phone opens for a ticket (`share.ts › tvLinkUrl`, NR-2). */
  linkUrl(ticketId: string): string;
  /** `Date.now()`: when a code runs out (the screens count down against the same clock). */
  now(): number;
}

export interface CardCfg {
  cardGuardS: number;
  linkRenewals: number;
  claimRenewals: number;
  /** How long a note stays. */
  fullNoteS: number;
}

export const CARD_BTN = { a: 0, b: 1, x: 2, up: 3, down: 4 } as const;
export type CardBtn = (typeof CARD_BTN)[keyof typeof CARD_BTN];

export type CardMode = "scan" | "list" | "confirm" | "busy";
export type CardItemKind = "profile" | "scan" | "guest" | "keep" | "forget";
export interface CardItem {
  readonly kind: CardItemKind;
  readonly label: string;
  /** A remembered name that already has a seat at this TV: shown, not pickable. */
  readonly taken: boolean;
}

/** What the TV draws of a card (no token in it). */
export interface CardView {
  readonly mode: CardMode;
  readonly items: readonly CardItem[];
  readonly focus: number;
  /** "Forget <name> on this TV?" / "Signing in…" ("" none). */
  readonly title: string;
  /** scan: the link of the QR code ("" while the code is being made). */
  readonly link: string;
  readonly code: string;
  /** scan: when the code runs out (`Date.now()` clock). */
  readonly expiresAtMs: number;
  /** scan: the codes ran out; A asks for a new one. */
  readonly ranOut: boolean;
  /** scan: B goes back to the list (else B plays as a guest). */
  readonly back: boolean;
  readonly note: string;
}

export type CardResult = { kind: "close" } | { kind: "guest" } | { kind: "account"; account: SeatAccount };

export const CARD_TEXT = {
  scan: "Scan to sign in",
  guest: "Guest",
  keep: "Keep",
  forget: "Forget",
  busy: "Signing in…",
  refused: "The phone said no",
  offline: "Can't reach the server",
  failed: "Couldn't open the seat",
  forgetTitle: (name: string) => `Forget ${name} on this TV?`,
  taken: (name: string) => `${name} already has a seat`,
  inGame: (name: string) => `${name} is already in this game`,
  removed: (name: string) => `${name} was removed from this TV`,
} as const;

/** Two seats are the same account when this key is the same. */
export const accountKey = (name: string): string => name.toLowerCase();

export interface CardHooks {
  /** Something the TV shows changed. */
  changed(): void;
  /** The seat is somebody (or closes). */
  done(result: CardResult): void;
  /** Whether this account already has a seat at this TV (`accountKey`). */
  taken(account: string): boolean;
}

export class SeatCard {
  private mode: CardMode = "scan";
  private items: CardItem[] = [];
  private profiles: TvProfile[] = [];
  private focus = 0;
  private title = "";
  private link = "";
  private code = "";
  private expiresAtMs = 0;
  private ranOut = false;
  private back = false;
  private note = "";
  private noteUntilMs = 0;
  private guardUntilMs = 0;
  private nowMs = 0;
  private renewals = 0;
  private abort: AbortController | null = null;
  private forgetting: TvProfile | null = null;
  private picked: SeatAccount | null = null;
  private closed = false;
  private cached: CardView | null = null;

  constructor(
    private readonly deps: SignInDeps,
    private readonly cfg: CardCfg,
    private readonly hooks: CardHooks,
    nowMs: number,
  ) {
    this.nowMs = nowMs;
    this.open();
  }

  view(): CardView {
    return (this.cached ??= { mode: this.mode, items: this.items, focus: this.focus, title: this.title, link: this.link, code: this.code, expiresAtMs: this.expiresAtMs, ranOut: this.ranOut, back: this.back, note: this.note });
  }

  /** Once per frame (the TV's own clock, ms): notes run out. */
  tick(nowMs: number): void {
    this.nowMs = nowMs;
    if (this.noteUntilMs > 0 && nowMs >= this.noteUntilMs) {
      this.noteUntilMs = 0;
      this.note = "";
      this.touch();
    }
  }

  /** One press of the seat's controller. Ignored inside the guard (B4). */
  press(btn: CardBtn, nowMs: number): void {
    this.nowMs = nowMs;
    if (this.closed || nowMs < this.guardUntilMs || this.mode === "busy") return;
    if (this.mode === "scan") {
      if (btn === CARD_BTN.b) {
        this.stopTicket();
        if (this.back) this.showList();
        else this.finish({ kind: "guest" });
      } else if (btn === CARD_BTN.a && this.ranOut) {
        this.renewals = 0;
        this.newTicket(); // A does nothing else on this card (B2)
      }
      return;
    }
    const n = this.items.length;
    if (btn === CARD_BTN.up || btn === CARD_BTN.down) {
      // no guard after a move: the list did not change under the thumb
      this.focus = (this.focus + (btn === CARD_BTN.up ? n - 1 : 1)) % n;
      return this.touch();
    }
    const item = this.items[this.focus];
    if (!item) return;
    if (this.mode === "confirm") {
      const p = this.forgetting;
      if (btn === CARD_BTN.a && item.kind === "forget" && p) void this.deps.link.forgetProfile(p.token); // gone from this TV at once; the server is told
      if (btn === CARD_BTN.a || btn === CARD_BTN.b) this.open();
      return;
    }
    // list
    if (btn === CARD_BTN.b) return this.finish({ kind: "close" });
    const profile = item.kind === "profile" ? this.profiles[this.focus] : undefined;
    if (btn === CARD_BTN.x && profile && !item.taken) {
      this.forgetting = profile;
      this.title = CARD_TEXT.forgetTitle(profile.name);
      this.items = [
        { kind: "keep", label: CARD_TEXT.keep, taken: false },
        { kind: "forget", label: CARD_TEXT.forget, taken: false },
      ];
      this.focus = 0; // the safe line (B6)
      return this.setMode("confirm");
    }
    if (btn !== CARD_BTN.a) return;
    if (item.kind === "guest") return this.finish({ kind: "guest" });
    if (item.kind === "scan") {
      this.back = true;
      this.renewals = 0;
      this.setMode("scan");
      return this.newTicket();
    }
    if (!profile) return;
    if (this.hooks.taken(accountKey(profile.username ?? profile.name))) return this.say(CARD_TEXT.taken(profile.name));
    this.pick({ token: profile.token, name: profile.name, account: accountKey(profile.username ?? profile.name), remembered: true });
  }

  /**
   * The picked account could not take its seat: `gone` = its token was removed (the profile is dropped from this TV),
   * `already` = the account already plays in this game, `failed` = the join failed. The card comes back.
   */
  rejected(why: "gone" | "already" | "failed"): void {
    if (this.closed) return;
    const who = this.picked;
    this.picked = null;
    if (why === "gone" && who) this.deps.link.dropProfile(who.token);
    this.open();
    this.say(why === "failed" || !who ? CARD_TEXT.failed : why === "gone" ? CARD_TEXT.removed(who.name) : CARD_TEXT.inGame(who.name));
  }

  /** The seat closed or joined: nothing is asked any more. */
  dispose(): void {
    this.closed = true;
    this.stopTicket();
  }

  /** The card's first state, and where it returns to: the list if this TV remembers anybody, else the code. */
  private open(): void {
    this.forgetting = null;
    this.title = "";
    this.stopTicket();
    if (this.deps.link.listProfiles().length > 0) return this.showList();
    this.back = false;
    this.renewals = 0;
    this.setMode("scan");
    this.newTicket();
  }

  private showList(): void {
    this.profiles = this.deps.link.listProfiles();
    this.items = this.profiles.map((p): CardItem => ({ kind: "profile", label: p.name, taken: this.hooks.taken(accountKey(p.username ?? p.name)) }));
    this.items.push({ kind: "scan", label: CARD_TEXT.scan, taken: false }, { kind: "guest", label: CARD_TEXT.guest, taken: false });
    this.focus = this.items.length - 1; // "Guest" (B3): a masher of A is a guest, never somebody's account
    this.title = "";
    this.setMode("list");
  }

  private pick(account: SeatAccount): void {
    this.picked = account;
    this.title = CARD_TEXT.busy;
    this.setMode("busy");
    this.hooks.done({ kind: "account", account });
  }

  private finish(result: CardResult): void {
    this.title = result.kind === "close" ? "" : CARD_TEXT.busy;
    this.setMode("busy");
    this.hooks.done(result);
  }

  private setMode(mode: CardMode): void {
    this.mode = mode;
    this.guardUntilMs = this.nowMs + this.cfg.cardGuardS * 1000;
    this.touch();
  }

  private say(note: string): void {
    this.note = note;
    this.noteUntilMs = this.nowMs + this.cfg.fullNoteS * 1000;
    this.touch();
  }

  private touch(): void {
    this.cached = null;
    this.hooks.changed();
  }

  private stopTicket(): void {
    this.abort?.abort();
    this.abort = null;
    this.link = this.code = "";
    this.expiresAtMs = 0;
    this.ranOut = false;
  }

  /** A new code on the card, and the wait for the phone's answer. */
  private newTicket(): void {
    this.stopTicket();
    const abort = (this.abort = new AbortController());
    this.touch();
    const live = (): boolean => this.abort === abort && !abort.signal.aborted;
    void (async () => {
      const made = await this.deps.link.createTicket();
      if (!live()) return;
      if (!made.ok) {
        this.ranOut = true; // A tries again
        return this.say(CARD_TEXT.offline);
      }
      const t = made.value;
      this.link = this.deps.linkUrl(t.ticketId);
      this.code = t.code;
      this.expiresAtMs = this.deps.now() + t.expiresInMs;
      this.touch();
      const r = await this.deps.link.waitForTicket(t, { signal: abort.signal });
      if (!live() || r.status === "cancelled") return;
      if (r.status === "approved") return this.approved(r.session, r.remembered);
      if (r.status === "refused") {
        this.say(CARD_TEXT.refused);
        return this.newTicket();
      }
      // too late: a new code by itself, a few times (B5)
      if (this.renewals < this.cfg.linkRenewals) {
        this.renewals++;
        return this.newTicket();
      }
      this.stopTicket();
      this.ranOut = true;
      this.touch();
    })();
  }

  private approved(session: TvSeatSession, remembered: boolean): void {
    const name = session.account.username ?? session.account.displayName;
    const account = accountKey(name);
    if (this.hooks.taken(account)) {
      // B7: one account, one seat. The new token is of no use: the server forgets it (no profile is touched).
      void this.deps.link.forgetProfile(session.token);
      this.say(CARD_TEXT.taken(name));
      return this.newTicket();
    }
    if (remembered) this.deps.link.saveProfile(session);
    this.stopTicket();
    this.pick({ token: session.token, name, account, remembered });
  }
}

// ── The guest's claim on Results (GU A) ──

export type ClaimState = "making" | "show" | "saved" | "out";
export interface ClaimView {
  readonly state: ClaimState;
  readonly link: string;
  readonly code: string;
  readonly expiresAtMs: number;
  /** saved: the account that took the rewards. */
  readonly name: string;
  /** The run's reward of this seat (Supplies). */
  readonly total: number;
}

export class SeatClaim {
  private state: ClaimState = "making";
  private link = "";
  private code = "";
  private expiresAtMs = 0;
  private name = "";
  private readonly abort = new AbortController();
  private cached: ClaimView | null = null;

  constructor(
    private readonly deps: SignInDeps,
    private readonly cfg: Pick<CardCfg, "claimRenewals">,
    private readonly guestToken: string,
    readonly runId: string,
    private readonly total: number,
    private readonly hooks: { changed(): void; claimed(name: string): void },
  ) {
    void this.run();
  }

  view(): ClaimView {
    return (this.cached ??= { state: this.state, link: this.link, code: this.code, expiresAtMs: this.expiresAtMs, name: this.name, total: this.total });
  }

  /** Results closed, or the seat left: nothing is asked any more. */
  dispose(): void {
    this.abort.abort();
  }

  private set(state: ClaimState): void {
    this.state = state;
    if (state !== "show") this.link = this.code = "";
    this.cached = null;
    this.hooks.changed();
  }

  private async run(): Promise<void> {
    const signal = this.abort.signal;
    for (let made = 0; made <= this.cfg.claimRenewals; made++) {
      const c = await this.deps.link.createClaim(this.guestToken, this.runId);
      if (signal.aborted) return;
      if (!c.ok) return this.set("out"); // nothing to claim (already taken), or no answer: no line to scan
      this.link = this.deps.linkUrl(c.value.ticketId);
      this.code = c.value.code;
      this.expiresAtMs = this.deps.now() + c.value.expiresInMs;
      this.set("show");
      const r = await this.deps.link.waitForClaim(c.value, this.guestToken, { signal });
      if (signal.aborted || r.status === "cancelled") return;
      if (r.status === "claimed") {
        this.name = r.name;
        this.hooks.claimed(r.name);
        return this.set("saved");
      }
    }
    this.set("out");
  }
}
