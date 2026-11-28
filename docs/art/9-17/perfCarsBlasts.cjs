// Story 9.17 (AC 7, review L2): the "4 burning cars and 8 blasts in 2 s" scene, master vs branch, on DEV servers (the
// release build has no hook to place blasts or fires). Each page: `?stress=150&stressstage=3` (the rain wave, 150
// Walkers), four 2 m fire zones placed round the survivor, all on screen (world.decay.fires replaced:
// the bake and the FireView follow), then a 4 s frame count during which 8 blasts go off in the first 2 s
// within 4 m of the survivor through `ExplosionView.blast` (the view's own entry; launcher / mine alternating).
// 844 × 390, DPR 2, CDP CPU throttle 1× / 4×, 3 rounds, the target order reversed every other round.
//   node docs/art/9-17/perfCarsBlasts.cjs master=http://127.0.0.1:5418 branch=http://127.0.0.1:5417 [rounds=3]
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const { openPage, countFrames, frameStats } = require("../../../tools/perf/fps.cjs");

const args = process.argv.slice(2);
const targets = args.filter((a) => a.includes("=")).map((a) => a.split(/=(.*)/s).slice(0, 2));
const rounds = Number(args.find((a) => /^\d+$/.test(a)) || 3);
const RATES = (process.env.RATES || "1,4").split(",").map(Number);
const load = () => execSync("cat /proc/loadavg", { encoding: "utf8" }).split(" ")[0];

async function measure(b, url, rate) {
  const { page: p } = await openPage(b, `${url}/?stress=150&stressstage=3`, rate);
  await p.waitForFunction(() => {
    const s = window.__game?.scene?.getScene("Game");
    return s && s.cityView && s.cityView.bakeCount > 0 && s.explosionView;
  }, null, { timeout: 180000 });
  await p.waitForTimeout(4000);
  const cars = await p.evaluate(() => {
    // four 2 m fire zones round the survivor, all on screen (no car under them: FI-R lays the page's 4.5 × 2 m car out
    // at the zone; today's look burns the same zones)
    const s = window.__game.scene.getScene("Game");
    const w = s.host.world;
    const me = [...w.players.values()][0];
    const at = [[-4, -1.3], [4, -1.3], [-4, 1.6], [4, 1.6]];
    w.decay.fires = at.map(([dx, dy], i) => ({ name: `probe_fire_${i}`, target: `probe_none_${i}`, x: me.x + dx, y: me.y + dy, radiusM: 2, stage: 3, index: 60 + i }));
    return at.map(([dx, dy]) => `(${dx}, ${dy})`);
  });
  await p.waitForTimeout(3000); // the re-bake and the fires' first second
  const fires = await p.evaluate(() => window.__game.scene.getScene("Game").host.world.decay.fires.length);
  const blasts = p.evaluate(async () => {
    const s = window.__game.scene.getScene("Game");
    const me = [...s.host.world.players.values()][0];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      s.explosionView.blast(i % 2 ? "shockwave" : "fireball", me.x + Math.cos(a) * 3, me.y + Math.sin(a) * 2, 2.5, s.acidClockS);
      await new Promise((r) => setTimeout(r, 250));
    }
    return s.explosionView.explosions.started;
  });
  const t = await countFrames(p, 4000);
  const started = await blasts;
  const errs = await p.evaluate(() => window.__errors ?? []);
  await p.close();
  return { ...frameStats(t), cars, fires, started, errs };
}

(async () => {
  const b = await chromium.launch();
  const rows = [];
  console.log(`start load ${load()}`);
  for (let r = 1; r <= rounds; r++) {
    const order = r % 2 ? targets : [...targets].reverse();
    for (const rate of RATES)
      for (const [label, url] of order) {
        const m = await measure(b, url, rate);
        const row = { round: r, label, rate, fps: +m.fps.toFixed(1), p95: +m.p95.toFixed(1), low1: +m.low1.toFixed(1), frames: m.frames, fires: m.fires, blasts: m.started, load: load() };
        rows.push(row);
        console.log(JSON.stringify(row), r === 1 ? m.cars.join(", ") : "");
      }
  }
  await b.close();
  for (const rate of RATES)
    for (const [label] of targets) {
      const rs = rows.filter((x) => x.label === label && x.rate === rate);
      const mean = (k) => (rs.reduce((s, x) => s + x[k], 0) / rs.length).toFixed(1);
      console.log(`${label} ${rate}x: fps ${rs.map((x) => x.fps).join(" / ")} mean ${mean("fps")}; p95 ${rs.map((x) => x.p95).join(" / ")} mean ${mean("p95")}`);
    }
  console.log(`end load ${load()}`);
})();
