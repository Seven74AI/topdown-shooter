/**
 * Story 9.23 (item 6): a background image download that fails only when it stops moving, not on a fixed clock.
 *
 * The street props and FX atlases used a 12 s XHR timeout. On Slow 4G every one of them (0.1–1.1 MB, ~4.5 MB in all,
 * sharing the line) takes longer than that, so the XHR timed out, Phaser's loader retried it from zero
 * (`loaderMaxRetries` 2) and the first copy was thrown away: every image came down twice. Now the loader gets no XHR
 * timeout and this watch fails a download only when:
 * - no byte has come for `firstByteMs` (a request queued behind others, or a server that never answers);
 * - bytes stopped coming for `stallMs` after they started (a hung connection);
 * - it was all downloaded `decodeMs` ago and still hasn't landed (an image that doesn't decode);
 * - `maxMs` passed in all (a trickle that would never finish in a run's time).
 * A failure ends the request without a retry (the loader is told, so its queue moves on) and calls `fail`. The watch
 * runs on page timers, so it still settles when the Boot scene (whose loader's listeners go with it) is gone.
 */

/** The parts of Phaser's loader `File` the watch reads (Phaser 4 `Loader.File`). */
export interface DownloadFile {
  readonly key?: string;
  /** Bytes in so far (−1 before the first progress event; Phaser sets them from the XHR's progress events). */
  readonly bytesLoaded: number;
  readonly bytesTotal: number;
  xhrLoader?: { abort(): void } | null;
  retryAttempts?: number;
  onError?: () => void;
}

export interface DownloadTimes {
  readonly firstByteMs: number;
  readonly stallMs: number;
  readonly decodeMs: number;
  readonly maxMs: number;
}

/** The watch's limits (see above). */
export const DOWNLOAD_TIMES: DownloadTimes = { firstByteMs: 45_000, stallMs: 12_000, decodeMs: 8_000, maxMs: 240_000 };
/** How often the watch looks (ms). */
export const DOWNLOAD_TICK_MS = 1_000;

/** What the watch remembers between looks. */
export interface DownloadProgress {
  startMs: number;
  bytes: number;
  movedMs: number;
  doneMs: number;
}

export function newDownloadProgress(nowMs: number): DownloadProgress {
  return { startMs: nowMs, bytes: -1, movedMs: nowMs, doneMs: -1 };
}

/**
 * One look at `bytes` of `total` (−1 / 0 when unknown) at `nowMs`: updates `p`, true when the download has failed by
 * the rules above. Pure.
 */
export function downloadFailed(p: DownloadProgress, bytes: number, total: number, nowMs: number, t: DownloadTimes = DOWNLOAD_TIMES): boolean {
  if (bytes > p.bytes) {
    p.bytes = bytes;
    p.movedMs = nowMs;
  }
  if (p.doneMs < 0 && total > 0 && p.bytes >= total) p.doneMs = nowMs;
  if (nowMs - p.startMs >= t.maxMs) return true;
  if (p.doneMs >= 0) return nowMs - p.doneMs >= t.decodeMs;
  if (p.bytes <= 0) return nowMs - p.startMs >= t.firstByteMs;
  return nowMs - p.movedMs >= t.stallMs;
}

/** The loader's file for `key`, if it is queued or in flight (Phaser 4 `LoaderPlugin.list` / `inflight`). */
export function loaderFile(load: unknown, key: string): DownloadFile | undefined {
  const l = load as { list?: { entries?: DownloadFile[] }; inflight?: { entries?: DownloadFile[] } } | null;
  for (const set of [l?.list?.entries, l?.inflight?.entries]) {
    if (!Array.isArray(set)) continue;
    for (const f of set) if (f && f.key === key) return f;
  }
  return undefined;
}

/** Ends `file`'s request without a retry and tells its loader (it reports a load error and moves on). */
export function endDownload(file: DownloadFile | undefined): void {
  if (!file) return;
  file.retryAttempts = 0;
  const xhr = file.xhrLoader;
  try {
    xhr?.abort();
  } catch {
    // an aborted or finished request: nothing to end
  }
  if (xhr) file.onError?.();
}

/**
 * Watches `file` (null: not reachable, e.g. a test scene: only the time rules apply) until `settled()` says the
 * download is decided; on a failure ends it (`endDownload`) and calls `fail`. Timers: page `setTimeout`.
 */
export function watchDownload(file: DownloadFile | undefined, settled: () => boolean, fail: () => void, t: DownloadTimes = DOWNLOAD_TIMES, now: () => number = () => performance.now()): void {
  const p = newDownloadProgress(now());
  const look = (): void => {
    if (settled()) return;
    if (downloadFailed(p, file ? file.bytesLoaded : -1, file ? file.bytesTotal : 0, now(), t)) {
      endDownload(file);
      fail();
      return;
    }
    setTimeout(look, DOWNLOAD_TICK_MS);
  };
  setTimeout(look, DOWNLOAD_TICK_MS);
}
