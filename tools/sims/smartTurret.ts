import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import {
  BUILD_GRID_M,
  PLACEHOLDER_MAP,
  TICK_DT_S,
  addBuildingAt,
  addPlayer,
  botPlaceCandidate,
  createWorld,
  isWindupState,
  loadBalance,
  placeBuilding,
  runHeadless,
  spawnZombie,
  startBuild,
  startWave,
  step,
  upgradeBuilding,
  zombieTypeIndex,
  type SimEvent,
  type World,
} from "@topdown/shared";

/**
 * Story 14.6: what a Smart turret is worth. The committed balance is never changed; `--damages` are tried on a copy.
 *
 *   npx tsx tools/sims/smartTurret.ts screamer [--damages 3,4,5,6,7,8]
 *   npx tsx tools/sims/smartTurret.ts runs [--seeds 1-24] [--players 2] [--damages 3,5,6] [--mortal] [--jobs 4]
 *
 * `screamer`: one turret against one Screamer at full health, from the tick its warning starts, with the real zombie,
 * bullet and turret rules on open ground.
 * `runs`: whole bot runs on Downtown, one process per run. The bots buy everything but turrets; from the build before
 * wave 4 on, one Smart turret, two basic ones or none stand on fixed spots, given for free and whole again every wave.
 * Counts are for waves 4 to 9. God mode, unless `--mortal`: then the table shows how far the runs got.
 */
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? fallback);
};

function balanceWith(damage: number) {
  const b = structuredClone(loadBalance());
  const t = b.buildings.types.smart_turret?.turret as { damage: number } | undefined;
  if (!t) throw new Error("no smart_turret");
  t.damage = damage;
  return b;
}

// ---- one Screamer

/** Ticks from the warning's start to the kill, or −1 when it screamed first. `phase` ≥ 0: the turret is busy with a decoy, that far into its rhythm. */
function duel(balance: ReturnType<typeof balanceWith>, distM: number, angle: number, phase: number): { kill: number; firstShot: number } {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
  w.debug.godMode = true;
  const cx = PLACEHOLDER_MAP.widthM / 2;
  const cy = PLACEHOLDER_MAP.heightM / 2;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  addPlayer(w, "p0", cx + ux * 2 - uy, cy + uy * 2 + ux);
  startBuild(w);
  const b = addBuildingAt(w, { id: 1, type: "smart_turret", ownerId: "p0", gx: Math.round((cx - 0.5) / BUILD_GRID_M), gy: Math.round((cy - 0.5) / BUILD_GRID_M), rot: 0, hp: 300 });
  if (!b) throw new Error("no turret");
  const tx = (b.minX + b.maxX) / 2;
  const ty = (b.minY + b.maxY) / 2;
  startWave(w);
  let scr = -1;
  let warned = -1;
  let screamed = -1;
  let kill = -1;
  let firstShot = -1;
  let shots = 0;
  w.events.subscribe((e: SimEvent) => {
    if (e.type === "screamer.warned" && e.zombieId === scr) warned = w.tick;
    else if (e.type === "screamer.screamed" && e.zombieId === scr) screamed = w.tick;
    else if (e.type === "zombie.killed" && e.zombieId === scr) kill = w.tick;
    else if (e.type === "turret.fired") {
      shots++;
      if (warned >= 0 && firstShot < 0) firstShot = w.tick;
    }
  });
  if (phase >= 0) {
    const decoy = spawnZombie(w, "walker", tx - ux * 5, ty - uy * 5);
    w.zombies.hp[decoy] = 1e9;
    for (let i = 0; i < 40 && shots < 2; i++) step(w, TICK_DT_S);
    if (shots < 2) throw new Error("the decoy was not shot at");
    for (let i = 0; i < phase; i++) step(w, TICK_DT_S);
  } else for (let i = 0; i < 20; i++) step(w, TICK_DT_S);
  scr = spawnZombie(w, "screamer", tx + ux * distM, ty + uy * distM);
  for (let i = 0; i < 80 && kill < 0 && screamed < 0; i++) step(w, TICK_DT_S);
  if (warned < 0) throw new Error(`no warning at ${distM} m`);
  return { kill: kill >= 0 && screamed < 0 ? kill - warned : -1, firstShot: firstShot < 0 ? -1 : firstShot - warned };
}

