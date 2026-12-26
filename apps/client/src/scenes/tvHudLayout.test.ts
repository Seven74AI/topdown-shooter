import { loadBalance } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { ScreenLayout } from "../render/split/screenLayout";
import { SplitMap } from "../render/split/splitMap";
import { DOWNED_ROW_TOP_M } from "../render/statusIconPlan";
import { OBJECTIVE_REWARD, OBJECTIVE_TITLE } from "./objectiveCue";
import { TWIST_TITLE } from "./twistCue";
import type { HudRect } from "./hudTopLayout";
import { BLOCK, TV, TvLayout, fitName, newTvShown, newTvTags, eased, overSurvivor, placeTag, tvUnit, type TvShown } from "./tvHudLayout";
import { SEAT, eventName, seatText, sentence, tvWaveBits } from "./tvHudModel";

const balance = loadBalance();
const SIZES = [[1280, 720], [1920, 1080], [3840, 2160], [1024, 768], [2560, 1080]] as const;
/** Oswald 600's widths (1/100 em), measured in Chromium. */
const CH: Record<string, number> = {"0":54,"1":38,"2":51,"3":51,"4":51,"5":50,"6":53,"7":43,"8":52,"9":53," ":25,"!":25,"$":49,"&":58,"'":16,",":23,"-":32,".":23,":":26,A:54,B:57,C:55,D:57,E:44,F:42,G:57,H:60,I:29,J:34,K:55,L:43,M:69,N:55,O:58,P:55,Q:58,R:58,S:50,T:44,U:58,V:52,W:70,X:51,Y:49,Z:43,a:45,b:49,c:46,d:49,e:46,f:31,g:49,h:49,i:26,j:26,k:49,l:26,m:74,n:49,o:47,p:49,q:49,r:37,s:41,t:34,u:49,v:41,w:59,x:43,y:44,z:38,"…":64,"·":21};
const wide = (s: string, px: number): number => {
  let w = 0;
  for (const c of s) {
    if (CH[c] === undefined) throw new Error(`no width for "${c}"`);
    w += CH[c];
  }
  return (w * px) / 100;
};
const LONG_NAME = "WWWWWWWWWWWWWWWW"; // 16 letters, the widest
const cross = (a: HudRect, b: HudRect): boolean => a.w > 0 && b.w > 0 && a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;

/** The attack's sign has a soft glow round its 20 × 16 inset face (`BossHud.drawTv`): the glow may touch. */
const solid = (i: number, r: HudRect, u: number): HudRect => (i === BLOCK.ATTACK && r.w > 0 ? { x: r.x + 20 * u, y: r.y + 16 * u, w: r.w - 40 * u, h: r.h - 32 * u } : r);

/** The longest things the game says, as `TvHud` measures them. */
const OBJECTIVES = Object.values(OBJECTIVE_TITLE).flatMap((t) => [`${t}: paused, 30 s left`, `${t}: hold it for 30 s`]).concat(Object.values(OBJECTIVE_REWARD));
const EVENTS = Object.entries(balance.events.banners).filter(([k]) => !/_(saved|lost)$/.test(k)).map(([, s]) => eventName(s));
const TWISTS = Object.values(TWIST_TITLE).map((t) => `Next: ${sentence(t)}`);

function shownFor(w: number, h: number, l: TvLayout, seats: number, o: Partial<TvShown> & { news?: readonly [string, string] }): TvShown {
  const u = tvUnit(w, h);
  const bits = { a: "", b: "", amber: false };
  tvWaveBits({ wave: 99, remaining: 999, buildSecs: -1, endless: true, voting: o.vote === true, extracting: false }, bits);
  l.w = w;
  l.h = h;
  l.u = u;
  const waveW = wide(bits.a + bits.b, TV.WAVE_PX) * u;
  const room = l.newsRoom(waveW + (2 * TV.WAVE_PAD + TV.WAVE_SEP) * u);
  // the chip's rule: smaller down to the smallest text, then cut
  const chip = (s: string): number => {
    if (s === "") return 0;
    const full = wide(s, TV.NEWS_PX) * u;
    if (full <= room) return full;
    const k = Math.max(TV.MIN_PX / TV.NEWS_PX, room / full);
    return wide(fitName(s, room / k, (t) => wide(t, TV.NEWS_PX) * u), TV.NEWS_PX) * u * k;
  };
  return { ...newTvShown(), seats, waveW, waveTail: true, newsL: chip(o.news?.[0] ?? ""), newsR: chip(o.news?.[1] ?? ""), ...o };
}

