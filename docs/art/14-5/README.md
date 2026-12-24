# Side objective props: look proposals (Story 14.5)

Proposal code only; the game does not import it. Nothing is picked yet. Two looks each for the Generator (GN-A light tower, GN-B diesel set and street cabinet), the Ammo truck (AT-A army truck, AT-B armoured police truck) and the Radio (RD-A table and dish, RD-B case and beam aerial), all idle / being held / done.

- `src/takes.ts`: the drawings, each with its idea and layer order in the header, and `drawHoldArea`. `src/kit.ts`: the relief renderer of the loot bags, for props of any size.
- `shots.mts`: `npx tsx docs/art/14-5/shots.mts <outDir> [close|game|all] [GN-A,…]` takes the stills (left to right, or top to bottom: idle, held, done).

**One language for the three:** one amber lamp blinking = you can use it; amber work lamps steady and the thing opening up = it is working; amber out, warm white light and the result in view = done. No text, no red, no green.

**Hold area (proposal): 4 m radius** from the prop's middle, one ring of ground dashes, one dash per second (20 or 30), lit amber clockwise from the top. On a phone the view is about 24 × 11 m, so standing south of a prop pushes the ring's top off the screen: a small arc on the event's pin could repeat the progress.

**Recommended:**
- **GN-A.** Four lamps that come on say "light" at any size; GN-B's result is one small lit box. Check: a player may expect the lit tower to light the street like a floodlight.
- **AT-A.** The shape itself changes (tarp shut, half open, open on brass), and olive stands off the asphalt. AT-B's dark roof sinks into the night street and its change is only at the back doors.
- **RD-A.** The round dish and the white drop-zone T read at once. RD-B's thin aerial nearly vanishes at game size, though its four white lamps mark "lands here" well.

For the build: the light is baked, so a turned prop needs its own bake; collision, the action plan and animation (blink, tarp, mast) and sounds come after the pick.
