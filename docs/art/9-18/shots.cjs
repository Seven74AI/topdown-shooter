// Story 9.18 browser stills (DPR 2, 844 × 390 phone landscape). Run against a dev server:
//   BASE=http://127.0.0.1:5391 NODE_PATH=$(npm root -g) node docs/art/9-18/shots.cjs [only]
// Each scene lights a molotov zone through the sim (`igniteMolotov`, the same path a landing throw takes) and freezes
// the game loop at exact ages to take stills; the aim-marker scene puts Molotovs in the slot and aims with the mouse.
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5391";
const OUT = __dirname;
const SHARED = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";
const only = process.argv[2];

async function open(b, q, block) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  // the image download only (in dev, `molotov.webp?import&url` is the module that names it: keep that)
  if (block) await p.route((u) => /molotov(-[\w-]+)?\.webp$/.test(u.pathname) && u.search === "", (r) => r.abort());
  await p.goto(`${BASE}/?${q}`);
  await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0 && s.molotovView; }, null, { timeout: 90000 });
  await p.waitForTimeout(800);
  return p;
}
const place = (p, x, y) => p.evaluate(([x, y]) => { const s = window.__game.scene.getScene("Game"); for (const pl of s.host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y }); }, [x, y]);
/** Lights a zone at (x, y) along (dx, dy) through the sim; returns the clip. */
const ignite = (p, x, y, dx, dy) => p.evaluate(async ([sh, x, y, dx, dy]) => {
  const m = await import(sh);
  const s = window.__game.scene.getScene("Game");
  const w = s.host.world;
  const slot = m.igniteMolotov(w, m.consumableIndex(w.balance, "molotovs"), x, y, s.host.localPlayerId, dx, dy);
  return { slot, clip: w.molotovs.clipM[slot], atlas: s.molotovView.atlas };
}, [SHARED, x, y, dx, dy]);
/** Waits until the newest drawn zone is `ageS` old, freezes the loop, shoots, wakes. */
async function still(p, name, ageS) {
  const got = await p.evaluate(async (ageS) => {
    const s = window.__game.scene.getScene("Game");
    const live = s.molotovView.fires.live;
    for (let i = 0; i < 30 && ageS >= 0 && live.length === 0; i++) await new Promise((r) => requestAnimationFrame(r));
    const z = live[live.length - 1];
    if (!z) {
      window.__game.loop.sleep();
      return -1;
    }
    while (s.acidClockS - z.startS < ageS) await new Promise((r) => requestAnimationFrame(r));
    window.__game.loop.sleep();
    return s.acidClockS - z.startS;
  }, ageS);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  const n = await p.evaluate(() => window.__game.scene.getScene("Game").molotovView.particleCount());
  await p.evaluate(() => window.__game.loop.wake());
  console.log(name, `age ${got.toFixed(3)} s, ${n} sprites`);
}
/** The first car / building face found along +x from a free spot (a spot 1.6 m before it). */
const spotBefore = (p, kind) => p.evaluate(([kind]) => {
  const w = window.__game.scene.getScene("Game").host.world;
  for (const b of w.obstacles.shotBlockers) {
    const isBuilding = b.building === true;
    if (kind === "building" ? !isBuilding : isBuilding || !/car|sedan|van|taxi/.test(b.name ?? "")) continue;
    const y = (b.minY + b.maxY) / 2;
    const x = b.minX - 1.6;
    if (x < 3 || x > w.map.widthM - 3) continue;
    let free = true;
    for (const o of w.obstacles.shotBlockers) if (x - 2.5 < o.maxX && x + 0.1 > o.minX && y - 1 < o.maxY && y + 1 > o.minY) free = false;
    if (free) return { x, y, name: b.name };
  }
  return null;
}, [kind]);

