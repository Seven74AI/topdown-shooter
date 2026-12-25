import type * as Phaser from "phaser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZOMBIE_TYPES, type World } from "@topdown/shared";

/** What the bake has ready, and how often the names are asked for. */
const bake = vi.hoisted(() => ({ loop: true, acts: true, names: 0, sheet: false, frame: { realWidth: 100 } as { realWidth: number } }));
vi.mock("../render/city/charactersAtlas", () => ({
  needSheet: () => undefined,
  loopReady: () => bake.loop,
  charReady: () => bake.acts,
  zombieSheet: (t: string) => (bake.names++, `sheet_${t}`),
  walkFrames: (t: string) => (bake.names++, Array.from({ length: 10 }, (_, i) => `${t}_walk${i}`)),
}));

import { CARD_HOLD_MS, CARD_IN_MS, CardTouch, CastCue } from "./castCue";
import { NewZombieCard } from "./NewZombieCard";
import gameSrc from "./GameScene.ts?raw";
import src from "./HudScene.ts?raw";
import { phaserFrame } from "../render/city/phaserFrame.testkit";
import { layoutHpBar, reportHpGearBelow, reportHpPlateWidth } from "./hudTopLayout";

const textures = { exists: (k: string) => !k.startsWith("sheet_") || bake.sheet };
/** A Phaser object that takes every call and remembers what these tests read. */
interface Fake {
  visible: boolean;
  frameKey: string;
  crops: number[][];
}
function fake(made: Fake[]): Fake {
  const o = { visible: false, frameKey: "", crops: [], width: 170, frame: bake.frame, scene: { textures }, getTextMetrics: () => ({ ascent: 10 }) } as unknown as Fake & Record<string, unknown>;
  const p: Fake = new Proxy(o, {
    get: (t, key: string) => {
      if (key in t) return t[key];
      return (...a: unknown[]) => {
        if (key === "setVisible") t.visible = a[0] as boolean;
        if (key === "setTexture") t.frameKey = a[1] as string;
        if (key === "setCrop") t.crops.push(a as number[]);
        return p;
      };
    },
  });
  made.push(p);
  return p;
}
function newCard(): { card: NewZombieCard; made: Fake[]; zombie: () => string } {
  const made: Fake[] = [];
  const make = () => fake(made);
  const scene = { add: { image: make, graphics: make }, textures } as unknown as Phaser.Scene;
  const card = new NewZombieCard(scene, make as unknown as () => Phaser.GameObjects.Text);
  return { card, made, zombie: () => made.filter((f) => f.visible && f.frameKey !== "").map((f) => f.frameKey)[0] ?? "" };
}
const none = { left: 0, top: 0, right: 0, bottom: 0 };
const model = (cardAgeMs: number, cardType: "screamer" | "riot" | "" = "screamer") => ({ cardType, cardWave: 4, cardAgeMs, statusText: "" });

beforeEach(() => Object.assign(bake, { loop: true, acts: true, names: 0, sheet: false, frame: { realWidth: 100 } }));
afterEach(() => {
  reportHpGearBelow(false);
  reportHpPlateWidth(0);
});

describe("Story 15.1: the card on the HUD", () => {
  it("moves out of the way when the HP plate grows or gets its gear row while it stands", () => {
    const { card } = newCard();
    const apart = () => {
      const c = card.rect as { x: number; y: number };
      const hp = layoutHpBar(none, 1, { x: 0, y: 0, w: 0, h: 0 });
      return c.x >= hp.x + hp.w || c.y >= hp.y + hp.h;
    };
    card.draw(model(1000), 1, 568, none);
    expect(card.rect?.y).toBe(55);
    reportHpGearBelow(true);
    card.draw(model(1016), 1, 568, none);
    expect(card.rect?.y).toBeCloseTo(79.2, 5);
    expect(apart()).toBe(true);
    // 844 wide, the gear row under the bar: beside the plate until that grows under the card
    card.draw(model(1032), 1, 844, none);
    expect(card.rect?.y).toBe(46);
    reportHpPlateWidth(400);
    card.draw(model(1048), 1, 844, none);
    expect(card.rect?.y).toBeCloseTo(79.2, 5);
    expect(apart()).toBe(true);
  });

  it("asks for the pictures' names once per card, not per frame", () => {
    const { card, zombie } = newCard();
    card.draw(model(0), 1, 844, none);
    const names = bake.names;
    expect(names).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (let t = 0; t < 6000; t += 16) {
      card.draw(model(t), 1, 844, none);
      seen.add(zombie());
    }
    expect(seen.size).toBe(13); // ten of the walk, three of the act
    expect(bake.names).toBe(names);
  });

  it("an act picture that still bakes: the walk goes on; nothing baked: the window is empty", () => {
    const { card, zombie } = newCard();
    bake.acts = false;
    const seen = new Set<string>();
    for (let t = 1800; t < 3650; t += 16) {
      card.draw(model(t), 1, 844, none);
      seen.add(zombie());
    }
    expect(seen.size).toBe(10);
    expect([...seen].every((f) => f.startsWith("screamer_walk"))).toBe(true);
    bake.loop = false;
    card.draw(model(3700), 1, 844, none);
    expect(zombie()).toBe("");
    bake.sheet = true; // Story 15.2: its sheet is there with the plain standing picture: that one, still, until the walk is baked
    for (const t of [0, 900, 3700]) {
      card.draw(model(t), 1, 844, none);
      expect(zombie()).toBe("screamer_walk0");
    }
    bake.loop = true;
    card.draw(model(3700), 1, 844, none);
    expect(zombie()).toMatch(/^screamer_walk/);
  });
});

