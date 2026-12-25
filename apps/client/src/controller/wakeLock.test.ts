import { describe, expect, it, vi } from "vitest";
import { keepAwake } from "./wakeLock";

function fakeDoc() {
  const on = new Set<() => void>();
  return { hidden: false, addEventListener: (_: string, f: () => void) => void on.add(f), removeEventListener: (_: string, f: () => void) => void on.delete(f), fire: () => on.forEach((f) => f()), on };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("keepAwake (Story 16.3, AC 8)", () => {
  it("holds a lock, asks again when the page shows, and lets go", async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    const doc = fakeDoc();
    const stop = keepAwake({ wakeLock: { request }, doc: doc as never });
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    doc.hidden = true;
    doc.fire();
    expect(request).toHaveBeenCalledTimes(1);
    doc.hidden = false;
    doc.fire();
    await settle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledTimes(1); // the old one
    stop();
    expect(release).toHaveBeenCalledTimes(2);
    expect(doc.on.size).toBe(0);
  });

  it("a lock that arrives after the stop is let go at once", async () => {
    const release = vi.fn(async () => {});
    keepAwake({ wakeLock: { request: async () => ({ release }) }, doc: fakeDoc() as never })();
    await settle();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("no such browser feature, a refusal and a throw: no error", async () => {
    keepAwake({ doc: fakeDoc() as never })();
    keepAwake({})();
    keepAwake({ wakeLock: { request: () => Promise.reject(new Error("NotAllowedError")) }, doc: fakeDoc() as never })();
    keepAwake({
      wakeLock: {
        request: () => {
          throw new Error("no");
        },
      },
    })();
    await settle();
  });
});
