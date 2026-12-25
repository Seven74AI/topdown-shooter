# The Chained in the game (Story 15.8: the rope pair, the owner and the dog)

Stills from the real game, phone 844 x 390 (`-844`) and small 568 x 320 (`-568`), in `readability/`. The looks are the picked page's (`docs/art/new-zombies`): a = RP-A, b = RP-B, c = RP-C.

| Sheet | Shows |
| --- | --- |
| 410-card | The card |
| 411-loose-a, -b, -c | The line hangs loose: on the street, bent |
| 411-tight-a, -b, -c | Tight: straight, a little wider and lighter, its shadow lies beside it |
| 411-hit-a, -b, -c | It hits a player and bends |
| 411-north-loose, -tight (a, b, c) | The same two with their places changed: each holds the line in the hand on the other's side |
| 412-rears-a, -b, -c | One died: the other rears up |
| 412-torn-a, -b, -c; 412-runs-a, -b, -c | The line tears off and drags behind the one that runs |
| 413-both-dead | Both dead: the line goes with the last body |
| 414-blackout-loose, -tight, -hit (a, b, c) | In a blackout: the dark hides the line, tight or loose, as it hides the two; it is seen where light falls (the designer's choice 30B) |
| 415-howl-lit, -dark | The owner died: the dog turns to the player, braces and howls (rows: looks a, b, c; 0.05, 0.3 and 0.65 s after the death); lit and in a blackout |
| 416-leash-loose, -tight, -hit (a, b, c) | An owner and a dog: the leash hangs loose, is tight, and hits a player |
| 416-leash-north-loose, -tight, -hit (a, b, c) | The same with the dog on the owner's other side: the leash is in the hand on its side |
| 417-owner-rears, 417-owner-runs (a, b, c) | The dog died: the owner rears up, then runs with the leash behind |
| 417-dog-runs (a, b, c) | The owner died: the dog runs with the leash behind |
| 418-online-tight, -berserk, -late | One room: two phones, and a third that joined while the pair was there |
| 418-online-leash-tight, -berserk, -late | The same room with an owner and a dog |
| 419-leash-blackout-loose, -tight, -hit (a, b, c) | The owner and the dog in a blackout |

`early-tight-loose-568.png`: the first still sent for the tight line, from before it got its own strip.

In the solo stills other zombies are taken away, time is slowed and the two are put in their places, all by the script. In the hit stills the line is put over the player by the script too; the online ones are the wave's own.

Again: `game/shoot-solo.mjs <outDir> [844|568] [scene,scene]` (run one size at a time: on a busy machine a hit may not come), `game/shoot-online.mjs <outDir>`. Frame time: `game/measure-fps.mjs`. Texture memory: `docs/art/15-2-sleeper/game/measure.mjs`. Bot runs: `tools/sims/chained.ts`. The hit on a slow line: `tools/netsim/chained.test.ts`.
