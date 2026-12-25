# Lineman in the game (Story 15.6)

Stills from the real game, phone 844 x 390 (`-844`) and small 568 x 320 (`-568`), in `readability/`. The look is the picked page (`docs/art/new-zombies`, LM-D, LM-H, LM-I).

| Sheet | Shows |
| --- | --- |
| 390-card | The card |
| 391-walks-a, -b, -c | The three looks walking, no machine near |
| 392-before, 392-flash | The machines work; he comes within 4 m and the flash runs from each machine to him |
| 393-off-a, -b, -c | Off: barrels sunk and dull, lamp dark, the quiet blue ring at 4 m |
| 394-falls-a, -lies-a, -last-light-a, -back-a, -on-a (both sizes); -lies and -last-light also b and c, those only at 844 | He dies: his cable ends go dark one by one, the last at 2 s, when the flash runs back and the machines work again |
| 395-strike-a, -b, -c | He hits |
| 396-blackout-before, -off-a, -b, -c, -back | A blackout: the floodlight's light goes and comes back |
| 397-amber | His yellow hat (look B) beside an event's amber marker |
| 397-beside-page | The page's own pictures (rows 1 and 3), the same poses in the game (rows 2 and 4): walking, feeding, hitting, dead |
| 398-online-first, -second, -late | One room: two phones (the second is player two, orange) and one that joined later |

The solo stills with turrets wait until their shaded pictures are baked. The online ones (398) don't: right after a page loads, a turret stands there as the flat stand-in of Story 14.6.

In the solo stills other zombies are taken away and the Lineman is held in place by the script.

Again: `game/shoot-solo.mjs <outDir> [844|568] [scene,scene]`, `game/shoot-online.mjs <outDir>`. Bot runs with 6 turrets: `tools/sims/lineman.ts`. Texture memory and FPS: `docs/art/15-2-sleeper/game/measure.mjs`.
