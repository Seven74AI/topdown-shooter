import { createCanvas } from "@napi-rs/canvas";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 }, Textures: { FilterMode: { LINEAR: 0 } } }));

import { ensureCharacterSheets, needSheet } from "./charactersAtlas";
import { artBox, artSide, charArts } from "./charactersFrames";
import { type PhaserFrame, newPhaserFrame } from "./phaserFrame.testkit";

/** A texture manager as the sheets need it, with Phaser's own frames. */
function fakeTextures() {
  const list = new Map<string, Map<string, PhaserFrame>>();
  return {
    list,
    exists: (k: string) => list.has(k),
    remove: (k: string) => list.delete(k),
    emit: () => {},
    get: (k: string) => list.get(k),
    create: (key: string, canvas: unknown) => {
      const frames = new Map<string, PhaserFrame>();
      list.set(key, frames);
      return {
        key,
        source: [{ image: canvas, update: () => {} }],
        add: (n: string, _s: number, x: number, y: number, w: number, h: number) => void frames.set(n, newPhaserFrame(n, x, y, w, h)),
        get: (n: string) => frames.get(n),
        getFrameNames: () => [...frames.keys()],
        setFilter: () => {},
        refresh: () => {},
      };
    },
  };
}

describe("choice 27 B: the sheets a run really makes", () => {
  const g = globalThis as { document?: unknown };
  g.document = { createElement: () => Object.assign(createCanvas(1, 1), { addEventListener: () => {}, removeEventListener: () => {} }) };
  afterAll(() => void delete g.document);

  it("a picture kept in part says its whole size, in every sheet that has one; the others are whole", () => {
    const textures = fakeTextures();
    ensureCharacterSheets({ textures } as never);
    const cut = charArts().filter((a) => a.crop);
    expect(cut.length).toBe(20 + 2 * (10 + 17 + 20)); // the Grabber's two walks; 35 D: the Stalker's runs, blows and legs
    const keys = new Set(cut.map((a) => a.sheet));
    for (const key of keys) {
      needSheet(key);
      const frames = textures.list.get(key);
      for (const a of charArts()) {
        if (a.sheet !== key) continue;
        const f = frames?.get(a.frame) as PhaserFrame;
        expect([f.realWidth, f.realHeight], a.frame).toEqual([artSide(a), artSide(a)]);
        expect(f.width, a.frame).toBe(artBox(a).w);
        expect(f.width < f.realWidth, a.frame).toBe(a.crop !== undefined);
      }
    }
  });
});
