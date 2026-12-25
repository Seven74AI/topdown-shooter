import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { grabberStats, loadBalance, runHeadless, zombieTypeIndex, type SimEvent, type World } from "@topdown/shared";

/**
 * Story 15.7: what the Grabber costs a team of bots. Whole runs on Downtown, no god mode.
 *
 *   npx tsx tools/sims/grabber.ts [--seeds 1-8] [--players 1,2,4] [--jobs 3]
 *
 * `none`: the special zombies' cast without a Hunter. `grabber`: it is the run's Hunter (wave 5, as in play).
 */
const VARIANTS = ["none", "grabber"] as const;
type Row = { variant: string; seed: number; players: number; cleared: number; end: string; kills: number; downs: number; damage: number; warnings: number; holds: number; hits: number; grabbers: number; s: number };
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? fallback);
};

function oneRun(variant: string, seed: number, players: number): Row {
  const balance = loadBalance();
  const row: Row = { variant, seed, players, cleared: 0, end: "", kills: 0, downs: 0, damage: 0, warnings: 0, holds: 0, hits: 0, grabbers: 0, s: 0 };
  const from = balance.waves.cast.arrive[1] as number;
  const type = zombieTypeIndex("grabber");
  let ticks = 0;
  const log = runHeadless({
    balance,
    seed,
    players,
    setup: (w: World) => {
      // the same first one in both, and nobody after it: only the Grabber differs
      w.debug.cast = [{ type: "screamer", wave: balance.waves.cast.arrive[0] as number }, ...(variant === "grabber" ? [{ type: "grabber" as const, wave: from }] : [])];
      w.events.subscribe((e: SimEvent) => {
        if (w.waves.number < from) return;
        if (e.type === "player.downed") row.downs++;
        else if (e.type === "player.damaged") row.damage += e.amount;
        else if (e.type === "zombie.killed") {
          row.kills++;
          if (w.zombies.type[e.zombieId] === type) row.grabbers++;
        }
      });
    },
    onTick: (w: World) => {
      if (w.run.phase === "wave" && w.waves.number >= from) ticks++;
    },
  });
  row.cleared = log.wavesCleared;
  row.end = log.timedOut ? "STUCK" : log.ending;
  row.warnings = grabberStats.warnings;
  row.holds = grabberStats.holds;
  row.hits = grabberStats.hits;
  row.s = ticks / 20;
  return row;
}

async function runs(): Promise<void> {
  const [from, to] = arg("seeds", "1-8").split("-").map(Number) as [number, number];
  const teams = arg("players", "1,2,4").split(",").map(Number);
  const todo: string[][] = [];
  for (const p of teams) for (let s = from; s <= to; s++) for (const v of VARIANTS) todo.push([v, `${s}`, `${p}`]);
  const rows: Row[] = [];
  const worker = async (): Promise<void> => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      const j = job;
      rows.push(
        await new Promise<Row>((ok, bad) => {
          const c = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), "one", ...j], { stdio: ["ignore", "pipe", "inherit"] });
          let out = "";
          c.stdout.on("data", (d: Buffer) => void (out += d.toString()));
          c.on("close", (code) => (code === 0 ? ok(JSON.parse(out) as Row) : bad(new Error(`${j.join(" ")}: exit ${code}`))));
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Number(arg("jobs", "3")) }, worker));
  for (const p of teams) {
    console.log(`\n${p} bots, seeds ${from}-${to}; from wave 5 on, mean per run\nvariant | waves cleared | per seed | stuck | seconds | kills | downs | damage | Grabbers killed | warnings | holds | health lost held`);
    for (const v of VARIANTS) {
      const r = rows.filter((x) => x.variant === v && x.players === p).sort((a, b) => a.seed - b.seed);
      const m = (f: (x: Row) => number, d = 0): string => (r.reduce((a, x) => a + f(x), 0) / r.length).toFixed(d);
      console.log(`${v} | ${m((q) => q.cleared, 2)} | ${r.map((q) => q.cleared).join(" ")} | ${r.filter((q) => q.end === "STUCK").length} | ${m((q) => q.s)} | ${m((q) => q.kills)} | ${m((q) => q.downs, 1)} | ${m((q) => q.damage)} | ${m((q) => q.grabbers, 1)} | ${m((q) => q.warnings, 1)} | ${m((q) => q.holds, 1)} | ${m((q) => q.hits, 1)}`);
    }
  }
}

if (process.argv[2] === "one") console.log(JSON.stringify(oneRun(process.argv[3] as string, Number(process.argv[4]), Number(process.argv[5]))));
else await runs();
