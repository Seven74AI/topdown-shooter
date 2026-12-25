import type { TwistKind } from "../twists/twistState";
import { waveTwist } from "../twists/twists";
import type { Balance } from "../config/balance";
import { TICK_DT_S, TICK_RATE_HZ } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { setInput, step, type World } from "../core/world";
import type { DistrictMap } from "../map/districtMap";
import { NEUTRAL_INPUT, type PlayerInput } from "../net/input";
import { createHeadlessWorld, type BuildCommand, type InputLog } from "../replay/inputLog";
import { botConfigOf, botInput, botViewFromWorld, createBotView, type BotView } from "./botPolicy";
import { botBuildPhase, botGearPrice, createBotShopResult } from "./botShop";
import { readOffer } from "../economy/shopCards";
import { ZOMBIE_TYPES, zombieTypeIndex, type ZombieTypeId } from "../zombies/zombieTypes";
import { castTypeArriving } from "../waves/cast";
import { LOOT_BAG } from "../loot/lootBag";
import { castVote, type RunEnding } from "../run/runStateMachine";
import type { PlayerInit } from "../player/player";

/**
 * Story 3.10: one seeded headless run with bots (the Epic 2 retro A10 sim, grown up): the real
 * balance and every real system, `players` bots on the Story 2.10 policy, Pistol starts. On the first
 * tick of every build phase each bot shops from `list` (default `bots.json › shoppingList`) through
 * the real shop and placement rules (`botBuildPhase`) and taps Ready, so a build phase lasts one
 * tick (nothing moves in a build anyway; the heal and returns happen at its start). The run goes
 * until Results (extracted or wiped) or `maxTicks`. For sims and balance sweeps (tests,
 * `tools/sims`); not used by the game.
 */
/** Story 5.7: the Brute's type index (the sims log its spawns and kills). */
const BRUTE_TYPE = zombieTypeIndex("brute");
const SCREAMER_TYPE = zombieTypeIndex("screamer"); // Story 14.3
const RIOT_TYPE = zombieTypeIndex("riot"); // Story 14.4
const LOOTER_TYPE = zombieTypeIndex("looter");
const FIREFIGHTER_TYPE = zombieTypeIndex("firefighter");
const LINEMAN_TYPE = zombieTypeIndex("lineman");

export interface HeadlessRunOptions {
  balance: Balance;
  seed: number;
  players: number;
  list?: readonly string[];
  /** Story 4.1: the district (default `DOWNTOWN_MAP`, the game's map; `replayRun` replays on Downtown). */
  map?: DistrictMap;
  /** Safety stop (Story 6.1: default 40 min of game time, room for 10 waves); a run that hits it reports `timedOut`. */
  maxTicks?: number;
  /** Stories 7.4/7.5 (T5): each slot's start data (default: every unlock, Training 0); recorded in `record.inits`. */
  inits?: readonly PlayerInit[];
  /** Story 6.1 (D2): bots can't die (`world.debug.godMode`, as `applyTestScenario`), so the run plays every wave (the earnings check). */
  god?: boolean;
  /**
   * Story 6.11: what the bots vote at each evacuation vote (on its first tick; default "extract").
   * Story 6.12: with "stay", `stayUntilWave` (default: forever) — they vote Extract at the first vote
   * after clearing that wave.
   */
  vote?: "extract" | "stay";
  stayUntilWave?: number;
  /**
   * Story 4.4: when given (from `createInputLog(seed, players)`), every input and build action is
   * appended to it with its tick, and `endTick` is set, so `replayRun` can play the run again.
   */
  record?: InputLog;
  /** Story 4.4: called with the World when the run stops (e.g. for `worldDigest`). */
  onEnd?: (world: World) => void;
  /** Story 6.3: called with the World after every tick (tests: liveness probes). */
  onTick?: (world: World) => void;
  /** Story 6.5: called once with the World before the first tick (dev switches: `debug.bossWaves`, `debug.bossHpScale`). */
  setup?: (world: World) => void;
  /**
   * Investigation cut-test-stall-2026-11-25: called on each bot's view after `botViewFromWorld`, before
   * `botInput` (tests: rebuild it as `tools/bots` sees it over the wire, to replay that bot headless).
   */
  viewHook?: (world: World, playerId: string, view: BotView) => void;
  /**
   * Story 7.12 (tests only, default off: no other sim changes): while the loot bag is out, bot 0
   * walks straight to it instead of its policy's move (the liveness run: a bot really takes it).
   */
  seekLoot?: boolean;
}

