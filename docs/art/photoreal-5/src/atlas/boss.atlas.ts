/**
 * Story 9.21: the `boss` FX atlas page (9.6 contract, `tools/art/fx.ts`): the pictures of the Behemoth's picked warning
 * looks, drawn by the proposal page's own bake code. The game draws them (`render/bossWarnFx.ts`) with the numbers in
 * `render/bossWarnLook.ts`; this page reads the shapes both must agree on from `render/bossWarnFrames.ts`.
 *
 * - SD-A: the rim of light's 45° segment round 4.5 m, the lit tick, the hot head, the red light pool, the spark streak.
 * - TH-R: TH-A's rim segment round 3 m (SD-A's tick, head and pool), the relit chunks (road / rubble / burnt car), their
 *   contact shadow, the bits.
 * - CL-A: the edge strip of light (14 × 0.9 m, cropped per lane), the sweep's front, the chevron of light.
 * - CR-R: the amber bar of light at the wall and the amber pool (no CRASH word).
 * - BD-R: the 3 ground billows (80², contact shadow baked, never turned; tinted b8ada0 in the game) and the grit.
 * - P1-G: the warning plates as a real screen (P1-A's bloom, scanlines and sheen baked; no run-time filter), in the
 *   bundled Oswald face.
 * Not here: the ground damage (GD-R), which the game bakes from its own `drawGroundDamage` (`groundDamageBake.ts`, B1).
 *
 * A rim segment is drawn into a square centred on the ring's centre: the tool crops it to its light and records the
 * crop, so `cropOrigin` puts the ring's centre at the sprite's position (9.6 B6).
 */
import { make } from "../kit";
import { ringSegment, glowTex, streakTex, screenLook } from "../telegraphs-art";
import { chunkTex, edgeStrip, litTick, shadowTex, bitTex, laneFront, laneChevron, crashBarTex } from "../telegraphs-tex";
import { groundBillow } from "../matter-r2-tex";
import { litPuff } from "../matter-tex";
import { BW_FRAME, CL_EDGE, SD_RIM, TH_RIM, ringPageSidePx, type RingSegSpec } from "../../../../../apps/client/src/render/bossWarnFrames";
import { HUD_ART_SCALE, HUD_PAD, HUD_PLATES, drawHudPlate, type HudPlate } from "../../../../../apps/client/src/render/city/hudWarnArt";
import oswald600 from "../../../../../node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2";
import oswald700 from "../../../../../node_modules/@fontsource/oswald/files/oswald-latin-700-normal.woff2";

/** The ring's segment centred on its ring's centre. */
function rimPage(s: RingSegSpec): HTMLCanvasElement {
  const seg = ringSegment(s.R, { inM: s.inM, outM: s.outM, core: s.core, pxm: s.pxm, seed: s.seed });
  const side = ringPageSidePx(s);
  const c = make(side, side);
  c.getContext("2d")!.drawImage(seg.tex, side / 2 + seg.x0 * s.pxm, side / 2 + seg.y0 * s.pxm);
  return c;
}

/** A plate as today's game frame (its art scale and glow pad), then rendered as a screen. */
function platePage(plate: HudPlate): HTMLCanvasElement {
  const { w, h } = HUD_PLATES[plate];
  const c = make((w + 2 * HUD_PAD) * HUD_ART_SCALE, (h + 2 * HUD_PAD) * HUD_ART_SCALE);
  const g = c.getContext("2d")!;
  g.translate(HUD_PAD * HUD_ART_SCALE, HUD_PAD * HUD_ART_SCALE);
  g.scale(HUD_ART_SCALE, HUD_ART_SCALE);
  drawHudPlate(g, plate);
  return screenLook(c, HUD_ART_SCALE);
}

// the HUD face, as the game bundles it (@fontsource/oswald 600 / 700)
for (const [src, weight] of [
  [oswald600, "600"],
  [oswald700, "700"],
] as const) {
  const f = new FontFace("Oswald", `url(${src})`, { weight });
  await f.load();
  document.fonts.add(f);
}

const billows: HTMLCanvasElement[] = [];
for (const s of [1, 2, 3]) billows.push(groundBillow(80, 40 + s));

export const frames: Record<string, HTMLCanvasElement> = {
  [BW_FRAME.sdRim]: rimPage(SD_RIM),
  [BW_FRAME.thRim]: rimPage(TH_RIM),
  [BW_FRAME.tick]: litTick(),
  [BW_FRAME.head]: glowTex(64, "255,246,232", "255,64,34", 0.1),
  [BW_FRAME.pool]: glowTex(128, "255,110,80", "255,36,24", 0.03),
  [BW_FRAME.poolAmber]: glowTex(128, "255,214,140", "255,150,30", 0.04),
  [BW_FRAME.spark]: streakTex(),
  [BW_FRAME.shadow]: shadowTex(64, 0.55),
  [BW_FRAME.edge]: edgeStrip(CL_EDGE.lenM, CL_EDGE.wM, CL_EDGE.pxm, CL_EDGE.seed).tex,
  [BW_FRAME.front]: laneFront(),
  [BW_FRAME.chevron]: laneChevron(),
  [BW_FRAME.crashBar]: crashBarTex(),
  [BW_FRAME.grit]: litPuff(24, 70, { rag: 0.3, scale: 2, alpha: 0.9, shade: 1.4 }),
  [BW_FRAME.plate.tag]: platePage("tag"),
  [BW_FRAME.plate.danger]: platePage("danger"),
  [BW_FRAME.plate.slam]: platePage("slam"),
  [BW_FRAME.plate.charge]: platePage("charge"),
  [BW_FRAME.plate.throw]: platePage("throw"),
  [BW_FRAME.plate.banner]: platePage("banner"),
};
BW_FRAME.chunk.forEach((name, k) => (frames[name] = chunkTex(k, 112)));
BW_FRAME.bit.forEach((name, k) => (frames[name] = bitTex(k)));
BW_FRAME.billow.forEach((name, k) => (frames[name] = billows[k] as HTMLCanvasElement));
