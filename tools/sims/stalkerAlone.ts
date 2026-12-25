import { NEUTRAL_INPUT, TICK_DT_S, addPlayer, botConfigOf, botInput, botViewFromWorld, createBotView, createWorld, loadBalance, setInput, setLoadout, spawnZombie, step, type WeaponId } from "@topdown/shared";
import { PLACEHOLDER_MAP } from "../../packages/shared/src/map/placeholderMap";

/**
 * Story 15.4: how often somebody alone is hit by a Stalker while Walkers come from both sides.
 *
 *   npx tsx tools/sims/stalkerAlone.ts [tries] [bot|nearest]
 *
 * An open street, one player, one Stalker 9 to 13 m off at any angle, `n` Walkers left and right of them 5 to 11 m off; 30 seconds or until all are dead.
 * "bot": the game's bot (the Stalker first). "nearest": somebody who always aims at the nearest zombie and shoots, and stands still.
 */
const tries = Number(process.argv[2] ?? 200);
const only = process.argv[3];
const balance = loadBalance();
for (const who of ["bot", "nearest"] as const) if (!only || who === only) for (const weapon of ["pistol", "smg"] as WeaponId[]) for (const walkers of [0, 4, 8, 16]) {
  let hitRuns = 0, hits = 0, walkerHits = 0, killed = 0;
  for (let k = 0; k < tries; k++) {
    const w = createWorld({ balance, seed: k + 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
    w.run.phase = "wave";
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = p.maxHp = 1e9;
    setLoadout(balance, p.loadout, [weapon, null]);
    // the tries' own dice: the same places for every row
    let s = (k + 1) * 7919;
    const rnd = (): number => ((s = (s * 48271) % 2147483647) - 1) / 2147483646;
    const a = rnd() * 2 * Math.PI, d = 9 + rnd() * 4;
    const id = spawnZombie(w, "stalker", 24 + Math.cos(a) * d, 16 + Math.sin(a) * d, true);
    for (let i = 0; i < walkers; i++) spawnZombie(w, "walker", 24 + (i % 2 ? 1 : -1) * (5 + rnd() * 6), 16 + (rnd() - 0.5) * 4, true);
    let mine = 0, dead = false;
    w.events.subscribe((e) => {
      if (e.type === "player.damaged") { if (e.sourceZombieId === id && !dead) mine++; else walkerHits++; }
      if (e.type === "zombie.killed" && e.zombieId === id) { dead = true; killed++; }
    });
    const v = createBotView(), i = { ...NEUTRAL_INPUT }, z = w.zombies;
    for (let t = 1; t <= 30 / TICK_DT_S && z.aliveCount > 0; t++) {
      if (who === "bot") { botViewFromWorld(w, "p0", v); botInput(v, botConfigOf(balance), t, i); }
      else {
        let best = -1, bd = Infinity;
        for (let j = 0; j < z.aliveCount; j++) { const q = z.aliveIds[j] as number, e = Math.hypot((z.x[q] as number) - p.x, (z.y[q] as number) - p.y); if (e < bd) { bd = e; best = q; } }
        Object.assign(i, NEUTRAL_INPUT, { seq: t, aimX: ((z.x[best] as number) - p.x) / (bd || 1), aimY: ((z.y[best] as number) - p.y) / (bd || 1), fire: true });
      }
      setInput(w, "p0", { ...i });
      step(w, TICK_DT_S);
    }
    hits += mine;
    if (mine) hitRuns++;
  }
  console.log(`${who.padEnd(8)} ${weapon.padEnd(7)} walkers ${String(walkers).padStart(2)}: hit by the Stalker in ${((hitRuns / tries) * 100).toFixed(1)} % of ${tries} tries (${(hits / tries).toFixed(2)} times a try), by Walkers ${(walkerHits / tries).toFixed(1)} times; Stalker killed in ${((killed / tries) * 100).toFixed(0)} %`);
}