describe("Story 16.6 part B AC 2, 3: the TV's plates at every size", () => {
  it.each(SIZES)("%i × %i: one to four players, wave 99, long news, vote, boss, sign and toast: nothing overlaps, nothing off the screen", (w, h) => {
    const l = new TvLayout();
    const u = tvUnit(w, h);
    let seen = 0;
    const states: (Partial<TvShown> & { news?: readonly [string, string] })[] = [
      {}, { signW: TV.SIGN_MAX_W * u, signH: 210 * u, toastW: 600 * u }, { vote: true, toastW: 400 * u }, { boss: true }, { boss: true, attack: true, toastW: 500 * u }, { boss: true, arrival: true }, { cardH: 170 * u, toastW: 500 * u },
      ...[...EVENTS, ...TWISTS].flatMap((e) => [...OBJECTIVES, ...TWISTS].map((r) => ({ news: [e, r] as const }))),
    ];
    for (const seats of [0b1, 0b11, 0b111, 0b1111, 0b1010])
      for (const o of states) {
        const s = shownFor(w, h, l, seats, o);
        l.update(w, h, s);
        for (const [i, r] of l.rects.entries()) {
          if (r.w <= 0) continue;
          seen++;
          const say = `${seats} ${JSON.stringify(o)} block ${i}`;
          expect(r.x, say).toBeGreaterThanOrEqual(-1e-6);
          expect(r.y, say).toBeGreaterThanOrEqual(-1e-6);
          expect(r.x + r.w, say).toBeLessThanOrEqual(w + 1e-6);
          expect(r.y + r.h, say).toBeLessThanOrEqual(h + 1e-6);
          for (let j = i + 1; j < l.rects.length; j++) expect(cross(solid(i, r, u), solid(j, l.rects[j]!, u)), `${say} over ${j}`).toBe(false);
        }
        // the band at the edges: what always stands there
        for (const i of [BLOCK.WAVE, BLOCK.NEWS_L, BLOCK.NEWS_R, BLOCK.BOSS]) expect(l.rects[i]!.w > 0 ? l.rects[i]!.y + l.rects[i]!.h : 0).toBeLessThanOrEqual(107 * u + 1e-6);
        for (let i = 0; i < 4; i++) if (l.rects[i]!.w > 0) expect(l.rects[i]!.y).toBeGreaterThanOrEqual(h - 107 * u);
      }
    expect(seen).toBeGreaterThan(500);
  });

  it("the smallest text is 28 of 1080, the numbers 40 and more; the page's sizes at 1080p and 720p", () => {
    expect(tvUnit(1920, 1080)).toBe(1);
    expect(tvUnit(1280, 720)).toBeCloseTo(2 / 3);
    for (const [k, v] of Object.entries(TV)) if (/_PX$/.test(k)) expect(v, k).toBeGreaterThanOrEqual(28);
    expect(TV.WAVE_PX).toBeGreaterThanOrEqual(40);
  });

  it("a name of 16 letters is cut before its status, never under it", () => {
    const cut = fitName(LONG_NAME, TV.PW - 46 - wide(seatText(SEAT.LOST, 119), TV.MIN_PX) - 14, (s) => wide(s, 34));
    expect(cut).toMatch(/^W+…$/);
    expect(fitName("Bo", 200, (s) => wide(s, 34))).toBe("Bo");
  });
});