export interface HeadlessWaveLog {
  wave: number;
  size: number;
  /** Ticks from `wave.started` to `wave.ended` (or to the wipe). */
  ticks: number;
  downs: number;
  revives: number;
  /** Players standing when the wave ended (or 0 for the wiped wave). */
  standing: number;
  /** Story 14.1: the wave's twist (null: none). */
  twist: TwistKind | null;
  /** Story 15.1: the special zombie whose first wave it is (null: none). */
  arrived: ZombieTypeId | null;
}

export interface HeadlessRunLog {
  seed: number;
  players: number;
  /** Story 6.11: how the run ended (`world.run.ending`; "none" when the tick limit stopped it). */
  ending: RunEnding;
  /** Story 6.12: waves cleared after `runWaves` (endless). */
  endlessWaves: number;
  /** Story 6.11: the votes resolved in the run, in order. */
  votes: ("extract" | "stay")[];
  wiped: boolean;
  /** The tick limit stopped it (neither extracted nor wiped). */
  timedOut: boolean;
  /** Waves whose `wave.ended` fired. */
  wavesCleared: number;
  /** The wave the team reached (`waves.number` at the end). */
  reached: number;
  ticks: number;
  earned: number[];
  wallet: number[];
  kills: number[];
  /** Weapons bought by each bot, with the wave whose build phase it was, e.g. "smg@W2" (Story 5.1: "upgrade:smg@W3"). */
  purchases: string[][];
  buildingsPlaced: number[];
  spent: number[];
  /** Story 6.9 review L10: building refunds per player (`money.earned` reason "refund"; not in `earned`). */
  refunded: number[];
  /** Money paid to the whole team by reason (kill, assist, revive, wave bonus). */
  earnedBy: { kill: number; assist: number; revive: number; wave: number; refund: number; boss: number; event: number; bounty: number; returned: number };
  /** Turrets' kills (they pay the owner `buildingKillShare`; included in `earnedBy.kill`). */
  turretKills: number;
  /** Story 5.3: players' kills by weapon id (liveness of a new weapon in the sims). */
  killsByWeapon: Record<string, number>;
  /** Story 5.1: weapon upgrades bought by each bot. */
  upgrades: number[];
  /** Story 5.1: players' kills with a weapon above level I (liveness of upgrades in the sims). */
  upgradedKills: number;
  /** Story 5.11: gear items bought by each bot, and what they spent on gear. */
  gear: number[];
  gearSpent: number[];
  /** Story 5.13: cards bought by the whole team per build phase (index = build phase index, 0 before wave 1). */
  cardsByBuild: number[];
  /** Story 5.13: each bot's paid rerolls and what they cost. */
  rerolls: number[];
  rerollSpent: number[];
  /** Story 5.13: each bot's build-0 offer (the item ids; "" = an empty slot). */
  firstOffers: string[][];
  /** Story 5.11: each bot's owned-gear mask and max HP at the end of the run. */
  gearMask: number[];
  maxHp: number[];
  waves: HeadlessWaveLog[];
  /** Story 5.7 (liveness): Brutes spawned (by wave), killed, and the money paid in the ticks of their kills. */
  brutes: { spawnedInWave: number[]; killed: number; killPay: number };
  /** Story 5.8 (liveness): Bloater swells and bursts per wave (index = wave − 1), chain links, players hit by blasts. */
  bloaters: { swellsInWave: number[]; burstsInWave: number[]; chains: number; playerHits: number };
  /** Stories 14.3 / 14.4 (liveness), per wave (index = wave − 1): warnings, screams, bullets stopped by shields; Screamers and Riot zombies killed in the run. */
  newTypes: { warningsInWave: number[]; screamsInWave: number[]; blocksInWave: number[]; screamersKilled: number; riotsKilled: number };
  /** Story 15.3 (liveness): Looters that got away and that were killed; dollars stolen, brought back and lost. */
  looters: { escaped: number; killed: number; stolen: number; returned: number; lost: number };
  /** Story 15.5: Firefighters killed, and the car and molotov fires they put out. */
  firefighters: { killed: number; fires: number; molotovs: number };
  /** Story 15.6: Linemen killed, and how often a machine went off and came back. */
  linemen: { killed: number; off: number; on: number };
}

/** Story 7.12 (tests): the bot's move straight at the bag. */
function seekBag(world: World, id: string, input: PlayerInput): void {
  const p = world.players.get(id);
  if (!p) return;
  const dx = world.loot.x - p.x;
  const dy = world.loot.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  input.moveX = dx / d;
  input.moveY = dy / d;
}

