# TV display: proposal page (Story 16.6, look only)

`index.html` is the page for the designer: one file, opens from disk. Four choices: PL (player plates), TP (wave and news), BO (boss health), LN (dividing lines).

- Build: `node docs/art/tv-display/src/build.mjs` (page: `src/page.html`, everything live: `src/tv.ts`).
- Check every variant in every state: `node docs/art/tv-display/src/check.mjs <out folder> AAAB-boss-6-4-d,...` (code, state, second, views, light or dark).
- Check the page at 390 and 1440 px: `node docs/art/tv-display/src/check-page.mjs <out folder>`.
- Pictures from the running game: `npx tsx docs/art/tv-display/src/capture.ts <out folder> <stage> [dark] [people]`.

The split is the game's own code (`ScreenLayout`, `SplitMap`). The fight is a simple demo.
