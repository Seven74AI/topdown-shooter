import { afterEach, describe, expect, it } from "vitest";
import { iosSilentHelperPlaying, isIosLike, primeIosAudioSession, resetIosAudioSessionForTest, type IosAudioDeps } from "./iosAudioSession";

/** Story 9.8a: the iPhone silent-switch unlock, with fake navigator / document / <audio>. */
class FakeAudio {
  paused = true;
  plays = 0;
  pauses = 0;
  loop = false;
  preload = "";
  src = "";
  attrs: Record<string, string> = {};
  refuse = false;
  /** The DOMException name play() rejects with while `refuse` (default: an unsupported source). */
  refuseWith = "NotSupportedError";
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  play() {
    this.plays++;
    if (this.refuse) return Promise.reject(Object.assign(new Error(this.refuseWith), { name: this.refuseWith }));
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.pauses++;
    this.paused = true;
  }
}

function fakeDoc() {
  const listeners: Array<() => void> = [];
  const made: FakeAudio[] = [];
  const doc = {
    hidden: false,
    createElement: (tag: string) => {
      expect(tag).toBe("audio");
      const a = new FakeAudio();
      made.push(a);
      return a;
    },
    addEventListener: (ev: string, fn: () => void) => {
      if (ev === "visibilitychange") listeners.push(fn);
    },
    removeEventListener: (_ev: string, fn: () => void) => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  const setHidden = (h: boolean) => {
    doc.hidden = h;
    for (const l of listeners) l();
  };
  return { doc: doc as unknown as Document, made, listeners, setHidden };
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";
let blobsMade = 0;
const urls = () => ({
  data: "data:audio/wav;base64,AAAA",
  blob: () => {
    blobsMade++;
    return "blob:silent";
  },
});

function deps(ua: string, withSession: boolean, d = fakeDoc()): { deps: IosAudioDeps; d: ReturnType<typeof fakeDoc>; session: { type: string } | undefined } {
  const session = withSession ? { type: "auto" } : undefined;
  const nav = { userAgent: ua, maxTouchPoints: 5, audioSession: session } as unknown as Navigator;
  return { deps: { nav, doc: d.doc, silentUrls: urls }, d, session };
}

afterEach(() => {
  resetIosAudioSessionForTest();
  blobsMade = 0;
});

describe("primeIosAudioSession", () => {
  it("sets audioSession.type to playback when present, and skips quietly when absent", () => {
    const a = deps(DESKTOP, true);
    primeIosAudioSession(a.deps);
    expect(a.session?.type).toBe("playback");
    expect(a.d.made.length, "no helper element off iOS").toBe(0);
    resetIosAudioSessionForTest();
    const b = deps(DESKTOP, false);
    expect(() => primeIosAudioSession(b.deps)).not.toThrow();
    expect(() => primeIosAudioSession({ nav: undefined, doc: undefined })).not.toThrow();
  });

  it("on iOS: one silent looping playsinline element, started in the first gesture, never re-made (idempotent)", () => {
    const a = deps(IPHONE, false);
    primeIosAudioSession(a.deps);
    expect(a.d.made.length).toBe(1);
    const el = a.d.made[0] as FakeAudio;
    expect(el.loop).toBe(true);
    expect(el.attrs.playsinline).toBe("");
    expect(el.src.startsWith("data:audio/wav")).toBe(true);
    expect(el.plays).toBe(1);
    expect(iosSilentHelperPlaying()).toBe(true);
    for (let i = 0; i < 20; i++) primeIosAudioSession(a.deps);
    expect(a.d.made.length).toBe(1);
    expect(el.plays, "already playing: no new play() per tap").toBe(1);
    expect(a.d.listeners.length, "one visibility listener").toBe(1);
    expect(blobsMade, "review N2: no blob URL unless the data: URL is refused").toBe(0);
  });

  it("pauses while the tab is hidden, plays again on return; a tap while hidden does not start it", () => {
    const a = deps(IPHONE, true);
    primeIosAudioSession(a.deps);
    const el = a.d.made[0] as FakeAudio;
    a.d.setHidden(true);
    expect(el.paused).toBe(true);
    primeIosAudioSession(a.deps);
    expect(el.paused, "hidden: stays paused").toBe(true);
    a.d.setHidden(false);
    expect(el.paused).toBe(false);
    expect(el.plays).toBe(2);
  });

  it("an interrupted element (iOS paused it) plays again on the next gesture", () => {
    const a = deps(IPHONE, false);
    primeIosAudioSession(a.deps);
    const el = a.d.made[0] as FakeAudio;
    el.paused = true; // a call / Siri stopped it
    primeIosAudioSession(a.deps);
    expect(el.paused).toBe(false);
    expect(el.plays).toBe(2);
  });

  it("falls back to the blob: URL once when the data: URL is refused", async () => {
    const a = deps(IPHONE, false);
    const d = a.d;
    const orig = d.doc.createElement.bind(d.doc);
    (d.doc as unknown as { createElement: (t: string) => FakeAudio }).createElement = (t: string) => {
      const el = orig(t) as unknown as FakeAudio;
      el.refuse = true;
      return el;
    };
    primeIosAudioSession(a.deps);
    await Promise.resolve();
    await Promise.resolve();
    const el = d.made[0] as FakeAudio;
    expect(el.src).toBe("blob:silent");
    expect(el.plays).toBe(2);
    expect(blobsMade).toBe(1);
    primeIosAudioSession(a.deps); // refused again: the blob is tried once, never re-made
    await Promise.resolve();
    await Promise.resolve();
    expect(blobsMade).toBe(1);
  });

  it("review M1: AbortError (paused while hidden) and NotAllowedError (no gesture) never swap to the blob or play hidden", async () => {
    for (const name of ["AbortError", "NotAllowedError"]) {
      resetIosAudioSessionForTest();
      const a = deps(IPHONE, false);
      const orig = a.d.doc.createElement.bind(a.d.doc);
      (a.d.doc as unknown as { createElement: (t: string) => FakeAudio }).createElement = (t: string) => {
        const el = orig(t) as unknown as FakeAudio;
        el.refuse = true;
        el.refuseWith = name;
        return el;
      };
      primeIosAudioSession(a.deps);
      a.d.setHidden(true); // the pending play() is rejected after the tab went hidden
      await Promise.resolve();
      await Promise.resolve();
      const el = a.d.made[0] as FakeAudio;
      expect(el.src.startsWith("data:"), name).toBe(true);
      expect(el.plays, name).toBe(1);
      expect(el.paused, name).toBe(true);
      a.d.setHidden(false); // back: one non-gesture play, rejected, still no swap
      await Promise.resolve();
      await Promise.resolve();
      expect(el.src.startsWith("data:"), name).toBe(true);
      expect(el.plays, name).toBe(2);
    }
  });

  it("a NotSupportedError while hidden does not swap either", async () => {
    const a = deps(IPHONE, false);
    const orig = a.d.doc.createElement.bind(a.d.doc);
    (a.d.doc as unknown as { createElement: (t: string) => FakeAudio }).createElement = (t: string) => {
      const el = orig(t) as unknown as FakeAudio;
      el.refuse = true;
      return el;
    };
    primeIosAudioSession(a.deps);
    a.d.setHidden(true);
    await Promise.resolve();
    await Promise.resolve();
    const el = a.d.made[0] as FakeAudio;
    expect(el.src.startsWith("data:")).toBe(true);
    expect(el.plays).toBe(1);
  });

  it("detects iPhone and iPadOS (Mac with touch), not desktop Mac or Android", () => {
    const n = (ua: string, tp: number) => ({ userAgent: ua, maxTouchPoints: tp }) as unknown as Navigator;
    expect(isIosLike(n(IPHONE, 5))).toBe(true);
    expect(isIosLike(n("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", 5))).toBe(true);
    expect(isIosLike(n("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", 0))).toBe(false);
    expect(isIosLike(n("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126 Mobile", 5))).toBe(false);
    expect(isIosLike(undefined)).toBe(false);
  });
});
