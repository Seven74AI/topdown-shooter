import { spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { bundledBalanceFiles, loadBalance, runHeadless, withOverrides, type SimEvent, type World } from "@topdown/shared";

/**
 * Stories 14.3 / 14.4: how hard the waves are, from whole headless bot runs on Normal (no god mode).
 *
 *   npx tsx tools/sims/newZombies.ts [--seeds 1-4] [--players 2,4] [--jobs 4] [--max-min 40] [--without screamer,riot] [--set zombies.types.screamer.maxAlive=1,…] [--json]
 *
 * One process per run, `--jobs` at a time. Prints a line per run and a table per team size: runs that reached each wave
 * and cleared it, and per run that reached it: length, downs, players lost, damage taken, warnings / screams, blocked shots,
 * and the money the whole team earned in it (refunds aside). Story 15.1: both types come through the cast.
 * `--without`: these types leave the cast (their slots stay Walkers; before Story 15.1: their share of the mix). `--set`: other balance numbers, to try a change.
 * To compare with an older commit, copy this one file into a worktree of it (it only uses events; missing ones count 0).
 */
type BalanceFile = Parameters<typeof withOverrides>[1][number][0];
interface WaveRow {
  wave: number;
  ticks: number;
  cleared: boolean;
  downs: number;
  outs: number;
  damage: number;
  warned: number;
  screamed: number;
  blocked: number;
  money: number;
}
interface RunRow {
  seed: number;
  players: number;
  reached: number;
  cleared: number;
  end: string;
  /** The run's special zombies that came, e.g. "screamer@4" (Story 15.1; empty before it). */
  cast: string[];
  wallS: number;
  waves: WaveRow[];
}

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? fallback);
};

function balanceWithout(types: readonly string[]) {
  const set = arg("set", "").split(",").filter(Boolean).map((one): [BalanceFile, string, number] => {
    const [path, value] = one.split("=") as [string, string];
    const dot = path.indexOf(".");
    return [path.slice(0, dot) as BalanceFile, path.slice(dot + 1), Number(value)];
  });
  const base = loadBalance();
  const b = structuredClone(set.length > 0 ? loadBalance(withOverrides(bundledBalanceFiles(), set)) : base);
  if (set.length > 0 && b.version === base.version) throw new Error("--set changed nothing: check the paths");
  const cast = (b.waves as unknown as { cast?: { families: string[][] } }).cast; // none before Story 15.1
  if (cast) cast.families = cast.families.map((f) => f.filter((t) => !types.includes(t)));
  for (const mix of b.waves.mix as Record<string, number>[]) {
    for (const t of types) {
      if (!(t in mix)) continue;
      mix.walker = (mix.walker ?? 0) + (mix[t] ?? 0);
      delete mix[t];
    }
  }
  return b;
}

function oneRun(seed: number, players: number, maxMin: number, without: readonly string[]): RunRow {
  const waves: WaveRow[] = [];
  const t0 = performance.now();
  let start = 0;
  const setup = (world: World): void => {
    world.events.subscribe((e: SimEvent) => {
      const w = waves[waves.length - 1];
      const type: string = e.type;
      if (e.type === "wave.started") {
        start = world.tick;
        waves.push({ wave: e.number, ticks: 0, cleared: false, downs: 0, outs: 0, damage: 0, warned: 0, screamed: 0, blocked: 0, money: 0 });
      } else if (e.type === "money.earned" && e.reason !== "refund" && w) w.money += e.amount; // the wave bonus is paid at its end
      else if (!w || w.cleared) return;
      else if (e.type === "wave.ended") {
        w.ticks = world.tick - start;
        w.cleared = true;
      } else if (e.type === "player.damaged") w.damage += e.amount;
      else if (e.type === "player.downed") w.downs++;
      else if (e.type === "player.out") w.outs++;
      else if (type === "screamer.warned") w.warned++;
      else if (type === "screamer.screamed") w.screamed++;
      else if (type === "zombie.shot_blocked") w.blocked++;
    });
  };
  const log = runHeadless({ balance: balanceWithout(without), seed, players, setup, maxTicks: maxMin * 60 * 20 });
  const last = waves[waves.length - 1];
  if (last && !last.cleared) last.ticks = log.ticks - start;
  return { seed, players, reached: log.reached, cleared: log.wavesCleared, end: log.timedOut ? "TIMED OUT" : log.ending, cast: log.waves.flatMap((w) => (w.arrived ? [`${w.arrived}@${w.wave}`] : [])), wallS: Math.round((performance.now() - t0) / 1000), waves };
}

