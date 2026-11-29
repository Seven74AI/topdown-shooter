import { describe, expect, it } from "vitest";

/** Review L (Stories 4.6/4.7): the gesture resumes the shared context from any paused state, iOS's "interrupted" included. */
describe("unlockAudio", () => {
  it("resumes when suspended or interrupted, never when running or closed; audioContextIfRunning follows the state", async () => {
    let resumes = 0;
    let suspends = 0; // Story 9.8a review L1: hidden / pagehide suspend the context
    let silentStarts = 0; // Story 9.8a: the 1-sample unlock buffer, only while not running
    class FakeCtx {
      static last: FakeCtx | null = null;
      state = "suspended";
      sampleRate = 8000;
      destination = {};
      constructor() {
        FakeCtx.last = this;
      }
      createGain() {
        return { gain: { value: 0 }, connect: (t: unknown) => t };
      }
      createBuffer(_c: number, len: number) {
        const d = new Float32Array(len);
        return { getChannelData: () => d };
      }
      createBufferSource() {
        return { buffer: null, connect: (t: unknown) => t, start: () => silentStarts++ };
      }
      resume() {
        resumes++;
        return Promise.resolve();
      }
      suspend() {
        suspends++;
        return Promise.resolve();
      }
    }
    const docListeners: Record<string, () => void> = {};
    const winListeners: Record<string, () => void> = {};
    const doc = { hidden: false, addEventListener: (ev: string, fn: () => void) => (docListeners[ev] = fn) };
    (globalThis as { document?: unknown }).document = doc;
    (globalThis as { window?: unknown }).window = { AudioContext: FakeCtx, addEventListener: (ev: string, fn: () => void) => (winListeners[ev] = fn) };
    const { unlockAudio, audioContextIfRunning } = await import("./placeholderSfx");
    expect(audioContextIfRunning()).toBe(null); // never creates one
    expect(FakeCtx.last).toBe(null);
    unlockAudio(); // the first gesture creates it (suspended) and resumes
    expect(resumes).toBe(1);
    const c = FakeCtx.last as FakeCtx | null;
    if (!c) throw new Error("no context");
    for (const [state, expected] of [
      ["interrupted", 1],
      ["running", 0],
      ["closed", 0],
      ["suspended", 1],
    ] as const) {
      c.state = state;
      const before = resumes;
      const startsBefore = silentStarts;
      unlockAudio();
      expect(resumes - before, state).toBe(expected);
      expect(silentStarts - startsBefore, state).toBe(expected);
      expect(audioContextIfRunning() !== null, state).toBe(state === "running");
    }
    // Review L1: hidden → suspended (only when running); visible → resumed; pagehide → suspended.
    c.state = "running";
    doc.hidden = true;
    docListeners.visibilitychange?.();
    expect(suspends).toBe(1);
    c.state = "suspended";
    const r = resumes;
    docListeners.visibilitychange?.(); // hidden again: suspend again (cheap no-op), never resume while hidden
    expect(suspends).toBe(2);
    expect(resumes - r).toBe(0);
    doc.hidden = false;
    docListeners.visibilitychange?.();
    expect(resumes - r).toBe(1);
    // Re-review R1: a quick show → hide while the resume is still pending (state still "suspended") still suspends.
    doc.hidden = true;
    docListeners.visibilitychange?.();
    expect(suspends).toBe(3);
    c.state = "running";
    winListeners.pagehide?.();
    expect(suspends).toBe(4);
    // Re-review R2: pageshow (bfcache restore) resumes when visible, never while hidden.
    c.state = "suspended";
    const r2 = resumes;
    winListeners.pageshow?.(); // still hidden
    expect(resumes - r2).toBe(0);
    doc.hidden = false;
    winListeners.pageshow?.();
    expect(resumes - r2).toBe(1);
    doc.hidden = true;
    c.state = "closed";
    docListeners.visibilitychange?.();
    winListeners.pagehide?.();
    expect(suspends).toBe(4);
    delete (globalThis as { window?: unknown }).window;
    delete (globalThis as { document?: unknown }).document;
  });
});
