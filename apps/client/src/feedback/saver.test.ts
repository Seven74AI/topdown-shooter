import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardSaver, type SendResult, type Wanted } from "./saver";

/** Story 10.13 review M1 / L1: one card's saves stay in order; a failed save rolls back. */
type Pending = { w: Wanted; resolve: (r: SendResult) => void };

function setup(initial?: Wanted) {
  const pending: Pending[] = [];
  const server: Wanted[] = []; // what the server stored, in commit order
  const send = (w: Wanted) =>
    new Promise<SendResult>((resolve) => {
      pending.push({
        w,
        resolve: (r) => {
          if (r === "ok") server.push(w);
          resolve(r);
        },
      });
    });
  const states: string[] = [];
  const saver = new CardSaver(initial, send, (s) => states.push(s.state), 1200);
  return { saver, pending, server, states };
}
const flush = () => Promise.resolve().then(() => Promise.resolve());

describe("Story 10.13 review M1: per-card saves in order", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("Rework, type, tap Keep before the comment timer fires: the timer is cancelled and the server ends on Keep (the reviewer's case a)", async () => {
    const { saver, pending, server } = setup();
    saver.tap("rework", "");
    pending.shift()!.resolve("ok");
    await flush();
    saver.typed("arms too long", false); // timer armed (1.2 s)
    saver.tap("keep", "arms too long"); // iOS: no blur before the tap
    expect(pending).toHaveLength(1);
    pending.shift()!.resolve("ok");
    await flush();
    vi.advanceTimersByTime(5000); // the old timer must not fire a Rework
    await flush();
    expect(pending).toHaveLength(0);
    expect(server.at(-1)).toEqual({ verdict: "keep", comment: "arms too long" });
    expect(saver.state).toBe("saved");
  });

  it("two fast taps: one request in flight, the latest is sent after it returns (never two at once, never older last)", async () => {
    const { saver, pending, server } = setup();
    saver.tap("rework", "x");
    saver.tap("keep", "x");
    saver.tap("rework", "y");
    expect(pending).toHaveLength(1); // only the first flies
    pending.shift()!.resolve("ok");
    await flush();
    expect(pending.map((p) => p.w)).toEqual([{ verdict: "rework", comment: "y" }]); // then only the latest
    pending.shift()!.resolve("ok");
    await flush();
    expect(server).toEqual([{ verdict: "rework", comment: "x" }, { verdict: "rework", comment: "y" }]);
    expect(saver.state).toBe("saved");
  });

  it("the comment timer sends the verdict current when it fires", async () => {
    const { saver, pending, server } = setup({ verdict: "keep", comment: "" });
    saver.typed("hmm", false);
    saver.tap("rework", "hmm"); // cancels the timer, sends now
    pending.shift()!.resolve("ok");
    await flush();
    saver.typed("hmm, worse", false);
    vi.advanceTimersByTime(1200);
    expect(pending.map((p) => p.w)).toEqual([{ verdict: "rework", comment: "hmm, worse" }]);
    pending.shift()!.resolve("ok");
    await flush();
    expect(server.at(-1)).toEqual({ verdict: "rework", comment: "hmm, worse" });
  });

  it("L1: a failed save rolls the card back to what the server confirmed (count and filter follow)", async () => {
    const { saver, pending } = setup({ verdict: "keep", comment: "ok" });
    saver.tap("rework", "no");
    expect(saver.want).toEqual({ verdict: "rework", comment: "no" });
    pending.shift()!.resolve("failed");
    await flush();
    expect(saver.want).toEqual({ verdict: "keep", comment: "ok" });
    expect(saver.state).toBe("failed");
    const fresh = setup();
    fresh.saver.tap("keep", "");
    fresh.pending.shift()!.resolve("limited");
    await flush();
    expect(fresh.saver.want).toBeUndefined(); // never answered: not counted
    expect(fresh.saver.state).toBe("limited");
  });

  it("a comment before any verdict is not sent; it asks for a verdict", () => {
    const { saver, pending, states } = setup();
    saver.typed("draft", false);
    vi.advanceTimersByTime(5000);
    expect(pending).toHaveLength(0);
    expect(states.at(-1)).toBe("needs_verdict");
  });
});

describe("Story 10.13 re-review R1-L1: after a failed save, only a tap sends again", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("blur and the comment timer don't re-send after failed / 429; the next tap sends with the comment", async () => {
    for (const fail of ["failed", "limited", "sign_in"] as const) {
      const { saver, pending, server } = setup({ verdict: "keep", comment: "" });
      saver.tap("rework", "a");
      pending.shift()!.resolve(fail);
      await flush();
      saver.typed("a, more", true); // blur
      saver.typed("a, more and more", false); // typing: timer
      vi.advanceTimersByTime(5000);
      expect(pending, fail).toHaveLength(0);
      saver.tap("rework", "a, more and more");
      expect(pending.map((p) => p.w)).toEqual([{ verdict: "rework", comment: "a, more and more" }]);
      pending.shift()!.resolve("ok");
      await flush();
      expect(server.at(-1)).toEqual({ verdict: "rework", comment: "a, more and more" });
      expect(saver.state).toBe("saved");
    }
  });
});
