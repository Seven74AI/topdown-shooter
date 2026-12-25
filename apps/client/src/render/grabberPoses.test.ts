import { describe, expect, it } from "vitest";
import { GRABBER_PICS } from "./city/newZombieFrames";
import { PLAN, newPoseSample } from "./newZombiePlan";
import { NOW_HOLD, NOW_SLIP, NOW_SNATCH, NOW_WALK, NOW_WINDUP, NewZombiePoses } from "./newZombiePoses";

/** Story 15.7: which picture a Grabber shows, when its state and the player's hold don't change on the same frame. */
const P = PLAN.grabber;
const DT = 1 / 60;
function grabber() {
  const poses = new NewZombiePoses(1, 0.05);
  const s = newPoseSample();
  let now = 10;
  const play = (state: number, seconds: number, simS = 0): string[] => {
    const seen: string[] = [];
    for (let t = 0; t < seconds; t += DT) {
      now += DT;
      const on = poses.sample(0, "grabber", state, simS, 0.8, now, DT, s);
      seen.push(on ? (GRABBER_PICS[s.w > 0.5 ? s.b : s.a]?.key ?? "walk") : "walk");
    }
    return seen;
  };
  return play;
}

describe("Story 15.7: a Grabber's pictures", () => {
  it("the hold is over on this screen and the state still says it has somebody: the arms stay as they are, they don't shut again", () => {
    const play = grabber();
    play(NOW_WALK, 0.1);
    play(NOW_WINDUP, 0.8);
    const shut = play(NOW_SNATCH, P.snatchS);
    expect(new Set(shut).size).toBeGreaterThan(1); // (from the warning they do shut)
    const last = play(NOW_HOLD, 0.3, 0.5).at(-1);
    expect(new Set(play(NOW_SNATCH, 0.3))).toEqual(new Set([last]));
  });

  it("first seen when it has let go already: the arms hang, nothing falls; who saw it hold sees them slide off", () => {
    const joined = new Set(grabber()(NOW_SLIP, 0.2));
    expect(joined.size).toBe(1);
    const play = grabber();
    play(NOW_WALK, 0.1);
    play(NOW_HOLD, 0.3, 0.5);
    const slides = play(NOW_SLIP, P.slipS + 0.1);
    expect(new Set(slides).size).toBeGreaterThan(1);
    expect(slides.at(-1)).toBe([...joined][0]);
  });
});
