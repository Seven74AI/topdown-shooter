import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ZOMBIE_STATE, chainedStats, loadBalance, runHeadless, zombieTypeIndex, type SimEvent, type World } from "@topdown/shared";

/**
 * Story 15.8: what the Chained cost a team of bots. Whole runs on Downtown.
 *
 *   npx tsx tools/sims/chained.ts [--seeds 1-8] [--players 1,2,4] [--jobs 3] [--kinds none,chained,rope,leash] [--god]
 *
 * `rope` / `leash`: as `chained`, but every pair is two people / an owner and a dog. "from": who did the damage from wave 5 on: a berserk
 * one, one of a tied pair, anybody else; "last hit" the same of whoever put a survivor down.
 * `none`: the special zombies' cast without a Hunter. `chained`: they are the run's Hunter (wave 5, as in play). With --god (nobody
 * can be hurt, only `chained`): does every wave end?
 */
type Row = { variant: string; seed: number; players: number; cleared: number; end: string; kills: number; downs: number; damage: number; pairs: number; sweeps: number; berserks: number; together: number; files: number; cutS: number; berserkS: number; s: number; hurt: [number, number, number]; felled: [number, number, number] };
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? fallback);
};
const GOD = process.argv.includes("--god") || process.argv[6] === "god";
const VARIANTS = arg("kinds", GOD ? "chained" : "none,chained").split(",");

function oneRun(variant: string, seed: number, players: number): Row {
  let balance = loadBalance();
  if (variant === "rope" || variant === "leash") {
    balance = JSON.parse(JSON.stringify(balance)) as typeof balance;
    (balance.zombies.types.chained?.tie as { leashPct: number }).leashPct = variant === "leash" ? 100 : 0;
  }
  const row: Row = { variant, seed, players, cleared: 0, end: "", kills: 0, downs: 0, damage: 0, pairs: 0, sweeps: 0, berserks: 0, together: 0, files: 0, cutS: 0, berserkS: 0, s: 0, hurt: [0, 0, 0], felled: [0, 0, 0] };
  const from = balance.waves.cast.arrive[1] as number;
  const type = zombieTypeIndex("chained");
  const dog = zombieTypeIndex("chained_dog");
  /** Who hurt each player last (0 berserk, 1 a tied one, 2 another). */
  const by = new Map<string, 0 | 1 | 2>();
  let ticks = 0;
  let berserkTicks = 0;
  const log = runHeadless({
    balance,
    seed,
    players,
    god: GOD,
    setup: (w: World) => {
      // the same first one in both, and nobody after it: only the Chained differ
      w.debug.cast = [{ type: "screamer", wave: balance.waves.cast.arrive[0] as number }, ...(variant !== "none" ? [{ type: "chained" as const, wave: from }] : [])];
      w.events.subscribe((e: SimEvent) => {
        if (w.waves.number < from) return;
        if (e.type === "player.downed") {
          row.downs++;
          row.felled[by.get(e.playerId) ?? 2]++;
        } else if (e.type === "player.damaged") {
          row.damage += e.amount;
          const z = w.zombies;
          const t = e.sourceZombieId < 0 ? -1 : z.type[e.sourceZombieId];
          const k = t !== type && t !== dog ? 2 : z.state[e.sourceZombieId] === ZOMBIE_STATE.BERSERK ? 0 : 1;
          by.set(e.playerId, k);
          row.hurt[k] += e.amount;
        }
        else if (e.type === "zombie.killed") row.kills++;
      });
    },
    onTick: (w: World) => {
      if (w.run.phase !== "wave" || w.waves.number < from) return;
      ticks++;
      const z = w.zombies;
      for (let i = 0; i < z.aliveCount; i++) if ((z.type[z.aliveIds[i] as number] === type || z.type[z.aliveIds[i] as number] === dog) && z.state[z.aliveIds[i] as number] === ZOMBIE_STATE.BERSERK) berserkTicks++;
    },
  });
  row.cleared = log.wavesCleared;
  row.end = log.timedOut ? "STUCK" : log.ending;
  Object.assign(row, { pairs: chainedStats.pairs, sweeps: chainedStats.sweeps, berserks: chainedStats.berserks, together: chainedStats.together, files: chainedStats.files, cutS: chainedStats.longestCutTicks / 20, berserkS: berserkTicks / 20, s: ticks / 20 });
  return row;
}

async function runs(): Promise<void> {
  const [from, to] = arg("seeds", "1-8").split("-").map(Number) as [number, number];
  const teams = arg("players", "1,2,4").split(",").map(Number);
  const todo: string[][] = [];
  for (const p of teams) for (let s = from; s <= to; s++) for (const v of VARIANTS) todo.push([v, `${s}`, `${p}`, GOD ? "god" : "play"]);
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
    console.log(`\n${p} bots, seeds ${from}-${to}; from wave 5 on, mean per run\nvariant | waves cleared | per seed | stuck | seconds | kills | downs | damage | pairs | sweeps | second killed within rearS | berserk | seconds berserk | single files | longest cut (s, any run) | damage from berserk / tied / others | last hit before a down by the same`);
    for (const v of VARIANTS) {
      const r = rows.filter((x) => x.variant === v && x.players === p).sort((a, b) => a.seed - b.seed);
      const m = (f: (x: Row) => number, d = 0): string => (r.reduce((a, x) => a + f(x), 0) / r.length).toFixed(d);
      console.log(`${v} | ${m((q) => q.cleared, 2)} | ${r.map((q) => q.cleared).join(" ")} | ${r.filter((q) => q.end === "STUCK").length} | ${m((q) => q.s)} | ${m((q) => q.kills)} | ${m((q) => q.downs, 1)} | ${m((q) => q.damage)} | ${m((q) => q.pairs, 1)} | ${m((q) => q.sweeps, 1)} | ${m((q) => q.together, 1)} | ${m((q) => q.berserks, 1)} | ${m((q) => q.berserkS, 1)} | ${m((q) => q.files, 1)} | ${Math.max(...r.map((q) => q.cutS)).toFixed(1)} | ${[0, 1, 2].map((k) => m((q) => q.hurt[k] as number)).join(" / ")} | ${[0, 1, 2].map((k) => m((q) => q.felled[k] as number, 2)).join(" / ")}`);
    }
  }
}

if (process.argv[2] === "one") console.log(JSON.stringify(oneRun(process.argv[3] as string, Number(process.argv[4]), Number(process.argv[5]))));
else await runs();
