/* eslint-disable */
// Story 9.20 (AC 8): the two scenes `tools/perf/fxCompare.cjs` has no entry for, with its page helpers (`fps.cjs`:
// 844 × 390, DPR 2, CDP CPU throttle, builds served in-process):
//   stage4   = `?stress=150&stressstage=4` (the Ruins: falls at the rubble in view, RD-G);
//   stampede = (dev servers only: the injection needs `window.__game`, which a release build doesn't expose)
//              `?stress=150&stressstage=3` with a stampede warning on the main eastbound lane, restarted every 3.3 s
//              (master: chevrons + dust; branch: the arrow + lit dust + grit), the survivor at the lane's start edge.
// The rain scene is fxCompare's `fx` (SCENES=fx). Same rounds / reversed order / averages as fxCompare.
//   SCENES=stage4 NODE_PATH=$(pwd)/node_modules node docs/art/9-20/perf.cjs master=dist:/tmp/dist-master branch=dist:/tmp/dist-branch [rounds=3]
//   SCENES=stampede NODE_PATH=… node docs/art/9-20/perf.cjs master=http://127.0.0.1:5421 branch=http://127.0.0.1:5420 (two dev servers)
const { chromium } = require("playwright");
const os = require("os");
const path = require("path");
const { openPage, countFrames, frameStats, serveTargets } = require(path.join(__dirname, "../../../tools/perf/fps.cjs"));

const WARM_MS = Number(process.env.WARM_MS || 8000);
const COUNT_MS = Number(process.env.COUNT_MS || 12000);
const SCENES = {
  stage4: { query: "?stress=150&stressstage=4", stage: 4 },
  stampede: { query: "?stress=150&stressstage=3", stage: 3, stampede: true },
};

/** Keeps a stampede warning running on lane 0 (restarted every 3.3 s from the World tick), the survivor at its start. */
const STAMPEDE_LOOP = () => {
  const s = window.__game.scene.getScene("Game");
  const w = s.host.world;
  const kinds = ["car_alarm", "stampede"];
  let t0 = w.tick;
  window.__stampedeLoop = setInterval(() => {
    const a = w.special.active;
    if (w.tick - t0 >= 66) t0 = w.tick;
    Object.assign(a, { kind: 1, phase: 3, lane: 0, x: 1, y: 16, startTick: t0, phaseTick: t0, wave: w.waves.number, entry: -1 });
    for (const pl of w.players.values()) Object.assign(pl, { x: 7, y: 16, prevX: 7, prevY: 16 });
  }, 8);
  return kinds.length;
};

async function measure(browser, base, rate, name) {
  const sc = SCENES[name];
  const { page: p } = await openPage(browser, `${base}/${sc.query}`, rate, 2);
  if (sc.stampede) await p.evaluate(STAMPEDE_LOOP);
  const l0 = os.loadavg()[0];
  await p.waitForTimeout(WARM_MS);
  const t = await countFrames(p, COUNT_MS);
  const probe = await p.evaluate(() => window.__stress(3000));
  const extra = await p.evaluate(() => {
    if (!window.__game) return {}; // a release build exposes only window.__stress
    const s = window.__game.scene.getScene("Game");
    const ev = s.eventView;
    return { arrow: ev.arrowShown ? ev.arrowShown().visible || ev.arrowShown().clock > 0 : null, falls: s.dustView.puffs, photo: s.dustView.photo ?? null };
  });
  const l1 = os.loadavg()[0];
  await p.close();
  const st = frameStats(t);
  return { fps: +st.fps.toFixed(1), p95: +st.p95.toFixed(1), frames: st.frames, stage: probe.stage, alive: probe.alive, inView: probe.inView, load: +((l0 + l1) / 2).toFixed(2), ...extra };
}

(async () => {
  const args = process.argv.slice(2);
  const served = await serveTargets(args.filter((a) => a.includes("=") && !a.startsWith("rounds=")).map((a) => a.split(/=(.*)/s).slice(0, 2)));
  const rounds = Number((args.find((a) => a.startsWith("rounds=")) || "rounds=3").replace("rounds=", ""));
  const rates = (process.env.RATES || "1,4").split(",").map(Number);
  const scenes = (process.env.SCENES || "stage4,stampede").split(",");
  console.error(`[9.20 perf] ${os.cpus().length} cores; loadavg ${os.loadavg().map((x) => x.toFixed(2)).join(" ")}`);
  const rows = [];
  const browser = await chromium.launch();
  try {
    for (let r = 0; r < rounds; r++) {
      const order = r % 2 ? [...served.targets].reverse() : served.targets;
      for (const rate of rates)
        for (const scene of scenes)
          for (const [label, url] of order) {
            const row = { round: r + 1, label, scene, rate, ...(await measure(browser, url, rate, scene)) };
            rows.push(row);
            console.log(JSON.stringify(row));
          }
    }
  } finally {
    await browser.close();
    await served.close();
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  console.log("\n| scene | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |");
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  for (const scene of scenes)
    for (const rate of rates)
      for (const [label] of served.targets) {
        const rs = rows.filter((x) => x.scene === scene && x.rate === rate && x.label === label);
        if (rs.length) console.log(`| ${scene} | ${rate}× | ${label} | ${rs.map((x) => x.fps).join(" / ")} | ${mean(rs.map((x) => x.fps)).toFixed(1)} | ${mean(rs.map((x) => x.p95)).toFixed(1)} | ${Math.min(...rs.map((x) => x.load)).toFixed(1)}–${Math.max(...rs.map((x) => x.load)).toFixed(1)} |`);
      }
  console.log(`\nloadavg at the end ${os.loadavg().map((x) => x.toFixed(2)).join(" ")}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
