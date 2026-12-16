/**
 * Story 10.13 review M1 / L1: one card's saving, in order. At most ONE request per card is in flight; a tap or a comment
 * change while it flies only updates what the card wants, and the latest wanted answer is sent when the reply comes
 * (never an older one after a newer one, so the server ends on what the friend last chose). A tap cancels a pending
 * comment timer, and the timer sends the CURRENT verdict when it fires. A failed save rolls the card back to the last
 * answer the server confirmed (the progress no longer counts it; the typed comment stays in its box for a retry).
 */
import type { FeedbackVerdict } from "@topdown/shared/feedback";

export interface Wanted {
  readonly verdict: FeedbackVerdict;
  /** As typed (the server trims it). */
  readonly comment: string;
}

export type SendResult = "ok" | "limited" | "sign_in" | "forbidden" | "failed";
export type SaveState = "idle" | "needs_verdict" | "saving" | "saved" | "limited" | "signed_out" | "failed";

export interface SaverTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const same = (a: Wanted | undefined, b: Wanted | undefined): boolean => a?.verdict === b?.verdict && (a?.comment ?? "").trim() === (b?.comment ?? "").trim();

export class CardSaver {
  /** What the server has (as far as this page knows). */
  confirmed: Wanted | undefined;
  /** What the card shows and wants saved. */
  want: Wanted | undefined;
  state: SaveState = "idle";
  private inflight = false;
  private timer: unknown = null;

  constructor(
    initial: Wanted | undefined,
    private readonly send: (w: Wanted) => Promise<SendResult>,
    private readonly changed: (s: CardSaver) => void,
    private readonly delayMs: number,
    private readonly timers: SaverTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
  ) {
    this.confirmed = initial;
    this.want = initial;
  }

  /** Keep / Rework tapped (with the comment box's text). Saves at once. */
  tap(verdict: FeedbackVerdict, comment: string): void {
    this.cancelTimer();
    this.want = { verdict, comment };
    this.flush();
  }

  /** The comment box changed (`now`: it lost focus). Saved after the delay, with the verdict current at that time. */
  typed(comment: string, now: boolean): void {
    this.cancelTimer();
    if (!this.want) {
      this.set(comment.trim() ? "needs_verdict" : "idle");
      return;
    }
    // re-review R1-L1: after a failed save the card waits for a tap (the status says "tap again"); a blur or the
    // timer never re-sends on its own (a 429 would be retried in a loop, a signed-out card would keep failing)
    if (this.state === "failed" || this.state === "limited" || this.state === "signed_out") return;
    const next = { verdict: this.want.verdict, comment };
    if (same(next, this.want) && !this.inflight && same(this.want, this.confirmed)) return;
    this.want = next;
    if (now) this.flush();
    else this.timer = this.timers.set(() => this.flush(), this.delayMs);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
  }

  private set(s: SaveState): void {
    this.state = s;
    this.changed(this);
  }

  private flush(): void {
    this.cancelTimer();
    if (!this.want || this.inflight) {
      if (this.want) this.set("saving"); // the reply in flight sends this one next
      return;
    }
    void this.post(this.want);
  }

  private async post(sent: Wanted): Promise<void> {
    this.inflight = true;
    this.set("saving");
    let r: SendResult;
    try {
      r = await this.send(sent);
    } catch {
      r = "failed";
    }
    this.inflight = false;
    if (r === "ok") this.confirmed = sent;
    if (!same(this.want, sent)) {
      // the friend changed it meanwhile: send the latest (unless a comment timer is still running: it will)
      if (this.timer === null) this.flush();
      else this.set("saving");
      return;
    }
    if (r === "ok") {
      this.set("saved");
      return;
    }
    this.want = this.confirmed; // L1: back to what the server has
    this.set(r === "limited" ? "limited" : r === "sign_in" || r === "forbidden" ? "signed_out" : "failed");
  }
}
