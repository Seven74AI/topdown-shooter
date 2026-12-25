/**
 * Epic 5 balance pass: seeded headless bot runs (the same loop as `runHeadless`: real balance, real
 * systems, bots on the Story 2.10 policy, shopping through `botBuildPhase`) that also log, per player:
 * money earned in each wave by reason, the wallet at the start of every build phase (before
 * shopping), how many of that build's 6 cards the wallet could buy, and what was bought. Prints a
 * summary per team size and writes the raw numbers as JSON (`--out`).
 *
 *   npx tsx tools/sims/balancePass.ts --players 1,2,3,4 --seeds 1-8 --out /tmp/bp.json
 *   npx tsx tools/sims/balancePass.ts --set economy.waveClearBonusPerWave=15 --list smg,wood_barricade
 *
 * Bots never dodge: survival is a weak signal, not difficulty evidence.
 */
import { writeFileSync } from "node:fs";
import {
  NEUTRAL_INPUT,
  TICK_DT_S,
  botBuildPhase,
  botConfigOf,
  botInput,
  botViewFromWorld,
  bundledBalanceFiles,
  cardPrice,
  castVote,
  createBotShopResult,
  createBotView,
  createHeadlessWorld,
  loadBalance,
  offerFor,
  ownedCount,
  setInput,
  setLoadout,
  step,
  withOverrides,
  type BalanceOverride,
  type BotView,
  type PlayerInput,
  type SimEvent,
} from "@topdown/shared";

function arg(name: string): string[] {
  const out: string[] = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) if (argv[i] === `--${name}` && argv[i + 1] !== undefined) out.push(argv[i + 1] as string);
  return out;
}
function range(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const [a, b] = part.split("-").map(Number);
    if (b === undefined) out.push(a as number);
    else for (let n = a as number; n <= b; n++) out.push(n);
  }
  return out;
}

/** The card-minded list of `economy/sixWaveSim.test.ts` (Story 5.13). */
const CARD_LIST = ["smg", "wood_barricade", "running_shoes", "wood_barricade", "body_armor_1", "auto_turret", "shotgun", "revive_kit", "body_armor_2", "assault_rifle"];

const overrides: BalanceOverride[] = arg("set").map((s) => {
  const [lhs, value] = s.split("=");
  const dot = (lhs as string).indexOf(".");
  return [(lhs as string).slice(0, dot) as BalanceOverride[0], (lhs as string).slice(dot + 1), Number(value)] as const;
});
/**
 * `--tenwave`: Story 6.1's 10-wave run (waves 7–10 mix from its F2, two Brutes in each). Story 6.1 put it
 * in `waves.json`, so the flag only adds the entries to a balance that lacks them (kept for old notes);
 * `--god`: bots can't die (Story 6.1 D2: every run plays every wave, for the earnings check).
 */
const tenWave = process.argv.includes("--tenwave");
const god = process.argv.includes("--god");
const raw = withOverrides(bundledBalanceFiles(), overrides) as unknown as Record<string, Record<string, unknown>>;
if (tenWave && (raw.waves as { mix: unknown[] }).mix.length < 10) {
  const w = raw.waves as { runWaves: number; mix: Record<string, number>[]; fixed: Record<string, number>[] };
  w.runWaves = 10;
  w.mix.push(
    { walker: 38, runner: 22, crawler: 15, spitter: 10, bloater: 15 },
    { walker: 35, runner: 24, crawler: 15, spitter: 11, bloater: 15 },
    { walker: 40, runner: 18, crawler: 17, spitter: 10, bloater: 15 },
    { walker: 38, runner: 22, crawler: 15, spitter: 10, bloater: 15 },
  );
  w.fixed.push({ brute: 2 }, { brute: 2 }, { brute: 2 }, { brute: 2 });
}
const balance = loadBalance(raw as unknown as Parameters<typeof loadBalance>[0]);
const teamSizes = range(arg("players")[0] ?? "1,2,3,4");
const seeds = range(arg("seeds")[0] ?? "1-6");
const listArg = arg("list")[0];
const list = listArg === undefined ? CARD_LIST : listArg === "" ? [] : listArg.split(",");
const outPath = arg("out")[0];
/** `--loadout smg:3` or `shotgun:2,machete`: every bot starts with it (weapon comparison; combine with `--list ""`). */
const loadoutArg = arg("loadout")[0];
const loadout = loadoutArg?.split(",").map((w) => {
  const [id, lv] = w.split(":");
  return { id: id as string, level: Number(lv ?? 1) };
});

