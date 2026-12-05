import { beforeEach, describe, expect, it } from "vitest";
import { CLIP_URLS } from "./clipUrls";
import { AMBIENCE_CLIP_IDS } from "./ambience";
import { RECORDED_CLIP_IDS } from "./recordedSfx";
import { MUSIC_CLIP_IDS } from "./music";
import { clipState, clipsSettled, decodeClip, getClip, loadClips, loopBounds, resetClipsForTests, type ClipDeps } from "./clipLoader";

/** Story 9.8 (AC 6, 9): the clip loader shared with 9.10, the shipped files and their budget. */

const fakeBuffer = (samples: number[], rate = 10) => {
  const d = Float32Array.from(samples);
  return { getChannelData: () => d, length: d.length, sampleRate: rate, duration: d.length / rate } as unknown as AudioBuffer;
};

function deps(over: Partial<{ status: Record<string, "ok" | "404" | "bad" | "throw"> }> = {}) {
  const calls: string[] = [];
  const d: ClipDeps = {
    fetch: async (url) => {
      calls.push(url);
      const id = [...CLIP_URLS].find(([, u]) => u === url)?.[0] ?? "";
      const st = over.status?.[id] ?? "ok";
      if (st === "throw") throw new Error("offline");
      return { ok: st !== "404", arrayBuffer: async () => new TextEncoder().encode(st === "bad" ? "bad" : id).buffer as ArrayBuffer };
    },
    decode: async (data) => {
      if (new TextDecoder().decode(data) === "bad") throw new Error("EncodingError");
      return fakeBuffer([0, 0, 0.5, -0.4, 0.3, 0]);
    },
  };
  return { d, calls };
}
const ctx = {} as BaseAudioContext;

beforeEach(() => resetClipsForTests());

describe("clipLoader", () => {
  it("knows every clip the ambience (9.8), the recorded cues (9.10) and the music (9.9) ask for, and nothing unused", () => {
    const asked = new Set<string>([...AMBIENCE_CLIP_IDS, ...RECORDED_CLIP_IDS, ...MUSIC_CLIP_IDS]);
    for (const id of asked) expect(CLIP_URLS.has(id), id).toBe(true);
    expect([...CLIP_URLS.keys()].filter((id) => !asked.has(id))).toEqual([]);
  });

  it("fetches and decodes once; the loop runs between the first and last non-silent samples", async () => {
    const { d, calls } = deps();
    expect(clipState("amb_evening")).toBe("absent");
    const p = loadClips(ctx, ["amb_evening", "rain_heavy"], d);
    expect(clipState("amb_evening")).toBe("loading"); // set at once (the URL table loads with import())
    expect(clipsSettled(["amb_evening", "rain_heavy"])).toBe(false);
    await p;
    expect(clipsSettled(["amb_evening", "rain_heavy"])).toBe(true);
    expect(clipState("amb_evening")).toBe("ready");
    expect(getClip("amb_evening")).toMatchObject({ loopStart: 0.2, loopEnd: 0.5 });
    await loadClips(ctx, ["amb_evening", "rain_heavy"], d); // asked again (a restart): nothing fetched
    expect(calls).toHaveLength(2);
  });

  it("a 404, a network error, a decode error or an unknown id: 'failed', null, and the promise still resolves", async () => {
    const { d } = deps({ status: { amb_panic: "404", amb_ruins: "throw", amb_embers: "bad" } });
    await expect(loadClips(ctx, ["amb_panic", "amb_ruins", "amb_embers", "no_such_clip", "amb_collapse"], d)).resolves.toBeUndefined();
    for (const id of ["amb_panic", "amb_ruins", "amb_embers", "no_such_clip"]) {
      expect(clipState(id), id).toBe("failed");
      expect(getClip(id), id).toBe(null);
    }
    expect(clipState("amb_collapse")).toBe("ready");
    expect(clipsSettled(["amb_panic", "amb_collapse"])).toBe(true);
  });

  it("loopBounds: an all-silent buffer loops whole", () => {
    expect(loopBounds(fakeBuffer([0, 0, 0, 0]))).toEqual({ loopStart: 0, loopEnd: 0.4 });
    expect(loopBounds(fakeBuffer([0.2, 0, 0, 0.1]))).toEqual({ loopStart: 0, loopEnd: 0.4 });
  });
});


describe("decodeClip (review M1)", () => {
  it("bad data (an HTML page served as 200): rejects once through the error callback, and the browser's own rejected promise gets a handler", async () => {
    const browserPromise = Promise.reject(new Error("EncodingError"));
    let handled = false;
    const realCatch = browserPromise.catch.bind(browserPromise);
    browserPromise.catch = ((f: (e: unknown) => unknown) => { handled = true; return realCatch(f); }) as typeof browserPromise.catch;
    const ctx = {
      decodeAudioData: (_d: ArrayBuffer, _ok: (b: AudioBuffer) => void, fail: (e: Error) => void) => {
        fail(new Error("EncodingError"));
        return browserPromise;
      },
    } as unknown as BaseAudioContext;
    await expect(decodeClip(ctx, new ArrayBuffer(4))).rejects.toThrow("EncodingError");
    expect(handled).toBe(true); // no unhandledrejection per bad clip
  });

  it("older Safari (callback form, no promise returned) still decodes", async () => {
    const buf = { duration: 1 } as AudioBuffer;
    const ctx = { decodeAudioData: (_d: ArrayBuffer, ok: (b: AudioBuffer) => void) => { ok(buf); return undefined; } } as unknown as BaseAudioContext;
    await expect(decodeClip(ctx, new ArrayBuffer(4))).resolves.toBe(buf);
  });
});
