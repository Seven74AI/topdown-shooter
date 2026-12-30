/** Types for `shard.mjs` (imported by shard.test.ts). */
export const COST: { perFile: number; browserSetup: number };
export function isBrowserTest(file: string, root?: string): boolean;
/** The n test shards (no browser test in them). */
export function split(
  files: readonly string[],
  timings: Readonly<Record<string, number>>,
  n: number,
  isBrowser?: (file: string) => boolean,
  cost?: { perFile: number; browserSetup: number },
): string[][];
/** The n browser shards (the browser tests only). */
export function splitBrowser(
  files: readonly string[],
  timings: Readonly<Record<string, number>>,
  n: number,
  isBrowser?: (file: string) => boolean,
  cost?: { perFile: number; browserSetup: number },
): string[][];
