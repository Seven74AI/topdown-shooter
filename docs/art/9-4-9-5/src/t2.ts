import { bakePose, TYPES, type Pose, type ZT } from "./bodies";
const P: [string, Pose, number][] = [
  ["stand", {}, 3],
  ["bite", { dy: 0.04, tip: 1.08, head: { dy: 0.06 }, armL: { rot: -0.3, len: 1.1 }, armR: { rot: 0.3, len: 1.1 } }, 3],
  ["fall", { dy: 0.2, tip: 1.5, legs: 0.5, armL: { rot: 0.3 }, armR: { rot: -0.3 } }, 3],
  ["down", { dy: 0.45, tip: 2.1, legs: 1, splay: 0.08, armL: { rot: 0.5, len: 1.1 }, armR: { rot: -0.4, len: 1.05 } }, 3],
  ["noarm", { dy: 0.45, tip: 2.1, legs: 1, cut: { armR: true }, armL: { rot: 0.5 } }, 3],
  ["nohead", { dy: 0.45, tip: 2.1, legs: 1, cut: { neck: true } }, 3],
  ["armR", { only: "armR" }, 3],
  ["head", { only: "head" }, 3],
  ["upper", { only: "upper", tip: 2.1 }, 3],
  ["lower", { only: "lower", tip: 2.1, legs: 1 }, 3],
];
const types = (new URLSearchParams(location.search).get("t") ?? "walker,runner,crawler,spitter,brute").split(",") as ZT[];
const v = Number(new URLSearchParams(location.search).get("v") ?? 0);
for (const t of types) {
  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:2px;margin:2px";
  for (const [k, p, ext] of P) {
    const relit = !location.search.includes("plain");
    const b = bakePose(k, t, v, p, ext, relit);
    b.c.style.cssText = "width:200px;height:200px;background:#2a2f34";
    b.c.title = k;
    row.appendChild(b.c);
  }
  document.body.appendChild(row);
}
void TYPES;
