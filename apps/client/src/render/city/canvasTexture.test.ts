import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type * as Phaser from "phaser";
import { clientLog, textureFailures } from "../../debug/clientLog";
import { textureRegistry } from "../gfx/textureRegistry";
import { addCanvasTexture, addGeneratedTexture, addMirrorTexture, guardTextures, isPlaceholderTexture, refreshMirror, removeMirror } from "./canvasTexture";

/**
 * Story 13.10a (B1, B2, B4, B6): the one texture path, against a stand-in of Phaser 4.2.1's TextureManager (`create`,
 * `exists`, `remove`, `emit`) and Texture (`add`, `source[0].update`). The browser half (real Phaser, the fault
 * injected into WebGL) is `tools/checks/textureFailureDomLayout.test.ts`.
 */
interface FakeTex {
  key: string;
  frames: Map<string, number[]>;
  source: { image: FakeCanvas; update: () => void }[];
  uploads: number;
  add(name: string, src: number, x: number, y: number, w: number, h: number): unknown;
  getFrameNames(): string[];
  get(n: string): { cutX: number; cutY: number; cutWidth: number; cutHeight: number };
  refresh?: () => unknown;
}
interface FakeCanvas {
  width: number;
  height: number;
  ctxOpts: unknown[];
  getContext(t: string, o?: unknown): unknown;
  addEventListener(): void;
  removeEventListener(): void;
}

