import { describe, expect, it } from "vitest";
import { FocusScope, type FocusHost } from "./focusScope";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT, NAV_UP, type NavRect } from "./focusNav";

interface Ctl {
  key: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  dead?: boolean;
  def?: boolean;
  slider?: number;
}

/** A fake screen: layers of controls; records the ring, presses and backs. */
class FakeHost implements FocusHost<Ctl> {
  layers: { name: string; items: Ctl[] }[] = [];
  ringed: Ctl | null = null;
  pressed: string[] = [];
  backs = 0;
  collects = 0;

  top(): { name: string; items: Ctl[] } | undefined {
    return this.layers[this.layers.length - 1];
  }
  layer(): string {
    return this.top()?.name ?? "";
  }
  collect(out: Ctl[]): number {
    this.collects++;
    for (const c of this.top()?.items ?? []) if (!c.dead) out.push(c);
    return out.length;
  }
  rect(c: Ctl, out: NavRect): void {
    out.x = c.x;
    out.y = c.y;
    out.w = c.w ?? 100;
    out.h = c.h ?? 40;
  }
  key(c: Ctl): string {
    return c.key;
  }
  alive(c: Ctl): boolean {
    return !c.dead && (this.top()?.items.includes(c) ?? false);
  }
  isDefault(c: Ctl): boolean {
    return c.def === true;
  }
  mark(c: Ctl, on: boolean): void {
    if (on) this.ringed = c;
    else if (this.ringed === c) this.ringed = null;
  }
  activate(c: Ctl): void {
    this.pressed.push(c.key);
  }
  adjust(c: Ctl, dir: -1 | 1): boolean {
    if (c.slider === undefined) return false;
    c.slider += dir;
    return true;
  }
  back(): void {
    this.backs++;
  }
}

const menu = (): Ctl[] => [
  { key: "resume", x: 0, y: 0 },
  { key: "settings", x: 0, y: 50 },
  { key: "leave", x: 0, y: 100 },
];
const go = (s: FocusScope<Ctl>, dir: number, confirm = false, back = false): void => {
  s.sync();
  s.frame({ dir, confirm, back });
};

