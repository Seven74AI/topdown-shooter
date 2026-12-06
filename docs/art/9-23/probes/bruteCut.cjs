const { chromium } = require("playwright");
const BASE = "http://127.0.0.1:5394";
const OUT = "/tmp/claude-0/s/679726337628/scratchpad/probe";
const SHARED = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";
(async () => {
  const b = await chromium.launch({ args: (process.env.ARGS||"").split(" ").filter(Boolean) });
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  await p.addInitScript((st) => { if (st) localStorage.setItem('topdown-shooter.settings', st);
    window.__gl = [];
    const wrap = (proto) => { const ss = proto.shaderSource; proto.shaderSource = function (sh, src) { if (src.includes("outTexDatum")) { window.__tex = window.__tex || { exact: 0, rounded: 0 }; if (src.includes("outTexDatum == float")) window.__tex.exact++; if (src.includes("outTexDatum < 0.5")) window.__tex.rounded++; } return ss.call(this, sh, src); };
    for (const fn of ["texImage2D", "texSubImage2D", "scissor", "bindFramebuffer", "enable", "disable", "generateMipmap", "copyTexSubImage2D", "readPixels", "clear"]) { const o = proto[fn]; if (!o) continue; proto[fn] = function (...a) { if (window.__glOn) { let d = fn; if (fn === "texImage2D" || fn === "texSubImage2D") { const src = a.find((x) => x && typeof x === "object" && "width" in x); d += " " + (src ? src.constructor.name + " " + src.width + "x" + src.height : a.slice(3, 5).join("x")); } else if (fn === "scissor") d += " " + a.join(","); else if (fn === "enable" || fn === "disable") { if (a[0] !== 3089) return o.apply(this, a); d += " SCISSOR"; } else if (fn === "bindFramebuffer") d += " " + (a[1] ? "fb" : "null"); window.__gl.push(d); } return o.apply(this, a); }; } };
    if (window.WebGL2RenderingContext) wrap(WebGL2RenderingContext.prototype);
    wrap(WebGLRenderingContext.prototype);
  }, process.env.SETTINGS || '');
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto(`${BASE}/?solo`);
  await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.fxView && s.host && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
  await p.evaluate(async () => { window.__ca = await import("/src/render/city/charactersAtlas.ts"); });
  await p.waitForFunction(() => { const pr = window.__ca.charBakeProgress(); return pr.total > 0 && pr.landed >= pr.total; }, null, { timeout: 300000, polling: 500 });
  await p.waitForTimeout(1000);
  await p.evaluate(async (SHARED) => {
    const sh = await import(SHARED);
    const s = window.__game.scene.getScene("Game");
    const w = s.host.world; const me = w.players.get(s.host.localPlayerId);
    window.__t = performance.now(); window.__game.loop.sleep();
    const step = (ms) => { const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) { window.__t += 1000 / 60; window.__game.step(window.__t, 1000 / 60); } };
    const c = s.cameras.main; c.stopFollow(); c.setZoom(c.zoom * 2.3); c.centerOn(me.x + 0.7, me.y + 0.3);
    window.__k = { s, w, step, sh, me };
  }, SHARED);
  const spots = [["walker", 0.75, -0.75], ["runner", 0.95, 0.35], ["crawler", -0.2, 0.95], ["brute", 1.9, 1.3]];
  await p.evaluate((spots) => { const { sh, w, me, step } = window.__k; window.__ids = spots.map(([t, dx, dy]) => sh.spawnZombie(w, t, me.x + dx, me.y + dy)); step(17); }, spots);
  await p.evaluate(async () => {
    const ca = await import("/src/render/city/charactersAtlas.ts");
    const s = window.__k.s; window.__log = [];
    const bk = ca.charBakeForTests();
    window.__bk = bk;
    if (bk) for (const [k, sh] of bk.sheets) { if (sh.tex) { const r = sh.tex.refresh.bind(sh.tex); sh.tex.refresh = (...a) => { window.__log.push("refresh " + k); return r(...a); }; } }
    s.textures.on("addtexture", (k) => window.__log.push("add " + k));
  });
  if (process.env.HIDE) console.log("hidden", await p.evaluate((spec) => { const [lo, hi, type] = spec.split(":"); const s = window.__k.s; let n = 0; for (const o of s.children.list) { if (o.depth >= +lo && o.depth <= +hi && (!type || o.type === type) && o !== undefined) { o.willRender = () => false; n++; } } return n; }, process.env.HIDE));
  const clip = { x: 450, y: 200, width: 225, height: 190 };
  const shot = async () => (await p.screenshot({ clip })).toString("base64");
  await p.evaluate(() => {
    window.__px = async (b64) => { const bm = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()); const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext("2d"); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, bm.width, bm.height).data; };
    window.__cmp = async (a64, b64) => { const A = await window.__px(a64), B = await window.__px(b64); let m = 0, bad = 0; for (let i = 0; i < B.length; i += 4) { if (B[i] + B[i+1] + B[i+2] < 40) continue; m++; if (Math.abs(A[i]-B[i]) + Math.abs(A[i+1]-B[i+1]) + Math.abs(A[i+2]-B[i+2]) > 90) bad++; } return m ? bad / m : 0; };
    window.__hide = (pred) => { const s = window.__k.s; window.__saved = []; s.children.list.forEach((o, i) => { if (pred(o, i)) { window.__saved.push([o, Object.prototype.hasOwnProperty.call(o, "willRender") ? o.willRender : undefined]); o.willRender = () => false; } }); window.__game.step(window.__t, 0); };
    window.__restore = () => { for (const [o, w] of window.__saved || []) { if (w === undefined) delete o.willRender; else o.willRender = w; } window.__saved = []; };
    window.__isBrute = (o) => { const img = window.__k.s.zombieView.images[window.__ids[3]]; return o.texture && o.texture.key === img.texture.key && Math.abs(o.x - img.x) < 0.01 && Math.abs(o.y - img.y) < 0.01; };
  });
  const onlyRef = async () => { await p.evaluate(() => window.__hide((o) => !window.__isBrute(o))); const r = await shot(); await p.evaluate(() => window.__restore()); return r; };
  const cutWith = async (lo, hi, ref) => { await p.evaluate(([lo, hi]) => window.__hide((o, i) => i >= lo && i < hi && !window.__isBrute(o)), [lo, hi]); const a = await shot(); await p.evaluate(() => window.__restore()); return p.evaluate(([a, b]) => window.__cmp(a, b), [a, ref]); };
  const H = process.env.HIDEX || "";
  let cuts = 0; const fr = [];
  for (let f = 0; f < +(process.env.NF || 60); f++) {
    await p.evaluate(() => window.__k.step(17));
    if (H) await p.evaluate((H) => window.__hide((o) => !window.__isBrute(o) && o.texture && new RegExp(H).test(o.texture.key)), H);
    const A = await shot(); if (H) await p.evaluate(() => window.__restore());
    const ref = await onlyRef();
    const c = await p.evaluate(([a, b]) => window.__cmp(a, b), [A, ref]);
    if (c >= 0.08) { cuts++; fr.push(f); }
  }
  const tex = await p.evaluate(() => { const out = {}; for (const [k, t] of Object.entries(window.__k.s.textures.list)) { if (/_x$|^chars_brute/.test(k)) out[k] = t.source[0].width + "x" + t.source[0].height; } return out; });
  console.log(JSON.stringify({ H, cuts, fr, shaders: await p.evaluate(() => window.__tex) }));
  await b.close();
})();
