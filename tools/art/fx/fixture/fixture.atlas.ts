/**
 * Story 9.6 (AC 2): the TEST fixture family of the FX atlas tool (`npm run art:fx -- --fixture`). Not shipped: its
 * atlas is written next to this file (`fixture.webp` / `fixture.json`), never into the client. It follows the atlas
 * page contract (`tools/art/fx.ts`): it awaits a look's `bake()` (top-level await), uses what only a browser canvas has
 * (`ctx.filter` blur), leaves transparent margins to crop (`ox, oy`), and exports `frames` named
 * `fx_fixture_<name>_<variant>`. The drawing helpers come from the proposal page's kit (`docs/art/photoreal-5`), so the
 * drift check sees a real page's source list.
 */
import { idle, make, radialTex, rng } from "../../../../docs/art/photoreal-5/src/kit";

/** A stand-in for an approved look: textures made once by `bake()`, read after it. */
const look = {
  glow: null as HTMLCanvasElement | null,
  puffs: [] as HTMLCanvasElement[],
  dot: null as HTMLCanvasElement | null,
  async bake(): Promise<void> {
    this.glow = radialTex(48, [
      [0, "rgba(255,214,150,0.9)"],
      [0.5, "rgba(255,150,60,0.35)"],
      [1, "rgba(255,120,40,0)"],
    ]);
    await idle(); // a look may yield to the browser while it bakes
    const r = rng(0x5eed);
    for (let k = 0; k < 2; k++) {
      const c = make(64, 64);
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.filter = "blur(4px)"; // browser-only: node canvas has no filter (9.14 B9)
      g.fillStyle = `rgba(${120 + Math.round(r() * 40)}, ${110 + k * 10}, 100, 0.8)`;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(22 + r() * 20, 22 + r() * 20, 6 + r() * 6, 0, Math.PI * 2);
        g.fill();
      }
      this.puffs.push(c);
    }
    // a small mark in a big transparent canvas: the tool crops it (ox, oy ≠ 0)
    const d = make(40, 30);
    const g = d.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = "#56120b";
    g.fillRect(25, 5, 6, 4);
    this.dot = d;
  },
};

await look.bake();

export const frames: Record<string, HTMLCanvasElement> = {
  fx_fixture_glow_a: look.glow as HTMLCanvasElement,
  fx_fixture_puff_a: look.puffs[0] as HTMLCanvasElement,
  fx_fixture_puff_b: look.puffs[1] as HTMLCanvasElement,
  fx_fixture_dot_a: look.dot as HTMLCanvasElement,
};
