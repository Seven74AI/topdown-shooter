import { bakePose, type ZT } from "./bodies";
import { TYPEDEFS } from "./plan";
const q = new URLSearchParams(location.search);
const types = (q.get("t") ?? "walker,runner,crawler,spitter,brute,bloater").split(",") as ZT[];
const v = Number(q.get("v") ?? 0);
for (const t of types) {
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:2px;margin:2px";
  for (const [k, d] of Object.entries(TYPEDEFS[t].frames)) {
    if (d.game || d.mirror) continue;
    const b = bakePose(k, t, v, d.pose, d.ext, true);
    const w = document.createElement("div");
    w.style.cssText = "color:#ccc;font:11px sans-serif";
    b.c.style.cssText = "width:190px;height:190px;background:#2a2f34;display:block";
    w.append(b.c, k);
    row.appendChild(w);
  }
  document.body.appendChild(row);
}