function screamer(damages: readonly number[]): void {
  console.log("damage | distance | killed in time | seconds from the warning to the kill: best, mean, worst | first shot after: mean, worst");
  for (const d of damages) {
    const balance = balanceWith(d);
    for (const m of [4, 7, 9, 9.5, 9.9, 10]) {
      const all: ReturnType<typeof duel>[] = [];
      for (let a = 0; a < 16; a++) for (const phase of [-1, 0, 1, 2, 3]) all.push(duel(balance, m, (a / 16) * Math.PI * 2 + 0.1, phase));
      const kills = all.filter((r) => r.kill >= 0).map((r) => r.kill * TICK_DT_S);
      const first = all.filter((r) => r.firstShot >= 0).map((r) => r.firstShot * TICK_DT_S);
      const mean = (v: number[]): string => (v.reduce((p, q) => p + q, 0) / v.length).toFixed(2);
      console.log(`${d} | ${m} m | ${kills.length}/${all.length} | ${kills.length ? `${Math.min(...kills).toFixed(2)}, ${mean(kills)}, ${Math.max(...kills).toFixed(2)}` : "-"} | ${mean(first)}, ${Math.max(...first).toFixed(2)}`);
    }
  }
}

// ---- whole runs

const KEYS = ["shots", "kills", "riots", "allRiots", "spitters", "stopped", "warned", "screams", "blocked", "downs"] as const;
type Row = Record<(typeof KEYS)[number], number> & { variant: string; seed: number; players: number; done: boolean; stuck: boolean; cleared: number };

class Stop extends Error {}

function oneRun(variant: string, seed: number, players: number, mortal: boolean): Row {
  const smart = variant.startsWith("smart");
  const balance = balanceWith(smart ? Number(variant.slice(5)) : 3);
  const want = smart ? 1 : variant === "basic2" ? 2 : 0;
  const row: Row = { variant, seed, players, done: false, stuck: false, cleared: 0, shots: 0, kills: 0, riots: 0, allRiots: 0, spitters: 0, stopped: 0, warned: 0, screams: 0, blocked: 0, downs: 0 };
  const spots: { type: string; gx: number; gy: number }[] = [];
  const warning = new Set<number>();
  const [SCREAMER, RIOT, SPITTER] = [zombieTypeIndex("screamer"), zombieTypeIndex("riot"), zombieTypeIndex("spitter")];
  let built = -1;
  const setup = (w: World): void => {
    w.events.subscribe((e: SimEvent) => {
      const n = w.waves.number;
      if (e.type === "wave.ended") row.cleared = e.number;
      if (n < 4 || n > 9) return;
      if (e.type === "turret.fired") row.shots++;
      else if (e.type === "zombie.shot_blocked" && e.buildingId !== undefined) row.blocked++;
      else if (e.type === "screamer.warned") row.warned++;
      else if (e.type === "screamer.screamed") row.screams++;
      else if (e.type === "player.downed") row.downs++;
      else if (e.type === "zombie.killed") {
        const t = w.zombies.type[e.zombieId];
        if (t === RIOT) row.allRiots++;
        if (e.buildingId === undefined) return;
        row.kills++;
        if (t === RIOT) row.riots++;
        else if (t === SPITTER) row.spitters++;
        else if (t === SCREAMER && warning.has(e.zombieId)) row.stopped++;
      }
    });
  };
  const onTick = (w: World): void => {
    if (!mortal && (w.waves.number > 9 || w.run.phase === "vote")) throw new Stop();
    const z = w.zombies;
    warning.clear();
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (z.type[id] === SCREAMER && isWindupState(z.state[id] as number)) warning.add(id);
    }
    if (want === 0 || w.run.phase !== "build" || w.waves.number < 3 || built === w.waves.number) return;
    built = w.waves.number;
    const p = [...w.players.values()].find((q) => q.status === "alive");
    if (!p) return;
    if (spots.length === 0) {
      const wallet = p.wallet;
      p.wallet = 5000;
      const s = { gx: 0, gy: 0, rot: 0 };
      for (let a = 0; spots.length < want && botPlaceCandidate(balance, "auto_turret", p.x, p.y, a, s); a++) {
        const r = placeBuilding(w, p.id, { type: "auto_turret", ...s });
        if (!r.ok) continue;
        if (smart && !upgradeBuilding(w, p.id, r.value.id).ok) throw new Error("no upgrade");
        spots.push({ type: r.value.type, gx: r.value.gx, gy: r.value.gy });
      }
      p.wallet = wallet;
      if (spots.length < want) throw new Error(`seed ${seed}: no spot`);
      return;
    }
    for (const s of spots) {
      const b = w.buildings.list.find((x) => x.type === s.type && x.gx === s.gx && x.gy === s.gy);
      if (b) b.hp = 300;
      else addBuildingAt(w, { ...s, id: w.buildings.nextId, ownerId: p.id, rot: 0, hp: 300 });
    }
  };
  try {
    const log = runHeadless({ balance, seed, players, god: !mortal, list: balance.bots.shoppingList.filter((x) => !x.endsWith("_turret")), setup, onTick, maxTicks: 24_000 });
    row.stuck = log.timedOut;
    row.done = !log.timedOut;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    row.done = true;
  }
  return row;
}

