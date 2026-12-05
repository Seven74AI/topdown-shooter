/**
 * Story 9.3 (BK-A) and review L6 / L7: the pose textures' requests. A request made before the bake exists is asked
 * again on a later frame (L6); a group cancelled after it was sent is dropped when it comes back, without using the
 * frame's single pose landing (L7); a landed group becomes one registered texture with its frames and pivots.
 */
import { createCanvas } from "@napi-rs/canvas";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 }, TintModes: { MULTIPLY: 0 } }));
import { fakeScene } from "./darkness/fakeScene.testkit";
import { textureRegistry } from "./gfx/textureRegistry";
import { charBakeForTests, clearCharCacheForTests, newCharBake, pumpCharBake, receiveCharWorkerResult, requestPoseGroup, setCharBakeForTests } from "./city/charactersAtlas";
import { POSE_KIT_KEY, SurvivorPoseTextures } from "./SurvivorPoseTextures";

const napiCanvas = (): HTMLCanvasElement => Object.assign(createCanvas(1, 1), { addEventListener: () => {}, removeEventListener: () => {} }) as unknown as HTMLCanvasElement;
const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const px = (w: number, h: number): ImageData => (make(w, h).getContext("2d") as CanvasRenderingContext2D).createImageData(w, h);
const pic = (name: string) => ({ name, ox: 2, oy: 2, base: px(4, 4), glow: null, sheen: null, w: 4, h: 4, sw: 0, sh: 0, sox: 0, soy: 0 });

afterEach(() => {
  clearCharCacheForTests();
  setCharBakeForTests(null);
});

describe("Story 9.3: pose textures", () => {
  it("review L6: a request made before the bake exists is asked again once it does", () => {
    setCharBakeForTests(null);
    const fs = fakeScene();
    const tx = new SurvivorPoseTextures(fs.scene, napiCanvas);
    tx.setLook("p1", "", 1);
    expect(requestPoseGroup("x", "kit", null, () => {})).toBe(false); // no bake: refused
    const b = newCharBake(new Map(), make, []);
    setCharBakeForTests(b);
    tx.beginFrame();
    const keys = b.queue.flatMap((t) => (t.kind === "pose" ? [t.pose.key] : []));
    expect(keys).toContain("pose:kit");
    expect(keys).toContain("pose:p1:base");
    tx.dispose();
  });

  it("review L7: a cancelled group coming back from the worker is dropped and doesn't take the frame's landing", () => {
    const b = newCharBake(new Map(), make, []);
    b.idle = false;
    setCharBakeForTests(b);
    const fs = fakeScene();
    const tx = new SurvivorPoseTextures(fs.scene, napiCanvas);
    tx.setLook("p1", "", 1); // asks the kit and p1's base
    const kitTask = b.queue.find((t) => t.kind === "pose" && t.pose.key === "pose:kit");
    const baseTask = b.queue.find((t) => t.kind === "pose" && t.pose.key === "pose:p1:base");
    expect(kitTask && baseTask).toBeTruthy();
    // pretend both were sent to a worker, then p1 leaves
    b.inFlight.push(...b.queue.splice(0));
    tx.remove("p1");
    const baseId = (baseTask as { pose: { id: number } }).pose.id;
    const kitId = (kitTask as { pose: { id: number } }).pose.id;
    receiveCharWorkerResult(b, { gen: b.gen, kind: "pose", id: baseId, pics: [pic("pose_torso_pack")] });
    receiveCharWorkerResult(b, { gen: b.gen, kind: "pose", id: kitId, pics: [pic("kit_shoe_a")] });
    pumpCharBake(b, 1e9, 1e9);
    expect(tx.kitKey).toBe(POSE_KIT_KEY); // the kit landed this same frame: the dropped base took no landing
    expect(b.posesArrived.length).toBe(0);
    expect(textureRegistry.has(POSE_KIT_KEY)).toBe(true);
    expect(tx.frameInfo(POSE_KIT_KEY, "kit_shoe_a")).toEqual({ ox: 0.5, oy: 0.5 });
    expect(charBakeForTests()).toBe(b);
    tx.dispose();
  });
});
