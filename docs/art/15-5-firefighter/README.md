# Firefighter in the game (Story 15.5)

Stills from the real game, phone 844 x 390 (`-phone`) and small 568 x 320 (`-small`, the ones where size matters), in `readability/`. The look is the picked page (`docs/art/new-zombies`, FF-A, FF-B, FF-C).

| Sheet | Shows |
| --- | --- |
| 380-card | The card |
| 381-walks-a, -b, -c | The three looks walking, no fire near |
| 382-rolls-out, 382-mist | Fire comes near: the cold mist rolls out (thin while it does), then lies to 3 m |
| 382-two-roll-out, 382-two-mist | Two of him, 1 m apart: the mist is denser, never white |
| 382-goes-out | Burning zombies beside him go out |
| 382-…-low-effects | The same with low effects: only the mist's edge |
| 383-jet-cut | A Flamethrower's jet ends where the cold air begins |
| 383-jet-boss | The Behemoth behind him: no flame reaches it and it loses nothing |
| 384-molotov-burns, -dies, -out | A molotov fire that touches the cold air dies in half a second |
| 385-car-burns, -dies, -out | Two burning cars go out for good |
| 386-backhand-a, -b, -c | He hits |
| 387-lies-a, -b, -c | He fell on his face; like every zombie he fades 0.8 to 1.2 s after his death |
| 387-beside-page | The page's own sheets (top), the same poses in the game (below) |
| 388-blackout-a, -b, -c | A blackout: his eyes at the front edge of the helmet |
| 389-online-first, -second, -late | One room: two phones, and one that joined later |
| 389-shop-one-slot | Out of date: since the designer's answer 14 B (2026-12-25) the shop offers both slots again |

In 383-jet-boss the Behemoth comes in wave 2 by the script; in a real run a new zombie's card never shows in a boss wave.

Again: `game/shoot-solo.mjs`, `game/shoot-online.mjs`, `game/shoot-shop.mjs`; how thick the mist is in every frame: `game/shoot-solo.mjs <outDir> 844 peak`; the stutter when a car goes out: `game/hitch.mjs`. Texture memory and FPS: `docs/art/15-2-sleeper/game/measure.mjs`.
