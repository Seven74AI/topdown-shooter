import { MAX_PLAYERS } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { CENTRE_CLEAR_CSS_PX, rectCentreGap } from "../scenes/consumableButton";
import { layoutPingButton } from "../scenes/hudTopLayout";
import { EVENT_ARROW_MAX_BEARING_ERR_RAD, eventArrowDrawnRect, newWaveControlRects, waveControlRects, type ScreenRect } from "./eventArrow";
import { PAIR_GAP_CSS_PX } from "./eventArrowPair";
import { PING_ARROW_CSS_PX, PING_OTHER_ARROWS, newPingArrows, pingIconRect, placePingArrows, type PingArrows } from "./pingArrows";
import { PingModel } from "./pingModel";
import { MATE_ARROW_MARGIN_CSS_PX, createTeammateMarkers, teammateArrowRect, teammateLabelRect, teammateMarkers, type TeammateMarker } from "./teammateMarkers";
import { TEAMMATE_DOWNED, createHudModel } from "../scenes/hudModel";

/**
 * Decision 8.7 B7 (with review M3's build keep-offs): at 568 × 320 the 3rd and 4th arrows crowded on one bearing may be ≤ 45° off.
 * Story 8.7 AC 7 (brief R3: the measurable placement rule, stateful fine sweeps): off-screen pings get the 6.8 event-arrow
 * placement — bearing error ≤ 30°, inside the safe area, off every control (the 8 keep-offs incl. the ping button),
 * 48 px clear of the survivor, never overlapping another ping arrow (≥ 4 px apart), no jump > 40 px on a small
 * move (at most one flip across each jump while oscillating), and the rules hold across a resize mid-ping.
 */
const INSET = { left: 44, right: 44, top: 0, bottom: 21 } as const;
const SIZES: readonly [number, number][] = [
  [568, 320],
  [640, 360],
  [800, 360],
  [844, 390],
];
const R = 5000; // px: far off screen
const ZERO = { left: 0, right: 0, top: 0, bottom: 0 } as const;
const angErr = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const overlaps = (a: ScreenRect, b: ScreenRect, grow = 0): boolean => a.x < b.x + b.w + grow && b.x < a.x + a.w + grow && a.y < b.y + b.h + grow && b.y < a.y + a.h + grow;

/** A scene with the screen centre at world (0, 0), 1 px per metre (vx, vy = the view's top-left in m). `hud`: the icon check's rects. */
function frame(model: PingModel, w: number, h: number, hud: ScreenRect[], arrows: PingArrows, ev: ScreenRect | null = null, ins: typeof INSET | typeof ZERO = INSET): PingArrows {
  return placePingArrows(model, -w / 2, -h / 2, 1, w, h, ins, 1, hud, [ev, null, null], arrows);
}

/**
 * The bearing cap per arrow: 30° (6.8 D10). Decision 8.7 B7: at 568 × 320 a FOURTH arrow crowded onto the same
 * bearing as three others (all four players' pings off screen in one direction: mine too, so I ran > half a screen
 * from it within its 4 s) can't find a legal spot within 30° (measured worst 43.5°): it gets ≤ 45°; every other rule holds.
 */
const capFor = (slot: number, w: number): number => (slot >= 2 && w <= 568 ? (45 * Math.PI) / 180 : EVENT_ARROW_MAX_BEARING_ERR_RAD);
/** Measured worst bearing error per slot (radians) of the last checks (logged by the sweeps). */
const worstErr = [0, 0, 0, 0];

