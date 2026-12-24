import { OBJECTIVE_STATE, TICK_RATE_HZ, objectiveHoldTicks, objectiveKind, objectiveStateTicks, objectiveUsable, type ObjectiveKind, type World } from "@topdown/shared";

/** Story 14.5: the side objective's plain words on the status line (the art session's marker says the rest). */
export const OBJECTIVE_TITLE: Readonly<Record<ObjectiveKind, string>> = { generator: "Generator", truck: "Ammo truck", radio: "Radio" };
export const OBJECTIVE_REWARD: Readonly<Record<ObjectiveKind, string>> = {
  generator: "Streetlights stay on in wave 9",
  truck: "Everyone's weapon went up a level",
  radio: "Supply drop here next wave",
};
/** The reward's line stays this long (s) from the end of the hold. */
export const OBJECTIVE_REWARD_S = 4;

/** Read from the World every frame (solo, online, a late join alike); the text is rebuilt only when what it says changes. */
export class ObjectiveCue {
  line = "";
  private key = -1;

  update(world: Readonly<World>): string {
    const o = world.objective;
    const kind = objectiveKind(o);
    const S = OBJECTIVE_STATE;
    const usable = kind !== null && objectiveUsable(world);
    const since = objectiveStateTicks(world);
    const reward = kind !== null && ((o.state === S.FINISHING || o.state === S.DONE) && since < OBJECTIVE_REWARD_S * TICK_RATE_HZ);
    const secs = usable ? Math.ceil((objectiveHoldTicks(world) - o.progress) / TICK_RATE_HZ) : 0;
    const key = usable || reward ? (o.kind * 8 + o.state) * 1000 + secs : -1;
    if (key === this.key) return this.line;
    this.key = key;
    if (kind === null || key < 0) this.line = "";
    else if (reward) this.line = OBJECTIVE_REWARD[kind];
    else this.line = `${OBJECTIVE_TITLE[kind]}: ${o.state === S.HELD ? `${secs} s left` : o.state === S.PAUSED ? `paused, ${secs} s left` : `hold it for ${secs} s`}`;
    return this.line;
  }

  reset(): void {
    this.line = "";
    this.key = -1;
  }
}
