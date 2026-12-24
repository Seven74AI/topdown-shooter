/**
 * Story 14.5: what the game's view puts on screen IS the approved plan's picture. The view runs on stand-in sprites drawn with a real
 * Canvas 2D (`@napi-rs/canvas`, tests only), and the same moment is drawn by the designer's page functions
 * (`docs/art/14-5/src/models.ts`) next to it. One agreed change: RD-B's four lamps stand round the crate's landing place ("R2 move").
 */
import { describe, expect, it } from "vitest";
import { withLootCanvas } from "./city/lootObjects";
import { MARKS as GAME_MARKS } from "./city/objectiveDraw";
import { OBJECTIVE_BOXES } from "./city/objectiveBoxes";
import { ObjectiveView, type ObjectiveShown } from "./ObjectiveView";
import { StubScene, addFx, bakeFor, nodeCanvas, pixelsOf, save, type G } from "./objectiveView.testkit";
import { MARKS as PLAN_MARKS } from "../../../../docs/art/14-5/src/takes";
import { groupShadow as planShadow, renderGroup as planRender, type Group } from "../../../../docs/art/14-5/src/kit";
import { drawGlow, drawParts, drawPin, drawPool, drawRing, lookOf, opsOf as planOps, picsOf, type Lib, type Pic } from "../../../../docs/art/14-5/src/models";
import { CODES, NUM, PIN_Y, partsAt, planAt, propOf, type ActionId, type Code, type PlanState } from "../../../../docs/art/14-5/src/plan";

(PLAN_MARKS as unknown as [number, number][]).splice(0, 4, ...GAME_MARKS.map(([x, y]) => [x, y] as [number, number])); // R2 = move
const PX = 36; // the game's px per CSS metre
const W = 10.4;
const H = 9.6;
const RM = 72;
/** Set by hand to look at the pairs (`objectiveStills` in `globalThis`: a function that keeps a picture). */
const keep = (globalThis as { objectiveStills?: (name: string, png: Uint8Array) => void }).objectiveStills;

/** The plan's own pictures at the game's resolution. */
function planLib(c: Code): Lib {
  return withLootCanvas(nodeCanvas, () => {
    const lib: Record<string, Pic> = {};
    for (const [k, d] of Object.entries(picsOf(c))) {
      if (k === "mark") continue; // the mark is taken off the printed tarp: the bake's own step
      const box = [d.box[0] - 0.12, d.box[1] - 0.12, d.box[2] + 0.12, d.box[3] + 0.12] as Group["box"];
      const shade = nodeCanvas(12 * 36, 9 * 36);
      const g = shade.getContext("2d") as G;
      g.translate(6 * 36, 4.5 * 36);
      g.scale(36, 36);
      planShadow(g, d, { ...lookOf(c), w: 12, h: 9 }, 36);
      lib[k] = { img: planRender({ ...d, box }, RM), at: [box[0], box[1], box[2] - box[0], box[3] - box[1]], shade, shadeAt: [-6, -4.5, 12, 9] };
    }
    return lib;
  });
}
const picture = (f: (g: G) => void): HTMLCanvasElement => {
  const c = nodeCanvas(W * PX, H * PX);
  const g = c.getContext("2d") as G;
  g.fillStyle = "#2c3035";
  g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2);
  g.scale(PX, PX);
  f(g);
  return c;
};
function through(g: G, alpha: number, add: boolean, f: (q: G) => void): void {
  const c = nodeCanvas(g.canvas.width, g.canvas.height);
  const q = c.getContext("2d") as G;
  q.setTransform(g.getTransform());
  if (add) q.globalCompositeOperation = "lighter";
  f(q);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  if (add) g.globalCompositeOperation = "lighter";
  g.drawImage(c, 0, 0);
  g.restore();
}
/** `page.ts › prop` and `placePin`. */
function planPicture(c: Code, lib: Lib, s: PlanState): HTMLCanvasElement {
  const P = partsAt(c, s.u, s.v);
  const L = { beacon: s.beacon, work: s.work, white: s.white };
  const ops = planOps(c, s.u, P, s.white).filter((o) => o.pic !== "mark");
  return picture((g) => {
    through(g, 0.8 * s.alpha, true, (q) => drawPool(q, c, s.u, L));
    drawRing(g, NUM.holdS[propOf(c)], { u: s.u, a: s.ringA, on: s.ringOn, flash: s.flash, next: s.next });
    for (const over of [false, true]) {
      through(g, s.alpha, false, (q) => drawParts(q, c, lib, ops, { kind: "show" }, over));
      through(g, s.alpha, true, (q) => drawGlow(q, c, s.u, P, L, over));
    }
    g.translate(0, PIN_Y[c]);
    drawPin(g, c, { a: s.pinA, arc: s.arc, white: s.pinWhite, pulse: s.pulse, dim: s.held || s.v > 0 ? 1 : s.next });
  });
}
/** The moments compared: action, time as a share of the job's hold or in seconds. */
const MOMENTS: readonly (readonly [ActionId, number])[] = [
  ["wait", 0.5], ["wait", 1.3], ["wait", 2.3], ["hold", 0.012], ["hold", 0.09], ["hold", 0.17], ["hold", 0.33], ["hold", 0.52], ["hold", 0.655], ["hold", 0.72], ["hold", 0.79], ["hold", 0.9], ["hold", 0.965],
  ["pause", 3.7], ["finish", 1.07], ["finish", 1.5], ["finish", 1.9], ["done", 1], ["leave", 0.1], ["leave", 1],
];
const cam = { vx: -8, vy: -6, vw: 16, vh: 12, sw: 16 * PX, sh: 12 * PX, k: 1, insets: { top: 0, right: 0, bottom: 0, left: 0 } };