function fakeCanvas(w: number, h: number): FakeCanvas {
  const c: FakeCanvas = {
    width: w,
    height: h,
    ctxOpts: [],
    getContext: (_t: string, o?: unknown) => {
      c.ctxOpts.push(o);
      return { getImageData: () => ({ data: [0, 0, 0, 255] }) };
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return c;
}

function fakeScene(failTries = 0) {
  const list = new Map<string, FakeTex>();
  const events: string[] = [];
  const calls: [string, number, number, number, number][] = [];
  let fails = failTries;
  const textures = {
    exists: (k: string) => list.has(k),
    remove: (k: string) => list.delete(k),
    get: (k: string) => list.get(k),
    emit: (e: string) => events.push(e),
    create: (key: string, canvas: FakeCanvas, w: number, h: number) => {
      calls.push([key, canvas.width, canvas.height, w, h]);
      if (list.has(key)) return null;
      if (fails > 0) {
        fails--;
        list.set(key, {} as FakeTex); // a half-made texture: the retry must drop it first
        throw new DOMExceptionLike("The object is in an invalid state.");
      }
      const tex: FakeTex = {
        key,
        frames: new Map(),
        uploads: 0,
        source: [{ image: canvas, update: () => tex.uploads++ }],
        add: (name, _s, x, y, fw, fh) => tex.frames.set(name, [x, y, fw, fh]),
        getFrameNames: () => [...tex.frames.keys()].filter((n) => n !== "__BASE"),
        get: (n) => {
          const [x, y, fw, fh] = tex.frames.get(n) as number[];
          return { cutX: x as number, cutY: y as number, cutWidth: fw as number, cutHeight: fh as number };
        },
      };
      list.set(key, tex);
      return tex;
    },
  };
  return { scene: { textures } as unknown as Phaser.Scene, list, events, calls };
}

class DOMExceptionLike extends Error {
  override name = "InvalidStateError";
}

const notes = () => clientLog.lines().filter((l) => / note texture_(gen_)?failed /.test(l));

beforeEach(() => {
  clientLog.clear();
  textureFailures.textures = 0;
  textureFailures.generators = 0;
  (globalThis as { document?: unknown }).document = { createElement: () => fakeCanvas(300, 150) };
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  for (const k of textureRegistry.keys()) if (k.startsWith("t13_")) textureRegistry.unregister(k);
});

describe("Story 13.10a: addCanvasTexture (B1: textures.create, no CanvasTexture)", () => {
  it("makes a plain texture of the canvas: __BASE of the canvas size, the add events, refresh() re-uploads the source", () => {
    const { scene, list, events, calls } = fakeScene();
    const c = fakeCanvas(64, 32);
    const tex = addCanvasTexture(scene, "t13_a", c as unknown as HTMLCanvasElement);
    expect(tex).not.toBeNull();
    expect(calls).toEqual([["t13_a", 64, 32, 64, 32]]);
    expect(list.get("t13_a")?.frames.get("__BASE")).toEqual([0, 0, 64, 32]);
    expect(events).toEqual(["addtexture", "addtexture-t13_a"]);
    expect(c.ctxOpts).toEqual([{ willReadFrequently: true }]); // as the CanvasTexture constructor asked
    expect(tex?.refresh()).toBe(tex);
    expect(list.get("t13_a")?.uploads).toBe(1);
    expect(notes()).toEqual([]);
    expect(isPlaceholderTexture(tex)).toBe(false); // 13.10a L3
    expect(isPlaceholderTexture(null)).toBe(false);
  });

  it("returns null for a key in use and makes nothing", () => {
    const { scene, calls } = fakeScene();
    addCanvasTexture(scene, "t13_b", fakeCanvas(4, 4) as unknown as HTMLCanvasElement);
    expect(addCanvasTexture(scene, "t13_b", fakeCanvas(4, 4) as unknown as HTMLCanvasElement)).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe("Story 13.10a: a failed texture (B2 retry, placeholder; B4 notes and counter)", () => {
  it("one failed try: logged (attempt 1, no fallback), the retry makes the real texture", () => {
    const { scene, list } = fakeScene(1);
    const tex = addCanvasTexture(scene, "t13_c", fakeCanvas(10, 20) as unknown as HTMLCanvasElement);
    expect(tex).not.toBeNull();
    expect(list.get("t13_c")?.source[0]?.image.width).toBe(10);
    expect(notes()).toHaveLength(1);
    expect(notes()[0]).toMatch(/note texture_failed key=t13_c w=10 h=20 attempt=1 fallback=false error=InvalidStateError: The object is in an invalid state\./);
    expect(textureFailures.textures).toBe(1);
  });

  it("both tries fail: a 1 × 1 placeholder keeps the key, the frames (same names and sizes) and a repaint-free registry entry", () => {
    const { scene, list } = fakeScene(2);
    const c = fakeCanvas(200, 100);
    let painted = 0;
    const tex = addGeneratedTexture(scene, "t13_d", c as unknown as HTMLCanvasElement, () => painted++, (t) => {
      t.add("a", 0, 0, 0, 50, 40);
      t.add("b", 0, 50, 0, 150, 100);
    });
    expect(tex).not.toBeNull();
    const made = list.get("t13_d") as FakeTex;
    expect(isPlaceholderTexture(tex)).toBe(true); // 13.10a L3: what fxAtlasReady checks
    expect([made.source[0]?.image.width, made.source[0]?.image.height]).toEqual([1, 1]);
    expect(made.frames.get("__BASE")).toEqual([0, 0, 200, 100]);
    expect(made.frames.get("a")).toEqual([0, 0, 50, 40]);
    expect(made.frames.get("b")).toEqual([50, 0, 150, 100]);
    expect(notes().map((l) => /attempt=(\d) fallback=(\w+)/.exec(l)?.slice(1).join(":"))).toEqual(["1:false", "2:true"]);
    expect(textureFailures.textures).toBe(2);
    // a restore re-uploads the placeholder and never repaints the lost picture
    expect(textureRegistry.has("t13_d")).toBe(true);
    const before = painted;
    textureRegistry.rebuildAll();
    expect(painted).toBe(before);
    expect(made.uploads).toBe(1);
  });

  it("even the placeholder fails: null, logged as attempt 3, nothing thrown", () => {
    const { scene, list } = fakeScene(3);
    expect(addCanvasTexture(scene, "t13_e", fakeCanvas(8, 8) as unknown as HTMLCanvasElement)).toBeNull();
    expect(list.has("t13_e")).toBe(false);
    expect(notes()).toHaveLength(3);
    expect(notes()[2]).toMatch(/attempt=3 fallback=false/);
    expect(textureFailures.textures).toBe(3);
  });

  it("a mirror texture goes through the same net (B6: refreshMirror re-uploads the placeholder)", () => {
    const { scene, list } = fakeScene(2);
    const c = fakeCanvas(16, 16) as unknown as HTMLCanvasElement;
    const key = addMirrorTexture(scene, c);
    expect(list.has(key)).toBe(true);
    refreshMirror(scene, c);
    expect(list.get(key)?.uploads).toBe(1);
    removeMirror(scene, c);
    expect(list.has(key)).toBe(false);
  });
});

describe("Story 13.10a: guardTextures (B3)", () => {
  it("a throwing generator is logged (gen, error, no URL) and the caller goes on", () => {
    let after = 0;
    guardTextures("ensureSomething", () => {
      const e = new Error("boom");
      e.stack = "Error: boom\n    at ensureSomething (https://hordes.example/assets/main-abc.js:1:2)\n    at x (capacitor://localhost/a.js:3:4)";
      throw e;
    });
    after++;
    expect(after).toBe(1);
    expect(notes()).toHaveLength(1);
    expect(notes()[0]).toMatch(/note texture_gen_failed gen=ensureSomething error=Error: boom \| at ensureSomething \(\/assets\/main-abc\.js:1:2\)/);
    expect(notes()[0]).not.toMatch(/https?:|capacitor:|hordes/);
    expect(textureFailures.generators).toBe(1);
  });

  it("a generator that works runs once, nothing logged", () => {
    let runs = 0;
    guardTextures("ok", () => void runs++);
    expect(runs).toBe(1);
    expect(notes()).toEqual([]);
  });
});
