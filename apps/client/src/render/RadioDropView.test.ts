/** Story 14.5 (R1): the Radio's crate is drawn as a supply drop, from its own record, beside the wave's own event. */
import { describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ worlds: [] as unknown[], updates: [] as { label: string; crateDown: boolean; crateFall: number; visible: boolean }[] }));
vi.mock("./EventPickupsView", () => ({
  EventPickupsView: class {
    constructor(_s: unknown, w: unknown) { seen.worlds.push(w); }
    update(_dt: number, look: { label: string; crateDown: boolean; crateFall: number; visible: boolean }): void { seen.updates.push({ label: look.label, crateDown: look.crateDown, crateFall: look.crateFall, visible: look.visible }); }
  },
}));
vi.mock("./EventView", () => ({ EVENT_ARROW_CSS_PX: 34 }));

import { DOWNTOWN_MAP, DROP_PHASE, EVENT_KINDS, createWorld, loadBalance, type World } from "@topdown/shared";
import { RadioDropView } from "./RadioDropView";
import { newWaveControlRects, waveControlRects } from "./eventArrow";

const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const objects: { visible: boolean; x: number }[] = [];
const scene = { add: { image: () => {
  const o: Record<string, unknown> = { visible: true, x: 0 };
  for (const m of ["setDepth", "setDisplaySize", "setOrigin", "setAlpha", "setRotation"]) o[m] = () => o;
  o.setVisible = (v: boolean) => ((o.visible = v), o);
  o.setPosition = (x: number) => ((o.x = x), o);
  objects.push(o as never);
  return o;
} } };
const frame = (v: RadioDropView, tick: number): void => v.update(0.016, tick, 0, 0, 844 / 36, 390 / 36, 844, 390, 1, INSETS, waveControlRects(844, 390, INSETS, 1, newWaveControlRects()));

describe("Story 14.5: the Radio's supply crate", () => {
  it("costs nothing until a flare burns, then falls, lands and goes; the wave's own event is untouched", () => {
    const w: World = createWorld({ balance: loadBalance(), seed: 1, map: DOWNTOWN_MAP });
    Object.assign(w.special.active, { kind: EVENT_KINDS.indexOf("car_alarm"), x: 3, y: 3 });
    const v = new RadioDropView(scene as never, w);
    frame(v, 10);
    expect([objects.length, seen.worlds.length]).toEqual([0, 0]);
    const flare = loadBalance().events.supplyDrop.flareS * 20;
    const d = w.objective.drop;
    Object.assign(d, { phase: DROP_PHASE.FLARE, phaseTick: 100, x: 12, y: 6, weapon: 1, level: 2 });
    frame(v, 101);
    expect(seen.updates.at(-1)).toMatchObject({ visible: true, crateFall: -1, crateDown: false });
    expect(seen.updates.at(-1)?.label).toMatch(/ · II$/);
    frame(v, 100 + flare - 4);
    expect(seen.updates.at(-1)?.crateFall).toBeGreaterThan(0.5);
    Object.assign(d, { phase: DROP_PHASE.LANDED, phaseTick: 100 + flare });
    frame(v, 100 + flare + 5);
    expect(seen.updates.at(-1)?.crateDown).toBe(true);
    expect(v.edgeArrowAt()).toBeNull();
    d.x = 60;
    frame(v, 300);
    expect(v.edgeArrowAt()).not.toBeNull();
    d.phase = DROP_PHASE.NONE;
    frame(v, 301);
    expect(v.edgeArrowAt()).toBeNull();
    expect(objects.every((o) => !o.visible)).toBe(true);
    expect(seen.updates.at(-1)?.visible).toBe(false);
    expect(seen.worlds.length).toBe(1);
    expect(w.special.active).toMatchObject({ kind: EVENT_KINDS.indexOf("car_alarm"), x: 3 });
  });
});