describe("Story 17.2: one focus (FocusScope)", () => {
  it("no layer: nothing is focused and the scope does not take the controller", () => {
    const h = new FakeHost();
    const s = new FocusScope(h);
    expect(s.sync()).toBe(false);
    expect(s.current).toBeNull();
    expect(s.frame({ dir: NAV_DOWN, confirm: true, back: true })).toBe(false);
    expect(h.pressed).toEqual([]);
    expect(h.backs).toBe(0);
  });

  it("starts on the layer's default control, else its first", () => {
    const h = new FakeHost();
    h.layers.push({ name: "menu", items: menu() });
    const s = new FocusScope(h);
    expect(s.sync()).toBe(true);
    expect(s.current?.key).toBe("resume");
    const h2 = new FakeHost();
    const items = menu();
    (items[2] as Ctl).def = true;
    h2.layers.push({ name: "confirm", items });
    const s2 = new FocusScope(h2);
    s2.sync();
    expect(s2.current?.key).toBe("leave");
  });

  it("moves, confirms and goes back", () => {
    const h = new FakeHost();
    h.layers.push({ name: "menu", items: menu() });
    const s = new FocusScope(h);
    go(s, NAV_DOWN);
    expect(s.current?.key).toBe("settings");
    go(s, NAV_DOWN);
    go(s, NAV_DOWN); // at the end: stays
    expect(s.current?.key).toBe("leave");
    go(s, NAV_UP, true);
    expect(s.current?.key).toBe("settings");
    expect(h.pressed).toEqual(["settings"]);
    go(s, NAV_NONE, false, true);
    expect(h.backs).toBe(1);
  });

  it("the ring shows only while the controller is the input, and follows the focus", () => {
    const h = new FakeHost();
    h.layers.push({ name: "menu", items: menu() });
    const s = new FocusScope(h);
    s.sync();
    expect(h.ringed).toBeNull();
    s.setShown(true);
    expect(h.ringed?.key).toBe("resume");
    go(s, NAV_DOWN);
    expect(h.ringed?.key).toBe("settings");
    s.setShown(false); // the mouse took over: the focus stays where it is
    expect(h.ringed).toBeNull();
    expect(s.current?.key).toBe("settings");
    s.setShown(true);
    expect(h.ringed?.key).toBe("settings");
  });

  it("◀ ▶ go to a slider first; ▲ ▼ leave it", () => {
    const h = new FakeHost();
    const vol: Ctl = { key: "volume", x: 0, y: 0, slider: 5 };
    h.layers.push({ name: "settings", items: [vol, { key: "side", x: 200, y: 0 }, { key: "back", x: 0, y: 50 }] });
    const s = new FocusScope(h);
    go(s, NAV_RIGHT);
    go(s, NAV_RIGHT);
    go(s, NAV_LEFT);
    expect(vol.slider).toBe(6);
    expect(s.current?.key).toBe("volume");
    go(s, NAV_DOWN);
    expect(s.current?.key).toBe("back");
  });

  it("keeps the focus when the screen is redrawn: the same control by key", () => {
    const h = new FakeHost();
    const layer = { name: "shop", items: menu() };
    h.layers.push(layer);
    const s = new FocusScope(h);
    s.setShown(true);
    go(s, NAV_DOWN);
    layer.items = menu(); // new objects, same keys
    s.sync();
    expect(s.current).toBe(layer.items[1]);
    expect(h.ringed).toBe(layer.items[1]);
  });

  it("when its control is gone: the layer's default, else the nearest to where it was", () => {
    const h = new FakeHost();
    const layer = { name: "shop", items: [{ key: "card1", x: 0, y: 0 }, { key: "card2", x: 110, y: 0 }, { key: "card3", x: 220, y: 0 }] as Ctl[] };
    h.layers.push(layer);
    const s = new FocusScope(h);
    go(s, NAV_RIGHT);
    go(s, NAV_RIGHT);
    expect(s.current?.key).toBe("card3");
    (layer.items[2] as Ctl).dead = true; // bought: the card is greyed out
    s.sync();
    expect(s.current?.key).toBe("card2");
    // a redraw into a sub-step with its own default ("Replace which?": slot 1)
    layer.items = [{ key: "slot1", x: 300, y: 300, def: true }, { key: "slot2", x: 110, y: 0 }];
    s.sync();
    expect(s.current?.key).toBe("slot1");
  });

  it("several controls with one key: the nearest to where the focus was", () => {
    const h = new FakeHost();
    const rows = (): Ctl[] => [{ key: "remove", x: 0, y: 0 }, { key: "remove", x: 0, y: 50 }, { key: "remove", x: 0, y: 100 }];
    const layer = { name: "players", items: rows() };
    h.layers.push(layer);
    const s = new FocusScope(h);
    go(s, NAV_DOWN);
    go(s, NAV_DOWN);
    layer.items = rows();
    s.sync();
    expect(s.current).toBe(layer.items[2]);
  });

  it("gives the focus back when a panel closes (the layers under remember their place)", () => {
    const h = new FakeHost();
    h.layers.push({ name: "menu", items: menu() });
    const s = new FocusScope(h);
    s.setShown(true);
    go(s, NAV_DOWN); // on Settings
    h.layers.push({ name: "settings", items: [{ key: "sound", x: 0, y: 0 }, { key: "back", x: 0, y: 50, def: true }] });
    s.sync();
    expect(s.current?.key).toBe("back");
    go(s, NAV_UP);
    expect(s.current?.key).toBe("sound");
    h.layers.pop(); // Settings closed
    s.sync();
    expect(s.current?.key).toBe("settings");
    expect(h.ringed?.key).toBe("settings");
    // Settings was closed: opened again it starts fresh, on its own first control (a confirm step: its safe button)
    h.layers.push({ name: "settings", items: [{ key: "sound", x: 0, y: 0 }, { key: "back", x: 0, y: 50, def: true }] });
    s.sync();
    expect(s.current?.key).toBe("back");
  });

  it("with no layer left every place is forgotten (a menu opened later starts on its first control); not with forgetWhenEmpty off", () => {
    for (const forget of [true, false]) {
      const h = new FakeHost();
      h.layers.push({ name: "menu", items: menu() });
      const s = new FocusScope(h, -1, forget);
      go(s, NAV_DOWN); // on Settings
      h.layers.pop();
      expect(s.sync()).toBe(false);
      h.layers.push({ name: "menu", items: menu() });
      s.sync();
      expect(s.current?.key).toBe(forget ? "resume" : "settings");
    }
  });

  it("a layer with nothing to press takes the controller and focuses as soon as a control appears", () => {
    const h = new FakeHost();
    const layer = { name: "loading", items: [] as Ctl[] };
    h.layers.push(layer);
    const s = new FocusScope(h);
    expect(s.sync()).toBe(true);
    expect(s.current).toBeNull();
    go(s, NAV_DOWN, true); // nothing to press: no crash
    expect(h.pressed).toEqual([]);
    layer.items = [{ key: "ok", x: 0, y: 0 }];
    s.sync();
    expect(s.current?.key).toBe("ok");
  });

  it("does not look the screen up again while nothing changed", () => {
    const h = new FakeHost();
    h.layers.push({ name: "menu", items: menu() });
    const s = new FocusScope(h);
    s.sync();
    const n = h.collects;
    for (let i = 0; i < 100; i++) s.sync();
    expect(h.collects).toBe(n);
  });

  it("scopes are independent: four at once, each on its own host with its own controller (Story 17.4)", () => {
    const scopes = [0, 1, 2, 3].map((i) => {
      const h = new FakeHost();
      h.layers.push({ name: "shop", items: menu() });
      const s = new FocusScope(h, i);
      s.sync();
      s.setShown(true);
      return { h, s };
    });
    scopes.forEach(({ s }, i) => {
      for (let n = 0; n < i % 3; n++) go(s, NAV_DOWN);
    });
    expect(scopes.map(({ s }) => s.padIndex)).toEqual([0, 1, 2, 3]);
    expect(scopes.map(({ h }) => h.ringed?.key)).toEqual(["resume", "settings", "leave", "resume"]);
    go((scopes[1] as (typeof scopes)[number]).s, NAV_NONE, true);
    expect(scopes.map(({ h }) => h.pressed.length)).toEqual([0, 1, 0, 0]);
  });
});
