import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fadeInAt, holdFadeIn } from "../../apps/client/src/audio/musicFade";

/**
 * Story 9.9 re-review RR1-H1: the music's track change in REAL WebAudio (Chromium's OfflineAudioContext). A track
 * fades in, then at `now` (the offline render suspended there, as a frame would) the real `holdFadeIn` holds it up to
 * the bar line `t` and a fade-out ramps from there. The level just before and at the bar line must be the fade-in's own
 * level: no early drop (Chromium's `cancelAndHoldAtTime` adds no hold once the fade-in has finished) and no jump.
 * Needs Chromium + Playwright (pre-installed in the cloud sessions); without them the test is skipped.
 */
type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(): Promise<Page>; close(): Promise<void> };
type Page = { evaluate<T>(src: string): Promise<T> };

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}
let browser: Browser | null = null;
let page: Page | null = null;

beforeAll(async () => {
  if (!pw) return;
  try {
    browser = await pw.chromium.launch();
    page = await browser.newPage();
  } catch {
    browser = null;
    page = null;
  }
}, 30_000);
afterAll(async () => {
  await browser?.close();
});

interface Case {
  name: string;
  from: number;
  to: number;
  now: number;
  t: number;
}
const CASES: Case[] = [
  { name: "fade-in finished long before the bar line", from: 0.1, to: 0.6, now: 1.7, t: 2 },
  { name: "fade-in finished just before the bar line", from: 0.1, to: 1.9, now: 1.92, t: 2 },
  { name: "mid-ramp", from: 0.1, to: 3, now: 1.7, t: 2 },
  { name: "the fade starts ahead of now (RR1-N1)", from: 1.8, to: 3.8, now: 1.6, t: 2 },
];
const SR = 8000;
const FADE_OUT_S = 1;

/** Renders one case in the page; returns the levels at t − 20 ms, t − 1 ms, t, and half-way down the fade-out. */
function probe(c: Case): string {
  return `(async () => {
    const fadeInAt = ${fadeInAt.toString()};
    const holdFadeIn = ${holdFadeIn.toString()};
    const c = ${JSON.stringify(c)};
    const ctx = new OfflineAudioContext(1, ${SR} * (c.t + ${FADE_OUT_S} + 0.5), ${SR});
    const src = ctx.createConstantSource();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.setValueAtTime(0.0001, c.from);
    g.gain.linearRampToValueAtTime(1, c.to);
    src.connect(g).connect(ctx.destination);
    src.start(0);
    ctx.suspend(c.now).then(() => {
      holdFadeIn(g.gain, c.t, ctx.currentTime, c.from, c.to);
      g.gain.linearRampToValueAtTime(0.0001, c.t + ${FADE_OUT_S});
      ctx.resume();
    });
    const out = (await ctx.startRendering()).getChannelData(0);
    const at = (s) => out[Math.round(s * ${SR})];
    return JSON.stringify({ now: at(c.now + 0.01), before: at(c.t - 0.02), justBefore: at(c.t - 0.001), bar: at(c.t), half: at(c.t + ${FADE_OUT_S} / 2) });
  })()`;
}

describe("Story 9.9 RR1-H1: track changes in real WebAudio", () => {
  for (const c of CASES) {
    it(`${c.name}: the level holds the fade-in's line up to the bar line, then ramps down`, async (ctx) => {
      if (!page) ctx.skip();
      const r = JSON.parse(await (page as Page).evaluate<string>(probe(c))) as Record<string, number>;
      const want = (s: number) => fadeInAt(s, c.from, c.to);
      expect(r.now).toBeCloseTo(want(c.now + 0.01), 2);
      expect(r.before).toBeCloseTo(want(c.t - 0.02), 2);
      expect(r.justBefore).toBeCloseTo(want(c.t - 0.001), 2);
      expect(r.bar).toBeCloseTo(want(c.t), 2);
      expect(r.half).toBeCloseTo((want(c.t) + 0.0001) / 2, 2); // linear down from the held level
    });
  }
});
