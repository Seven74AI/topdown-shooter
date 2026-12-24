# Story 14.1: Wave twists

Status: done (merged 2026-12-24, PR #86)

## Story

As a player, I want some waves to follow a different rule that I know in advance, so that no two runs feel the same and I buy for what is coming.

Decisions: designer 2026-12-23 ("I would say 1, 2, 3 and 5", then "Ok for all"): three twists per run, wave 6 always one, announced ahead.

## Acceptance criteria

From `epics.md` › Story 14.1:

1. At the run's first build phase, 3 different twists are drawn from the seed for 3 different waves of 3–8, wave 6 always one. Waves 1, 2, 9, 10 and endless waves have none.
2. **Fog**: players see 7 m. **Sprint**: half the zombies are Runners, 30 % fewer zombies. **Double event**: two special events in the wave. **Bounty**: one marked Brute; its death pays every player in the run $150.
3. The coming wave's twist shows to everyone from the start of the build phase before it, and during the wave.
4. Twists survive reconnect, a mid-run join, save and resume; the same seed gives the same twists.

## How it is built

- `packages/shared/src/twists/twistState.ts` (record, kinds) and `twists.ts` (draw, `refreshTwist`, `waveTwist`, `sprintMix`). Numbers: `waves.json › twists`.
- The draw has its own generator (`streamSeed(seed, "twists")`), used once. Decay, spawns, shops, loot and the scheduled events of a seed do not move; Double event only adds entries to the schedule and re-times the ones of its own wave.
- All valid ways to give the three waves different kinds are listed and one is drawn evenly. Never Fog on a wave with a power failure (nothing left to see); never Double event on wave 5 (no events there, 6.8).
- Double event: a short event first (stampede or gas leak; never the car alarm, up to 35 s; no Double event where neither is free) at 10 % of the spawns, the other at 50 %. Events still run one at a time (6.8 DD1), so a long first event delays the second.
- Fog uses the collapse's fog (6.4) in the wave only. Its distance is strict: with no blackout there is no beam on screen, so flashlights reveal nothing (`fogBeamsOn`), for aim assist too.
- Bounty: one more Brute than the wave has, in a Walker's slot (the wave size stays). The first Brute of the wave is the marked one. Held players are paid too. Fire pays too (`bountyKilled` from `updateFires`). The dev "skip wave" pays nothing.
- Wire: `RunState.twist`, `RunState.bountyZombie`, money reason `bounty`; `NET_PROTOCOL_VERSION` 8. Save: version 4 (`world.twists`); an older save resumes without twists.
- Client: `scenes/twistCue.ts` (banner once per twist, 0.6 s in and after the other banners, in the wave itself for who missed it; a short status line), `render/BountyMarkView.ts`, a toast when the bounty pays.

## Open

- **Picks (designer 2026-12-24, "BMC + dollar sign. … FGB"):** the marked Brute has four gold target corners and a $ plate; the fog is 7 m (clear to 6 m), not 10 m.

## Checks

See Dev Agent Record.

## Dev Agent Record

- 2026-12-23: gate:fast green (6,187 passed), slow project green (895 passed). Seen in Chromium at 844 × 390 and 568 × 320 (solo). Not checked: a real phone, an online session in a browser.
- Bot runs, waves 6 and 8, 2 and 4 bots, 6 seeds: no twist makes a wave much harder for bots; Sprint waves end 15–20 % sooner.

## Senior Developer Review (AI)

Fresh-agent review of `9c70d614`: 3 high, 2 medium, 4 low. All fixed:

- **H1** a Brute killed by fire paid nobody and its mark moved to the next zombie in that slot → `bountyKilled`, also called by `updateFires`; tests for molotov, car fire, held player, skip wave.
- **H2** online, "Wave N cleared" replaced the twist banner → it waits 0.6 s; test with the event after the state.
- **H3** the five- and ten-wave sims assumed no twists → they read each wave's twist (`HeadlessWaveLog.twist`) and check it.
- **M1** beams revealed zombies the fog was painted over → no beams on a Fog twist.
- **M2** the status line ran into the HP plate on small phones → the name only; the rule is in the banner.
- **L1** the second event was missed in 6 % of runs, always after a car alarm → the car alarm goes second.
- **L2** the texts take their numbers from the balance. **L3** save and migration tests. **L4** comment.

Narrow re-review of `bdf1cb77`: no high or medium, 3 lows, all fixed: a test for the strict fog (screen and aim assist); no car alarm first at all; the twist banner also shows in the wave for who missed it.
