# FX atlas pages (Story 9.6)

One `<family>.atlas.ts` per effects family, written by that family's story (`gunfire` 9.16, `fire` 9.17, `molotov` 9.18,
`matter` 9.19, `ambient` 9.20, `boss` 9.21, `status` 9.22). `npm run art:fx` renders every page found here into
`apps/client/src/render/fx/atlas/<family>.{webp,json}`.

The contract (`tools/art/fx.ts`):

```ts
import { someLook } from "../gunfire-g"; // the picked looks of the page
await someLook.bake();                    // their own bake, once
export const frames: Record<string, HTMLCanvasElement> = {
  fx_gunfire_muzzle_a: someLook.textures()[0].canvas, // fx_<family>_<name>_<variant>, lower-case snake case
};
```

In the game, a view calls `fxAtlasReady(scene, family)` once, at its creation, and looks up the frames it uses then
(`fxFrame`, `cropOrigin`) and keeps them: never per event or per frame.

Rules and the in-game side: `.claude/skills/dead-city-model/fx.md` › FX 8. A test page lives in
`tools/art/fx/fixture/` (not shipped).
