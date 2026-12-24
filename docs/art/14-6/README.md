# Turrets: picks and action plan (Story 14.6)

**Picked** (designer 2026-12-24, "BTA BTB. Camera and tv dish. Should not sit a the center so it does not overlap the gun too much"): basic looks BT-A and BT-B, smart parts ST-A (camera) and ST-B (TV dish), one of each two at random per turret. A turret keeps its basic look when upgraded.

**`plan.html`** is the action plan, waiting for the designer's answers to its "Needs your yes" list. It is one file and opens from disk.

The camera or dish now stands on a bracket at the back left of the part that turns, on its own pin, with a cable to the gun. Share of the gun hidden at worst, over the full turn of both:

| | First proposal | Now |
|---|---|---|
| BT-A + camera | 21.6 % | 0.1 % |
| BT-A + dish | 31.1 % | 0.1 % |
| BT-B + camera | 53.4 % | 0 % |
| BT-B + dish | 65.5 % | 0 % |

For the build:

- `src/smart.ts`: the machine as it will be ported (parts, mounting place and why, layer order per look). It replaces the smart parts of `src/takes.ts`.
- `src/plan.ts`: every number (`NUM`) and `planAt(look, part, action, t)`, the spec. It only draws: it never moves, holds or skips a shot.
- `src/icons.ts`: build bar and Upgrade button icons.
- `src/words.ts`, `src/page.ts`, `src/page.html`: the page. `src/bake.ts`: lights the pictures and measures.
- `node docs/art/14-6/src/build.mjs` builds the page and runs its checks (`--page`: page only, `--sheet <dir>`: contact sheets). `node docs/art/14-6/plan-shots.mjs <dir>` takes stills, desktop and phone.

Everything below is the first proposal, kept for the record.

# Basic turret looks (Story 14.6)

Proposals, waiting for the designer's pick (**BT-A, BT-B or BT-C**). The smart look (ST-A, ST-B, ST-C, further down) is a separate pick: every basic look carries each of the three. Proposal code only; the game does not import it.

| Code | Idea | Shows where it points with | Weak spot |
|---|---|---|---|
| **BT-A** The drum lid | today's turret, made of real things: a pallet, a bolted steel plate, an oil drum's lid over the gun, one barrel | the only thing that sticks out of a solid square: a bare steel barrel between two welded cheeks | the least surprising; the gun itself stays hidden |
| **BT-B** The patrol car | a dead police car still on guard: its wheel filled with concrete, its rifle, its white door skin folded into a shield, its wiper motor to turn it | the white shield, an arrowhead behind a long rifle | busiest at game size: the dark tyre melts into the road, and badly damaged it loses half the arrowhead |
| **BT-C** The checkpoint gun | what the army left at the roadblock: a belt-fed gun on a tripod, sandbags on its feet, ammo box and brass belt | the whole gun, 1 m long | four loose bags make a broken outline, and a smart part hides most of the gun and belt |

**Recommended: BT-A, then BT-C.** BT-A is the clearest at game size (one solid block, one barrel), it matches the wood barricade beside it, and the lid is a natural place for any of the three smart parts, so the upgrade reads as "the same turret with something added". BT-C has the most character and looks most like a gun: choose it if that matters more than the smart part's fit.

All three keep today's 1 × 1 m footprint and today's muzzle position, and have no light of their own.

- `bt-a-close.jpg` …: today's turret, then idle, firing, lightly damaged, badly damaged.
- `bt-a-smart.jpg` …: alone, then with the camera, the dish and the tablet (gun and smart part point apart on purpose).
- `bt-a-game.jpg` …: the running game at 844 × 390. Left: a real turret of today. Right: the look beside a real wood barricade. The look is drawn over the game and its shots are staged; the zombies are held in place.
- `bt-game-size.jpg`: all looks at game size, magnified: two directions, then badly damaged. `bt-smart-size.jpg`: the same with each smart part.

`npx tsx docs/art/14-6/shots.mts <outDir> basic` takes them (or `bclose`, `bsmart`, `bgame`, `bsize`, `bsmartsize`, and a list of codes). `src/basic.ts` holds the looks; the idea and layer order are in its header.

For the build: the light is baked, so the turning part needs a picture per angle. The game has one wear tint and no damage pictures for turrets today, so the two damaged states are new. The build bar icon (`buildIcons.ts › turretT1`, a gun on a tripod) already matches BT-C; BT-A and BT-B need a new one. On BT-B and BT-C the tablet comes with its own board, because there is no lid to tape it to.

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
