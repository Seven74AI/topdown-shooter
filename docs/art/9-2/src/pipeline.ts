/**
 * Story 9.2 proposal: the pipeline per part, with numbers measured on this page (Chromium, 2D canvas).
 */
import { allTiles } from "./mat";
import { make, renderNow, WHOLE } from "./render";
import { renderTake, DEFAULT_OPTS } from "./takeA";
import { crewA } from "./heli";

function h(tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const k of kids) e.append(k);
  return e;
}
const flush = (c: HTMLCanvasElement): void => void c.getContext("2d")!.getImageData(0, 0, 1, 1);
const blobOf = (c: HTMLCanvasElement, type: string, q?: number): Promise<number> => new Promise((r) => c.toBlob((b) => r(b ? b.size : 0), type, q));

export interface PipeNumbers {
  atlasW: number;
  atlasH: number;
  webp: number;
  png: number;
  tileGenMs: number;
  now: number[];
  takeA: number[];
}
export const pipeNumbers: Partial<PipeNumbers> = {};

/** Packs every material tile into one sheet (shelf packing, 2 px padding, ≤ 2048 wide), like `packAtlas`. */
function packTiles(): HTMLCanvasElement {
  const tiles = [...allTiles().values()].sort((a, b) => b.canvas.height - a.canvas.height);
  const W = 2048;
  let x = 0;
  let y = 0;
  let row = 0;
  const pos: [number, number][] = [];
  for (const t of tiles) {
    if (x + t.canvas.width > W) {
      x = 0;
      y += row + 2;
      row = 0;
    }
    pos.push([x, y]);
    x += t.canvas.width + 2;
    row = Math.max(row, t.canvas.height);
  }
  const usedW = Math.max(...pos.map(([px], i) => px + tiles[i]!.canvas.width));
  const c = make(usedW, y + row);
  const g = c.getContext("2d")!;
  tiles.forEach((t, i) => g.drawImage(t.canvas, pos[i]![0], pos[i]![1]));
  return c;
}

