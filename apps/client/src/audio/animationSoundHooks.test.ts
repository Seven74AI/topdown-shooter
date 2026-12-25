import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as unknown[][]);
vi.mock("./placeholderSfx", () => ({ playSfxAt: (...a: unknown[]) => void calls.push(a) }));
const settings = vi.hoisted(() => ({ gore: "full" as string }));
vi.mock("../settings/settings", () => ({ getSettings: () => settings }));
import { ZOMBIE_TYPES } from "@topdown/shared";
import { BRUTE_DUST_S, BRUTE_KNEES_S, DEATH_S, RUNNER_SKID_FROM_S, RUNNER_SKID_S } from "../render/zombieAnimPlan";
import { attackCueFor, fallCueFor, goreKillSound, gorePieceLandedSound, spitHitSound, zombieAttackSound, zombieDeathSound } from "./animationSoundHooks";

/** Story 9.10b: the animation moments' sounds on 9.4's timings. */
const ix = (t: string) => ZOMBIE_TYPES.indexOf(t as (typeof ZOMBIE_TYPES)[number]);
beforeEach(() => { calls.length = 0; });

describe("Story 9.10b: attack, death and acid-hit sounds", () => {
  it("attacks: Walker bite, Runner swipe, Crawler grab, at the zombie; the Brute / Spitter / Bloater sound elsewhere", () => {
    expect(ZOMBIE_TYPES.map(attackCueFor)).toEqual(["zombie_attack_walker", "zombie_attack_crawler", "zombie_attack_runner", null, null, null, "zombie_attack_walker", null, "zombie_attack_walker", null, "zombie_attack_walker", "zombie_attack_walker", "zombie_lineman_strike", null, "zombie_attack_walker", "zombie_attack_walker"]); // 15.8: the Chained bite with it too; 15.4 / 15.5: the Stalker's and the Firefighter's blow borrow it too; 15.7: the Grabber never bites; 15.3: the Looter never attacks; 15.2: a Sleeper too; 14.3: the Screamer claws with the Walker's sound for now
    zombieAttackSound(ix("runner"), 12, 7);
    zombieAttackSound(ix("brute"), 1, 1);
    expect(calls).toEqual([["zombie_attack_runner", 12, 7]]);
  });

  it("deaths: the body lands at the animation's ground time (DEATH_S; the Brute's chest at BRUTE_DUST_S with its dust); none for the Bloater", () => {
    expect(fallCueFor("walker")).toEqual({ cue: "zombie_fall_walker", landS: DEATH_S.walker });
    expect(fallCueFor("crawler")?.landS).toBe(DEATH_S.crawler);
    expect(fallCueFor("brute")).toEqual({ cue: "zombie_fall_brute", landS: BRUTE_DUST_S });
    expect(fallCueFor("stalker")).toEqual({ cue: "zombie_fall_walker", landS: DEATH_S.stalker }); // Story 15.4
    expect(DEATH_S.stalker).not.toBe(DEATH_S.walker);
    expect(fallCueFor("bloater")).toBe(null);
    zombieDeathSound(ix("brute"), 3, 4);
    zombieDeathSound(ix("bloater"), 3, 4);
    zombieDeathSound(ix("spitter"), 5, 6);
    expect(calls).toEqual([["zombie_fall_brute", 3, 4, 0, BRUTE_DUST_S], ["zombie_fall_spitter", 5, 6, 0, DEATH_S.spitter]]);
  });

  it("the Spitter's glob hitting a survivor", () => {
    spitHitSound(9, 2);
    expect(calls).toEqual([["zombie_spit_hit", 9, 2]]);
  });

  it("gore (9.5): each piece landing; the Fire Axe's arm and the Chainsaw's cut at their kill; nothing for other kinds", () => {
    gorePieceLandedSound(4, 5);
    goreKillSound("axe", 1, 2);
    goreKillSound("saw", 3, 3);
    goreKillSound("shotgun", 9, 9);
    goreKillSound("blast", 9, 9);
    expect(calls).toEqual([["zombie_gore_land", 4, 5], ["zombie_gore_axe", 1, 2], ["zombie_gore_saw", 3, 3]]);
  });

  it("review N1: the skid and the knees come from the art plan (the Runner's skid ends at its ground time)", () => {
    expect(RUNNER_SKID_FROM_S + RUNNER_SKID_S).toBeCloseTo(DEATH_S.runner, 6);
    expect(BRUTE_KNEES_S).toBeLessThan(BRUTE_DUST_S);
  });

  it("re-review RR1-L1: a gore blast that leaves no body plays no fall (the Brute keeps its fall; Blood only keeps the body)", () => {
    zombieDeathSound(ix("walker"), 1, 1, "grenade_launcher");
    zombieDeathSound(ix("brute"), 2, 2, "grenade_launcher");
    settings.gore = "bloodOnly";
    zombieDeathSound(ix("walker"), 3, 3, "grenade_launcher");
    settings.gore = "full";
    zombieDeathSound(ix("walker"), 4, 4, "pistol");
    expect(calls.map((c) => [c[0], c[1]])).toEqual([["zombie_fall_brute", 2], ["zombie_fall_walker", 3], ["zombie_fall_walker", 4]]);
  });
});
