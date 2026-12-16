import { resolve } from "node:path";
import { defineConfig, type UserConfig } from "vite";
import base from "./vite.config";

/**
 * Story 10.13: the assets feedback page (`feedback.html`) as its own build pass after the game's (`npm run build`), into
 * the same `dist/` (not emptied). In the game's pass, a third entry sharing the audio and gallery modules made Rollup cut
 * the game's chunks differently (a new first-load file); built alone, the page gets its own chunks and the game's stay as
 * they were. The page gets its own copy of Phaser (`vendor-phaser-<hash>.js`, a different hash from the game's: its
 * chunk is built with the page's other modules), ~1.4 MB more in the image; `/feedback` doesn't reuse the game's cached
 * Phaser. Accepted (review L5): the page is for a few friends, the game's files are untouched.
 */
const game = base as UserConfig;
export default defineConfig({
  ...game,
  build: {
    ...game.build,
    emptyOutDir: false,
    rollupOptions: { ...game.build?.rollupOptions, input: { feedback: resolve(import.meta.dirname, "feedback.html") } },
  },
});
