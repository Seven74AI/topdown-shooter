/**
 * Story 16.1 spike, part 2 (throwaway): draw cost of several views in the real game (dev server, ?stress=150).
 *   node docs/art/tv-mode/spike/views.cjs <port> <stage>
 * Extra Phaser cameras on the running GameScene. "diagonal" views are drawn as their bounding boxes (75 % × 75 % of
 * the screen for 4 views, full width and height for 2), which is what a slanted view costs before it is cut to shape.
 * draw = JS time inside the render call; full = the same plus a 1-pixel read that waits for the (software) GPU.
 */
const { chromium } = require("playwright");
const [port, stage] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/?stress=150${stage > 1 ? `&stressstage=${stage}&blackout=10` : ""}`);
  await p.waitForFunction(() => window.__stress && window.__game, null, { timeout: 40000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(async (shot) => {
    const g = window.__game, s = g.scene.getScenes(true).find((x) => x.cityView || x.playerViews);
    const W = g.scale.width, H = g.scale.height, main = s.cameras.main, gl = g.renderer.gl, px = new Uint8Array(4);
    const L = {
      "1 view": [[0, 0, 1, 1]],
      "2 straight": [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
      "4 straight": [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
      "2 diagonal": [[0, 0, 1, 1], [0, 0, 1, 1]],
      "4 diagonal": [[0, 0, 0.75, 0.75], [0.25, 0, 0.75, 0.75], [0, 0.25, 0.75, 0.75], [0.25, 0.25, 0.75, 0.75]],
    };
    const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1);
    const out = { scene: s.scene.key, size: `${W}x${H}`, dark: s.blackoutNow };
    const orig = g.scene.render.bind(g.scene);
    let js = [], full = [];
    g.scene.render = (rr) => { const t = performance.now(); orig(rr); const u = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); js.push(u - t); full.push(performance.now() - t); };
    const extra = [];
    for (const [name, v] of [...Object.entries(L), ["1 view again", L["1 view"]], ...(shot ? [["4 straight", L["4 straight"]]] : [])]) {
      for (const c of extra.splice(0)) s.cameras.remove(c);
      main.setViewport(v[0][0] * W, v[0][1] * H, v[0][2] * W, v[0][3] * H);
      const off = [[0, 0], [3, 0], [0, 2], [3, 2]];
      for (let i = 1; i < v.length; i++) {
        const q = v[i], c = s.cameras.add(q[0] * W, q[1] * H, q[2] * W, q[3] * H);
        c.setZoom(main.zoom); c.centerOn(main.midPoint.x + off[i][0], main.midPoint.y + off[i][1]);
        extra.push(c);
      }
      await new Promise((r) => setTimeout(r, 700)); js = []; full = [];
      const t0 = performance.now();
      while (js.length < 25 && performance.now() - t0 < 7000) await new Promise((r) => setTimeout(r, 50));
      out[name] = { frames: js.length, drawMs: med(js), fullMs: med(full) };
    }
    return out;
  }, !!process.env.SHOT);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  console.log(JSON.stringify({ stage, ...r, errors }));
  await b.close();
})();