function checkRules(arrows: PingArrows, w: number, h: number, bearings: readonly number[], tag: string, ins: typeof INSET | typeof ZERO = INSET): void {
  const size = PING_ARROW_CSS_PX;
  const rects: ScreenRect[] = [];
  for (let i = 0; i < 4; i++) {
    if (!arrows.shown[i]) continue;
    const at = arrows.at[i] as { x: number; y: number; angle: number };
    const r = { ...eventArrowDrawnRect(at, size, { x: 0, y: 0, w: 0, h: 0 }) };
    expect(r.x, `${tag} slot ${i}: left`).toBeGreaterThanOrEqual(ins.left - 1e-6);
    expect(r.x + r.w, `${tag} slot ${i}: right`).toBeLessThanOrEqual(w - ins.right + 1e-6);
    expect(r.y, `${tag} slot ${i}: top`).toBeGreaterThanOrEqual(ins.top - 1e-6);
    expect(r.y + r.h, `${tag} slot ${i}: bottom`).toBeLessThanOrEqual(h - ins.bottom + 1e-6);
    // B16 (designer 2026-11-25): no HUD control is a keep-off — the arrow sits under the semi-transparent HUD
    expect(rectCentreGap(r.x, r.y, r.w, r.h, w / 2, h / 2), `${tag} slot ${i}: survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX - 1e-6);
    const err = angErr(Math.atan2(at.y - h / 2, at.x - w / 2), bearings[i] as number);
    worstErr[i] = Math.max(worstErr[i] as number, err);
    expect(err, `${tag} slot ${i}: bearing error`).toBeLessThanOrEqual(capFor(i, w) + 1e-6);
    for (const o of rects) expect(overlaps(r, o, PAIR_GAP_CSS_PX - 1e-6), `${tag} slot ${i}: closer than 4 px to another ping arrow`).toBe(false);
    rects.push(r);
  }
}

describe("Story 8.7: ping edge arrows (placePingArrows)", () => {
  it("the controls include the ping button (8 keep-offs)", () => {
    const c = waveControlRects(568, 320, INSET, 1, newWaveControlRects());
    expect(c).toHaveLength(8);
    expect(c[7]).toEqual(layoutPingButton(568, INSET, 1, { x: 0, y: 0, w: 0, h: 0 }));
  });

  it("an on-screen ping has no arrow; a ping under ☰ or the ping button does", () => {
    const [w, h] = [640, 360];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    const m = new PingModel();
    m.show(0, 0, 50, 20, 0); // on screen, clear
    const ping = controls[7] as ScreenRect;
    m.show(1, 1, ping.x + ping.w / 2 - w / 2, ping.y + ping.h / 2 - h / 2, 0); // under the ping button
    const a = frame(m, w, h, controls, newPingArrows());
    expect(a.shown).toEqual([false, true, false, false]);
  });

  for (const [w, h] of SIZES) {
    it(`${w} × ${h}: one ping swept round the screen at 0.01° steps both ways with state kept — every rule each frame, jumps > 40 px only where the legal spots part (≤ 3 per turn)`, () => {
      const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
      let frames = 0;
      for (const dir of [1, -1]) {
        const m = new PingModel();
        const arrows = newPingArrows();
        let px = Number.NaN;
        let py = Number.NaN;
        let big = 0;
        for (let i = 0; i <= 36_000; i++) {
          const a = ((dir * i) / 100) * (Math.PI / 180);
          m.show(2, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
          frame(m, w, h, controls, arrows);
          expect(arrows.shown[2]).toBe(true);
          checkRules(arrows, w, h, [0, 0, a, 0], `${w}x${h} @${((dir * i) / 100).toFixed(2)}°`);
          const at = arrows.at[2] as { x: number; y: number };
          if (!Number.isNaN(px) && Math.hypot(at.x - px, at.y - py) > 40) big++;
          px = at.x;
          py = at.y;
          frames++;
        }
        expect(big, `jumps > 40 px in one turn (${dir > 0 ? "clockwise" : "anticlockwise"})`).toBeLessThanOrEqual(3);
      }
      expect(frames).toBe(2 * 36_001);
    }, 120_000);

    it(`${w} × ${h}: oscillating ±0.01° … ±1° across every jump > 40 px of the sweep flips at most once (target moves < 0.5 m)`, () => {
      const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
      // find the jumps of a fresh 0.01° sweep
      const jumps: number[] = [];
      {
        const m = new PingModel();
        const arrows = newPingArrows();
        let px = Number.NaN;
        let py = Number.NaN;
        for (let i = 0; i <= 36_000; i++) {
          const deg = i / 100;
          const a = (deg * Math.PI) / 180;
          m.show(0, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
          frame(m, w, h, controls, arrows);
          const at = arrows.at[0] as { x: number; y: number };
          if (!Number.isNaN(px) && Math.hypot(at.x - px, at.y - py) > 40) jumps.push(deg);
          px = at.x;
          py = at.y;
        }
      }
      // a target 30 m away moving ±1°: ≤ 0.52 m; the 0.01°–0.5° cases are well under 0.5 m
      for (const deg of jumps) {
        for (const amp of [0.01, 0.1, 0.5]) {
          const m = new PingModel();
          const arrows = newPingArrows();
          let flips = 0;
          let px = Number.NaN;
          let py = Number.NaN;
          for (let j = 0; j < 40; j++) {
            const a = ((deg + (j % 2 === 0 ? -amp : amp)) * Math.PI) / 180;
            m.show(0, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
            frame(m, w, h, controls, arrows);
            const at = arrows.at[0] as { x: number; y: number };
            if (!Number.isNaN(px) && Math.hypot(at.x - px, at.y - py) > 40) flips++;
            px = at.x;
            py = at.y;
          }
          expect(flips, `${w}x${h}: oscillating ±${amp}° round the jump at ${deg}°`).toBeLessThanOrEqual(1);
        }
      }
      console.info(`[ping arrows] ${w}×${h}: ${jumps.length} jumps in a 0.01° turn, each oscillated at 3 amplitudes`);
    }, 120_000);

    it(`${w} × ${h}: four pings at once (same bearing, 3° / 10° / 25° apart) swept at 0.01° with state kept — never closer than 4 px, every rule each`, () => {
      const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
      let frames = 0;
      for (const spread of [0, 3, 10, 25]) {
        const m = new PingModel();
        const arrows = newPingArrows();
        const bearings = [0, 0, 0, 0];
        for (let i = 0; i <= 36_000; i += 5) {
          const base = (i / 100) * (Math.PI / 180);
          for (let s = 0; s < 4; s++) {
            const b = base + (s * spread * Math.PI) / 180;
            bearings[s] = b;
            m.show(s, s, Math.cos(b) * R, Math.sin(b) * R, 0);
          }
          frame(m, w, h, controls, arrows);
          expect(arrows.shown.every(Boolean)).toBe(true);
          checkRules(arrows, w, h, bearings, `${w}x${h} spread ${spread}° @${(i / 100).toFixed(2)}°`);
          frames++;
        }
      }
      expect(frames).toBe(4 * 7201);
    }, 120_000);

    it(`${w} × ${h}: keeps off the event arrow too`, () => {
      const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
      const m = new PingModel();
      const arrows = newPingArrows();
      for (let deg = 0; deg < 360; deg += 1) {
        const a = (deg * Math.PI) / 180;
        m.show(0, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
        const fresh = newPingArrows();
        frame(m, w, h, controls, fresh); // where the ping would go alone: put the event arrow right there
        const at = fresh.at[0] as { x: number; y: number; angle: number };
        const ev = { ...eventArrowDrawnRect(at, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 }) };
        frame(m, w, h, controls, arrows, ev);
        const r = eventArrowDrawnRect(arrows.at[0] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
        expect(overlaps(r, ev, PAIR_GAP_CSS_PX - 1e-6), `${w}x${h} @${deg}°`).toBe(false);
      }
    });
  }

  it("review M1: at 568 × 320 a teammate 30–95 px from the top (its lifted icon off the top or under the band) gets an arrow; a ping whose whole icon is seen doesn't", () => {
    const [w, h] = [568, 320];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    for (let top = 30; top <= 95; top += 0.5) {
      for (const x of [300, 340, 400, 470]) {
        const m = new PingModel();
        m.show(1, 0, x - w / 2, top - h / 2, 0);
        const a = frame(m, w, h, controls, newPingArrows());
        expect(a.shown[1], `teammate at (${x}, ${top})`).toBe(true);
        checkRules(a, w, h, [0, Math.atan2(top - h / 2, x - w / 2), 0, 0], `M1 (${x}, ${top})`);
      }
    }
    const m = new PingModel();
    m.show(0, 0, -120, 40, 0); // left-below the centre: icon 76 px up, fully seen, under no control
    const r = pingIconRect(w / 2 - 120, h / 2 + 40, 1, { x: 0, y: 0, w: 0, h: 0 });
    expect(r.y).toBeGreaterThan(0);
    expect(frame(m, w, h, controls, newPingArrows()).shown[0]).toBe(false);
    // an arrow never lands on a seen icon's disc: my own ping at the centre + a teammate's far off, swept all round
    for (const [sw, sh] of SIZES) {
      const ctl = waveControlRects(sw, sh, INSET, 1, newWaveControlRects());
      const both = new PingModel();
      const arrows = newPingArrows();
      const icon = { x: sw / 2 - 17, y: sh / 2 - 76 - 17, w: 34, h: 34 }; // the icon's disc
      for (let deg = 0; deg < 360; deg += 0.05) {
        const b = (deg * Math.PI) / 180;
        both.show(0, 0, 0, 0, 0);
        both.show(2, 1, Math.cos(b) * R, Math.sin(b) * R, 0);
        frame(both, sw, sh, ctl, arrows);
        expect([arrows.icon[0], arrows.shown[2]]).toEqual([true, true]);
        const r = eventArrowDrawnRect(arrows.at[2] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
        expect(overlaps(r, icon, PAIR_GAP_CSS_PX - 1e-6), `${sw}x${sh} @${deg.toFixed(2)}°: the arrow on my icon`).toBe(false);
        checkRules(arrows, sw, sh, [0, 0, b, 0], `${sw}x${sh} own icon + arrow @${deg.toFixed(2)}°`);
      }
    }
    // my own ping at the screen centre stays an icon at every test size (its word may run over the HP row's reserve)
    for (const [sw, sh] of SIZES) {
      const own = new PingModel();
      own.show(0, 0, 0, 0, 0);
      expect(frame(own, sw, sh, waveControlRects(sw, sh, INSET, 1, newWaveControlRects()), newPingArrows()).shown[0], `${sw}x${sh}`).toBe(false);
    }
  });

  it("re-review L2 / B17: a teammate's ping just under the HP block draws its word under the disc (never on the HP text); elsewhere above", () => {
    const [w, h] = [568, 320];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    let below = 0;
    for (let sx = 100; sx <= 240; sx += 5) {
      for (const sy of [140, 150, 160]) {
        const m = new PingModel();
        m.show(1, 0, sx - w / 2, sy - h / 2, 0);
        const a = frame(m, w, h, controls, newPingArrows());
        if (!a.icon[1]) continue;
        const wordAbove = { x: sx - 45, y: sy - 76 - 17 - 20, w: 90, h: 20 };
        const hpText = { x: 58, y: 16 + 16 + 2, w: 170, h: 2 + 14 * 1.3 }; // HP 100 / 100 (fallback width + 4)
        const hits = overlaps(wordAbove, hpText);
        expect(a.wordBelow[1], `(${sx}, ${sy})`).toBe(hits || a.wordBelow[1]);
        if (hits) {
          below++;
          const wordUnder = { x: sx - 45, y: sy - 76 + 17, w: 90, h: 20 };
          expect(overlaps(wordUnder, hpText), `(${sx}, ${sy}): the word under the disc`).toBe(false);
        }
      }
    }
    expect(below, "liveness: some pings sat just under the HP block").toBeGreaterThan(5);
    const m = new PingModel();
    m.show(0, 0, 120, 80, 0);
    expect(frame(m, w, h, controls, newPingArrows()).wordBelow[0]).toBe(false);
  });

  it("a resize mid-ping (568 × 320 → 844 × 390): every bearing (0.5° steps), the arrow keeps every rule on the new screen at once", () => {
    for (let deg = 0; deg < 360; deg += 0.5) {
      const a = (deg * Math.PI) / 180;
      const m = new PingModel();
      const arrows = newPingArrows();
      m.show(1, 2, Math.cos(a) * R, Math.sin(a) * R, 0);
      for (const [w, h] of [
        [568, 320],
        [568, 320],
        [844, 390],
        [844, 390],
      ] as const) {
        const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
        frame(m, w, h, controls, arrows);
        checkRules(arrows, w, h, [0, a, 0, 0], `resize ${w}x${h} @${deg}°`);
      }
    }
  });

  it("allocates nothing per frame (the same objects every frame)", () => {
    const controls = waveControlRects(640, 360, INSET, 1, newWaveControlRects());
    const m = new PingModel();
    const arrows = newPingArrows();
    m.show(0, 0, R, 0, 0);
    const at0 = arrows.at[0];
    const avoid0 = arrows.avoid[3];
    frame(m, 640, 360, controls, arrows);
    expect(arrows.at[0]).toBe(at0);
    expect(arrows.avoid[3]).toBe(avoid0);
    expect(arrows.avoid[3]?.[0]).toBe(arrows.others[0]);
    expect(arrows.avoid[3]?.[PING_OTHER_ARROWS + 2 * MAX_PLAYERS]).toBe(arrows.drawn[0]); // Story 10.2 B4: after the teammate rects (arrow + label per slot)
  });
});

/**
 * Re-review M1 / M2, kept as regression guards after B16 (designer 2026-11-25: no HUD control keep-offs). The HUD only
 * decides whether an icon is seen, so a far ping's arrow is placed the same in a wave, a build phase and the vote. At
 * 568 × 320 and 640 × 360, zero insets and 44 / 21: one ping swept at 0.01° both ways jumps > 40 px at most 3 times a
 * turn and sits at its true bearing (≤ 0.5°); oscillating across each jump (±0.01°, ±0.1°, ±0.5°) flips at most once;
 * wobbling ±0.05° round every 0.1° never flickers. And it does lie over HUD controls where its bearing goes (B16).
 */
describe("Story 8.7 re-review M1 / M2 + B16: true bearing, no flicker", () => {
  for (const [w, h] of [[568, 320], [640, 360]] as const) {
    for (const [iname, ins] of [["zero insets", ZERO], ["insets 44/21", INSET]] as const) {
      it(`${w} × ${h}, ${iname}`, () => {
        const hud = waveControlRects(w, h, ins, 1, newWaveControlRects());
        const at = (m: PingModel, arrows: PingArrows, deg: number) => {
          const a = (deg * Math.PI) / 180;
          m.show(0, 0, Math.cos(a) * R, Math.sin(a) * R, 0);
          frame(m, w, h, hud, arrows, null, ins);
          return arrows.at[0] as { x: number; y: number; angle: number };
        };
        const jumps: number[] = [];
        let worst = 0;
        let overHud = 0;
        for (const dir of [1, -1]) {
          const m = new PingModel();
          const arrows = newPingArrows();
          let px = Number.NaN;
          let py = Number.NaN;
          let big = 0;
          for (let i = 0; i <= 36_000; i++) {
            const deg = (dir * i) / 100;
            const p = at(m, arrows, deg);
            checkRules(arrows, w, h, [(deg * Math.PI) / 180, 0, 0, 0], `${w}x${h} ${iname} @${deg.toFixed(2)}°`, ins);
            worst = Math.max(worst, angErr(Math.atan2(p.y - h / 2, p.x - w / 2), (deg * Math.PI) / 180));
            const r = eventArrowDrawnRect(p, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
            if (hud.some((o) => overlaps(r, o))) overHud++;
            if (!Number.isNaN(px) && Math.hypot(p.x - px, p.y - py) > 40) {
              big++;
              if (dir === 1) jumps.push(deg);
            }
            px = p.x;
            py = p.y;
          }
          expect(big, `jumps > 40 px in one turn (${dir > 0 ? "clockwise" : "anticlockwise"})`).toBeLessThanOrEqual(3);
        }
        expect((worst * 180) / Math.PI, "true bearing (°)").toBeLessThanOrEqual(0.5);
        expect(overHud, "B16 liveness: the arrow does pass under HUD controls").toBeGreaterThan(0);
        for (const deg of jumps) {
          for (const amp of [0.01, 0.1, 0.5]) {
            const m = new PingModel();
            const arrows = newPingArrows();
            let flips = 0;
            let px = Number.NaN;
            let py = Number.NaN;
            for (let j = 0; j < 40; j++) {
              const p = at(m, arrows, deg + (j % 2 === 0 ? -amp : amp));
              if (!Number.isNaN(px) && Math.hypot(p.x - px, p.y - py) > 40) flips++;
              px = p.x;
              py = p.y;
            }
            expect(flips, `oscillating ±${amp}° round the jump at ${deg}°`).toBeLessThanOrEqual(1);
          }
        }
        let flicker = 0;
        for (let d10 = 0; d10 < 3600; d10++) {
          const m = new PingModel();
          const arrows = newPingArrows();
          let moves = 0;
          let px = Number.NaN;
          let py = Number.NaN;
          for (let j = 0; j < 20; j++) {
            const p = at(m, arrows, d10 / 10 + (j % 2 === 0 ? -0.05 : 0.05));
            if (!Number.isNaN(px) && Math.hypot(p.x - px, p.y - py) > 40) moves++;
            px = p.x;
            py = p.y;
          }
          if (moves > 1) flicker++;
        }
        expect(flicker, "bearings that flicker when wobbled ±0.05°").toBe(0);
      }, 240_000);
    }
  }
});

describe("Story 10.2 B4 (D6): ping arrows keep off the teammate edge arrows", () => {
  const MATE_SIZES: readonly [number, number][] = [
    [568, 320],
    [844, 390],
  ];
  /** HudScene's teammate arrow for a teammate at bearing `b` (far off screen), as `teammateMarkers` places it. */
  function mateRect(w: number, h: number, b: number, slot: number, downed: boolean, marks: TeammateMarker[], out: ScreenRect): ScreenRect | null {
    const model = { ...createHudModel(), camX: -w / 2, camY: -h / 2, camZoom: 1, teammateCount: 1 };
    model.teammateSlot[0] = slot;
    model.teammateFlags[0] = downed ? TEAMMATE_DOWNED : 0;
    model.teammates[0] = Math.cos(b) * R;
    model.teammates[1] = Math.sin(b) * R;
    const n = teammateMarkers(model, w, h, MATE_ARROW_MARGIN_CSS_PX, marks);
    const mk = marks[0] as TeammateMarker;
    return n === 1 && mk.visible ? teammateArrowRect(mk, 1, out) : null;
  }
  /** Review L3: the downed red label ("Teammate · 14 s" measured ~120 × 20 px at k = 1), placed like HudScene's. */
  const labelRect = (marks: TeammateMarker[], w: number, h: number, out: ScreenRect): ScreenRect | null => (teammateLabelRect(marks[0] as TeammateMarker, 1, 120, 20, w, h, out) ? out : null);

  for (const [w, h] of MATE_SIZES) {
    // CI cap (30 s per test, docs/ci.md): one test per case and sweep direction (both ways in one test took 23 s on a CI shard)
    for (const downed of [false, true]) {
      for (const off of [0, 1, 3]) {
       for (const dir of [1, -1]) {
        it(`${w} × ${h}: a ${downed ? "downed " : ""}teammate off screen and a ping ${off}° off their bearing, swept at 0.01° ${dir > 0 ? "clockwise" : "the other way"} — never overlapping, 30° rule, ≤ 12 jumps per turn`, () => {
          const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
          const marks = createTeammateMarkers();
          const mr: ScreenRect = { x: 0, y: 0, w: 0, h: 0 };
          let frames = 0;
          {
            const m = new PingModel();
            const arrows = newPingArrows();
            const mates: (ScreenRect | null)[] = [null, null, null, null, null, null, null, null];
            const lr: ScreenRect = { x: 0, y: 0, w: 0, h: 0 };
            let px = Number.NaN;
            let py = Number.NaN;
            let big = 0;
            for (let i = 0; i <= 36_000; i++) {
              const b = ((dir * i) / 100) * (Math.PI / 180);
              const pb = b + (off * Math.PI) / 180;
              mates[2] = mateRect(w, h, b, 1, downed, marks, mr);
              mates[3] = downed ? labelRect(marks, w, h, lr) : null; // review L3: a downed teammate's red label too
              expect(mates[2]).not.toBeNull();
              expect(mates[3] !== null).toBe(downed);
              m.show(0, 0, Math.cos(pb) * R, Math.sin(pb) * R, 0); // my own ping (slot 0), beside teammate 1's arrow
              placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], arrows, mates);
              expect(arrows.shown[0]).toBe(true);
              const r = eventArrowDrawnRect(arrows.at[0] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
              expect(overlaps(r, mates[2] as ScreenRect, PAIR_GAP_CSS_PX - 1e-6), `${w}x${h} downed=${downed} off=${off}° @${((dir * i) / 100).toFixed(2)}°`).toBe(false);
              if (downed) expect(overlaps(r, lr, PAIR_GAP_CSS_PX - 1e-6), `${w}x${h} label off=${off}° @${((dir * i) / 100).toFixed(2)}°`).toBe(false);
              checkRules(arrows, w, h, [pb, 0, 0, 0], `${w}x${h} downed=${downed} off=${off}° mate @${((dir * i) / 100).toFixed(2)}°`);
              const at = arrows.at[0] as { x: number; y: number };
              if (!Number.isNaN(px) && Math.hypot(at.x - px, at.y - py) > 40) big++;
              px = at.x;
              py = at.y;
              frames++;
            }
            // the keep-off moves with the teammate: its spot jumps more often than alone, but never flickers (below)
            expect(big, `${w}x${h} downed=${downed} off=${off}°: jumps > 40 px in one turn`).toBeLessThanOrEqual(12);
          }
          expect(frames).toBe(36_001);
        }, 120_000);
       }
      }
    }

    it(`${w} × ${h}: oscillating ±0.01° … ±0.5° round every jump of that sweep flips at most once`, () => {
      const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
      const marks = createTeammateMarkers();
      const mr: ScreenRect = { x: 0, y: 0, w: 0, h: 0 };
      const mates: (ScreenRect | null)[] = [null, null, null, null, null, null, null, null];
      const run = (m: PingModel, arrows: PingArrows, deg: number): { x: number; y: number } => {
        const b = (deg * Math.PI) / 180;
        mates[2] = mateRect(w, h, b, 1, false, marks, mr);
        m.show(0, 0, Math.cos(b) * R, Math.sin(b) * R, 0);
        placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], arrows, mates);
        const r = eventArrowDrawnRect(arrows.at[0] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
        expect(overlaps(r, mates[2] as ScreenRect, PAIR_GAP_CSS_PX - 1e-6), `${w}x${h} @${deg}°`).toBe(false);
        return arrows.at[0] as { x: number; y: number };
      };
      const jumps: number[] = [];
      {
        const m = new PingModel();
        const arrows = newPingArrows();
        let p = { x: Number.NaN, y: Number.NaN };
        for (let i = 0; i <= 36_000; i++) {
          const at = run(m, arrows, i / 100);
          if (!Number.isNaN(p.x) && Math.hypot(at.x - p.x, at.y - p.y) > 40) jumps.push(i / 100);
          p = { x: at.x, y: at.y };
        }
      }
      for (const deg of jumps) {
        for (const amp of [0.01, 0.1, 0.5]) {
          const m = new PingModel();
          const arrows = newPingArrows();
          let flips = 0;
          let p = { x: Number.NaN, y: Number.NaN };
          for (let j = 0; j < 40; j++) {
            const at = run(m, arrows, deg + (j % 2 === 0 ? -amp : amp));
            if (!Number.isNaN(p.x) && Math.hypot(at.x - p.x, at.y - p.y) > 40) flips++;
            p = { x: at.x, y: at.y };
          }
          expect(flips, `${w}x${h}: oscillating ±${amp}° round the jump at ${deg}°`).toBeLessThanOrEqual(1);
        }
      }
      console.info(`[ping arrows D6] ${w}×${h}: ${jumps.length} jumps beside a teammate arrow, each oscillated`);
    }, 120_000);
  }

  it("a teammate's own ping arrow stands in for their arrow (8.7 M2): it is not kept off it", () => {
    const [w, h] = [844, 390];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    const marks = createTeammateMarkers();
    const b = 0.3;
    const mates: (ScreenRect | null)[] = [null, null, mateRect(w, h, b, 1, false, marks, { x: 0, y: 0, w: 0, h: 0 }), null, null, null, null, null];
    const m = new PingModel();
    m.show(1, 0, Math.cos(b) * R, Math.sin(b) * R, 0); // teammate 1's own ping, on their bearing
    const alone = placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], newPingArrows());
    const withMate = placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], newPingArrows(), mates);
    expect(withMate.shown[1]).toBe(true);
    expect(withMate.at[1]).toEqual(alone.at[1]); // same spot: HudScene hides teammate 1's arrow
    expect(withMate.mates[2]?.x).toBeLessThan(-1e5); // parked: its ping arrow is shown
  });

  it("review L4: a teammate's arrow rect is parked only by their OWN shown ping arrow: a ping placed before it keeps off it", () => {
    const [w, h] = [844, 390];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    const marks = createTeammateMarkers();
    for (let deg = 0; deg < 360; deg += 0.5) {
      const b = (deg * Math.PI) / 180;
      const arrowRect = mateRect(w, h, b, 1, false, marks, { x: 0, y: 0, w: 0, h: 0 }) as ScreenRect;
      const mates: (ScreenRect | null)[] = [null, null, arrowRect, null, null, null, null, null];
      const m = new PingModel();
      m.show(0, 0, Math.cos(b) * R, Math.sin(b) * R, 0); // my ping (slot 0, placed first) on teammate 1's bearing
      m.show(1, 1, Math.cos(b + 0.4) * R, Math.sin(b + 0.4) * R, 0); // teammate 1's own ping elsewhere
      const a = placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], newPingArrows(), mates);
      expect(a.shown[0] && a.shown[1]).toBe(true);
      const r0 = eventArrowDrawnRect(a.at[0] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
      expect(overlaps(r0, arrowRect, PAIR_GAP_CSS_PX - 1e-6), `@${deg}°`).toBe(false);
      expect(a.mates[2]?.x).toBeLessThan(-1e5); // parked once teammate 1's ping arrow was shown (HudScene hides the arrow)
    }
  });

  it("review L3: the downed label is always kept off, even while the teammate's own ping stands in for the arrow", () => {
    const [w, h] = [844, 390];
    const controls = waveControlRects(w, h, INSET, 1, newWaveControlRects());
    const marks = createTeammateMarkers();
    const b = 2.0;
    const ar = mateRect(w, h, b, 1, true, marks, { x: 0, y: 0, w: 0, h: 0 }) as ScreenRect;
    const lr = labelRect(marks, w, h, { x: 0, y: 0, w: 0, h: 0 }) as ScreenRect;
    const m = new PingModel();
    m.show(1, 0, Math.cos(b) * R, Math.sin(b) * R, 0); // their ping stands in for the arrow
    const a = placePingArrows(m, -w / 2, -h / 2, 1, w, h, INSET, 1, controls, [null, null, null], newPingArrows(), [null, null, ar, lr, null, null, null, null]);
    expect(a.shown[1]).toBe(true);
    expect(a.mates[2]?.x).toBeLessThan(-1e5); // the arrow is hidden (M2)
    expect(a.mates[3]?.x).toBeCloseTo(lr.x - PAIR_GAP_CSS_PX, 9); // the red label stays a keep-off
    const r = eventArrowDrawnRect(a.at[1] as { x: number; y: number; angle: number }, PING_ARROW_CSS_PX, { x: 0, y: 0, w: 0, h: 0 });
    expect(overlaps(r, lr, PAIR_GAP_CSS_PX - 1e-6)).toBe(false);
  });

  it("no allocation: the keep-off rects are the preallocated ones (PING_OTHER_ARROWS + 2 × MAX_PLAYERS teammate rects in every avoid list)", () => {
    const a = newPingArrows();
    expect(a.mates).toHaveLength(2 * MAX_PLAYERS);
    for (let n = 0; n < MAX_PLAYERS; n++) expect(a.avoid[n]).toHaveLength(PING_OTHER_ARROWS + 2 * MAX_PLAYERS + n); // review N7: from MAX_PLAYERS
    expect(a.avoid[3]?.[PING_OTHER_ARROWS + 2]).toBe(a.mates[2]);
  });
});
