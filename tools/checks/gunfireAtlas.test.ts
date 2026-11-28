import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ML } from "../../apps/client/src/render/gunFx";
import type { FxFrame } from "../../apps/client/src/render/fx/fxKitCore";

/** Story 9.16 (T1, AC 7): the shipped `gunfire` FX atlas has the looks' frames, and ML-A's sweeps stop at the range. */
describe("Story 9.16: the gunfire atlas (T1)", () => {
  const json = JSON.parse(readFileSync(new URL("../../apps/client/src/render/fx/atlas/gunfire.json", import.meta.url), "utf8")) as { frames: Record<string, FxFrame>; width: number; height: number };
  it("has every frame the looks use (MZ-A 4 shapes × 3, SG-G, TR-G, HT-G, BL-G, BT-G, ML-A 2 × 4, CS-A, BF-G)", () => {
    const need = [
      ...["pistol", "rifle", "shotgun", "turret"].flatMap((k) => [0, 1, 2].map((f) => `mz_${k}_${f}`)),
      "mz_pool_a",
      "sg_bloom_0",
      "sg_bloom_2",
      "round_head_gun",
      "round_tail_turret",
      "hit_mist_a",
      "blood_pool_2",
      "blood_gloss_2",
      "hand_print_1",
      "trail_smear_2",
      "sweep_machete_3",
      "sweep_axe_3",
      "spark_2",
      "saw_wedge_a",
      "outline_upgrade_a",
      "trap_jaw_a",
      "wreck_half_1",
      "splinter_metal_5",
      "sawdust_c",
    ];
    for (const n of need) expect(json.frames[`fx_gunfire_${n}`], n).toBeDefined();
  });

  it("ML-A: no sweep pixel lies past the weapon's range (machete 1.8 m, axe 2.2 m; AC 7)", async () => {
    const { loadImage, createCanvas } = await import("@napi-rs/canvas");
    const img = await loadImage(readFileSync(new URL("../../apps/client/src/render/fx/atlas/gunfire.webp", import.meta.url)));
    const cv = createCanvas(json.width, json.height);
    const g = cv.getContext("2d");
    g.drawImage(img, 0, 0);
    let checked = 0;
    for (const [weapon, range] of [
      ["machete", 1.8],
      ["axe", 2.2],
    ] as const) {
      for (let k = 0; k < 4; k++) {
        const f = json.frames[`fx_gunfire_sweep_${weapon}_${k}`] as FxFrame;
        const data = g.getImageData(f.x, f.y, f.w, f.h).data;
        let maxR = 0;
        for (let y = 0; y < f.h; y++)
          for (let x = 0; x < f.w; x++) {
            if ((data[(y * f.w + x) * 4 + 3] as number) === 0) continue;
            checked++;
            const px = f.ox + x + 0.5 - f.sw / 2;
            const py = f.oy + y + 0.5 - f.sh / 2;
            maxR = Math.max(maxR, Math.hypot(px, py) / ML.pxPerM);
          }
        expect(maxR, `${weapon} frame ${k}`).toBeLessThanOrEqual(range + 1 / ML.pxPerM);
        expect(maxR).toBeGreaterThan(range * 0.85); // and it does reach the rim
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});

