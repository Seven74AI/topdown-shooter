import { afterEach, describe, expect, it, vi } from "vitest";

const url = { lowFx: false };
const solo = { lowFx: false };
vi.mock("../../debug/urlOptions", () => ({ urlOptions: () => url }));
vi.mock("../../debug/soloDevSwitches", () => ({ soloUrlOptions: () => solo }));

import { fogSetting, fxLow, glowK, halfCap, rainK, subscribeFxSettings } from "./fxQuality";
import { replaceStoredSettings } from "../../settings/settings";

/** Story 9.6 (AC 4): the one quality source of the effects. */
afterEach(() => {
  url.lowFx = solo.lowFx = false;
  replaceStoredSettings({});
});

describe("Story 9.6: fxQuality", () => {
  it("fxLow merges the two ?fx=low readers (online urlOptions, the solo run's soloUrlOptions)", () => {
    expect(fxLow()).toBe(false);
    url.lowFx = true;
    expect(fxLow()).toBe(true);
    url.lowFx = false;
    solo.lowFx = true;
    expect(fxLow()).toBe(true);
  });

  it("halfCap(cap) halves under ?fx=low only", () => {
    expect(halfCap(40)).toBe(40);
    url.lowFx = true;
    expect(halfCap(40)).toBe(20);
  });

  it("rain / glow / fog follow Story 10.1's settings live (no reload), and a subscriber hears the change", () => {
    expect([rainK(), glowK(), fogSetting()]).toEqual([1, 1, "full"]);
    const heard: string[] = [];
    const off = subscribeFxSettings((s) => heard.push(`${s.rain}/${s.glow}`));
    replaceStoredSettings({ rain: "light", glow: "off", fog: "plain" });
    expect([rainK(), glowK(), fogSetting()]).toEqual([0.5, 0, "plain"]);
    replaceStoredSettings({ rain: "off", glow: "low" });
    expect([rainK(), glowK()]).toEqual([0, 0.5]);
    off();
    expect(heard).toEqual(["light/off", "off/low"]);
  });
});

describe("Story 9.6: every ?fx=low reader goes through fxLow()", () => {
  it("no client file reads lowFx from the URL options except fxQuality.ts (DustView, CityView, BurnView, FlameView, BossView, ZombieView caps, BeamSparkleView, FogView)", () => {
    const files = import.meta.glob("../../**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    const sources = Object.entries(files).filter(([p]) => !p.endsWith(".test.ts"));
    expect(sources.length).toBeGreaterThan(100); // liveness: the scan saw the client
    const readers = sources.filter(([, s]) => /(urlOptions\(\)|soloUrlOptions\([^)]*\)|\bopts)\.lowFx\b/.test(s)).map(([p]) => p);
    expect(readers).toEqual(["./fxQuality.ts"]);
    const scene = files["../../scenes/GameScene.ts"] as string;
    expect(scene).toMatch(/const lowFx = fxLow\(\);/);
    for (const view of ["BeamSparkleView(this, balance, lowFx)", "FogView(this, this.screenFog, lowFx)", "maxDustGrit, lowFx)", "BurnView(this, lowFx)", "FlameView(this, balance, lowFx)", "CityView(this, world.map, cam.zoom, lowFx,"]) expect(scene).toContain(view);
    expect(files["../ZombieView.ts"]).toMatch(/fxLow\(\) \? 0\.5 : 1/);
    expect(files["../BossView.ts"]).toMatch(/private readonly lowFx = fxLow\(\);/);
  });
});
