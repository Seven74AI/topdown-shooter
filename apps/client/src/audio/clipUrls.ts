/**
 * Story 9.8: the clip id → asset URL table. Loaded only with `import()` by `clipLoader.loadClips` (Story 10.4 B7,
 * `tools/checks/noEagerAudio.test.ts`: no module the entry loads statically names an audio file), so neither the table
 * nor the files are part of the first load.
 */
const URLS = import.meta.glob<string>("./clips/*.mp3", { eager: true, query: "?url", import: "default" });

/** Clip id (the file name without its extension) → its asset URL. */
export const CLIP_URLS: ReadonlyMap<string, string> = new Map(
  Object.entries(URLS).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf(".")), url]),
);
