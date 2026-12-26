import { GHOST_KEEPALIVE_MS, GHOST_TIMEOUT_MS, HAND_MIN_INTERVAL_MS, HAND_REFUSED_ID, buildingHandSchema } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { HandSender, TvHands } from "./tvHands";

describe("TvHands (Story 16.7): what the TV knows of each controller's hands", () => {
  it("keeps the latest per slot, ignores nonsense, forgets a silent phone", () => {
    let now = 0;
    const h = new TvHands(() => now);
    expect(h.live(1)).toBeNull();
    h.receive([1, 0, 40, 41, 2, 1, 0]);
    expect(h.live(1)).toMatchObject({ typeIdx: 0, gx: 40, gy: 41, rot: 2, look: 1, id: 0 });
    for (const bad of [null, [1, 0, 40], [4, 0, 1, 1, 0, 0, 0], [1, 0, -1, 1, 0, 0, 0], [1, 0, 1, 1, 4, 0, 0], [1, 0, 1, 1, 0, 3, 0], [1, 0.5, 1, 1, 0, 0, 0]]) h.receive(bad);
    expect(h.live(1)).toMatchObject({ gx: 40, gy: 41 });
    h.receive([1, -1, 0, 0, 0, 0, 77]); // empty hands, by a building
    expect(h.live(1)).toMatchObject({ typeIdx: -1, id: 77 });
    now = GHOST_TIMEOUT_MS + 1;
    expect(h.live(1)).toBeNull();
    h.receive([1, 0, 1, 1, 0, 0, 0]);
    h.receive([1, -1, 0, 0, 0, 0, 0]);
    expect(h.live(1)).toBeNull();
    h.receive([2, 0, 1, 1, 0, 0, 0]);
    h.clearSlot(2);
    expect(h.live(2)).toBeNull();
  });
});

describe("HandSender (Story 16.7)", () => {
  it("sends a change at most every 50 ms, an unchanged hand twice a second, one empty hand at the end, nothing in a wave", () => {
    const s = new HandSender();
    const sent: { t: number; type: string; gx: number }[] = [];
    for (let t = 0; t < 4000; t += 10) {
      const type = t < 3000 ? "wood_barricade" : "";
      const gx = t < 1000 ? 40 + Math.floor(t / 20) : 90;
      if (s.step(t, true, type, gx, 7, 1, 0, 0, 1)) {
        sent.push({ t, type: s.out.type, gx: s.out.gx });
        expect(buildingHandSchema.safeParse(s.out).success).toBe(true);
      }
    }
    const moving = sent.filter((x) => x.t < 1000);
    expect(moving.length).toBeGreaterThanOrEqual(19);
    for (let i = 1; i < sent.length; i++) expect(sent[i]!.t - sent[i - 1]!.t).toBeGreaterThanOrEqual(HAND_MIN_INTERVAL_MS);
    expect(sent.filter((x) => x.t >= 1100 && x.t < 3000).length).toBeLessThanOrEqual(1900 / GHOST_KEEPALIVE_MS + 1);
    expect(sent.filter((x) => x.type === "")).toHaveLength(1);
    expect(s.step(5000, false, "wood_barricade", 1, 1, 0, 0, 0, 1)).toBe(false);
  });

  it("knows which cell the TV shows: the newest sent at least that long ago, never one of an older pick", () => {
    const s = new HandSender();
    expect(s.shownAt(0, 90)).toBeNull();
    for (let i = 0; i < 60; i++) s.step(i * 50, true, "wood_barricade", 10 + i, 5, 0, 0, 0, 1);
    const now = 59 * 50;
    expect(s.shownAt(now, 0)).toMatchObject({ gx: 69 });
    expect(s.shownAt(now, 90)).toMatchObject({ gx: 67 }); // sent 100 ms ago
    expect(s.shownAt(now, 100)).toMatchObject({ gx: 67 });
    expect(s.shownAt(now, 60_000)).toMatchObject({ gx: 38 }); // the oldest kept
    s.step(now + 50, true, "wood_barricade", 200, 5, 1, 0, 0, 2); // the next one of a chain
    expect(s.shownAt(now + 139, 90)).toBeNull(); // the TV doesn't show it yet
    expect(s.shownAt(now + 140, 90)).toMatchObject({ gx: 200, rot: 1 });
  });

  it("Story 16.6: a refused Place is told once, also with empty hands or an unchanged one, and never as a building's id", () => {
    const s = new HandSender();
    const tv = new TvHands(() => 0);
    const said: number[] = [];
    for (let t = 0; t < 3000; t += 10) {
      const type = t < 2000 ? "wood_barricade" : "";
      if (t === 700 || t === 2500) s.refuse();
      if (!s.step(t, true, type, 40, 7, 1, 0, 9, 1)) continue;
      expect(buildingHandSchema.safeParse(s.out).success).toBe(true);
      tv.receive([2, type === "" ? -1 : 0, s.out.gx, s.out.gy, s.out.rot, s.out.look, s.out.id]);
      const r = tv.takeRefused();
      if (r !== 0) said.push(t, r);
      expect(tv.live(2)?.id).toBe(9);
      expect(tv.takeRefused()).toBe(0);
    }
    expect(said).toEqual([700, 4, 2500, 4]);
    expect(HAND_REFUSED_ID).toBeLessThanOrEqual(65535);
  });
});
