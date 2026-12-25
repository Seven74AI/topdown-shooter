# Grabber in the game (Story 15.7)

Stills from the real game, phone 844 x 390 (`-844`) and small 568 x 320 (`-568`), in `readability/`. The look is the picked page (`docs/art/new-zombies`, GR-B and GR-C).

| Sheet | Shows |
| --- | --- |
| 400-card | The card |
| 401-walks-b, -c | The two looks walking |
| 402-warning-b, -c | The warning: arms open, a red ring round whom they would catch now |
| 403-snatch-b, -c | The arms whip shut |
| 404-hold-b, -c; 404-hurts-b, -c | Held: one arm under the player, one over; the white clock, red as each second hurts |
| 405-slip-b, -c | It lets go and stands helpless |
| 406-dead-b, -c | Killed in the hold: the player is free |
| 407-miss-before, 407-miss | The player steps out: the ring is gone, the arms close on nothing |
| 408-blackout-* | Walking, warning and holding in a blackout |
| 409-online-first, -held, -late | One room: player one sees Ben held, Ben's own phone, and a third phone that joined during the holds |

`held-mark/`: the mark of a held teammate who is off the screen: A (arms sign, built) and B (clock ring), beside today's downed mark.

In the solo stills other zombies are taken away, time is slowed and the friend stands far off, all by the script.

Again: `game/shoot-solo.mjs <outDir> [844|568] [scene,scene]`, `game/shoot-online.mjs <outDir>`, `game/shoot-held-mark.mjs`. Bot runs: `tools/sims/grabber.ts`. Prediction on a slow line: `tools/netsim/grab.test.ts`. Texture memory and FPS: `docs/art/15-2-sleeper/game/measure.mjs`.
