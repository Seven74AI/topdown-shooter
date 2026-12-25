import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { addBuildingAt, botPlaceCandidate, loadBalance, placeBuilding, runHeadless, type SimEvent, type World } from "@topdown/shared";

/**
 * Story 15.6: what a Lineman costs a team that relies on turrets. Whole bot runs on Downtown, no god mode, 6 basic turrets on
 * fixed spots from the first build phase on, given for free and whole again every wave.
 *
 *   npx tsx tools/sims/lineman.ts [--seeds 1-8] [--players 2,4] [--jobs 3]
 *
 * `none`: the special zombies' cast without the Lineman. `lineman`: it is the Fort breaker of every run (wave 7, as in play).
 */
const TURRETS = 6;
const VARIANTS = ["none", "lineman"] as const;
type Row = { variant: string; seed: number; players: number; cleared: number; end: string; shots: number; kills: number; allKills: number; downs: number; damage: number; off: number; linemen: number; offShare: number; s: number };
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : (process.argv[i + 1] ?? fallback);
};

function oneRun(variant: string, seed: number, players: number): Row {
  const balance = loadBalance();
  const row: Row = { variant, seed, players, cleared: 0, end: "", shots: 0, kills: 0, allKills: 0, downs: 0, damage: 0, off: 0, linemen: 0, offShare: 0, s: 0 };
  const from = balance.waves.cast.arrive[2] as number;
  const spots: { gx: number; gy: number }[] = [];
  let built = -1;
  let offTicks = 0;
  let ticks = 0;
  const log = runHeadless({
    balance,
    seed,
    players,
    list: balance.bots.shoppingList.filter((x) => !x.endsWith("_turret")),
    setup: (w: World) => {
      // the same other three in both: the Riot zombie never comes, so only the Lineman differs
      w.debug.cast = [{ type: "screamer", wave: balance.waves.cast.arrive[0] as number }, ...(variant === "lineman" ? [{ type: "lineman" as const, wave: from }] : [])];
      w.events.subscribe((e: SimEvent) => {
        if (w.waves.number < from) return;
        if (e.type === "turret.fired") row.shots++;
        else if (e.type === "player.downed") row.downs++;
        else if (e.type === "player.damaged") row.damage += e.amount;
        else if (e.type === "machine.off") row.off++;
        else if (e.type === "zombie.killed") {
          row.allKills++;
          if (e.buildingId !== undefined) row.kills++;
        }
      });
    },
    onTick: (w: World) => {
      if (w.run.phase === "wave" && w.waves.number >= from) {
        ticks++;
        for (const b of w.buildings.list) if (b.off) offTicks++;
      }
      if (w.run.phase !== "build" || built === w.waves.number) return;
      const p = [...w.players.values()].find((q) => q.status === "alive");
      if (!p) return;
      built = w.waves.number;
      if (spots.length === 0) {
        const s = { gx: 0, gy: 0, rot: 0 };
        // round every player in turn: one player's own circle has room for four or so
        for (const q of w.players.values()) {
          const wallet = q.wallet;
          q.wallet = 1e5;
          for (let a = 0; spots.length < TURRETS && botPlaceCandidate(balance, "auto_turret", q.x, q.y, a, s); a++) {
            const r = placeBuilding(w, q.id, { type: "auto_turret", ...s });
            if (r.ok) spots.push({ gx: r.value.gx, gy: r.value.gy });
          }
          q.wallet = wallet;
        }
        if (spots.length < TURRETS) throw new Error(`seed ${seed}: only ${spots.length} spots`);
        return;
      }
      for (const s of spots) {
        const b = w.buildings.list.find((x) => x.type === "auto_turret" && x.gx === s.gx && x.gy === s.gy);
        if (b) b.hp = b.maxHp;
        else addBuildingAt(w, { ...s, type: "auto_turret", id: w.buildings.nextId, ownerId: p.id, rot: 0, hp: balance.buildings.types.auto_turret!.hp });
      }
    },
  });
  row.cleared = log.wavesCleared;
  row.end = log.timedOut ? "STUCK" : log.ending;
  row.linemen = log.linemen.killed;
  row.offShare = ticks ? offTicks / (ticks * TURRETS) : 0;
  row.s = ticks / 20;
  return row;
}

async function runs(): Promise<void> {
  const [from, to] = arg("seeds", "1-8").split("-").map(Number) as [number, number];
  const teams = arg("players", "2,4").split(",").map(Number);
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
    console.log(`\n${p} bots, seeds ${from}-${to}, ${TURRETS} turrets; from wave 7 on, mean per run\nvariant | waves cleared | per seed | stuck | seconds | turret shots | turret kills of all | downs | damage | machines off | turrets off, share of the time | Linemen killed`);
    for (const v of VARIANTS) {
      const r = rows.filter((x) => x.variant === v && x.players === p).sort((a, b) => a.seed - b.seed);
      const m = (f: (x: Row) => number, d = 0): string => (r.reduce((a, x) => a + f(x), 0) / r.length).toFixed(d);
      console.log(`${v} | ${m((x) => x.cleared, 2)} | ${r.map((x) => x.cleared).join(" ")} | ${r.filter((x) => x.end === "STUCK").length} | ${m((x) => x.s)} | ${m((x) => x.shots)} | ${m((x) => x.kills)} / ${m((x) => x.allKills)} | ${m((x) => x.downs, 1)} | ${m((x) => x.damage)} | ${m((x) => x.off, 1)} | ${m((x) => x.offShare * 100, 1)} % | ${m((x) => x.linemen, 1)}`);
    }
  }
}

if (process.argv[2] === "one") console.log(JSON.stringify(oneRun(process.argv[3] as string, Number(process.argv[4]), Number(process.argv[5]))));
else await runs();
