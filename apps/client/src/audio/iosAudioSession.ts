/**
 * Story 9.8a: game sound plays on an iPhone with the ring/silent switch on. WebKit counts Web Audio as
 * "ambient" sound, which the switch mutes. Two fixes, both made inside the user's tap (`unlockAudio`):
 * - `navigator.audioSession.type = "playback"` (Safari 17+), when the API exists;
 * - on iOS only, a looping silent `<audio playsinline>` made in code, which makes WebKit treat the
 *   page's sound as media (older iOS; harmless with the API). Not on desktop or Android: there the
 *   switch does not exist and a playing element would show a "playing" tab icon or media notification.
 * The element is created once, has no media-session metadata, pauses while the tab is hidden (the
 * lock screen, an app switch) and plays again on return or on the next tap. It is silent, so the
 * volume settings still silence everything. Every API is guarded: a missing one is a no-op (NR-2).
 */

type AudioSessionNav = Navigator & { audioSession?: { type: string } };

export interface IosAudioDeps {
  nav: AudioSessionNav | undefined;
  doc: Document | undefined;
  /**
   * Makes the silent clip's URL: a data: WAV, and a maker for the blob: URL fallback (review N2: made only when the
   * data: URL is refused; "" when blob URLs are missing).
   */
  silentUrls?: () => SilentUrls;
}

let el: HTMLAudioElement | null = null;
interface SilentUrls {
  data: string;
  blob: () => string;
}
let urls: SilentUrls | null = null;
/** The blob: URL once made (review N2: revoked when the helper is reset). */
let blobUrl = "";
let listening = false;
let deps: IosAudioDeps | null = null;

/** iPhone / iPod / iPad (iPadOS reports a Mac with touch). */
export function isIosLike(nav: Navigator | undefined): boolean {
  if (!nav) return false;
  const ua = nav.userAgent ?? "";
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return /Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1;
}

/** 0.5 s of 8-bit mono silence at 8 kHz as a WAV (about 4 KB, made once). */
function makeSilentUrls(): SilentUrls {
  const n = 4000;
  const rate = 8000;
  const b = new Uint8Array(44 + n);
  const v = new DataView(b.buffer);
  const w = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i);
  };
  w(0, "RIFF");
  v.setUint32(4, 36 + n, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, "data");
  v.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = "";
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i] as number);
  const blob = (): string => {
    try {
      return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
    } catch {
      return ""; // no blob URLs: the data: URL alone
    }
  };
  return { data: "data:audio/wav;base64," + btoa(bin), blob };
}

function play(): void {
  const a = el;
  if (!a || !a.paused) return;
  try {
    const p = a.play();
    if (p && typeof p.catch === "function") {
      p.catch((e: unknown) => {
        // data: refused (some WebKit builds): try the blob: URL once, then give up quietly. Review M1: only for an
        // unsupported source, never for AbortError (a pause() while hidden) or NotAllowedError (no gesture), and
        // never while hidden.
        if ((e as { name?: string } | null)?.name !== "NotSupportedError" || deps?.doc?.hidden) return;
        if (!el || !urls || blobUrl) return; // the blob: URL is tried once
        blobUrl = urls.blob();
        if (blobUrl) {
          el.src = blobUrl;
          void el.play()?.catch(() => {});
        }
      });
    }
  } catch {
    /* the silent element is only a helper */
  }
}

function onVisibility(): void {
  const d = deps?.doc;
  if (!el || !d) return;
  if (d.hidden) el.pause();
  else play();
}

/**
 * Call synchronously inside every user gesture, before the AudioContext is created or resumed.
 * Idempotent: the session type is set once, the element is made once and only played while paused.
 */
export function primeIosAudioSession(d: IosAudioDeps = defaultDeps()): void {
  deps = d;
  const { nav, doc } = d;
  try {
    if (nav?.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback";
  } catch {
    /* read-only or throwing in some builds */
  }
  if (!doc || !isIosLike(nav)) return;
  try {
    if (!el) {
      urls = (d.silentUrls ?? makeSilentUrls)();
      el = doc.createElement("audio");
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");
      el.loop = true;
      el.preload = "auto";
      el.src = urls.data;
    }
    if (!listening) {
      doc.addEventListener("visibilitychange", onVisibility);
      listening = true;
    }
    if (!doc.hidden) play();
  } catch {
    /* the silent element is only a helper */
  }
}

/** Review N1: the real navigator / document, made once (no object per tap). */
let realDeps: IosAudioDeps | null = null;
function defaultDeps(): IosAudioDeps {
  realDeps ??= {
    nav: typeof navigator !== "undefined" ? (navigator as AudioSessionNav) : undefined,
    doc: typeof document !== "undefined" ? document : undefined,
  };
  return realDeps;
}

/** Tests only: forget the element and the listener. */
export function resetIosAudioSessionForTest(): void {
  if (listening) deps?.doc?.removeEventListener("visibilitychange", onVisibility);
  el = null;
  urls = null;
  if (blobUrl) {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      /* fake URLs in tests */
    }
  }
  blobUrl = "";
  realDeps = null;
  listening = false;
  deps = null;
}

/** Tests / debug: whether the silent helper exists and is playing. */
export function iosSilentHelperPlaying(): boolean {
  return el !== null && !el.paused;
}
