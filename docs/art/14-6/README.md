# Smart turret looks (Story 14.6)

Proposals, waiting for the designer's pick (ST-A, ST-B or ST-C). Proposal code only; the game does not import it.

Every look is today's turret with one thing added: same 1 × 1 m footprint, plank base, plate, round head and barrel. One signal for all: a small cold **cyan** light, the colour of the turret's own bullets. Not red (danger), amber (events), green (acid) or white (pick-ups).

| Code | Idea | Points before the gun with | Weak spot |
|---|---|---|---|
| **ST-A** The lookout | a street camera off a traffic pole, bolted on top of the gun | the camera, light under its hood | once it fires, camera and barrel make one line, so the round head stays the main shape |
| **ST-B** The ear | a TV dish with a microphone: it hears the Screamer draw breath | the whole dish, a bow and its arrow | hides about half of the round head |
| **ST-C** The backpack brain | a survivor's tablet taped on, four doorbell cameras on the corners | the corner camera that lights up, and the picture on the tablet | brightest, but points the least clearly; the barrel hides the lit camera when it fires along a diagonal |

**Recommended: ST-B, then ST-A.** The dish is the only one that changes the turret's outline, so it still stands apart from today's turret with its lamp dimmed by damage, and its curve shows where it listens. It also explains the rule players must learn: Screamers first.

## Cue for "it chose this target"

Proposal: four short cyan ticks close in on the chosen zombie's feet, once, for 0.4 s, only when it picks one that is not the nearest (`stills/cue.jpg`). **Not needed for the first version:** the brain turns, the cyan bullets show the target, and a warning Screamer already has its red ring. Keep it in reserve if players ask "what is it shooting at?".

## Stills (`stills/`)

- `st-a-close.jpg` …: today's turret, then watching, it has chosen, firing, badly damaged.
- `st-a-game.jpg` …: the running game at 844 × 390. Left: a real turret of today, wasting bullets on a shield. Right: the look, drawn over the game and firing the game's own bullets at the warning Screamer, past a nearer walker and a Riot zombie. The zombies are held in place and the smart turret's choice is staged: its rules don't exist yet.
- `game-size.jpg`: the same spot at game size, magnified: today's shape relit, then the looks, whole and damaged.
- `cue.jpg`: without and with the cue.

`npx tsx docs/art/14-6/shots.mts <outDir> [close|layers|game|cue|pair|all] [ST-A,…]` takes them. `src/takes.ts` holds the looks (idea and layer order in the header), `src/stage.ts` today's turret (drawn by the game's own `TurretView`) and the bake.

## For the build

- **Today's turret is still the flat placeholder of Story 3.6.** The looks relight it, so relight the basic one too, or the upgrade changes the whole turret instead of adding a part. The first picture of `game-size.jpg` is that relit basic turret.
- **"Points before the gun" needs one decision.** In the rules a turret picks and shoots in the same tick. Suggested, looks only: the brain already follows a zombie from 12 m, 2 m before the gun can fire, and on a change of target it snaps while the gun keeps today's short turn.
- The light is baked, so gun and brain need a picture per angle (or a relight), not one turned sprite.
- The health bar is drawn across the middle of a damaged turret, over the brain: move it to the bottom edge for turrets.