interface Earned {
  kill: number;
  assist: number;
  revive: number;
  wave: number;
  boss: number;
  event: number;
  bounty: number;
  /** Story 15.3: money back from a dead Looter (what it stole is not in the kills' pay). */
  returned: number;
}
/** "Close" for the pressure measure (metres): about a second of a Runner's sprint. */
const CLOSE_M = 5;
const noMoney = (): Earned => ({ kill: 0, assist: 0, revive: 0, wave: 0, boss: 0, event: 0, bounty: 0, returned: 0 });
const total = (b: Earned): number => b.kill + b.assist + b.revive + b.wave + b.boss + b.event + b.bounty + b.returned;
interface PlayerLog {
  /** [wave-1] → money by reason (Story 10.8: with the Behemoth's pay and the survivor's event pay) */
  byWave: Earned[];
  /** [build] wallet before shopping */
  walletAtBuild: number[];
  /** [build] cards on offer the wallet could buy (before shopping) */
  affordableCards: number[];
  /** [build] cheapest card price on offer */
  cheapestCard: number[];
  /** [build] items bought */
  boughtAtBuild: string[][];
  buildingsAtBuild: number[];
  /** [build] buildings standing after shopping (Story 10.8: against `maxPerPlayer`) */
  standingAtBuild: number[];
}
interface RunLog {
  players: number;
  seed: number;
  /** Story 6.11: the run was extracted (the vote after the last wave; the bots vote Extract). */
  heldOut: boolean;
  wavesCleared: number;
  reached: number;
  downsByWave: number[];
  waveTicks: number[];
  waveSize: number[];
  /** Story 10.8, the difficulty curve: [wave-1] zombies within `CLOSE_M` of a standing player, averaged over the wave's ticks. */
  closeByWave: number[];
  /** [wave-1] most zombies alive at once. */
  peakAliveByWave: number[];
  killsByWeapon: Record<string, number>;
  turretKills: number;
  p: PlayerLog[];
}

