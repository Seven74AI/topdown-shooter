// Story 9.24 stills (phone view 844 × 390, DPR 2): the living rooftops in the game, and the approved page's own hero at
// the same place and stage. Run against a dev server on your own port:
//   BASE=http://127.0.0.1:5424 NODE_PATH=$(pwd)/node_modules node docs/art/9-24/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5424";
const CITY = process.env.CITY || "22273"; // generated city 5
const only = process.argv[2];

async function open(b, q) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto(`${BASE}/?${q}`);
  await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
  await p.evaluate(() => window.__game.scene.getScene("Hud").perfOverlay.gameObject.setAlpha(0)); // the stress scene's debug text
  return p;
}
/** Keeps the survivor at (x, y) for `ms`, so the camera settles there. */
async function hold(p, x, y, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    await p.evaluate(([x, y]) => { for (const pl of window.__game.scene.getScene("Game").host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y }); }, [x, y]);
    await p.waitForTimeout(100);
  }
}
const counts = (p) => p.evaluate(() => { const r = window.__game.scene.getScene("Game").cityView.roofLife; return { fans: r.fansShown, puffs: r.puffsShown, ...r.state, turning: r.state.turning.length, steaming: r.state.steaming.length }; });

const stages = { evening: 1, breakdown: 3, ruins: 4, collapse: 5 };
const SCENES = {};
for (const [name, stage] of Object.entries(stages)) {
  SCENES[`downtown-${stage}-${name}-apartments`] = async (b, file) => {
    const p = await open(b, `stress=12&stressstage=${stage}`);
    await hold(p, 18.8, 5.4, 4000); // the pavement beside the apartments: its whole roof in view
    await p.screenshot({ path: file });
    console.log(file, JSON.stringify(await counts(p)));
    await p.close();
  };
  SCENES[`downtown-${stage}-${name}-diner`] = async (b, file) => {
    const p = await open(b, `stress=12&stressstage=${stage}`);
    await hold(p, 9, 24, 4000);
    await p.screenshot({ path: file });
    console.log(file, JSON.stringify(await counts(p)));
    await p.close();
  };
}
for (const stage of [1, 5]) {
  SCENES[`city-${stage}`] = async (b, file) => {
    const p = await open(b, `stress=12&stressstage=${stage}&city=${CITY}`);
    // off the side of the roof nearest to a chimney
    const at = await p.evaluate(() => {
      const look = window.__game.scene.getScene("Game").cityView.roofLife.look;
      const spots = look.stacks.flatMap((k) => {
        const r = look.roofs.get(k.roof).box;
        return [[k.x, r.y + r.h + 1.2, r.y + r.h - k.y], [k.x, r.y - 1.2, k.y - r.y], [r.x - 1.2, k.y, (k.x - r.x) / 2], [r.x + r.w + 1.2, k.y, (r.x + r.w - k.x) / 2]];
      });
      return spots.filter(([x, y]) => x > 2 && y > 2).sort((a, b) => a[2] - b[2])[0];
    });
    await hold(p, at[0], at[1], 4000);
    await p.screenshot({ path: file });
    console.log(file, JSON.stringify(await counts(p)));
    await p.close();
  };
}
for (const [stage, place] of [[1, "apartments"], [3, "diner"], [4, "diner"], [5, "apartments"]]) {
  SCENES[`page-${stage}-${place}`] = async (b, file) => {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    await p.goto(`file://${require("path").resolve(__dirname, "../roofs/compare.html")}`);
    await p.waitForFunction(() => window.__roofs?.ready, null, { timeout: 60000 });
    await p.evaluate(([stage, place]) => window.__roofs.set({ stage, place, picks: { ch: place === "diner" ? "A" : "C", sm: "A", fn: "A", st: "A" } }, 12), [stage, place]);
    await p.locator("#hero").screenshot({ path: file });
    console.log(file);
    await p.close();
  };
}

(async () => {
  const b = await chromium.launch();
  const names = Object.keys(SCENES).filter((n) => !only || n.includes(only));
  // two pages at a time: the software GPU is the CPU
  const next = async () => { for (let n = names.shift(); n; n = names.shift()) await SCENES[n](b, `${__dirname}/${n}.png`).catch((e) => { console.log("FAILED", n, e.message); process.exitCode = 1; }); };
  await Promise.all([next(), next()]);
  await b.close();
})();
