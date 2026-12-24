/* global require, process, console, window, module */
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script (Playwright is preinstalled, not a dependency) */
// Story 9.6 (AC 6): the photoreal effects' perf harness. Compares two (or more) release builds on the effects scene
// and the plain stress scene, with 10.2's page helpers (`fps.cjs`: 844 × 390, DPR 2, CDP CPU throttle, the build served
// in-process and bundle-checked). Each family story (9.16–9.22) runs it on master and its branch and appends a row to
// `docs/perf/epic-9-fx.md`.
//
//   NODE_PATH=$(npm root -g) node tools/perf/fxCompare.cjs master=dist:/tmp/dist-master branch=dist:/tmp/dist-branch [rounds=3]
//
// Scenes: `stress` = `?stress=150` (stage 1), `stage3` = `?stress=150&stressstage=3` (the rain wave, no bots), `fx` = `?stress=150&stressstage=3&stressfx=1` (the stage-3 rain wave, a
// bot Flamethrower and a bot Grenade Launcher firing at the crowd all run, every FX view on; a build without
// `?stressfx` ignores it and shows stage 3 alone: say so in the table). Rates 1× and 4× (CDP throttle). Rounds: 3,
// the target order reversed every other round. Prints one JSON line per row, then the averages per target / scene /
// rate (average FPS, frame-time p95) and the machine (cores, `uptime` load averages at the start and the end).
// Env: RATES=1,4  SCENES=stress,stage3,fx,gun,roofs  WARM_MS / COUNT_MS (8000 / 12000)  QUERY=&fx=low (extra switches for every page).
// SEED (4242): every page plays the same run (`fps.cjs`).
const { chromium } = require("playwright");
const os = require("os");
const { execSync } = require("child_process");
const { openPage, countFrames, frameStats, serveTargets } = require("./fps.cjs");

const WARM_MS = Number(process.env.WARM_MS || 8000);
const COUNT_MS = Number(process.env.COUNT_MS || 12000);
const QUERY = process.env.QUERY || "";
const SCENES = {
  stress: { query: "?stress=150", stage: 1 },
  stage3: { query: "?stress=150&stressstage=3", stage: 3 },
  fx: { query: "?stress=150&stressstage=3&stressfx=1", stage: 3 },
  // Story 9.16 (AC 10): the gunfire firefight, four bots (SMG, Shotgun, Assault Rifle, Chainsaw) on 150 Walkers
  gun: { query: "?stress=150&stressfx=gun", stage: 1 },
  // Story 9.16 review L3: the same firefight where the Walkers die (kill pools and drops pile up), refilled to 150
  gunkill: { query: "?stress=150&stressfx=gunkill", stage: 1, refill: true },
  // Story 9.19 (AC 10): the acid and gas caps on the stress crowd: 32 acid puddles, 24 gas clouds and 8 spits in
  // flight kept live in view (re-fed through the views' own event path every frame; works on any build since 5.8)
  matter: { query: "?stress=150&wavemix=walker,spitter,bloater", stage: 1, inject: "matter" },
  // Story 9.24: the plain stress view is the crossing, with no roof fan or chimney in it. This one holds the survivor (and
  // the camera) at ROOFS_AT=x,y, by default Downtown's busiest roof view, and carries the 150 Walkers along. Needs builds
  // with `window.__game` (some Walkers end up outside the view: 100 is enough). A random city:
  // QUERY=&city=<code>. Both need development-mode builds (NODE_ENV=development vite build --mode development)
  roofs: { query: "?stress=150", stage: 1, inject: "roofs" },
};

/** Story 9.24: moves the survivor and the crowd to (x, y) once, then holds the survivor there. */
function injectRoofs([x, y]) {
  const s = window.__game.scene.getScene("Game");
  const w = s.host.world;
  const me = [...w.players.values()][0];
  const dx = x - me.x;
  const dy = y - me.y;
  for (let i = 0; i < w.zombies.aliveCount; i++) {
    const id = w.zombies.aliveIds[i];
    w.zombies.x[id] += dx;
    w.zombies.y[id] += dy;
  }
  s.events.on("preupdate", () => Object.assign(me, { x, y, prevX: x, prevY: y }));
}
const ROOFS_AT = (process.env.ROOFS_AT || "35,25.5").split(",").map(Number);

