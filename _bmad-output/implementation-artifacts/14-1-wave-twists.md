# Story 14.1: Wave twists

Status: in-progress

## Story

As a player, I want some waves to follow a different rule that I know in advance, so that no two runs feel the same and I buy for what is coming.

Decisions: designer 2026-12-23 ("I would say 1, 2, 3 and 5", then "Ok for all"): three twists per run, wave 6 always one, announced ahead.

## Acceptance criteria

From `epics.md` › Story 14.1:

1. At the run's first build phase, 3 different twists are drawn from the seed for 3 different waves of 3–8, wave 6 always one. Waves 1, 2, 9, 10 and endless waves have none.
2. **Fog**: players see 10 m. **Sprint**: half the zombies are Runners, 30 % fewer zombies. **Double event**: two special events in the wave. **Bounty**: one marked Brute; its death pays every player in the run $150.
3. The coming wave's twist shows to everyone from the start of the build phase before it, and during the wave.
4. Twists survive reconnect, a mid-run join, save and resume; the same seed gives the same twists.

## How it is built

- `packages/shared/src/twists/twistState.ts` (record, kinds) and `twists.ts` (draw, `refreshTwist`, `waveTwist`, `sprintMix`). Numbers: `waves.json › twists`.
- The draw has its own generator (`streamSeed(seed, "twists")`), used once. Decay, spawns, shops, loot and the scheduled events of a seed do not move; Double event only adds entries to the schedule and re-times the ones of its own wave.
- All valid ways to give the three waves different kinds are listed and one is drawn evenly. Never Fog on a wave with a power failure (nothing left to see); never Double event on wave 5 (no events there, 6.8).
- Double event: a short event first (car alarm, stampede or gas leak) at 10 % of the spawns, the other at 50 %. Events still run one at a time (6.8 DD1), so a long first event delays the second.
- Fog uses the collapse's fog (6.4): the flashlight still shows zombies through it. No fog in the build phase.
- Bounty: one more Brute than the wave has, in a Walker's slot (the wave size stays). The first Brute of the wave is the marked one. Held players are paid too. The dev "skip wave" pays nothing.
- Wire: `RunState.twist`, `RunState.bountyZombie`, money reason `bounty`; `NET_PROTOCOL_VERSION` 8. Save: version 4 (`world.twists`); an older save resumes without twists.
- Client: `scenes/twistCue.ts` (banner once per build phase after the other banners, then the status line), `render/BountyMarkView.ts`, a toast when the bounty pays.

## Open

- **Look pick (designer):** the bounty mark is a placeholder (gold ring and pointer) until picked from stills.

## Checks

See Dev Agent Record.

## Dev Agent Record

## Senior Developer Review (AI)