export function pipelineSection(root: HTMLElement): void {
  const out = h("div", {});
  const btn = h("button", {}, "Measure now (renders every stage twice, ~10–20 s)");
  root.append(
    h("table", {},
      h("tr", {}, h("th", {}, "Part"), h("th", {}, "Way into the game"), h("th", {}, "Why")),
      row("Materials: asphalt ×4 (road, patch, alley, lot), sidewalk, forecourt, 6 roof decks", "pre-rendered atlas `city_materials` (9.14 way: `npm run art:city`, frame JSON, sourcesHash drift test, the code tile as fallback); the stage bake lays them as patterns on the world grid", "static, the costliest pixels to make (per-pixel relief); the same at every stage"),
      row("Decals: potholes, impact cracks, caved roof corners, breaches, glass fans, litter, roof units, water tank, skylights, lamp heads, weeds", "in the same atlas (fixed seeds: the same picture every run), placed by the stage bake", "static; a pothole or a weed is placed, never animated"),
      row("Line work: cracks and sealant, markings and their wear, curbs and gutters, skids, wheel-path polish, oil line", "code at the stage bake (as today's `drawGround`), into the same 2016 × 1344 tile", "cheap vector work whose length follows the map; it changes with the stage (cracks open, skids appear)"),
      row("Approved props (cars, bus, sandbags, barriers, pumps, police lines, rubble boxes)", "unchanged: 9.14's `streetProps.webp` and `PoliceLineView`", "out of scope (keep exactly)"),
      row("Night per stage, shop glow, lamp pools, neon", "unchanged: the 8 px/m lightmap and glow baked into the tile; a broken shop front lowers its `shopLight` (dressing) from its break stage", "the game's light model stays the one light"),
      row("Animated / lit: the broken shop fronts' flicker (stage 3+), lamp flicker / drop-outs, fire, rain, fog, blackout", "code: one pooled additive glow per broken front over the bake (like the flicker lamp), today's views for the rest", "a flicker is a light, not a picture"),
      row("Helicopter body ×1, rotor ×1, beacon, pad, beam", "code atlas `atlas_heli` (redrawn: same frames, same sizes), drawn once through addGeneratedTexture; optional static relight at atlas build", "5 frames, one per part; the view spins / fades them as today"),
      row("Crew body + arm (CR-A)", "worker relight (9.13's `relightCharSteps`, 2 pictures, 96 px) with the plain drawing as fallback", "a character in the take-4 style"),
    ),
    btn,
    out,
  );
  btn.onclick = async (): Promise<void> => {
    btn.setAttribute("disabled", "");
    out.textContent = "measuring…";
    await new Promise((r) => setTimeout(r, 30));
    const tiles0 = performance.now();
    renderTake(1, { x0: 0, y0: 0, w: 1, h: 1 }, 8); // make every tile once
    const tileGenMs = [...allTiles().values()].reduce((s, t) => s + t.ms, 0);
    void tiles0;
    const now: number[] = [];
    const ta: number[] = [];
    for (let s = 1; s <= 5; s++) {
      let t = performance.now();
      flush(renderNow(s, WHOLE, 42));
      now.push(performance.now() - t);
      t = performance.now();
      flush(renderTake(s, WHOLE, 42, DEFAULT_OPTS));
      ta.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 0));
    }
    const sheet = packTiles();
    const webp = await blobOf(sheet, "image/webp", 1);
    const png = await blobOf(sheet, "image/png");
    const cp = crewA();
    Object.assign(pipeNumbers, { atlasW: sheet.width, atlasH: sheet.height, webp, png, tileGenMs, now, takeA: ta });
    out.innerHTML = "";
    out.append(
      h("table", {},
        h("tr", {}, h("th", {}, "Measured on this page"), h("th", {}, "Value"), h("th", {}, "Budget")),
        h("tr", {}, h("td", {}, "Materials atlas (all tiles, shelf-packed, 2 px pad)"), h("td", {}, `${sheet.width} × ${sheet.height} px, ${allTiles().size} tiles`), h("td", {}, "≤ 2048 × 2048")),
        h("tr", {}, h("td", {}, "…as WebP (Chromium toBlob q 1) / PNG"), h("td", {}, `${(webp / 1024).toFixed(0)} KB / ${(png / 1024).toFixed(0)} KB`), h("td", {}, "≤ 2 MB each; first load < 15 MB (today 9.1 MB raw dist)")),
        h("tr", {}, h("td", {}, "Making those tiles in code (what pre-rendering saves at load)"), h("td", {}, `${tileGenMs.toFixed(0)} ms`), h("td", {}, "a bake long task ≤ 6 ms at 1×: too long as one task → pre-render")),
        h("tr", {}, h("td", {}, "Whole-map stage bake at 42 px/m, Now (the game's drawBase + drawOverlay + light), stages 1–5"), h("td", {}, now.map((x) => x.toFixed(0)).join(" / ") + " ms"), h("td", {}, "")),
        h("tr", {}, h("td", {}, "Same, take A (tiles cached, as with the atlas), stages 1–5"), h("td", {}, ta.map((x) => x.toFixed(0)).join(" / ") + " ms"), h("td", {}, "one bake per stage change, never per frame: the same class as today (9.14 measured 41–68 ms at 1×)")),
        h("tr", {}, h("td", {}, "Bake tile memory"), h("td", {}, "2016 × 1344 RGBA = 10.8 MB + its base cache 10.8 MB (unchanged); atlas decoded ≈ " + ((sheet.width * sheet.height * 4) / 1048576).toFixed(1) + " MiB"), h("td", {}, "")),
        h("tr", {}, h("td", {}, "Crew CR-A relight (2 pictures)"), h("td", {}, `${cp.ms.toFixed(0)} ms`), h("td", {}, "≤ 15 s full bake at 4×")),
      ),
      h("p", { class: "cap" }, "Page numbers: headless or desktop Chromium, 2D canvas, one run; the game's numbers come from the build story's 9.14-style measure (1× / 4× CPU, ?stress=150 in a stage-3 rain wave and a stage-5 blackout). The A bake here draws every decal as vector (no atlas yet), so it over-states the in-game cost of the decals; the line work is what it would be."),
    );
    (window as unknown as { __measured: boolean }).__measured = true;
  };
}
function row(a: string, b: string, c: string): HTMLElement {
  return h("tr", {}, h("td", {}, a), h("td", {}, b), h("td", {}, c));
}