describe("review of choice 27 B, M1: a picture of which only a part lies in the sheet", () => {
  it("is cut by the card's window like the whole square", () => {
    const crops = (trim: boolean): number[][] => {
      bake.frame = phaserFrame(238, trim ? [38, 64, 166, 110] : null);
      const { card, made } = newCard();
      for (let t = 0; t < 3000; t += 100) card.draw(model(t), 1, 844, none);
      return made.flatMap((f) => f.crops);
    };
    const whole = crops(false);
    expect(whole.length).toBeGreaterThan(20);
    expect(whole.every((c) => c.every(Number.isFinite) && (c[2] as number) > 150)).toBe(true); // most of the 238 px show
    expect(crops(true)).toEqual(whole);
  });
});

describe("Story 15.1: a tap on the card", () => {
  const SLOP = 10;
  const w = { cast: { coming: ZOMBIE_TYPES.indexOf("screamer") + 1 }, run: { phase: "build" }, waves: { number: 3 } } as unknown as World;
  /** A press and a lift `dx` further, 80 ms later, on a card that stands; is the card on its way out? */
  function press(o: { dx?: number; off?: boolean; primary?: boolean; button?: string | null; panelOpen?: boolean; blur?: boolean }): boolean {
    const cue = new CastCue();
    const { card } = newCard();
    const touch = new CardTouch();
    let now = 0;
    for (; now < 2000; now += 16) cue.update(w, false, now);
    card.draw({ cardType: cue.type ?? "", cardWave: cue.wave, cardAgeMs: cue.ageMs, statusText: "" }, 1, 844, none);
    const r = card.rect as { x: number; y: number; w: number; h: number };
    const x = r.x + r.w / 2;
    const y = o.off ? r.y + r.h + 5 : r.y + r.h / 2;
    touch.down(1, x, y, now, { card: card.has(x, y), primary: o.primary ?? true, button: o.button ?? null, panelOpen: o.panelOpen ?? false });
    if (o.blur) touch.reset();
    touch.move(1, x + (o.dx ?? 0), y, SLOP);
    if (touch.up(1, x + (o.dx ?? 0), y, now + 80, SLOP)) cue.close();
    return cue.ageMs >= CARD_IN_MS + CARD_HOLD_MS;
  }

  it("closes it; a drag, a miss, another button, a HUD button, the open Build panel and a blur don't", () => {
    expect(press({})).toBe(true);
    expect([press({ dx: 40 }), press({ off: true }), press({ primary: false }), press({ button: "ready" }), press({ panelOpen: true }), press({ blur: true })]).toEqual([false, false, false, false, false, false]);
  });

  /** The scene has no test harness (`lookWiring.test.ts`): its one-line hookups, read from the source. */
  it("GameScene asks cardBlocked about the HUD's own model, not a stand-in (Story 15.2 T0)", () => {
    const from = gameSrc.lastIndexOf("private ", gameSrc.indexOf("cardBlocked(m, "));
    const fn = gameSrc.slice(from, gameSrc.indexOf("\n  }", from));
    expect(fn).toContain("const m = this.hudModel;");
    expect(fn).toMatch(/c\.update\(world, cardBlocked\(m, bannerShowing\(m, .*\), this\.frameCtx\.menuOpen, this\.frameCtx\.shopOpen\), this\.time\.now\);/);
  });

  it("HudScene feeds it every press, move, lift and blur, and hands a tap to the game", () => {
    const between = (a: string, b: string) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
    expect(between("const down = (p: Phaser.Input.Pointer)", "const move = ")).toMatch(/this\.cardTap\.down\(p\.id, p\.x, p\.y, this\.time\.now, \{ card: onCard, primary: p\.button === LEFT_BUTTON, button: this\.buttons\.hit\(.*\), panelOpen: this\.model\.buildPanelOpen \|\| this\.shownBarMode === BAR_OPEN \}\)/);
    expect(between("const move = (p: Phaser.Input.Pointer)", "const up = ")).toContain("this.cardTap.move(");
    expect(between("const up = (p: Phaser.Input.Pointer)", "const reset = ")).toMatch(/const closed = this\.cardTap\.up\([\s\S]*if \(closed\) this\.model\.cardTapped = true;/);
    expect(between("const reset = () => {", "};")).toContain("this.cardTap.reset();");
  });
});