function run(players: number, seed: number): RunLog {
  const { world, ids } = createHeadlessWorld(balance, seed, players);
  if (god) world.debug.godMode = true;
  if (loadout)
    for (const id of ids) {
      const pl = world.players.get(id);
      const a = loadout[0] as { id: string; level: number };
      const b = loadout[1];
      if (pl) setLoadout(balance, pl.loadout, [a.id, b?.id ?? null], [a.level, b?.level ?? 1]);
    }
  const cfg = botConfigOf(balance);
  const views: BotView[] = ids.map(() => createBotView());
  const inputs: PlayerInput[] = ids.map(() => ({ ...NEUTRAL_INPUT }));
  const shop = createBotShopResult();
  const swapNext = ids.map(() => false);
  const log: RunLog = {
    players,
    seed,
    heldOut: false,
    wavesCleared: 0,
    reached: 0,
    downsByWave: [],
    waveTicks: [],
    waveSize: [],
    closeByWave: [],
    peakAliveByWave: [],
    killsByWeapon: {},
    turretKills: 0,
    p: ids.map(() => ({ byWave: [], walletAtBuild: [], affordableCards: [], cheapestCard: [], boughtAtBuild: [], buildingsAtBuild: [], standingAtBuild: [] })),
  };
  let waveStart = 0;
  world.events.subscribe((e: SimEvent) => {
    const w = Math.max(0, world.waves.number - 1);
    switch (e.type) {
      case "wave.started":
        waveStart = world.tick;
        log.waveSize[e.number - 1] = e.size;
        log.downsByWave[e.number - 1] = 0;
        break;
      case "wave.ended":
        log.wavesCleared = e.number;
        log.waveTicks[e.number - 1] = world.tick - waveStart;
        break;
      case "player.downed":
        log.downsByWave[w] = (log.downsByWave[w] ?? 0) + 1;
        break;
      case "money.earned": {
        if (e.reason === "refund") break;
        const k = ids.indexOf(e.playerId);
        if (k < 0) break;
        const bw = (log.p[k] as PlayerLog).byWave;
        while (bw.length <= w) bw.push(noMoney());
        (bw[w] as Earned)[e.reason] += e.amount;
        break;
      }
      case "zombie.killed": {
        if (e.buildingId !== undefined) log.turretKills++;
        else if (e.killerId !== null) log.killsByWeapon[e.weapon] = (log.killsByWeapon[e.weapon] ?? 0) + 1;
        break;
      }
      default:
        break;
    }
  });
  let closeWave = -1;
  let closeSum = 0;
  let closeN = 0;
  let lastPhase = "";
  let seq = 0;
  const maxTicks = 60 * 60 * 20; // room for 10 waves
  while (world.tick < maxTicks && world.run.phase !== "results") {
    if (world.run.phase === "build" && lastPhase !== "build") {
      const build = world.waves.number;
      ids.forEach((id, i) => {
        const pl = world.players.get(id);
        const L = log.p[i] as PlayerLog;
        const offer = offerFor(world, id);
        const wallet = pl?.wallet ?? 0;
        L.walletAtBuild[build] = wallet;
        let afford = 0;
        let cheapest = Infinity;
        if (offer)
          for (const c of offer.cards) {
            if (c === "") continue;
            const price = cardPrice(balance, c, offer.build) ?? Infinity;
            cheapest = Math.min(cheapest, price);
            if (price <= wallet) afford++;
          }
        L.affordableCards[build] = afford;
        L.cheapestCard[build] = cheapest;
        botBuildPhase(world, id, list, shop, true);
        L.boughtAtBuild[build] = [...shop.bought];
        L.buildingsAtBuild[build] = shop.buildings;
        L.standingAtBuild[build] = ownedCount(world, id);
        if (shop.swap) swapNext[i] = true;
      });
    }
    if (world.run.phase === "vote" && lastPhase !== "vote") for (const id of ids) castVote(world, id, "extract"); // Story 6.11
    lastPhase = world.run.phase;
    seq++;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i] as string;
      botViewFromWorld(world, id, views[i] as BotView);
      const input = inputs[i] as PlayerInput;
      botInput(views[i] as BotView, cfg, seq, input);
      if (swapNext[i] && world.run.phase === "wave") {
        input.swap = true;
        swapNext[i] = false;
      }
      setInput(world, id, input);
    }
    step(world, TICK_DT_S);
    if (world.run.phase !== "wave") continue;
    const w = world.waves.number - 1;
    if (w !== closeWave) {
      closeWave = w;
      closeSum = 0;
      closeN = 0;
    }
    const z = world.zombies;
    for (const p of world.players.values()) {
      if (p.status !== "alive") continue;
      closeN++;
      for (let i = 0; i < z.aliveCount; i++) {
        const id = z.aliveIds[i] as number;
        const dx = (z.x[id] as number) - p.x;
        const dy = (z.y[id] as number) - p.y;
        if (dx * dx + dy * dy <= CLOSE_M * CLOSE_M) closeSum++;
      }
    }
    log.closeByWave[w] = closeSum / Math.max(1, closeN);
    log.peakAliveByWave[w] = Math.max(log.peakAliveByWave[w] ?? 0, z.aliveCount);
  }
  log.heldOut = world.run.ending === "extracted"; // Story 6.11
  log.reached = world.waves.number;
  return log;
}

