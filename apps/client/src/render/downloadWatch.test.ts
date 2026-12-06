import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOWNLOAD_TICK_MS, DOWNLOAD_TIMES, type DownloadFile, FILE_LOADING, downloadFailed, endDownload, loaderFile, newDownloadProgress, watchDownload } from "./downloadWatch";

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
    const f: DownloadFile = { key: "k", state: FILE_LOADING, bytesLoaded: 10, bytesTotal: 100, xhrLoader: { abort }, retryAttempts: 2, onError };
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

  it("review M1: a file whose bytes are already in (Phaser counted it loaded) is not reported to its loader again", () => {
    // Phaser's resetXHR clears the handlers but keeps `xhrLoader`; `onError` then would call loader.nextFile a 2nd time
    const abort = vi.fn();
    const onError = vi.fn();
    for (const state of [12, 14, 17]) {
      // FILE_LOADED, FILE_PROCESSING (decoding), FILE_COMPLETE
      const f: DownloadFile = { key: "k", state, bytesLoaded: 100, bytesTotal: 100, xhrLoader: { abort }, retryAttempts: 2, onError };
      endDownload(f);
      expect(f.retryAttempts).toBe(0);
    }
    expect(onError).not.toHaveBeenCalled();
    // in flight (FILE_LOADING): ended and told, once
    const g: DownloadFile = { key: "g", state: FILE_LOADING, bytesLoaded: 10, bytesTotal: 100, xhrLoader: { abort }, retryAttempts: 2, onError };
    endDownload(g);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("review L2: a retry that starts again from 0 bytes is a restart, not a stall", () => {
    const p = newDownloadProgress(0);
    for (let t = 1000; t <= 18_000; t += 1000) expect(downloadFailed(p, t * 50, 1_100_000, t)).toBe(false); // 900 KB at 18 s
    // the line drops; Phaser retries from 0; the retry moves slower than the old high-water mark for 20 s
    for (let t = 19_000; t <= 40_000; t += 1000) expect(downloadFailed(p, (t - 19_000) * 40, 1_100_000, t), `t ${t}`).toBe(false);
    // a retry that gets no byte at all is held to the first-byte rule from its own start
    const q = newDownloadProgress(0);
    expect(downloadFailed(q, 500_000, 1_000_000, 10_000)).toBe(false);
    expect(downloadFailed(q, -1, 0, 11_000)).toBe(false); // restarted (bytes reset)
    expect(downloadFailed(q, -1, 0, 11_000 + DOWNLOAD_TIMES.firstByteMs - 1000)).toBe(false);
    expect(downloadFailed(q, -1, 0, 11_000 + DOWNLOAD_TIMES.firstByteMs)).toBe(true);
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
      const stuck = { key: "stuck", state: FILE_LOADING, bytesLoaded: -1, bytesTotal: 100_000, xhrLoader: { abort: vi.fn() }, onError: vi.fn(), retryAttempts: 2 };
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

    it("review L1: a download whose size can't be read (no Content-Length) still counts its bytes and is not failed while moving", () => {
      let now = 0;
      const clock = (): number => now;
      const step = (): void => {
        now += DOWNLOAD_TICK_MS;
        vi.advanceTimersByTime(DOWNLOAD_TICK_MS);
      };
      // Phaser's own onProgress sets bytesLoaded only when lengthComputable: it stays −1 here
      const phaserProgress = vi.fn();
      const f: DownloadFile & { onProgress: (e: { loaded: number; total: number; lengthComputable: boolean }) => void } = { key: "chunked", state: FILE_LOADING, bytesLoaded: -1, bytesTotal: 0, xhrLoader: { abort: vi.fn() }, onError: vi.fn(), retryAttempts: 2, onProgress: phaserProgress };
      let landed = false;
      const fail = vi.fn();
      watchDownload(f, () => landed, fail, DOWNLOAD_TIMES, clock);
      for (let s = 0; s < 90; s++) {
        step();
        f.onProgress({ loaded: (s + 1) * 5_000, total: 0, lengthComputable: false }); // what the XHR delivers (bound at load)
      }
      expect(fail).not.toHaveBeenCalled(); // 90 s, still moving (the old rule failed it at firstByteMs)
      expect(phaserProgress).toHaveBeenCalledTimes(90); // Phaser's own handler still runs
      // then it stalls: failed after stallMs
      for (let s = 0; s < DOWNLOAD_TIMES.stallMs / 1000 + 1; s++) step();
      expect(fail).toHaveBeenCalledTimes(1);
      landed = true;
    });

    it("review L2: Phaser's retry (its `load` again, bytes from 0) is followed as a new attempt, not held to the old bytes", () => {
      let now = 0;
      const clock = (): number => now;
      const step = (): void => {
        now += DOWNLOAD_TICK_MS;
        vi.advanceTimersByTime(DOWNLOAD_TICK_MS);
      };
      const phaserLoad = vi.fn();
      const f: DownloadFile & { onProgress: (e: { loaded: number; total: number; lengthComputable: boolean }) => void; load: () => void } = { key: "retry", state: FILE_LOADING, bytesLoaded: -1, bytesTotal: 0, xhrLoader: { abort: vi.fn() }, onError: vi.fn(), retryAttempts: 2, onProgress: () => undefined, load: phaserLoad };
      const fail = vi.fn();
      watchDownload(f, () => false, fail, DOWNLOAD_TIMES, clock);
      f.load(); // the loader starts it
      for (let s = 0; s < 18; s++) {
        step();
        f.onProgress({ loaded: (s + 1) * 50_000, total: 1_100_000, lengthComputable: true });
      }
      f.load(); // a network error: Phaser retries from 0
      for (let s = 0; s < 3; s++) step(); // the retry's first bytes take 3 s
      for (let s = 0; s < 20; s++) {
        step();
        f.onProgress({ loaded: (s + 1) * 40_000, total: 1_100_000, lengthComputable: true }); // under the old 900 KB for 20 s
      }
      expect(phaserLoad).toHaveBeenCalledTimes(2); // Phaser's own load still ran each time
      expect(fail).not.toHaveBeenCalled();
      for (let s = 0; s < DOWNLOAD_TIMES.stallMs / 1000 + 1; s++) step();
      expect(fail).toHaveBeenCalledTimes(1); // and it still fails when the retry stalls
    });
  });
});
