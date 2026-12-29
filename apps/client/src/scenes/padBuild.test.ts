import { describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { FakeGamepad, PAD } from "../input/fakeGamepad";
import { GamepadReader } from "../input/gamepads";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT } from "../input/focusNav";
import { cycleTile, nearBuilding, newPadBuildButtons, newPadBuildOut, routePadBuild, takePadBuild, type PadBuildButtons, type PadBuildCtx, type PadBuildHud, type PadBuildState } from "./padBuild";

const hud = (): PadBuildHud => ({ confirmPressed: false, cancelPressed: false, rotatePressed: false, undoPressed: false, readyPressed: false, shopPressed: false, movePressed: false, repairClosePressed: false, padGroup: "", padNav: NAV_NONE, padPress: false, padReadyOk: false });
const ctx = (over: Partial<PadBuildCtx> = {}): PadBuildCtx => ({ isPad: true, can: true, holding: false, selected: false, bar: true, quiet: false, readyQuiet: false, ...over });
const btn = (...names: (keyof PadBuildButtons)[]): PadBuildButtons => {
  const b = newPadBuildButtons();
  for (const n of names) b[n] = true;
  return b;
};
const pressedFlags = (m: PadBuildHud): string[] => (Object.keys(m) as (keyof PadBuildHud)[]).filter((k) => k !== "padReadyOk" && m[k] === true);
const ALL: (keyof PadBuildButtons)[] = ["a", "b", "x", "y", "up", "down", "left", "right"];

describe("Story 17.2: building with a controller (routePadBuild)", () => {
  it("in a wave, behind a menu or with another input the eight buttons do nothing", () => {
    for (const c of [ctx({ can: false }), ctx({ isPad: false }), ctx({ can: false, holding: true })]) {
      for (const name of ALL) {
        const m = hud();
        const st: PadBuildState = { tiles: true };
        const o = routePadBuild(btn(name), m, c, st, newPadBuildOut());
        expect(pressedFlags(m)).toEqual([]);
        expect(o).toEqual({ cycle: 0, pickUp: false, select: false, shopLater: false, panel: "" });
        expect(m.padGroup).toBe("");
        expect(st.tiles).toBe(false);
      }
    }
  });

  it("a building in my hands: A places, B puts away, X rotates, Y undoes, ◀ ▶ change the tile, ▲ puts away and asks for the shop", () => {
    const c = ctx({ holding: true, bar: false });
    const run = (name: keyof PadBuildButtons) => {
      const m = hud();
      const o = routePadBuild(btn(name), m, c, { tiles: false }, newPadBuildOut());
      return { flags: pressedFlags(m), o };
    };
    expect(run("a").flags).toEqual(["confirmPressed"]);
    expect(run("b").flags).toEqual(["cancelPressed"]);
    expect(run("x").flags).toEqual(["rotatePressed"]);
    expect(run("y").flags).toEqual(["undoPressed"]);
    expect(run("left").o.cycle).toBe(-1);
    expect(run("right").o.cycle).toBe(1);
    const up = run("up");
    expect(up.flags).toEqual(["cancelPressed"]);
    expect(up.o.shopLater).toBe(true);
    expect(run("down").flags).toEqual([]);
    // never Ready, never the shop at once, never a pick-up while holding
    for (const name of ALL) {
      const r = run(name);
      expect(r.flags).not.toContain("readyPressed");
      expect(r.flags).not.toContain("shopPressed");
      expect(r.o.pickUp || r.o.select).toBe(false);
    }
  });

  it("hands empty: A is Ready (not in the quiet window), X picks up, Y undoes, ▲ the shop, ▼ selects, B nothing", () => {
    const run = (name: keyof PadBuildButtons, c = ctx()) => {
      const m = hud();
      const st = { tiles: false };
      const o = routePadBuild(btn(name), m, c, st, newPadBuildOut());
      return { flags: pressedFlags(m), o, st, m };
    };
    expect(run("a").flags).toEqual(["readyPressed"]);
    expect(run("a", ctx({ quiet: true })).flags).toEqual([]);
    // review M1: nor in the controller's own wait after the hand emptied or a build press (a placing chain's extra A)
    expect(run("a", ctx({ readyQuiet: true })).flags).toEqual([]);
    expect(run("a", ctx({ readyQuiet: true })).m.padReadyOk).toBe(false);
    expect(run("a").m.padReadyOk).toBe(true);
    expect(run("up", ctx({ readyQuiet: true })).flags).toEqual(["shopPressed"]); // the other buttons don't wait
    expect(run("x").o.pickUp).toBe(true);
    expect(run("y").flags).toEqual(["undoPressed"]);
    expect(run("up").flags).toEqual(["shopPressed"]);
    expect(run("down").o.select).toBe(true);
    expect(run("b").flags).toEqual([]);
    for (const name of ["left", "right"] as const) {
      const r = run(name);
      expect(r.st.tiles).toBe(true);
      expect(r.m.padGroup).toBe("panel");
      expect(r.o.panel).toBe("open");
      expect(r.m.padNav).toBe(NAV_NONE); // the press that opens the tiles does not also move the ring
    }
  });

  it("the build tiles: the d-pad moves the ring, A presses it, B closes, X still picks up", () => {
    const run = (name: keyof PadBuildButtons) => {
      const m = hud();
      const st = { tiles: true };
      const o = routePadBuild(btn(name), m, ctx(), st, newPadBuildOut());
      return { flags: pressedFlags(m), o, st, m };
    };
    expect(run("right").m.padNav).toBe(NAV_RIGHT);
    expect(run("left").m.padNav).toBe(NAV_LEFT);
    expect(run("down").m.padNav).toBe(NAV_DOWN);
    expect(run("a").flags).toEqual(["padPress"]);
    expect(run("a").m.padGroup).toBe("panel");
    const b = run("b");
    expect(b.st.tiles).toBe(false);
    expect(b.o.panel).toBe("close");
    expect(b.m.padGroup).toBe("");
    expect(run("x").o.pickUp).toBe(true);
    expect(run("a").flags).not.toContain("readyPressed");
  });

  it("a building selected: ◀ ▶ move the ring over the actions, A presses, B closes, X is Move, ▼ the next building, ▲ closes and asks for the shop", () => {
    const run = (name: keyof PadBuildButtons) => {
      const m = hud();
      const o = routePadBuild(btn(name), m, ctx({ selected: true, bar: false }), { tiles: false }, newPadBuildOut());
      return { flags: pressedFlags(m), o, m };
    };
    expect(run("right").m.padNav).toBe(NAV_RIGHT);
    expect(run("right").m.padGroup).toBe("action");
    expect(run("a").flags).toEqual(["padPress"]);
    expect(run("b").flags).toEqual(["repairClosePressed"]);
    expect(run("x").flags).toEqual(["movePressed"]);
    expect(run("down").o.select).toBe(true);
    const up = run("up");
    expect(up.flags).toEqual(["repairClosePressed"]);
    expect(up.o.shopLater).toBe(true);
    expect(run("y").flags).toEqual(["undoPressed"]);
  });

  it("the bar hidden with empty hands (waiting, ping chips open): only undo", () => {
    for (const name of ALL) {
      const m = hud();
      const o = routePadBuild(btn(name), m, ctx({ bar: false }), { tiles: true }, newPadBuildOut());
      expect(pressedFlags(m)).toEqual(name === "y" ? ["undoPressed"] : []);
      expect(o.pickUp || o.select || o.shopLater).toBe(false);
    }
  });

  it("takePadBuild takes each press once and nothing from no controller", () => {
    const reader = new GamepadReader(loadBalance().controls.pad);
    const pad = new FakeGamepad(0);
    reader.poll([pad]);
    pad.press(PAD.a).press(PAD.left);
    reader.poll([pad]);
    const out = newPadBuildButtons();
    expect(takePadBuild(reader, 0, out)).toMatchObject({ a: true, left: true, b: false, right: false });
    reader.poll([pad]); // still held: not again
    expect(takePadBuild(reader, 0, out)).toMatchObject({ a: false, left: false });
    pad.release(PAD.a);
    reader.poll([pad]);
    pad.press(PAD.a);
    reader.poll([pad]);
    expect(takePadBuild(reader, -1, out).a).toBe(false);
    expect(takePadBuild(reader, 0, out).a).toBe(true);
  });
});

