// Story 9.17 browser stills (DPR 2, 844 × 390 phone landscape). Run against a dev server:
//   BASE=http://127.0.0.1:5417 node docs/art/9-17/shots.cjs [scene]
// Blasts go through `ExplosionView.blast` (the view's own entry), flights through `GrenadeFlights.launched` (the
// event path), the car fires and flamers through `?stress=150&stressstage=3&stressfx=1`. The game loop is frozen at
// exact ages for each still. Page errors and console errors are printed and counted.
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5417";
const OUT = __dirname;
const SHARED = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";
const only = process.argv[2];
let errors = 0;

async function open(b, q, block) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => {
    errors++;
    console.log("PAGEERROR", e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      errors++;
      console.log("CONSOLE", m.text());
    }
  });
  if (block) await p.route((u) => /fire(-[\w-]+)?\.webp$/.test(u.pathname) && u.search === "", (r) => r.abort());
  await p.goto(`${BASE}/?${q}`);
  await p.waitForFunction(() => {
    const s = window.__game?.scene?.getScene("Game");
    return s && s.cityView && s.cityView.bakeCount > 0 && s.explosionView;
  }, null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  return p;
}
const place = (p, x, y) =>
  p.evaluate(([x, y]) => {
    const s = window.__game.scene.getScene("Game");
    for (const pl of s.host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y });
  }, [x, y]);
const atlasState = (p) =>
  p.evaluate(() => {
    const s = window.__game.scene.getScene("Game");
    return { explosion: s.explosionView.atlas, grenade: s.grenadeView.atlas, fire: s.cityView.fireView.atlas, flame: s.flameView.atlas };
  });
/** Waits until `clock - t0 ≥ age`, freezes the loop, shoots, wakes. */
async function stillAt(p, name, t0, age) {
  const got = await p.evaluate(
    async ([t0, age]) => {
      const s = window.__game.scene.getScene("Game");
      while (s.acidClockS - t0 < age) await new Promise((r) => requestAnimationFrame(r));
      window.__game.loop.sleep();
      return s.acidClockS - t0;
    },
    [t0, age],
  );
  await p.screenshot({ path: `${OUT}/${name}.png` });
  const n = await p.evaluate(() => window.__game.scene.getScene("Game").explosionView.atlasSprites());
  await p.evaluate(() => window.__game.loop.wake());
  console.log(name, `age ${got.toFixed(3)} s`, JSON.stringify(n));
}
const blast = (p, look, x, y, r) =>
  p.evaluate(([look, x, y, r]) => {
    const s = window.__game.scene.getScene("Game");
    s.explosionView.blast(look, x, y, r, s.acidClockS);
    return s.acidClockS;
  }, [look, x, y, r]);