export function runHeadless(opts: HeadlessRunOptions): HeadlessRunLog {
  const run = headlessRunSteps(opts);
  for (;;) {
    const r = run.next();
    if (r.done) return r.value;
  }
}

/** The same run, stopping after every cleared wave (it yields the wave's number): a long run split over several tests (`docs/ci.md`, E8-A8). */
export function* headlessRunSteps(opts: HeadlessRunOptions): Generator<number, HeadlessRunLog, void> {
  const { balance, seed, players } = opts;
  const list = opts.list ?? balance.bots.shoppingList;
  const maxTicks = opts.maxTicks ?? 40 * 60 * TICK_RATE_HZ;
  const rec = opts.record;
  if (rec && (rec.seed !== seed >>> 0 || rec.players !== players)) throw new Error("runHeadless: record log is for another seed or team");
  if (rec && opts.god) throw new Error("runHeadless: a god-mode run is not replayable (the input log has no god flag)");
  // Lobby → the first build phase, like the server's run start (shared with `replayRun`). Story 4.1: on Downtown by default.
  const { world, ids } = createHeadlessWorld(balance, seed, players, opts.map, opts.inits);
  if (rec && opts.inits) rec.inits = opts.inits.map((x) => ({ ...x }));
  if (opts.god) world.debug.godMode = true; // Story 6.1 (D2)
  opts.setup?.(world); // Story 6.5
  const recordBuild = rec ? (cmd: BuildCommand): void => void rec.commands.push({ ...cmd, tick: world.tick }) : undefined;
  const cfg = botConfigOf(balance);
  const views: BotView[] = ids.map(() => createBotView());
  const inputs: PlayerInput[] = ids.map(() => ({ ...NEUTRAL_INPUT }));
  const shop = createBotShopResult();
  const swapNext = ids.map(() => false);
  const log: HeadlessRunLog = {
    seed,
    players,
    ending: "none",
    endlessWaves: 0,
    votes: [],
    wiped: false,
    timedOut: false,
    wavesCleared: 0,
    reached: 0,
    ticks: 0,
    earned: [],
    wallet: [],
    kills: ids.map(() => 0),
    purchases: ids.map(() => []),
    buildingsPlaced: ids.map(() => 0),
    spent: ids.map(() => 0),
    refunded: ids.map(() => 0),
    earnedBy: { kill: 0, assist: 0, revive: 0, wave: 0, refund: 0, boss: 0, event: 0, bounty: 0, returned: 0 },
    turretKills: 0,
    killsByWeapon: {},
    upgrades: ids.map(() => 0),
    upgradedKills: 0,
    gear: ids.map(() => 0),
    cardsByBuild: [],
    rerolls: ids.map(() => 0),
    rerollSpent: ids.map(() => 0),
    firstOffers: ids.map(() => []),
    gearSpent: ids.map(() => 0),
    gearMask: [],
    maxHp: [],
    waves: [],
    brutes: { spawnedInWave: [], killed: 0, killPay: 0 },
    bloaters: { swellsInWave: [], burstsInWave: [], chains: 0, playerHits: 0 },
    newTypes: { warningsInWave: [], screamsInWave: [], blocksInWave: [], screamersKilled: 0, riotsKilled: 0 },
    looters: { escaped: 0, killed: 0, stolen: 0, returned: 0, lost: 0 },
    firefighters: { killed: 0, fires: 0, molotovs: 0 },
    linemen: { killed: 0, off: 0, on: 0 },
  };
  const perWave = (a: number[]): void => {
    const i = Math.max(0, world.waves.number - 1);
    while (a.length <= i) a.push(0);
    a[i] = (a[i] as number) + 1;
  };
  let bruteKillTick = -1;
  let current: HeadlessWaveLog | null = null;
  let waveStart = 0;
  const standing = (): number => {
    let n = 0;
    for (const p of world.players.values()) if (p.status === "alive") n++;
    return n;
  };
  world.events.subscribe((e: SimEvent) => {
    switch (e.type) {
      case "wave.started":
        current = { wave: e.number, size: e.size, ticks: 0, downs: 0, revives: 0, standing: 0, twist: waveTwist(world, e.number), arrived: ZOMBIE_TYPES[castTypeArriving(world, e.number)] ?? null };
        waveStart = world.tick;
        log.waves.push(current);
        break;
      case "wave.ended":
        log.wavesCleared = e.number;
        if (current) {
          current.ticks = world.tick - waveStart;
          current.standing = standing();
        }
        break;
      case "player.downed":
        if (current) current.downs++;
        break;
      case "player.revived":
        if (current) current.revives++;
        break;
      case "money.earned":
        log.earnedBy[e.reason] += e.amount; // Story 4.5: refunds are not in `earned` (the six-wave sim checks the other four)
        if (e.reason === "refund") {
          const i = ids.indexOf(e.playerId); // review L10: per player
          if (i >= 0) log.refunded[i] = (log.refunded[i] as number) + e.amount;
        }
        if (world.tick === bruteKillTick && (e.reason === "kill" || e.reason === "assist")) log.brutes.killPay += e.amount;
        break;
      case "zombie.brute_spawned":
        log.brutes.spawnedInWave.push(world.waves.number);
        break;
      case "player.damaged":
        // Story 5.4 review L4: a Bloater's blast is the owner-less explosion (mines and grenades carry their player)
        if (e.tag === "explosion" && e.sourcePlayerId === null) log.bloaters.playerHits++;
        break;
      case "bloater.swell_started":
        perWave(log.bloaters.swellsInWave);
        break;
      case "bloater.burst":
        perWave(log.bloaters.burstsInWave);
        if (e.chain) log.bloaters.chains++;
        break;
      case "screamer.warned":
        perWave(log.newTypes.warningsInWave);
        break;
      case "screamer.screamed":
        perWave(log.newTypes.screamsInWave);
        break;
      case "zombie.shot_blocked":
        perWave(log.newTypes.blocksInWave);
        break;
      case "machine.off":
        log.linemen.off++;
        break;
      case "machine.on":
        log.linemen.on++;
        break;
      case "fire.doused":
        log.firefighters.fires++;
        break;
      case "molotov.doused":
        log.firefighters.molotovs++;
        break;
      case "looter.stole":
        log.looters.stolen += e.amount;
        break;
      case "looter.escaped":
        log.looters.escaped++;
        log.looters.lost += e.amount;
        break;
      case "looter.returned":
        log.looters.returned += e.amount;
        break;
      case "zombie.killed": {
        if (world.zombies.type[e.zombieId] === LOOTER_TYPE) log.looters.killed++;
        if (world.zombies.type[e.zombieId] === FIREFIGHTER_TYPE) log.firefighters.killed++;
        if (world.zombies.type[e.zombieId] === LINEMAN_TYPE) log.linemen.killed++;
        if (world.zombies.type[e.zombieId] === SCREAMER_TYPE) log.newTypes.screamersKilled++;
        else if (world.zombies.type[e.zombieId] === RIOT_TYPE) log.newTypes.riotsKilled++;
        if (e.buildingId !== undefined) log.turretKills++;
        if (world.zombies.type[e.zombieId] === BRUTE_TYPE) {
          log.brutes.killed++;
          bruteKillTick = world.tick;
        }
        const k = e.killerId === null || e.buildingId !== undefined ? -1 : ids.indexOf(e.killerId);
        if (k >= 0) {
          log.kills[k] = (log.kills[k] as number) + 1;
          log.killsByWeapon[e.weapon] = (log.killsByWeapon[e.weapon] ?? 0) + 1;
          const lo = world.players.get(e.killerId as string)?.loadout;
          const slot = lo ? (lo.slots[0].weapon === e.weapon ? lo.slots[0] : lo.slots[1]?.weapon === e.weapon ? lo.slots[1] : null) : null;
          if (slot && slot.level > 1) log.upgradedKills++;
        }
        break;
      }
      case "team.wiped":
        if (current) current.ticks = world.tick - waveStart;
        break;
      case "run.vote_resolved":
        log.votes.push(e.choice);
        break;
      default:
        break;
    }
  });
  let lastPhase = "";
  let seq = 0;
  let cleared = 0;
  while (world.tick < maxTicks && world.run.phase !== "results") {
    if (world.run.phase === "build" && lastPhase !== "build") {
      const wave = world.waves.number + 1;
      const build = world.waves.number;
      ids.forEach((id, i) => {
        if (build === 0) log.firstOffers[i] = [...(readOffer(world, id)?.cards ?? [])]; // Story 5.13: before any buy
        botBuildPhase(world, id, list, shop, true, recordBuild);
        log.cardsByBuild[build] = (log.cardsByBuild[build] ?? 0) + shop.cards; // Story 5.13
        log.rerolls[i] = (log.rerolls[i] as number) + shop.rerolls;
        log.rerollSpent[i] = (log.rerollSpent[i] as number) + shop.rerollSpent;
        for (const w of shop.bought) (log.purchases[i] as string[]).push(`${w}@W${wave}`);
        log.buildingsPlaced[i] = (log.buildingsPlaced[i] as number) + shop.buildings;
        log.spent[i] = (log.spent[i] as number) + shop.spent;
        log.upgrades[i] = (log.upgrades[i] as number) + shop.upgrades;
        log.gear[i] = (log.gear[i] as number) + shop.gear; // Story 5.11
        for (const w of shop.bought) log.gearSpent[i] = (log.gearSpent[i] as number) + (botGearPrice(balance, w) ?? 0);
        if (shop.swap) swapNext[i] = true;
      });
    }
    if (world.run.phase === "vote" && lastPhase !== "vote") {
      // Story 6.11: every bot votes on the vote's first tick (6.12: Stay until `stayUntilWave`).
      const stay = opts.vote === "stay" && world.waves.number < (opts.stayUntilWave ?? Number.MAX_SAFE_INTEGER);
      const choice = stay ? "stay" : "extract";
      for (const id of ids) {
        castVote(world, id, choice);
        rec?.commands.push({ kind: "vote", playerId: id, choice, tick: world.tick });
      }
    }
    lastPhase = world.run.phase;
    seq++;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i] as string;
      const view = views[i] as BotView;
      const input = inputs[i] as PlayerInput;
      botViewFromWorld(world, id, view);
      opts.viewHook?.(world, id, view);
      botInput(view, cfg, seq, input);
      if (opts.seekLoot && i === 0 && world.loot.state === LOOT_BAG.OUT) seekBag(world, id, input); // Story 7.12 (tests)
      if (swapNext[i] && world.run.phase === "wave") {
        input.swap = true; // the first wave tick (a swap in the one-tick build would be fine too)
        swapNext[i] = false;
      }
      setInput(world, id, input);
      rec?.commands.push({ kind: "input", playerId: id, input: { ...input }, tick: world.tick });
    }
    step(world, TICK_DT_S);
    opts.onTick?.(world);
    if (log.wavesCleared !== cleared) yield (cleared = log.wavesCleared);
  }
  if (rec) rec.endTick = world.tick;
  opts.onEnd?.(world);
  log.ending = world.run.ending;
  log.endlessWaves = Math.max(0, log.wavesCleared - balance.waves.runWaves);
  log.wiped = world.teamWiped;
  log.timedOut = world.run.phase !== "results";
  log.reached = world.waves.number;
  log.ticks = world.tick;
  log.earned = ids.map((id) => world.players.get(id)?.earned ?? 0);
  log.wallet = ids.map((id) => world.players.get(id)?.wallet ?? 0);
  log.gearMask = ids.map((id) => world.players.get(id)?.gear ?? 0);
  log.maxHp = ids.map((id) => world.players.get(id)?.maxHp ?? 0);
  return log;
}

