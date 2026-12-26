import { BOSS_STATE, loadBalance } from "@topdown/shared";
import type * as Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EdgePlacer } from "../render/split/edgeMarks";
import { EdgeMarks } from "../render/split/edgeMarks";
import { ScreenLayout, type LayoutView } from "../render/split/screenLayout";
import { SplitMap } from "../render/split/splitMap";
import { BossHud } from "./BossHud";
import type { HudModel } from "./hudModel";

vi.mock("../render/city/canvasTexture", async (orig) => ({ ...(await orig<typeof import("../render/city/canvasTexture")>()), guardTextures: () => {} }));
vi.mock("../render/fx/fxAtlases", async (orig) => ({ ...(await orig<typeof import("../render/fx/fxAtlases")>()), fxAtlasReady: () => false }));

interface Fake {
  visible: boolean;
  lines: number;
}
/** A game object that answers everything with itself and keeps what is asked about here. */
function fake(made: Fake[]): unknown {
  const o: Record<string | symbol, unknown> = { visible: true, lines: 0, depth: 0, frame: { name: "" }, texture: { key: "" } };
  const p: unknown = new Proxy(o, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === "setVisible") return (v: boolean) => ((t["visible"] = v), p);
      if (k === "clear") return () => ((t["lines"] = 0), p);
      if (k === "lineBetween") return () => ((t["lines"] = (t["lines"] as number) + 1), p);
      return () => p;
    },
  });
  made.push(p as Fake);
  return p;
}

const tv = loadBalance().controls.tv;
const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

describe("Story 16.5: the boss's panels per view of the TV", () => {
  const graphics: Fake[] = [];
  const images: Fake[] = [];
  let hud: BossHud;
  let map: SplitMap;
  let m: HudModel;
  const placer = new EdgePlacer();
  beforeEach(() => {
    graphics.length = images.length = 0;
    const scene = { scale: { width: 1280, height: 720 }, add: { graphics: () => fake(graphics), image: () => fake(images), text: () => fake([]) } };
    hud = new BossHud(scene as unknown as Phaser.Scene);
    map = new SplitMap(new ScreenLayout(tv));
    [[5, 6], [43, 7], [24, 28], [26, 28]].forEach(([x, y], i) => {
      map.x[i] = x!;
      map.y[i] = y!;
      map.here[i] = 1;
    });
    for (let k = 0; k < 200; k++) map.layout.update(0.05, map.x, map.y, map.here, 1280 / 720, 48, 32, "diagonal");
    map.on = true;
    map.screenW = 1280;
    map.screenH = 720;
    map.ppm = 1280 / map.layout.widthM;
    m = { bossState: BOSS_STATE.WALK, bossVisible: true, bossHpFrac: 1, bossBarAlpha: 1, bossAtkKind: 0, bossAtkProgress: -1, bannerText: "", bannerAtMs: 0, bossName: "B", bossX: 0, bossY: 0, camX: 0, camY: 0, camZoom: 30, marks: new EdgeMarks(), split: map } as unknown as HudModel;
  });
  const draw = (ms: number): void => {
    placer.begin(5);
    hud.draw(m, 1, INSETS, ms, [], 0, { placer, scale: 1, fullM: tv.lineFullM });
  };
  const shown = (list: Fake[]): number => list.filter((o) => o.visible).length;

  it.each([0, 1])("view %i shows the boss, so it never had a panel; then nobody is left: every panel goes and nothing breaks", (hole) => {
    expect(map.layout.count).toBe(3);
    const v = map.layout.views[hole] as LayoutView;
    m.bossX = v.x + v.poly.cx;
    m.bossY = v.y + v.poly.cy;
    const before = images.length;
    draw(0);
    expect(images.length - before).toBe(2); // the other two views
    expect(graphics.reduce((n, g) => n + g.lines, 0)).toBe(12);
    // everyone is out, or the extraction's film
    m.marks = null;
    m.split = null;
    m.bossState = BOSS_STATE.NONE;
    m.bossVisible = false;
    expect(() => draw(5000)).not.toThrow();
    expect(shown(images)).toBe(0);
    expect(shown(graphics)).toBe(0); // review L1: the chevrons and the time bar too
    expect(graphics.reduce((n, g) => n + g.lines, 0)).toBe(0);
  });
});
