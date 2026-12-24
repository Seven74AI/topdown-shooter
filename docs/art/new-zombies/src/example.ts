import { artKit, bloodStain, clothTex, hand, head, layer, outline, torsoPath, TAU, type G, type Zombie } from "./lib";
const { part, drawLimb, skinTex } = artKit;
export const zombie: Zombie = {
  id: "stalker", name: "Stalker", idea: "bench test", sees: "", does: "", radiusM: 0.35, extentM: 0.6,
  looks: [{ code: "ST-A", name: "test", note: "" }, { code: "ST-B", name: "test", note: "" }, { code: "ST-C", name: "test", note: "" }],
  poses: [{ id: "walk", label: "Walk", when: "moving", frames: 10, loop: true }, { id: "strike", label: "Strike", when: "hit", frames: 3 }],
  elements: { arms: "x", torso: "x", head: "x" },
  actions: [{ id: "a", name: "Approach", goal: "g", seconds: 2, keys: [[0, "far"], [1, "near"], [2, "hit"]], parts: [], stage: (t) => [{ frame: "ref:survivor", x: 1.5, y: 0, rot: Math.PI }, { frame: t < 1.8 ? "walk" : "strike", x: -2 + t * 1.4, y: 0, k: t < 1.8 ? t : 1 }] }],
  notes: [],
  draw(c: G, look, _pose, k) {
    const s = Math.sin(k * TAU);
    layer(c, "arms", (c) => { for (const m of [-1, 1]) { drawLimb(c, [m * 0.2, 0.06, m * 0.23, 0.2 + m * s * 0.05, m * 0.17, 0.37 + m * s * 0.05], [0.1, 0.085, 0.07], "#7d8877", 5 + m, { tex: skinTex(5 + m, 1) }); hand(c, [m * 0.17, 0.42 + m * s * 0.05], Math.PI / 2, 0.045, "#7d8877", 9); } });
    layer(c, "torso", (c) => { const t = torsoPath(0.27, 0.08, -0.2, 3 + look); part(c, t, { base: "#4d5566", lit: "radial", box: [-0.27, -0.25, 0.27, 0.13], hi: 0.34, lo: 0.6, tex: clothTex(4, "70,20,15"), rim: 0.28 }); bloodStain(c, -0.1, 0, 0.07, 3); outline(c, t); });
    layer(c, "head", (c) => head(c, 0, 0.12, 0.105, "#7d8877", "#2a241e", 8, 0.2, s * 0.08));
  },
};
