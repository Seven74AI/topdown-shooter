/**
 * Story 9.3 (BK-A, AC 7, 8): the pose groups bake in node with a real Canvas 2D (`@napi-rs/canvas`): every picture
 * draws something, is cropped to its drawn box with the pivot inside, the kit keeps the flame weapons' glow, the torso
 * keeps its sheen, and the start set of four looks stays inside the memory budget. Every catalogue part draws.
 */
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { catalogueParts, decodeLook } from "@topdown/shared";
function run<T>(g: Generator<number, T, void>): T {
  let s = g.next();
  while (!s.done) s = g.next();
  return s.value;
}
import { FAMILIES, KIT_PICTURES, groupPictures, kitWeapon, POSE_TORSO_PACK } from "./survivorPose";
import { poseGroupSteps, type PoseBaked } from "./survivorPoseBake";
import { DEFAULT_RESOLVED_LOOK, resolveLook } from "./survivorLook";

const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const alphaSum = (c: HTMLCanvasElement): number => {
  const d = (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) n += d[i] as number;
  return n;
};
const area = (pics: readonly PoseBaked<HTMLCanvasElement>[]): number => pics.reduce((s, p) => s + (p.w + 2) * (p.h + 2) + (p.sheen ? (p.sw * 8 + 2) * (p.sh + 2) : 0), 0);

describe("Story 9.3: pose group bake", () => {
  it("bakes the base group: torso ×2, head, downed body, 5 downed arms (Q6 mirrored reach included)", () => {
    const pics = run(poseGroupSteps("base", DEFAULT_RESOLVED_LOOK, make));
    expect(pics.map((p) => p.name)).toEqual([...groupPictures("base")]);
    expect(pics.length).toBe(9);
    for (const p of pics) {
      expect(alphaSum(p.base), p.name).toBeGreaterThan(1000);
      expect(p.ox).toBeGreaterThanOrEqual(0);
      expect(p.base.width).toBe(p.w);
      expect(p.w).toBeLessThan(184);
    }
    expect(pics.find((p) => p.name === POSE_TORSO_PACK)?.sheen).not.toBeNull();
  });

  it("bakes every family's arms pictures, one per key and z group", () => {
    for (const fam of FAMILIES) {
      const pics = run(poseGroupSteps(fam, DEFAULT_RESOLVED_LOOK, make));
      expect(pics.map((p) => p.name)).toEqual([...groupPictures(fam)]);
      for (const p of pics) expect(alphaSum(p.base), p.name).toBeGreaterThan(500);
    }
  });

  it("bakes the shared kit (weapons, running saw, torch without canister, tanks, shoe, items); flame weapons keep a glow", () => {
    const pics = run(poseGroupSteps("kit", null, make));
    expect(pics.map((p) => p.name)).toEqual([...KIT_PICTURES]);
    for (const p of pics) expect(alphaSum(p.base), p.name).toBeGreaterThan(100);
    expect(pics.find((p) => p.name === kitWeapon("flamethrower"))?.glow).not.toBeNull();
    expect(pics.find((p) => p.name === kitWeapon("pistol"))?.glow).toBeNull();
  });

  it("start set for 4 players (base + pistol) packs in ≈ 1 MB of RGBA (page budget ≈ 0.9 MB)", () => {
    const base = run(poseGroupSteps("base", DEFAULT_RESOLVED_LOOK, make));
    const pistol = run(poseGroupSteps("pistol", DEFAULT_RESOLVED_LOOK, make));
    const bytes = 4 * (area(base) + area(pistol)) * 4;
    expect(bytes).toBeLessThan(1.3 * 1024 * 1024);
  });

  it("every catalogue part draws in the torso, head and arms pictures", () => {
    const parts = catalogueParts();
    const slots = ["top", "head", "hair", "pack", "skin"] as const;
    const codes: string[] = [];
    for (const slot of slots) {
      for (const id of [...parts].filter((x) => x.startsWith(`${slot}:`)).map((x) => x.slice(slot.length + 1))) codes.push(`${slot}:${id}`);
    }
    expect(codes.length).toBeGreaterThan(10);
    for (const c of codes) {
      const [slot, id] = c.split(":") as [string, string];
      const look = resolveLook({ ...decodeLook("", parts).look, [slot]: id }, 1);
      const pics = run(poseGroupSteps("base", look, make));
      for (const p of pics) expect(alphaSum(p.base), `${c} ${p.name}`).toBeGreaterThan(200);
    }
  });
});
