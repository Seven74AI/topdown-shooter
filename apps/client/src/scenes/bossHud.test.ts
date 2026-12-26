import { BOSS_ATTACK, BOSS_STATE, loadBalance } from "@topdown/shared";
import type * as Phaser from "phaser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EdgePlacer } from "../render/split/edgeMarks";
import { EdgeMarks } from "../render/split/edgeMarks";
import { ScreenLayout, type LayoutView } from "../render/split/screenLayout";
import { SplitMap } from "../render/split/splitMap";
import { BossHud } from "./BossHud";
import type { HudModel } from "./hudModel";
import { TV } from "./tvHudLayout";

vi.mock("../render/city/canvasTexture", async (orig) => ({ ...(await orig<typeof import("../render/city/canvasTexture")>()), guardTextures: () => {} }));
vi.mock("../render/fx/fxAtlases", async (orig) => ({ ...(await orig<typeof import("../render/fx/fxAtlases")>()), fxAtlasReady: () => false }));

interface Fake {
  visible: boolean;
  alpha: number;
  lines: number;
}
/** A game object that answers everything with itself and keeps what is asked about here. */
function fake(made: Fake[]): unknown {
  const o: Record<string | symbol, unknown> = { visible: true, lines: 0, depth: 0, frame: { name: "" }, texture: { key: "" } };
  const p: unknown = new Proxy(o, {
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === "setVisible") return (v: boolean) => ((t["visible"] = v), p);
      if (k === "setAlpha") return (a: number) => ((t["alpha"] = a), p);
      if (k === "clear") return () => ((t["lines"] = 0), p);
      if (k === "strokeTriangle") return () => ((t["lines"] = (t["lines"] as number) + 1), p);
      return () => p;
    },
  });
  made.push(p as Fake);
  return p;
}

const tv = loadBalance().controls.tv;

describe("Story 16.6: the boss's parts on the TV, each told once", () => {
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
  const BANNER = { x: 260, y: 3, w: 507, h: 122 };
  const SIGN = { x: 1055, y: 5, w: 220, h: 76 };
  const NONE = { x: 0, y: 0, w: 0, h: 0 };
  const draw = (ms: number, arrivalSee = 1): void => {
    placer.begin(5);
    const arrival = hud.arrivalShows(m, ms);
    hud.drawTv(m, 720 / 1080, ms, arrival ? BANNER : NONE, m.bossVisible && hud.attackShows(m) ? SIGN : NONE, arrivalSee, 1, placer, tv.lineFullM);
  };
  const shown = (list: Fake[]): number => list.filter((o) => o.visible).length;
  const arrows = (): number => graphics.reduce((n, g) => n + g.lines, 0);

  it.each([0, 1])("an arrow in every view but view %i, which shows the boss; nobody left: no arrow and nothing breaks", (hole) => {
    expect(map.layout.count).toBe(3);
    const v = map.layout.views[hole] as LayoutView;
    m.bossX = v.x + v.poly.cx;
    m.bossY = v.y + v.poly.cy;
    draw(0);
    expect(arrows()).toBe(2);
    expect(shown(images)).toBe(0); // it only walks: no sign, no banner
    m.marks = null;
    m.split = null;
    m.bossState = BOSS_STATE.NONE;
    m.bossVisible = false;
    expect(() => draw(5000)).not.toThrow();
    expect(arrows()).toBe(0);
  });

  it("review M1: the arrival banner gives way over a survivor and stays readable", () => {
    m.bossState = BOSS_STATE.WARNING;
    draw(0);
    const banner = images.find((o) => o.visible)!;
    expect(banner.alpha).toBeCloseTo(0.85, 6);
    draw(0, TV.ARRIVAL_SEE);
    expect(banner.alpha).toBeCloseTo(0.85 * TV.ARRIVAL_SEE, 6);
    expect(TV.ARRIVAL_SEE).toBeGreaterThan(TV.SEE_THROUGH);
  });

  it("the coming attack has one sign for everyone, with its time bar, gone with the attack", () => {
    m.bossState = BOSS_STATE.TELEGRAPH;
    m.bossAtkKind = BOSS_ATTACK.SLAM;
    m.bossAtkProgress = 0.5;
    draw(0);
    expect(shown(images)).toBe(1);
    m.bossState = BOSS_STATE.WALK;
    m.bossAtkProgress = -1;
    draw(16);
    expect(shown(images)).toBe(0);
  });

  it("the arrival's banner stands during the warning and a moment after, once", () => {
    m.bossVisible = false;
    m.bossState = BOSS_STATE.WARNING;
    draw(0);
    expect(shown(images)).toBe(1);
    m.bossVisible = true;
    m.bossState = BOSS_STATE.WALK;
    draw(1000);
    expect(shown(images)).toBe(1);
    draw(1600);
    expect(shown(images)).toBe(0);
  });
});
