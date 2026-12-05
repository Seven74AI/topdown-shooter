/**
 * Story 9.3 (AC 2, 4, 5; dead-city-model §6 step 6): the pose view's layer order per family and key, as the page's
 * `drawSurvivor`: shoulder weapons torso → arms under → weapon → arms over → arms top → head; hip weapons arms under →
 * weapon → arms over → torso → head; the item in its hand's layer; downed: weapon on the ground → body → head → arms.
 * WK-B: the shoes show only while walking. Depths stay within ±0.001 of the body. A fake scene, no Phaser.
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 } }));
import type { PlayerState } from "@topdown/shared";
import { KEYS, KIT_SHOE, POSE_HEAD, POSE_TORSO_PACK, armsName, familyOf, weaponZ, zGroups, type Family } from "./city/survivorPose";
import { POSE_BAND, POSE_BANDS, SurvivorPoseView, type PoseFrame } from "./SurvivorPoseView";
import { newPoseNow, type PoseNow } from "./survivorPosePlan";
import { keyOf } from "./city/survivorPose";
import type { SurvivorPoseTextures } from "./SurvivorPoseTextures";

class Img {
  texture = { key: "" };
  frame = { name: "" };
  x = 0;
  y = 0;
  depth = 0;
  visible = true;
  alpha = 1;
  blendMode = 0;
  rotation = 0;
  setTexture(k: string, f: string): this {
    this.texture = { key: k };
    this.frame = { name: f };
    return this;
  }
  setOrigin(): this {
    return this;
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setRotation(r: number): this {
    this.rotation = r;
    return this;
  }
  setScale(): this {
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setTint(): this {
    return this;
  }
  setBlendMode(b: number): this {
    this.blendMode = b;
    return this;
  }
  destroy(): void {}
}
const scene = { add: { image: (_x: number, _y: number, k: string, f: string) => new Img().setTexture(k, f) } } as never;
const tex = {
  kitKey: "kit",
  keyOf: (_id: string, g: string) => `t_${g}`,
  frameInfo: (_k: string, f: string) => (f === "kit_w_unknown_gun" ? undefined : { ox: 0.5, oy: 0.5 }),
} as unknown as SurvivorPoseTextures;
const frame = (walk = 0): PoseFrame => ({ playerId: "p", x: 0, y: 0, face: 0, sway: 0, breath: 1, timeMs: 0, alpha: 1, tint: 0xffffff, depth: 10, glow: 1, sheenStep: 0, walkM: 0.3, walkDir: 0, walk });
const player = (status: PlayerState["status"] = "alive"): PlayerState => ({ status }) as PlayerState;
function pose(fam: Family | "down", id: string): PoseNow {
  const o = newPoseNow();
  const k = keyOf(fam, id);
  o.fam = fam;
  o.a = k;
  o.wx = k.w.x;
  o.wy = k.w.y;
  o.wa = k.w.a;
  o.tw = k.tw;
  o.lean = k.lean;
  return o;
}
const WEAPON_OF: Readonly<Record<Family, string>> = { pistol: "pistol", smg: "smg", rifle: "assault_rifle", machete: "machete", axe: "fire_axe", chainsaw: "chainsaw", flame_ft: "flamethrower", flame_gt: "gas_torch", launcher: "grenade_launcher" };

describe("Story 9.3: pose view layer order", () => {
  for (const fam of Object.keys(KEYS) as Family[]) {
    for (const key of KEYS[fam]) {
      it(`${fam} / ${key.id}`, () => {
        const v = new SurvivorPoseView(scene, 0.4);
        const w = WEAPON_OF[fam];
        expect(familyOf(w)).toBe(fam);
        expect(v.update(tex, player(), w, pose(fam, key.id), frame())).toBe(true);
        const order = v.layerOrder.filter((n) => !/_glow$|_sheen\d$/.test(n)); // the additive layers sit on their picture (glow on top)
        const at = (n: string): number => order.indexOf(n);
        const torso = at(fam === "flame_ft" ? "pose_torso_nopack" : POSE_TORSO_PACK);
        const weapon = order.findIndex((n) => n.startsWith("kit_w_"));
        expect(torso).toBeGreaterThanOrEqual(0);
        expect(weapon).toBeGreaterThanOrEqual(0);
        expect(at(POSE_HEAD)).toBe(order.length - 1);
        if (weaponZ(fam, key.id) === "over") expect(torso).toBeLessThan(weapon);
        else expect(weapon).toBeLessThan(torso);
        for (const z of zGroups(fam, key.id)) {
          const a = at(armsName(fam, key.id, z));
          expect(a, z).toBeGreaterThanOrEqual(0);
          if (z === "under") expect(a).toBeLessThan(weapon);
          if (z === "over") expect(a).toBeGreaterThan(weapon);
          if (z === "top") expect(a).toBeGreaterThan(torso);
        }
        expect(order).not.toContain(KIT_SHOE); // standing still: no shoes
        v.destroy();
      });
    }
  }

  it("WK-B: the shoes show while walking, under everything", () => {
    const v = new SurvivorPoseView(scene, 0.4);
    v.update(tex, player(), "pistol", pose("pistol", "hold"), frame(1));
    const order = v.layerOrder;
    expect(order.slice(0, 2)).toEqual([KIT_SHOE, KIT_SHOE]);
  });

  it("downed: the weapon on the ground, the body, the head, then the arms (the raised arm over the head)", () => {
    const v = new SurvivorPoseView(scene, 0.4);
    v.update(tex, player("downed"), "pistol", pose("down", "waveA"), frame());
    expect(v.layerOrder.filter((n) => !/_glow$|_sheen\d$/.test(n))).toEqual(["kit_w_pistol", "pose_down_body", POSE_HEAD, "pose_down_wavea"]);
  });

  it("not ready (no kit, no base or the family not landed): hides and reports false", () => {
    const v = new SurvivorPoseView(scene, 0.4);
    const none = { ...tex, kitKey: null } as unknown as SurvivorPoseTextures;
    expect(v.update(none, player(), "pistol", pose("pistol", "hold"), frame())).toBe(false);
    const noFam = { ...tex, keyOf: (_i: string, g: string) => (g === "base" ? "t_base" : null) } as unknown as SurvivorPoseTextures;
    expect(v.update(noFam, player(), "pistol", pose("pistol", "hold"), frame())).toBe(false);
    expect(v.update(noFam, player("downed"), "pistol", pose("down", "waveA"), frame())).toBe(true); // downed needs only the base
  });
});

describe("Story 9.3 review H1: one depth band per survivor", () => {
  it("two survivors' layers never interleave (8 bands), and stay within ±0.001 of the body depth", () => {
    const bands: [number, number][] = [];
    for (let slot = 0; slot < POSE_BANDS; slot++) {
      const v = new SurvivorPoseView(scene, 0.4);
      const f = { ...frame(1), depth: 10 + POSE_BAND * slot };
      v.update(tex, player(), "flamethrower", pose("flame_ft", "valveA"), f);
      const ds = (v as unknown as { all: Img[] }).all.filter((i) => i.visible).map((i) => i.depth);
      bands.push([Math.min(...ds), Math.max(...ds)]);
    }
    for (let i = 1; i < POSE_BANDS; i++) expect((bands[i] as [number, number])[0]).toBeGreaterThan((bands[i - 1] as [number, number])[1]);
    expect((bands[0] as [number, number])[0]).toBeGreaterThan(10 - 0.001);
    expect((bands[POSE_BANDS - 1] as [number, number])[1]).toBeLessThan(10 + 0.001);
  });
});

describe("Story 9.3: a weapon with no held picture", () => {
  it("keeps today's body + gun (not ready)", () => {
    const v = new SurvivorPoseView(scene, 0.4);
    expect(v.update(tex, player(), "unknown_gun", pose("rifle", "hold"), frame())).toBe(false);
  });
});