async function runs(): Promise<void> {
  const [from, to] = arg("seeds", "1-24").split("-").map(Number) as [number, number];
  const mortal = process.argv.includes("--mortal");
  const variants = [...arg("damages", "3,5,6").split(",").map((d) => `smart${d}`), "basic2", "none"];
  const teams = arg("players", "2").split(",").map(Number);
  const todo: string[][] = [];
  for (const p of teams) for (let s = from; s <= to; s++) for (const v of variants) todo.push([v, `${s}`, `${p}`]);
  const rows: Row[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < todo.length) {
      const job = todo[next++] as string[];
      rows.push(
        await new Promise<Row>((ok, bad) => {
          const c = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), "one", ...job, ...(mortal ? ["--mortal"] : [])], { stdio: ["ignore", "pipe", "inherit"] });
          let out = "";
          c.stdout.on("data", (d: Buffer) => void (out += d.toString()));
          c.on("close", (code) => (code === 0 ? ok(JSON.parse(out) as Row) : bad(new Error(`${job.join(" ")}: exit ${code}`))));
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Number(arg("jobs", `${availableParallelism()}`)) }, worker));
  for (const p of teams) {
    const of = (v: string): Row[] => rows.filter((r) => r.variant === v && r.players === p).sort((a, b) => a.seed - b.seed);
    const bad = new Set(rows.filter((r) => r.players === p && !r.done).map((r) => r.seed));
    console.log(`\n${p} bots, ${mortal ? "mortal" : "god mode"}, seeds ${from}-${to}; stuck: ${rows.filter((r) => r.players === p && r.stuck).map((r) => `${r.variant}#${r.seed}`).join(" ") || "none"}`);
    if (mortal) {
      console.log("variant | waves cleared: mean | cleared 10 | per seed");
      for (const v of variants) {
        const r = of(v).filter((x) => !bad.has(x.seed));
        console.log(`${v} | ${(r.reduce((a, x) => a + x.cleared, 0) / r.length).toFixed(2)} | ${r.filter((x) => x.cleared >= 10).length}/${r.length} | ${r.map((x) => x.cleared).join(" ")}`);
      }
    }
    console.log(`mean per run, waves 4 to 9, ${to - from + 1 - bad.size} seeds\nvariant | ${KEYS.join(" | ")}`);
    for (const v of variants) {
      const r = of(v).filter((x) => !bad.has(x.seed));
      console.log(`${v} | ${KEYS.map((k) => (r.reduce((a, x) => a + x[k], 0) / r.length).toFixed(1)).join(" | ")}`);
    }
  }
}

if (process.argv[2] === "one") {
  const [, , , v, s, p] = process.argv;
  console.log(JSON.stringify(oneRun(v as string, Number(s), Number(p), process.argv.includes("--mortal"))));
} else if (process.argv[2] === "screamer") screamer(arg("damages", "3,4,5,6,7,8").split(",").map(Number));
else await runs();
