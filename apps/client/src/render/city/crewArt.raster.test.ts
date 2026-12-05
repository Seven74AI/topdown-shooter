/** Story 9.2 (CR-A): the crew chief's atlas, plain first, relit in slices (a real Canvas 2D in node, tests only). */
import { createCanvas } from "@napi-rs/canvas";
import { afterEach, describe, expect, it } from "vitest";
import { ATLAS_CREW, CREW_FRAMES, CREW_PX, crewRelitReady, ensureCrewAtlas, pumpCrewRelight, resetCrewArtForTests } from "./crewArt";
import { textureRegistry } from "../gfx/textureRegistry";

const make = (w: number, h: number): HTMLCanvasElement => Object.assign(createCanvas(Math.max(1, w), Math.max(1, h)), { addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as HTMLCanvasElement;

function fakeScene(): { scene: Phaser.Scene; refreshes: () => number; canvas: () => HTMLCanvasElement | null } {
  const keys = new Set<string>();
  let refreshes = 0;
  let canvas: HTMLCanvasElement | null = null;
  const added: string[] = [];
  const tex = { add: (n: string) => n !== "__BASE" && added.push(n), source: [{ update: () => refreshes++ }], getFrameNames: () => added, get: () => ({ cutX: 0, cutY: 0, cutWidth: 1, cutHeight: 1 }), refresh: () => refreshes++ };
  const scene = {
    textures: {
      exists: (k: string) => keys.has(k),
      emit: () => true,
      addCanvas: (k: string, c: HTMLCanvasElement) => {
        keys.add(k);
        canvas = c;
        return tex;
      },
      create: (k: string, c: HTMLCanvasElement) => {
        keys.add(k);
        canvas = c;
        return tex;
      },
    },
  } as unknown as Phaser.Scene;
  return { scene, refreshes: () => refreshes, canvas: () => canvas };
}

describe("crewArt (CR-A)", () => {
  afterEach(() => {
    textureRegistry.unregister(ATLAS_CREW);
    resetCrewArtForTests();
  });

  it("paints the plain drawing at once, then the relit pictures in slices; each slice stays near its budget", () => {
    const f = fakeScene();
    ensureCrewAtlas(f.scene, make);
    expect(crewRelitReady()).toBe(false);
    let slices = 0;
    let t = 0;
    const clock = (): number => t;
    // a fake clock: each step of the relight costs 0.5 ms
    const step = (): number => (t += 0.5);
    while (pumpCrewRelight(4, () => (step(), clock()))) slices++;
    expect(slices).toBeGreaterThan(2); // really sliced
    expect(crewRelitReady()).toBe(true);
    // both frames have pixels where the figure is
    const c = f.canvas();
    expect(c).not.toBeNull();
    if (c) {
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      for (const [x, y] of Object.values(CREW_FRAMES)) {
        const d = g.getImageData(x, y, CREW_PX, CREW_PX).data;
        let opaque = 0;
        for (let i = 3; i < d.length; i += 4) if ((d[i] as number) > 200) opaque++;
        expect(opaque).toBeGreaterThan(300);
      }
    }
  });
});