const all: RunLog[] = [];
const fmt = (xs: number[]) => xs.map((x) => (Number.isFinite(x) ? Math.round(x) : "-")).join(" / ");
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
console.log(`${tenWave ? "10 waves; " : ""}${god ? "god mode; " : ""}overrides: ${overrides.map((o) => o.join(" ")).join("; ") || "none"}; list: ${list.join(",") || "(none)"}${loadoutArg ? `; loadout ${loadoutArg}` : ""}`);
for (const players of teamSizes) {
  const runs = seeds.map((s) => run(players, s));
  all.push(...runs);
  const W = balance.waves.runWaves;
  // Per-wave earnings per player (players in runs that reached that wave's end).
  const perWave: number[] = [];
  const perWaveKill: number[] = [];
  const perWaveAssist: number[] = [];
  for (let w = 0; w < W; w++) {
    const xs: number[] = [];
    const ks: number[] = [];
    const as: number[] = [];
    for (const r of runs)
      if (r.wavesCleared > w)
        for (const p of r.p) {
          const b = p.byWave[w];
          if (!b) continue;
          xs.push(total(b));
          ks.push(b.kill);
          as.push(b.assist);
        }
    perWave.push(mean(xs));
    perWaveKill.push(mean(ks));
    perWaveAssist.push(mean(as));
  }
  const wallets: number[] = [];
  const afford: number[] = [];
  for (let b = 0; b < W; b++) {
    const xs: number[] = [];
    const as: number[] = [];
    for (const r of runs)
      for (const p of r.p)
        if (p.walletAtBuild[b] !== undefined) {
          xs.push(p.walletAtBuild[b] as number);
          as.push(p.affordableCards[b] as number);
        }
    wallets.push(mean(xs));
    afford.push(mean(as));
  }
  const held = runs.filter((r) => r.heldOut).length;
  const totals = runs.filter((r) => r.heldOut).flatMap((r) => r.p.map((p) => p.byWave.reduce((a, b) => a + total(b), 0)));
  console.log(`\n== ${players}p (${runs.length} seeds): held out ${held}/${runs.length}; waves cleared ${runs.map((r) => r.wavesCleared).join(",")}`);
  console.log(`  earned per player per wave:  ${fmt(perWave)}  (kill ${fmt(perWaveKill)}; assist ${fmt(perWaveAssist)})`);
  console.log(`  run total per player (held-out runs): mean ${Math.round(mean(totals))} min ${Math.min(...totals)} max ${Math.max(...totals)}`);
  console.log(`  wallet at build 0..${W - 1}:      ${fmt(wallets)}`);
  console.log(`  affordable cards of 6:       ${afford.map((a) => (Number.isFinite(a) ? a.toFixed(1) : "-")).join(" / ")}`);
  console.log(`  wave seconds (mean):         ${Array.from({ length: W }, (_, w) => mean(runs.filter((r) => r.waveTicks[w] !== undefined).map((r) => (r.waveTicks[w] as number) * TICK_DT_S)).toFixed(0)).join(" / ")}`);
  console.log(`  downs by wave (sum):         ${Array.from({ length: W }, (_, w) => runs.reduce((a, r) => a + (r.downsByWave[w] ?? 0), 0)).join(" / ")}`);
  const reachedBy = (w: number): RunLog[] => runs.filter((r) => r.reached > w);
  console.log(`  zombies within ${CLOSE_M} m (mean):    ${Array.from({ length: W }, (_, w) => mean(reachedBy(w).map((r) => r.closeByWave[w] ?? 0)).toFixed(1)).join(" / ")}`);
  console.log(`  most alive at once (mean):   ${Array.from({ length: W }, (_, w) => mean(reachedBy(w).map((r) => r.peakAliveByWave[w] ?? 0)).toFixed(0)).join(" / ")}`);
  console.log(`  downs per run that got there: ${Array.from({ length: W }, (_, w) => mean(reachedBy(w).map((r) => r.downsByWave[w] ?? 0)).toFixed(1)).join(" / ")}`);
  const cap = balance.buildings.maxPerPlayer;
  const standingAt = Array.from({ length: W }, (_, b) => runs.flatMap((r) => r.p.map((p) => p.standingAtBuild[b])).filter((x) => x !== undefined));
  console.log(`  own buildings after shopping: ${standingAt.map((x) => mean(x).toFixed(1)).join(" / ")}; at the cap of ${cap}: ${standingAt.map((x) => `${Math.round(100 * mean(x.map((n) => (n >= cap ? 1 : 0))))} %`).join(" / ")}`);
  const kbw: Record<string, number> = {};
  for (const r of runs) for (const [k, v] of Object.entries(r.killsByWeapon)) kbw[k] = (kbw[k] ?? 0) + v;
  console.log(`  kills by weapon: ${Object.entries(kbw).map(([k, v]) => `${k} ${v}`).join(", ")}; turret ${runs.reduce((a, r) => a + r.turretKills, 0)}`);
}
if (outPath) writeFileSync(outPath, JSON.stringify({ overrides, list, runs: all }, null, 0));
