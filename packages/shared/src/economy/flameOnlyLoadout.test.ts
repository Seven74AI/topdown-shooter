import { expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance } from "../config/balance";
import { createWorld } from "../core/world";
import { addPlayer } from "../player/player";
import { startBuild } from "../run/runStateMachine";
import { buyCard, offerFor } from "./shopCards";

/** Story 15.5: the shop lets a player give the pistol away for a second flame weapon. The Firefighter's story asks to know. */
it("a loadout can be flame weapons only: the Gas torch may replace the Pistol", () => {
  const world = createWorld({ balance: loadBalance(bundledBalanceFiles()), seed: 1 });
  const p = addPlayer(world, "p0", 5, 5);
  const got: string[] = [];
  for (let k = 0; k < 90 && got.length < 2; k++) {
    world.run.phase = "wave";
    world.waves.number = 6;
    startBuild(world);
    p.wallet = 99999;
    const o = offerFor(world, "p0");
    if (!o) throw new Error("no offer");
    const item = ["flamethrower", "gas_torch"].find((i) => o.cards.includes(i) && !got.includes(i));
    if (item !== undefined && buyCard(world, "p0", o.build, o.rev, o.cards.indexOf(item), item, 0).ok) got.push(item);
  }
  expect(p.loadout.slots.map((s) => s?.weapon).sort()).toEqual(["flamethrower", "gas_torch"]);
});
