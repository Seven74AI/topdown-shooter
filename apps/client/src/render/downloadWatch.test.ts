import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNLOAD_TICK_MS, DOWNLOAD_TIMES, type DownloadFile, downloadFailed, endDownload, loaderFile, newDownloadProgress, watchDownload } from "./downloadWatch";

/** Slow 4G as DevTools throttles it: ~50 KB/s shared by the background images. */
const SLOW_4G_BPS = 50_000;

describe("Story 9.23 item 6: a background download fails when it stops moving, not on a fixed clock", () => {
  it("a 1.1 MB atlas sharing Slow 4G with four others (≈ 2 min) is never failed while bytes keep coming", () => {
    const total = 1_098_370; // fire.webp
    const p = newDownloadProgress(0);
    let failed = false;
    for (let t = 1000; t * (SLOW_4G_BPS / 5) / 1000 < total; t += 1000) failed ||= downloadFailed(p, Math.floor((t * (SLOW_4G_BPS / 5)) / 1000), total, t);
    expect(failed).toBe(false);
  });

  it("fails a request that never gets a byte only after firstByteMs (a request queued behind others is waited for)", () => {
    const p = newDownloadProgress(0);
    expect(downloadFailed(p, -1, 0, 12_000)).toBe(false); // the old 12 s timeout would have retried it here
    expect(downloadFailed(p, -1, 0, DOWNLOAD_TIMES.firstByteMs - 1)).toBe(false);
    expect(downloadFailed(p, -1, 0, DOWNLOAD_TIMES.firstByteMs)).toBe(true);
  });

  it("fails a download whose bytes stopped for stallMs", () => {
    const p = newDownloadProgress(0);
    expect(downloadFailed(p, 1000, 500_000, 20_000)).toBe(false);
    expect(downloadFailed(p, 1000, 500_000, 20_000 + DOWNLOAD_TIMES.stallMs - 1)).toBe(false);
    expect(downloadFailed(p, 1000, 500_000, 20_000 + DOWNLOAD_TIMES.stallMs)).toBe(true);
  });

  it("fails a downloaded image that hasn't landed decodeMs later (it doesn't decode)", () => {
    const p = newDownloadProgress(0);
    expect(downloadFailed(p, 500, 500, 30_000)).toBe(false);
    expect(downloadFailed(p, 500, 500, 30_000 + DOWNLOAD_TIMES.decodeMs - 1)).toBe(false);
    expect(downloadFailed(p, 500, 500, 30_000 + DOWNLOAD_TIMES.decodeMs)).toBe(true);
  });

  it("fails a trickle after maxMs in all", () => {
    const p = newDownloadProgress(0);
    let t = 0;
    let failed = false;
    while (!failed && t < 400_000) {
      t += 1000;
      failed = downloadFailed(p, t, 10_000_000, t);
    }
    expect(t).toBe(DOWNLOAD_TIMES.maxMs);
  });

  it("ending a download aborts its request with no retry and tells the loader (once)", () => {
    const abort = vi.fn();
    const onError = vi.fn();
    const f: DownloadFile = { key: "k", bytesLoaded: 10, bytesTotal: 100, xhrLoader: { abort }, retryAttempts: 2, onError };
    endDownload(f);
    expect(f.retryAttempts).toBe(0);
    expect(abort).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
    // a file between requests (no XHR) is only kept from retrying
    const g: DownloadFile = { key: "g", bytesLoaded: -1, bytesTotal: 0, xhrLoader: null, retryAttempts: 2, onError };
    endDownload(g);
    expect(g.retryAttempts).toBe(0);
    expect(onError).toHaveBeenCalledTimes(1);
    endDownload(undefined);
  });

  it("finds the loader's file by key in its queue or in flight", () => {
    const a = { key: "a", bytesLoaded: -1, bytesTotal: 0 };
    const b = { key: "b", bytesLoaded: -1, bytesTotal: 0 };
    expect(loaderFile({ list: { entries: [a] }, inflight: { entries: [b] } }, "a")).toBe(a);
    expect(loaderFile({ list: { entries: [a] }, inflight: { entries: [b] } }, "b")).toBe(b);
    expect(loaderFile({ list: { entries: [a] } }, "c")).toBeUndefined();
    expect(loaderFile({}, "a")).toBeUndefined();
    expect(loaderFile(null, "a")).toBeUndefined();
  });

  describe("on page timers", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("follows a live file: a slow download lands untouched; a stalled one is ended and failed", () => {
      let now = 0;
      const clock = (): number => now;
      const step = (ms: number): void => {
        for (let i = 0; i < ms / DOWNLOAD_TICK_MS; i++) {
          now += DOWNLOAD_TICK_MS;
          vi.advanceTimersByTime(DOWNLOAD_TICK_MS);
        }
      };
      // slow: 300 KB at 10 KB/s, then it lands
      const slow = { key: "slow", bytesLoaded: -1, bytesTotal: 300_000, xhrLoader: { abort: vi.fn() }, onError: vi.fn() };
      let landed = false;
      const slowFail = vi.fn();
      watchDownload(slow, () => landed, slowFail, DOWNLOAD_TIMES, clock);
      for (let s = 0; s < 30; s++) {
        step(1000);
        slow.bytesLoaded = Math.min(300_000, (s + 1) * 10_000);
      }
      landed = true;
      step(60_000);
      expect(slowFail).not.toHaveBeenCalled();
      expect(slow.xhrLoader.abort).not.toHaveBeenCalled();
      // stalled at 40 %
      const stuck = { key: "stuck", bytesLoaded: -1, bytesTotal: 100_000, xhrLoader: { abort: vi.fn() }, onError: vi.fn(), retryAttempts: 2 };
      const stuckFail = vi.fn();
      watchDownload(stuck, () => false, stuckFail, DOWNLOAD_TIMES, clock);
      step(3000);
      stuck.bytesLoaded = 40_000;
      step(DOWNLOAD_TIMES.stallMs - 1000);
      expect(stuckFail).not.toHaveBeenCalled();
      step(2000);
      expect(stuckFail).toHaveBeenCalledTimes(1);
      expect(stuck.retryAttempts).toBe(0);
      expect(stuck.xhrLoader.abort).toHaveBeenCalledTimes(1);
      expect(stuck.onError).toHaveBeenCalledTimes(1);
      step(60_000);
      expect(stuckFail).toHaveBeenCalledTimes(1); // the watch stopped
    });
  });
});