const SCENES = {
  async street(b) {
    const p = await open(b, "solo&startwave=1");
    await place(p, 12, 22.5);
    console.log("street", await ignite(p, 14.5, 22.5, 1, -0.25));
    for (const a of [0, 0.25, 0.5, 1.0, 3.5]) await still(p, `growth-${a.toFixed(2)}s`, a);
    await p.waitForTimeout(1200);
    await still(p, "scorch-after", -1); // no live zone: the scorch alone
    await p.close();
  },
  async car(b) {
    const p = await open(b, "solo&startwave=1");
    // a parked car with 2–3 m of free street before it along the throw (+x or −x): the cone stops at its face
    const s = await p.evaluate(async (sh) => {
      const m = await import(sh);
      const w = window.__game.scene.getScene("Game").host.world;
      for (const b of w.obstacles.shotBlockers) {
        if (b.building || !/car/.test(b.name ?? "")) continue;
        for (const dir of [1, -1]) {
          const y = (b.minY + b.maxY) / 2;
          const x = dir > 0 ? b.minX - 2.5 : b.maxX + 2.5;
          const t = m.shotBlockT(w, x, y, x + dir * 4.5, y);
          if (t * 4.5 > 2.3 && t * 4.5 < 2.6 && m.shotBlockT(w, x - dir * 1, y, x, y) < 0) return { x, y, dir, name: b.name };
        }
      }
      return null;
    }, SHARED);
    if (!s) return console.log("car: none found"), p.close();
    await place(p, s.x - s.dir * 2.5, s.y + 2);
    console.log("car", s.name, await ignite(p, s.x, s.y, s.dir, 0));
    await still(p, "car-1.5s", 1.5);
    await p.close();
  },
  async wall(b) {
    const p = await open(b, "solo&startwave=1");
    const s = await spotBefore(p, "building");
    if (!s) return console.log("wall: none found"), p.close();
    await place(p, s.x - 3, s.y + 1.5);
    console.log("wall", s.name, await ignite(p, s.x + 0.9, s.y, 1, 0));
    await still(p, "wall-1.5s", 1.5);
    await p.close();
  },
  async low(b) {
    const p = await open(b, "solo&startwave=1&fx=low");
    await place(p, 12, 22.5);
    await ignite(p, 14.5, 22.5, 1, -0.25);
    await still(p, "low-1.00s", 1.0);
    await p.close();
  },
  async fallback(b) {
    const p = await open(b, "solo&startwave=1", true);
    await place(p, 12, 22.5);
    console.log("fallback", await ignite(p, 14.5, 22.5, 1, -0.25));
    await still(p, "fallback-1.00s", 1.0);
    await p.close();
  },
  async marker(b) {
    const p = await open(b, "solo&startwave=1");
    await place(p, 12, 22.5);
    await p.evaluate(async (sh) => {
      const m = await import(sh);
      const s = window.__game.scene.getScene("Game");
      if (s.host.world.run.phase !== "wave") m.startWave(s.host.world); // the marker shows in waves only
      const me = s.host.world.players.get(s.host.localPlayerId);
      me.consumable = "molotovs";
      me.consumableCount = 2;
    }, SHARED);
    await place(p, 12, 22.5);
    // aim up-right toward the parked cars (the marker is cut at the first one), then toward open street
    await p.mouse.move(560, 120);
    await p.waitForTimeout(600);
    const read = () => p.evaluate(() => { const v = window.__game.scene.getScene("Game").grenadeView; return { n: v.coneMarker.n, clip: v.coneMarker.clipM, x: v.throwX, y: v.throwY }; });
    await p.mouse.move(700, 230);
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/marker-open.png` });
    console.log("marker-open", await read());
    // short throw down at the parked cars: the teardrop is cut at the first car's face
    await p.mouse.move(470, 280);
    await p.waitForTimeout(300);
    await p.mouse.move(470, 282);
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/marker-at-car.png` });
    console.log("marker-at-car", await read());
    await p.close();
  },
};
(async () => {
  const b = await chromium.launch();
  for (const [k, f] of Object.entries(SCENES)) if (!only || k.includes(only)) await f(b);
  await b.close();
})();
