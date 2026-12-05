/**
 * Story 9.8 (AC 6; shared with 9.10): the real CC0 recordings picked on the R1 page (docs/audio/audio-decisions.md),
 * shipped as hashed static assets (`./clips/`, MP3 mono: one format Safari decodes; built offline by
 * `tools/audio/clips.py`, credits in `./clips/clips.json` and docs/audio/audio-spec.md).
 *
 * Nothing here runs at page load: the URL table (`clipUrls.ts`) is loaded with `import()` the first time `loadClips` runs
 * and no `modulepreload` names these files, so they stay out of 10.4's first-load list (B7). `loadClips` fetches and decodes them once per page, after the game starts (the first
 * sound player that runs asks for its clips). A clip that is missing, fails to fetch or fails to decode is marked
 * "failed" and its caller keeps today's procedural sound: never silence, never an exception.
 */
/** The id → URL table, loaded once with `import()` (never in the first load). */
let urlTable: Promise<ReadonlyMap<string, string>> | null = null;
function clipUrls(): Promise<ReadonlyMap<string, string>> {
  urlTable ??= import("./clipUrls").then((m) => m.CLIP_URLS, () => new Map<string, string>());
  return urlTable;
}

export type ClipState = "absent" | "loading" | "ready" | "failed";

export interface LoadedClip {
  readonly buffer: AudioBuffer;
  /** Seconds of the first / after the last non-silent sample (MP3 encoder padding): a seamless loop runs between them. */
  readonly loopStart: number;
  readonly loopEnd: number;
}

interface Entry {
  state: ClipState;
  clip: LoadedClip | null;
}
const entries = new Map<string, Entry>();

/** What `loadClips` needs from the page (fakes in tests). */
export interface ClipDeps {
  fetch(url: string): Promise<{ ok: boolean; arrayBuffer(): Promise<ArrayBuffer> }>;
  decode(data: ArrayBuffer): Promise<AudioBuffer>;
}

/** Below this, a sample counts as encoder padding (−80 dBFS). */
const SILENT = 1e-4;

/** The non-silent span of a decoded clip, in seconds. */
export function loopBounds(b: Pick<AudioBuffer, "getChannelData" | "length" | "sampleRate">): { loopStart: number; loopEnd: number } {
  const d = b.getChannelData(0);
  let s = 0;
  let e = b.length - 1;
  while (s < b.length && Math.abs(d[s] as number) < SILENT) s++;
  while (e > s && Math.abs(d[e] as number) < SILENT) e--;
  if (s >= b.length) return { loopStart: 0, loopEnd: b.length / b.sampleRate };
  return { loopStart: s / b.sampleRate, loopEnd: (e + 1) / b.sampleRate };
}

function defaultDeps(ctx: BaseAudioContext): ClipDeps {
  return {
    fetch: (url) => fetch(url),
    decode: (data) => decodeClip(ctx, data),
  };
}

/**
 * Decodes with the callback form (older Safari has no promise-returning decodeAudioData). Newer browsers also
 * return a promise that rejects on bad data (an HTML page served as 200): it is caught here, the error callback
 * already settled ours, so a bad clip is no unhandled rejection.
 */
export function decodeClip(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((res, rej) => {
    const p = ctx.decodeAudioData(data, res, rej) as Promise<AudioBuffer> | undefined;
    if (p && typeof p.catch === "function") p.catch(() => {});
  });
}

async function loadOne(id: string, deps: ClipDeps, e: Entry): Promise<void> {
  try {
    const url = (await clipUrls()).get(id);
    if (!url) throw new Error("no such clip");
    const r = await deps.fetch(url);
    if (!r.ok) throw new Error("fetch failed");
    const buffer = await deps.decode(await r.arrayBuffer());
    e.clip = { buffer, ...loopBounds(buffer) };
    e.state = "ready";
  } catch {
    e.clip = null;
    e.state = "failed"; // the caller keeps its procedural sound
  }
}

/**
 * Fetches and decodes `ids` once per page (a second call for a clip already loading, loaded or failed does nothing).
 * Resolves when every asked clip has settled; never rejects.
 */
export function loadClips(ctx: BaseAudioContext, ids: readonly string[], deps: ClipDeps = defaultDeps(ctx)): Promise<void> {
  const work: Promise<void>[] = [];
  for (const id of ids) {
    if (entries.has(id)) continue;
    const e: Entry = { state: "loading", clip: null };
    entries.set(id, e);
    work.push(loadOne(id, deps, e));
  }
  return Promise.all(work).then(() => undefined);
}

export function clipState(id: string): ClipState {
  return entries.get(id)?.state ?? "absent";
}

/** The decoded clip, or null while absent / loading / failed. */
export function getClip(id: string): LoadedClip | null {
  return entries.get(id)?.clip ?? null;
}

/** Every one of `ids` is ready or failed (allocation-free: called per frame). */
export function clipsSettled(ids: readonly string[]): boolean {
  for (let i = 0; i < ids.length; i++) {
    const st = entries.get(ids[i] as string)?.state;
    if (st !== "ready" && st !== "failed") return false;
  }
  return true;
}

/** Tests: forget every clip. */
export function resetClipsForTests(): void {
  entries.clear();
}