/** Story 9.19: keeps `maxLivePuddles` puddles, `maxGasClouds` clouds and 8 spits live round the camera centre. */
function injectMatter() {
  const s = window.__game.scene.getScene("Game");
  let k = 0;
  let id = 1e6;
  const rnd = () => ((k = (k * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  s.events.on("preupdate", () => {
    const a = s.acidFx;
    const b = s.bloaterFx;
    if (!a || !b) return;
    const c = s.cameras.main.midPoint;
    const now = s.acidClockS;
    while (a.puddleCount < a.maxPuddles) a.handle({ type: "acid.splashed", puddleId: id++, x: c.x + (rnd() - 0.5) * 20, y: c.y + (rnd() - 0.5) * 9, hitPlayerId: null }, now);
    while (a.globCount < Math.min(8, a.maxGlobs)) {
      const x = c.x + (rnd() - 0.5) * 20;
      const y = c.y + (rnd() - 0.5) * 9;
      a.handle({ type: "spitter.spat", spitId: id++, zombieId: 0, x, y, toX: x + 5, toY: y + 1 }, now);
    }
    while (b.cloudCount < b.maxClouds) b.burst(c.x + (rnd() - 0.5) * 20, c.y + (rnd() - 0.5) * 9, now);
  });
}

const uptime = () => {
  try {
    return execSync("uptime", { encoding: "utf8" }).trim();
  } catch {
    return `loadavg ${os.loadavg().map((x) => x.toFixed(2)).join(" ")}`;
  }
};

async function measure(browser, base, rate, sceneName) {
  const sc = SCENES[sceneName];
  const [root, extra = ""] = base.split("|");
  const { page: p } = await openPage(browser, `${root}/${sc.query}${QUERY}${extra}`, rate, 2);
  if (sc.inject === "matter") await p.evaluate(injectMatter);
  if (sc.inject === "roofs") await p.evaluate(injectRoofs, ROOFS_AT);
  const l0 = os.loadavg()[0];
  await p.waitForTimeout(WARM_MS);
  const t = await countFrames(p, COUNT_MS);
  const probe = await p.evaluate(() => window.__stress(3000));
  const l1 = os.loadavg()[0];
  const roofs = sc.inject === "roofs" ? await p.evaluate(() => { const r = window.__game.scene.getScene("Game").cityView.roofLife; return r ? { fans: r.fansShown, puffs: r.puffsShown } : {}; }) : {};
  const seed = await p.evaluate(() => window.__game?.scene?.getScene("Game")?.runSeed ?? null); // null: a release build
  await p.close();
  const s = frameStats(t);
  const errs = [];
  if (probe.stage !== sc.stage) errs.push(`stage ${probe.stage} ≠ ${sc.stage}`);
  // a refilled crowd (gunkill) reads a few short: kills land between the frame's refill and the probe
  if (sc.refill ? probe.alive < 140 : probe.alive !== 150) errs.push(`alive ${probe.alive}`);
  if (probe.inView < (sc.inject === "roofs" ? 100 : 140)) errs.push(`in view ${probe.inView}`);
  if (s.frames < (rate >= 4 ? 60 : 100)) errs.push(`only ${s.frames} frames`);
  return { fps: +s.fps.toFixed(1), p95: +s.p95.toFixed(1), low1: +s.low1.toFixed(1), frames: s.frames, updateMs: +probe.updateMs.toFixed(1), renderMs: +probe.renderMs.toFixed(1), load: +((l0 + l1) / 2).toFixed(2), ...roofs, seed, errs };
}

async function main() {
  const args = process.argv.slice(2);
  const served = await serveTargets(args.filter((a) => a.includes("=") && !a.startsWith("rounds=")).map((a) => a.split(/=(.*)/s).slice(0, 2)));
  const roundsArg = args.find((a) => a.startsWith("rounds=")) || args.find((a) => /^\d+$/.test(a));
  const rounds = Number(roundsArg ? roundsArg.replace("rounds=", "") : 3);
  const rates = (process.env.RATES || "1,4").split(",").map(Number);
  const scenes = (process.env.SCENES || "stress,stage3,fx").split(",");
  const machine = { cores: os.cpus().length, start: uptime() };
  console.error(`[fxCompare] ${machine.cores} cores; ${machine.start}`);
  const rows = [];
  const browser = await chromium.launch();
  try {
    for (let r = 0; r < rounds; r++) {
      const order = r % 2 ? [...served.targets].reverse() : served.targets;
      for (const rate of rates)
        for (const scene of scenes)
          for (const [label, url] of order) {
            let x = await measure(browser, url, rate, scene);
            if (x.errs.length) x = { ...(await measure(browser, url, rate, scene)), rerun: x.errs };
            const row = { round: r + 1, label, scene, rate, ...x };
            rows.push(row);
            console.log(JSON.stringify(row));
          }
    }
  } finally {
    await browser.close();
    await served.close();
  }
  machine.end = uptime();
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  console.log("\n| scene | CPU | target | avg FPS (rounds) | mean FPS | p95 ms (mean) | load |");
  console.log("| --- | --- | --- | --- | --- | --- | --- |");
  for (const scene of scenes)
    for (const rate of rates)
      for (const [label] of served.targets) {
        const rs = rows.filter((x) => x.scene === scene && x.rate === rate && x.label === label);
        if (!rs.length) continue;
        console.log(`| ${scene} | ${rate}× | ${label} | ${rs.map((x) => x.fps).join(" / ")} | ${mean(rs.map((x) => x.fps)).toFixed(1)} | ${mean(rs.map((x) => x.p95)).toFixed(1)} | ${Math.min(...rs.map((x) => x.load)).toFixed(1)}–${Math.max(...rs.map((x) => x.load)).toFixed(1)} |`);
      }
  console.log(`\nmachine: ${machine.cores} cores; start: ${machine.start}; end: ${machine.end}`);
}

module.exports = { SCENES };
if (require.main === module) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