describe("Story 16.6 part B AC 3: survivors at every edge, views that split and join", () => {
  /** Four survivors walk round the map's edges at their own pace, two of them down. */
  it.each(SIZES)("%i × %i: a plate over a survivor, their ring, badge or name gives way; every name is whole and off the plates that stay", (w, h) => {
    const map = new SplitMap(new ScreenLayout(balance.controls.tv));
    const l = new TvLayout();
    const tags = newTvTags();
    const at = { x: 0, y: 0 };
    const u = tvUnit(w, h);
    const MW = 48;
    const MH = 32;
    const E = 0.35;
    const edge = (d: number): [number, number] => {
      const a = MW - 2 * E;
      const b = MH - 2 * E;
      let s = d % (2 * (a + b));
      if (s < a) return [E + s, E];
      if ((s -= a) < b) return [MW - E, E + s];
      if ((s -= b) < a) return [MW - E - s, MH - E];
      return [E, MH - E - (s - a)];
    };
    let gave = 0;
    let clear = 0;
    let below = 0;
    const counts = new Set<number>();
    const names = ["Bo", "Maximilian-Alex.", "Cy", "Diana"];
    map.downed = 0b0110;
    map.screenW = w;
    map.screenH = h;
    const states = [shownFor(w, h, l, 15, { news: ["Car alarm", OBJECTIVES[0]!] }), shownFor(w, h, l, 15, { boss: true, attack: true }), shownFor(w, h, l, 15, { vote: true })];
    for (let f = 0; f < 2600; f++) {
      for (let i = 0; i < 4; i++) {
        const [x, y] = edge(f * (0.1 + 0.03 * i) + i * 11);
        map.x[i] = x;
        map.y[i] = y;
        map.here[i] = 1;
      }
      map.layout.update(0.05, map.x, map.y, map.here, w / h, MW, MH, "diagonal");
      map.on = map.layout.count > 1;
      map.ppm = w / map.layout.widthM;
      counts.add(map.layout.count);
      l.update(w, h, states[f % 3]!);
      const ring = TV.RING_M * map.ppm;
      for (let i = 0; i < 4; i++) {
        const down = (map.downed & (1 << i)) !== 0;
        placeTag(l, map, i, wide(names[i]!, TV.TAG_PX) * u, down, 0.35 + DOWNED_ROW_TOP_M, tags[i]!, at);
      }
      for (const [i, t] of tags.entries()) {
        const say = `frame ${f} slot ${i} at ${map.x[i]!.toFixed(1)}, ${map.y[i]!.toFixed(1)}`;
        expect(t.x - t.halfW, say).toBeGreaterThanOrEqual(-1);
        expect(t.x + t.halfW, say).toBeLessThanOrEqual(w + 1);
        expect(t.y - t.halfH, say).toBeGreaterThanOrEqual(-1);
        expect(t.y + t.halfH, say).toBeLessThanOrEqual(h + 1);
        if (t.below) below++;
        const name = { x: t.x - t.halfW, y: t.y - t.halfH, w: 2 * t.halfW, h: 2 * t.halfH };
        const body = { x: t.bx - ring, y: t.by - t.up, w: 2 * ring, h: t.up + ring };
        for (const r of l.rects) {
          if (r.w <= 0) continue;
          const on = cross(r, name) || cross(r, body);
          if (on) gave++;
          else clear++;
          if (on) expect(overSurvivor(r, tags, ring), say).toBe(true);
        }
      }
    }
    expect(gave).toBeGreaterThan(50); // it did happen, and mostly they are clear
    expect(clear).toBeGreaterThan(gave * 5);
    expect(below).toBeGreaterThan(20);
    expect(counts.size).toBeGreaterThan(1);
  });

  it("a survivor just under the new zombie's card: the name goes under them and the card stays whole; under the card it gives way", () => {
    const map = new SplitMap(new ScreenLayout(balance.controls.tv));
    const l = new TvLayout();
    const tags = newTvTags();
    const at = { x: 0, y: 0 };
    map.screenW = 1920;
    map.screenH = 1080;
    map.here[0] = 1;
    map.x[0] = 24;
    map.y[0] = 16;
    for (let k = 0; k < 200; k++) map.layout.update(0.05, map.x, map.y, map.here, 1920 / 1080, 48, 32, "diagonal");
    map.on = true;
    map.ppm = 1920 / map.layout.widthM;
    l.update(1920, 1080, shownFor(1920, 1080, l, 1, {}));
    const ring = TV.RING_M * map.ppm;
    placeTag(l, map, 0, 80, false, 1, tags[0]!, at);
    const t = { ...tags[0]! };
    expect(t.below).toBe(false);
    l.card = { x: t.bx - 200, y: t.y - 150, w: 400, h: 150 }; // its foot reaches the name, not the ring
    expect(overSurvivor(l.card, tags, ring)).toBe(true); // before: the name alone faded it
    placeTag(l, map, 0, 80, false, 1, tags[0]!, at);
    expect(tags[0]!.below).toBe(true);
    expect(overSurvivor(l.card, tags, ring)).toBe(false);
    l.card = { x: t.bx - 200, y: t.by - 100, w: 400, h: 150 };
    placeTag(l, map, 0, 80, false, 1, tags[0]!, at);
    expect(overSurvivor(l.card, tags, ring)).toBe(true);
  });

  it("review M1: four survivors at the map's top middle stand under the arrival banner: it gives way within the fade, and comes back", () => {
    const map = new SplitMap(new ScreenLayout(balance.controls.tv));
    const l = new TvLayout();
    const tags = newTvTags();
    const at = { x: 0, y: 0 };
    map.screenW = 1920;
    map.screenH = 1080;
    [[21, 1.2], [23, 1.8], [25, 2.2], [27, 2.5]].forEach(([x, y], i) => {
      map.here[i] = 1;
      map.x[i] = x!;
      map.y[i] = y!;
    });
    for (let k = 0; k < 200; k++) map.layout.update(0.05, map.x, map.y, map.here, 1920 / 1080, 48, 32, "diagonal");
    map.on = true;
    map.ppm = 1920 / map.layout.widthM;
    l.update(1920, 1080, { ...shownFor(1920, 1080, l, 4, {}), boss: true, arrival: true });
    const banner = l.rects[BLOCK.ARRIVAL]!;
    tags.forEach((t, i) => placeTag(l, map, i, 80, false, 1, t, at));
    const over = overSurvivor(banner, tags, TV.RING_M * map.ppm);
    expect(over).toBe(true);
    let see = 1;
    for (let ms = 0; ms < TV.FADE_MS; ms += 10) see = eased(see, over, 10, TV.ARRIVAL_SEE);
    expect(see).toBe(TV.ARRIVAL_SEE);
    for (let ms = 0; ms <= TV.FADE_MS; ms += 10) see = eased(see, false, 10, TV.ARRIVAL_SEE);
    expect(see).toBe(1);
  });

  it("a name at a plate's edge doesn't jump up and down while its survivor sways", () => {
    const map = new SplitMap(new ScreenLayout(balance.controls.tv));
    const l = new TvLayout();
    const t = newTvTags()[0]!;
    const at = { x: 0, y: 0 };
    map.screenW = 1920;
    map.screenH = 1080;
    map.here[0] = 1;
    map.x[0] = 24;
    l.update(1920, 1080, shownFor(1920, 1080, l, 1, {}));
    let last = false;
    let turns = 0;
    let both = 0;
    for (let y = 0.4; y < 8; y += 0.01) {
      map.y[0] = y;
      for (let k = 0; k < 40; k++) map.layout.update(0.05, map.x, map.y, map.here, 16 / 9, 48, 32, "diagonal");
      map.ppm = 1920 / map.layout.widthM;
      let here = 0;
      for (let k = 0; k < 6; k++) {
        map.y[0] = y + (k % 2) * 0.02;
        placeTag(l, map, 0, 40, false, 0, t, at);
        if (t.below !== last) here++;
        last = t.below;
      }
      turns += here;
      if (here > 1) both++;
    }
    expect(turns).toBeGreaterThan(0); // under the ring at the top edge, over the head further down
    expect(both).toBe(0);
  });
});