describe("Story 17.2: the building a controller reaches (nearBuilding)", () => {
  const box = (id: number, ownerId: string, minX: number, minY: number, maxX: number, maxY: number) => ({ id, ownerId, minX, minY, maxX, maxY });
  const list = [box(1, "me", 2, 0, 3, 1), box(2, "bo", 0.5, 0, 1, 1), box(3, "me", 10, 10, 11, 11), box(4, "me", -3, 0, -2.5, 1)];

  it("takes the nearest within reach, measured to its edge", () => {
    expect(nearBuilding(list, 0, 0.5, 3, "")).toBe(2);
    expect(nearBuilding(list, 0, 0.5, 3, "me")).toBe(1);
    expect(nearBuilding(list, 0, 0.5, 0.4, "")).toBe(0);
    expect(nearBuilding(list, 10.5, 10.5, 3, "")).toBe(3); // standing in it
    expect(nearBuilding([], 0, 0, 3, "")).toBe(0);
  });

  it("pressing again walks through every building in reach, nearest first, then starts over", () => {
    const order: number[] = [];
    let id = 0;
    for (let i = 0; i < 6; i++) {
      id = nearBuilding(list, 0, 0.5, 3, "", id);
      order.push(id);
    }
    expect(order).toEqual([2, 1, 4, 2, 1, 4]);
  });

  it("a selection that is out of reach or gone starts from the nearest", () => {
    expect(nearBuilding(list, 0, 0.5, 3, "", 3)).toBe(2);
    expect(nearBuilding(list, 0, 0.5, 3, "", 99)).toBe(2);
  });
});

describe("Story 17.2: ◀ ▶ while holding (cycleTile)", () => {
  it("goes to the next tile I can take, wrapping, skipping the ones I can't", () => {
    const can = (ok: number[]) => (i: number) => ok.includes(i);
    expect(cycleTile(4, 0, 1, can([0, 1, 2, 3]))).toBe(1);
    expect(cycleTile(4, 0, -1, can([0, 1, 2, 3]))).toBe(3);
    expect(cycleTile(4, 3, 1, can([0, 1, 2, 3]))).toBe(0);
    expect(cycleTile(4, 0, 1, can([0, 3]))).toBe(3);
    expect(cycleTile(4, 0, 1, can([0]))).toBe(-1); // nothing else: the hand keeps what it holds
    expect(cycleTile(1, 0, 1, can([0]))).toBe(-1);
    expect(cycleTile(0, 0, 1, can([]))).toBe(-1);
  });
});