/** One line per run for test output and `tools/sims`. */
export function formatRunLine(r: HeadlessRunLog): string {
  const end = r.ending === "extracted" ? `EXTRACTED after W${r.reached}` : r.ending === "lost" ? `LOST in W${r.reached}` : r.wiped ? `wiped in W${r.reached}` : `timed out in W${r.reached}`;
  const buys = r.purchases.map((p) => (p.length ? p.join("+") : "-")).join(", ");
  return (
    `${r.players}p seed ${r.seed}: ${end} (cleared ${r.wavesCleared}); earned ${r.earned.join("/")}; kills ${r.kills.join("/")}; ` +
    `wallet ${r.wallet.join("/")}; weapons ${buys}; buildings ${r.buildingsPlaced.join("/")}; ` +
    `downs/revives by wave ${r.waves.map((w) => `${w.downs}/${w.revives}`).join(" ")}; ` +
    `cards by build ${r.cardsByBuild.map((n) => n ?? 0).join("/")}; rerolls ${r.rerolls.join("/")} (spent ${r.rerollSpent.reduce((a, b) => a + b, 0)}); ` +
    `team money kill/assist/revive/wave ${r.earnedBy.kill}/${r.earnedBy.assist}/${r.earnedBy.revive}/${r.earnedBy.wave} (refunds ${r.earnedBy.refund}); turret kills ${r.turretKills}`
  );
}