describe("Story 14.5: the game shows the approved plan", () => {
  for (const code of CODES) it(`${code}: every moment beside the plan's own drawing`, () => {
    const scene = new StubScene();
    const holdS = NUM.holdS[propOf(code)];
    addFx(scene, [holdS], NUM.ringM);
    bakeFor(scene, [code]);
    const lib = planLib(code);
    const worst: string[] = [];
    let seen = 0;
    for (const [a, at] of MOMENTS) {
      const t = a === "hold" ? at * holdS : at;
      const s = planAt(propOf(code), 0, a, t);
      const view = new ObjectiveView(scene as never, [holdS], NUM.ringM);
      const show = (over: Partial<ObjectiveShown>, dt: number): void => view.update({ id: 1, code, x: 0, y: 0, holdS, ageS: 30, progress: 0, held: false, doneS: -1, leaveS: -1, ...over }, dt, cam, 2, false, []);
      if (a === "wait") show({ ageS: t }, 0.016);
      else if (a === "hold") for (let i = 1; i <= 2; i++) show({ held: true, progress: s.u }, (t * i) / 3);
      else if (a === "pause") {
        show({ held: true, progress: s.u }, 1);
        show({ progress: s.u }, 0);
        show({ progress: s.u }, t - 2);
      } else if (a === "leave") show({ leaveS: t }, 0.016);
      else {
        show({ held: true, progress: 0.99 }, 1);
        show({ progress: 1, doneS: a === "done" ? 5 : t - 1 }, 0.016);
      }
      const marks = [...scene.top].flatMap((o) => ("list" in o ? (o as unknown as { list: { frame: string; tint: number; visible: boolean }[] }).list : []));
      for (const m of marks) {
        if (m.tint === 0xb4bac8) m.tint = 0xffffff; // the page has no night street
        if (m.frame.endsWith("ata_mark")) m.visible = false;
      }
      const game = picture((g) => scene.draw(g));
      const plan = planPicture(code, lib, s);
      const p = pixelsOf(game);
      const q = pixelsOf(plan);
      let sum = 0;
      let far = 0;
      for (let i = 0; i < p.length; i += 4) {
        const d = Math.abs((p[i] as number) - (q[i] as number)) + Math.abs((p[i + 1] as number) - (q[i + 1] as number)) + Math.abs((p[i + 2] as number) - (q[i + 2] as number));
        sum += d;
        if (d > 90) far++;
      }
      const mean = sum / (p.length / 4);
      const share = far / (p.length / 4);
      if (keep) {
        const both = nodeCanvas(game.width * 2, game.height);
        const g = both.getContext("2d") as G;
        g.drawImage(plan, 0, 0);
        g.drawImage(game, game.width, 0);
        keep(`${code}-${a}-${at}`, save(both));
        console.log(code, a, at, mean.toFixed(2), (share * 100).toFixed(3) + "%");
      }
      if (mean > 3.3 || share > 0.002) worst.push(`${a} ${at}: mean ${mean.toFixed(2)}, ${(share * 100).toFixed(2)} % of the picture`);
      seen++;
      scene.top.clear();
    }
    expect(seen).toBe(MOMENTS.length);
    expect(worst, `${code} differs from the plan`).toEqual([]);
  });

  it("every picture has its frame, and every frame is a picture", () => {
    for (const c of CODES) expect(Object.keys(OBJECTIVE_BOXES[c] ?? {}).sort()).toEqual(Object.keys(picsOf(c)).sort());
  });
});