const child = (seed: number, players: number, maxMin: number, without: string): Promise<RunRow> =>
  new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), "--one", `${seed},${players},${maxMin}`, "--without", without, "--set", arg("set", "")], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d: Buffer) => (out += d.toString()));
    p.on("close", (code) => (code === 0 ? resolve(JSON.parse(out) as RunRow) : reject(new Error(`seed ${seed}, ${players} players: exit ${code}`))));
  });

async function main(): Promise<void> {
  const without = arg("without", "");
  const one = arg("one", "");
  if (one) {
    const [seed, players, maxMin] = one.split(",").map(Number) as [number, number, number];
    process.stdout.write(JSON.stringify(oneRun(seed, players, maxMin, without.split(",").filter(Boolean))));
    return;
  }
  const [from, to] = arg("seeds", "1-4").split("-").map(Number) as [number, number | undefined];
  const teams = arg("players", "2,4").split(",").map(Number);
  const jobs = Number(arg("jobs", String(availableParallelism())));
  const maxMin = Number(arg("max-min", "40"));
  const todo: [number, number][] = [];
  for (const n of teams) for (let s = from; s <= (to ?? from); s++) todo.push([s, n]);
  const rows: RunRow[] = [];
  await Promise.all(
    Array.from({ length: jobs }, async () => {
      for (let j = todo.shift(); j; j = todo.shift()) rows.push(await child(j[0], j[1], maxMin, without));
    }),
  );
  rows.sort((a, b) => a.players - b.players || a.seed - b.seed);
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(rows));
    return;
  }
  for (const r of rows) console.log(`${r.players}p seed ${r.seed}: reached W${r.reached}, cleared ${r.cleared}, ${r.end}, cast ${r.cast.join(" ") || "none"} (${r.wallS} s)`);
  for (const n of teams) {
    const mine = rows.filter((r) => r.players === n);
    const mean = (f: (r: RunRow) => number): string => (mine.reduce((s, r) => s + f(r), 0) / mine.length).toFixed(1);
    const sum = (r: RunRow, f: (w: WaveRow) => number): number => r.waves.reduce((s, w) => s + f(w), 0);
    console.log(`\n${n} players, ${mine.length} runs: cleared ${mean((r) => r.cleared)} waves, ${mean((r) => sum(r, (w) => w.downs))} downs, ${mean((r) => sum(r, (w) => w.outs))} players lost per run`);
    console.log("| Wave | Reached | Cleared | Length (s) | Downs | Lost | Damage | Warned / screamed | Blocked | Money |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (let wave = 1; wave <= 10; wave++) {
      const ws = mine.flatMap((r) => r.waves.filter((w) => w.wave === wave));
      if (!ws.length) break;
      const avg = (f: (w: WaveRow) => number, d = 1): string => (ws.reduce((s, w) => s + f(w), 0) / ws.length).toFixed(d);
      console.log(`| ${wave} | ${ws.length} | ${ws.filter((w) => w.cleared).length} | ${avg((w) => w.ticks / 20, 0)} | ${avg((w) => w.downs)} | ${avg((w) => w.outs)} | ${avg((w) => w.damage, 0)} | ${avg((w) => w.warned)} / ${avg((w) => w.screamed)} | ${avg((w) => w.blocked, 0)} | ${avg((w) => w.money, 0)} |`);
    }
  }
}

await main();