const SCENES = {
  async blasts(b, q = "solo&startwave=1", tag = "") {
    const p = await open(b, q);
    console.log("atlas", JSON.stringify(await atlasState(p)));
    await place(p, 12, 22.5);
    for (const look of ["fireball", "shockwave"]) {
      const code = look === "fireball" ? "ex1" : "ex2";
      const t0 = await blast(p, look, 14.5, 22.0, 2.5);
      for (const a of tag ? [0.12, 0.6] : [0.02, 0.12, 0.25, 0.6, 1.5]) await stillAt(p, `${code}${tag}-${a.toFixed(2)}s`, t0, a);
      await p.waitForTimeout(3500);
      if (!tag) {
        const t1 = await p.evaluate(() => window.__game.scene.getScene("Game").acidClockS);
        await stillAt(p, `${code}-scorch`, t1, 0);
      }
    }
    await p.close();
  },
  async low(b) {
    await SCENES.blasts(b, "solo&startwave=1&fx=low", "-low");
  },
  async fallback(b) {
    const p = await open(b, "solo&startwave=1", true);
    console.log("fallback atlas", JSON.stringify(await atlasState(p)));
    await place(p, 12, 22.5);
    const t0 = await blast(p, "fireball", 14.5, 22.0, 2.5);
    await stillAt(p, "fallback-ex1-0.12s", t0, 0.12);
    await p.close();
  },
  async flight(b) {
    const p = await open(b, "solo&startwave=1");
    await place(p, 10, 22.5);
    const t0 = await p.evaluate(async (sh) => {
      const m = await import(sh);
      const s = window.__game.scene.getScene("Game");
      const w = s.host.world;
      const f = s.grenadeView.flights;
      const now = s.acidClockS;
      const hand = m.consumableIndex(w.balance, "grenades") + 1;
      const mol = m.consumableIndex(w.balance, "molotovs") + 1;
      f.launched("bot", 201, 10.5, 20.5, 17.5, 20.5, 8, now, -1, 0); // launcher round: 7 m at 20 m/s ≈ 0.35 s
      f.launched("bot", 202, 10.5, 22.5, 17.5, 22.5, 12, now, -1, hand);
      f.launched("bot", 203, 10.5, 24.5, 17.5, 24.5, 12, now, -1, mol);
      return now;
    }, SHARED);
    for (const a of [0.05, 0.2, 0.3, 0.5]) await stillAt(p, `flight-${a.toFixed(2)}s`, t0, a);
    await p.close();
  },
  async car(b, q = "stress=150&stressstage=3&seed=2226546720", tag = "") {
    const p = await open(b, q);
    await p.waitForTimeout(2500);
    const fire = await p.evaluate(() => {
      const s = window.__game.scene.getScene("Game");
      const f = s.host.world.decay.fires[0];
      return f ? { x: f.x, y: f.y, r: f.radiusM, n: s.host.world.decay.fires.length } : null;
    });
    console.log("fire", JSON.stringify(fire), JSON.stringify(await atlasState(p)));
    if (!fire) return p.close();
    for (let k = 0; k < 2; k++) {
      await place(p, fire.x - 3.2, fire.y + 0.4);
      await p.waitForTimeout(250 + k * 120);
      await p.evaluate(() => window.__game.loop.sleep());
      await p.screenshot({ path: `${OUT}/car${tag}-${k}.png` });
      // the zone on screen (device px), for the brightness probe (review H1)
      console.log(`car${tag}-${k} zone`, JSON.stringify(await p.evaluate(([x, y, r]) => {
        const cam = window.__game.scene.getScene("Game").cameras.main;
        const k = cam.zoom; // device px per metre (the zoom already counts the DPR)
        return { cx: (x - cam.worldView.x) * k, cy: (y - cam.worldView.y) * k, rPx: r * k, pxPerM: k };
      }, [fire.x, fire.y, fire.r])));
      const st = await p.evaluate(() => {
        const fv = window.__game.scene.getScene("Game").cityView.fireView;
        return { sprites: fv.atlasSprites(), edge: fv.brightEdgeExcess() };
      });
      console.log(`car${tag}-${k}`, JSON.stringify(st));
      await p.evaluate(() => window.__game.loop.wake());
    }
    await p.close();
  },
  async parked(b) {
    // review re-review M: one fire on parked_car_2 at stage 3 (the zone on the car's centre, 2 m), the survivor 3.4 m
    // beside it; prints the zone on screen (device px) for the brightness probe
    const p = await open(b, "stress=150&stressstage=3");
    const fire = await p.evaluate(() => {
      const s = window.__game.scene.getScene("Game");
      const w = s.host.world;
      const c = w.obstacles.cover.find((o) => o.name === "parked_car_2");
      if (!c) return null;
      const f = { name: "probe_parked_2", target: c.name, x: (c.minX + c.maxX) / 2, y: (c.minY + c.maxY) / 2, radiusM: 2, stage: 3, index: 61 };
      w.decay.fires = [f];
      return { x: f.x, y: f.y, r: 2, box: [c.minX, c.minY, c.maxX, c.maxY] };
    });
    if (!fire) return console.log("no parked_car_2"), p.close();
    for (let k = 0; k < 2; k++) {
      await place(p, fire.x, fire.y - 3.4);
      await p.waitForTimeout(1500 + k * 140);
      await p.evaluate(() => window.__game.loop.sleep());
      await p.screenshot({ path: `${OUT}/car-${k}.png` });
      console.log(`car-${k} zone`, JSON.stringify(await p.evaluate(([x, y, r, box]) => {
        const cam = window.__game.scene.getScene("Game").cameras.main;
        const k = cam.zoom;
        const sx = (v) => (v - cam.worldView.x) * k;
        const sy = (v) => (v - cam.worldView.y) * k;
        return { cx: sx(x), cy: sy(y), rPx: r * k, box: [sx(box[0]), sy(box[1]), sx(box[2]), sy(box[3])] };
      }, [fire.x, fire.y, fire.r, fire.box])));
      await p.evaluate(() => window.__game.loop.wake());
    }
    await p.close();
  },
  async carlow(b) {
    await SCENES.car(b, "stress=150&stressstage=3&fx=low", "-low");
  },
  async streams(b) {
    // both flamers driven through FlameView's own per-frame calls (FS1 jet 6 m × 20°, FS2 torch 3 m × 60°), released at 1.6 s
    const p = await open(b, "solo&startwave=1");
    await place(p, 8, 22.5);
    const t0 = await p.evaluate(() => {
      const s = window.__game.scene.getScene("Game");
      const fv = s.flameView;
      const end = fv.end.bind(fv);
      const t0 = fv.t ?? 0;
      const start = s.time.now / 1000;
      fv.end = () => {
        if (s.time.now / 1000 - start < 1.6) {
          fv.flamer(s.host.world.balance, "flamethrower", 9, 20.6, 0.4, 1, 0);
          fv.flamer(s.host.world.balance, "gas_torch", 9, 23.4, 0.4, 1, 0);
        }
        end();
      };
      return start;
    });
    for (const a of [0.6, 1.75, 2.1]) {
      await p.evaluate(async ([t0, a]) => {
        const s = window.__game.scene.getScene("Game");
        while (s.time.now / 1000 - t0 < a) await new Promise((r) => requestAnimationFrame(r));
        window.__game.loop.sleep();
      }, [t0, a]);
      await p.screenshot({ path: `${OUT}/streams-${a.toFixed(2)}s.png` });
      console.log(`streams-${a.toFixed(2)}s`, await p.evaluate(() => { const f = window.__game.scene.getScene("Game").flameView; return { flames: f.flameL.visible, wisps: f.wispL.visible, pilots: f.pilotL.visible }; }));
      await p.evaluate(() => window.__game.loop.wake());
    }
    await p.close();
  },
  async flamers(b) {
    const p = await open(b, "stress=150&stressstage=3&stressfx=1");
    for (let k = 0; k < 4; k++) {
      await p.waitForTimeout(1500);
      const st = await p.evaluate(() => {
        const s = window.__game.scene.getScene("Game");
        return { flames: s.flameView.particleCount(), blasts: s.explosionView.atlasSprites() };
      });
      await p.evaluate(() => window.__game.loop.sleep());
      await p.screenshot({ path: `${OUT}/stressfx-${k}.png` });
      await p.evaluate(() => window.__game.loop.wake());
      console.log(`stressfx-${k}`, JSON.stringify(st));
    }
    await p.close();
  },
};

(async () => {
  const b = await chromium.launch();
  for (const [name, fn] of Object.entries(SCENES)) if (!only || only === name) await fn(b);
  await b.close();
  console.log(`errors: ${errors}`);
})();
