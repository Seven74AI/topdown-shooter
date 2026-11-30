import { loadStreetAtlas, renderNow, WHOLE } from "./render";
(async () => {
  await loadStreetAtlas();
  const app = document.getElementById("app")!;
  for (let s = 1; s <= 5; s++) {
    const t0 = performance.now();
    const c = renderNow(s, WHOLE, 32);
    c.id = "now" + s;
    app.append(`stage ${s} ${(performance.now() - t0).toFixed(0)} ms`, c);
  }
  (window as any).__ready = true;
})();
