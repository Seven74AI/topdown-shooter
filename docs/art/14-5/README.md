# Side objective props (Story 14.5)

**Picked (2026-12-24):** Generator GN-E; Ammo truck AT-A and AT-B, Radio RD-A and RD-B (one of each two at random per run). The recommendations below are from before the picks.

**Action plan:** `plan.html` (open it from disk). `src/plan.ts › planAt(prop, look, action, t)` with `partsAt` is the build's spec; `NUM`, `SOLID` and `STAGE` hold the numbers. `src/models.ts` cuts the picked drawings into parts and puts them together at any progress, `src/bake.ts` lights them and runs the checks, `src/words.ts` holds the texts and the "needs your yes" list, `src/page.ts` the page.

- Build (from the repo root; fails if a check fails): `node docs/art/14-5/src/build.mjs [--page] [--sheet <dir>] [-v]`
- Stills for checking by eye: `node docs/art/14-5/plan-shots.mjs <outDir>`

# Look proposals

Proposal code only; the game does not import it. Looks for the Generator (GN-A light tower, GN-B diesel set and street cabinet; then GN-C, GN-D and GN-E, below), the Ammo truck (AT-A army truck, AT-B armoured police truck) and the Radio (RD-A table and dish, RD-B case and beam aerial), all idle / being held / done.

- `src/generators.ts`: GN-C, GN-D and GN-E. `src/takes.ts`: the other drawings, each with its idea and layer order in the header, and `drawHoldArea`. `src/kit.ts`: the relief renderer of the loot bags, for props of any size.
- `shots.mts`: `npx tsx docs/art/14-5/shots.mts <outDir> [close|game|all] [GN-A,…]` takes the stills (left to right, or top to bottom: idle, held, done).

**One language for the three:** one amber lamp blinking = you can use it; amber work lamps steady and the thing opening up = it is working; amber out, warm white light and the result in view = done. No text, no red, no green.

**Hold area (proposal): 4 m radius** from the prop's middle, one ring of ground dashes, one dash per second (20 or 30), lit amber clockwise from the top. On a phone the view is about 24 × 11 m, so standing south of a prop pushes the ring's top off the screen: a small arc on the event's pin could repeat the progress.

**Recommended:**
- **Generator: GN-C** (see the next section); GN-A if a compact prop matters more.
- **AT-A.** The shape itself changes (tarp shut, half open, open on brass), and olive stands off the asphalt. AT-B's dark roof sinks into the night street and its change is only at the back doors.
- **RD-A.** The round dish and the white drop-zone T read at once. RD-B's thin aerial nearly vanishes at game size, though its four white lamps mark "lands here" well.

## Generator, second round

The designer took GN-A and added "Maybe try new idea for GN" (2026-12-24). GN-A's weak spot: the tower itself seems to light the street, so nothing says "the city's streetlights". GN-B was not taken. Three new ideas, same signals (amber = usable or working, warm white = done):

| Code | Idea | Size | Progress | Weak spot |
|---|---|---|---|---|
| **GN-C** | A run of temporary street lamps on concrete blocks, fed from the street's own cable: they come on one after the other | 5.9 × 3.4 m | the lamps, 1 → 2 → 3 | the biggest footprint; the idle amber beacon is small beside three dead lamps |
| **GN-D** | The control room's map of the block on trestles, a pilot lamp per street lamp, a big throw switch | 4.5 × 2.7 m | lamps spread along the streets | says it most exactly, but only to a player who sees a map: idle, it can pass for a panel of buttons |
| **GN-E** | The transformer vault under the road: hatch opened, blades shut, three copper coils lit | 4.3 × 3.1 m | the coils, 1 → 2 → 3 | the best machine, but it says "power", not "street lamps": the lamp stencil is on the leaf that opens |

**Recommended: GN-C.** It is the only one where the thing that comes on IS a street lamp, so the reward needs no explaining, and the light falls on the road in three pools. Order: GN-C, GN-A, GN-D, GN-E. GN-A stays the safer choice for tight streets: smaller, one solid body, and just as bright at game size; its message is "a floodlight", though. GN-D is the pick if the exact message matters more than the first glance.

A bucket truck was left out on purpose: two trucks are already in the objectives (AT-A, AT-B).

If picked, for the build:
- **GN-C:** the arms, wire and lamp heads are 5 m up, so they draw ABOVE survivors and zombies, blocks and drum below them (the stills draw it all below). Only the blocks and the drum should collide. Its own lamps should burn through wave 9 too.
- **GN-D:** the map can be drawn from the real city's streets and lamps.
- **GN-E:** a pit blocks feet but not bullets; the open leaves are flat, so people walk on them.

For the build: the light is baked, so a turned prop needs its own bake; collision, the action plan and animation (blink, tarp, mast) and sounds come after the pick.

## In the game

Stills of the built version: `game/`. To take them again: `npx tsx docs/art/14-5/game-shots.mts <outDir> <query> <LOOK:moment[:crop|view|edge],…>` (staged) and `npx tsx docs/art/14-5/game-run.mts <outDir> <kind:look> <startwave>` (played through the rules).
