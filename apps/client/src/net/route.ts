import { normalizeRoomCode } from "@topdown/shared";

/** `j/<code>` after the build's base path, any case, optional trailing slash (Story 2.3; Caddy serves it, 2.2). */
const JOIN_PATH_RE = /^j\/([a-z]+)\/?$/i;

/** Story 16.2: `tv` after the base path: this page is a TV room's screen (Caddy serves index.html for it, like `/j/…`). */
export function isTvPath(pathname: string, base = "/"): boolean {
  return pathname.startsWith(base) && /^tv\/?$/i.test(pathname.slice(base.length));
}

/**
 * The room code in a share-link path (relative to `base`, the build's BASE_URL: "/" on the VPS,
 * "/topdown-shooter/" on GitHub Pages), normalized (uppercase), or null for any other path. The code
 * may still fail `isRoomCode` (wrong length or letters): the caller shows "Game not found" for it
 * and never shortens it, so a mistyped link can't land in someone else's game.
 */
export function parseJoinPath(pathname: string, base = "/"): string | null {
  if (!pathname.startsWith(base)) return null;
  const m = JOIN_PATH_RE.exec(pathname.slice(base.length));
  return m?.[1] ? normalizeRoomCode(m[1]) : null;
}

/** Story 17.5a: `tv-link/<ticket id>` after the base path: the link a phone scans from a TV seat (32 hex characters). */
const TV_LINK_PATH_RE = /^tv-link\/([0-9a-f]{32})\/?$/i;

/**
 * The ticket id in a TV sign-in link, lowercase, or null for any other path. `"tv-link"` alone (no id, or a malformed
 * one) gives `""`: the phone still opens the TV screen and asks for the 6-digit code instead of the start screen.
 */
export function parseTvLinkPath(pathname: string, base = "/"): string | null {
  if (!pathname.startsWith(base)) return null;
  const rest = pathname.slice(base.length);
  const m = TV_LINK_PATH_RE.exec(rest);
  if (m?.[1]) return m[1].toLowerCase();
  return /^tv-link(\/[^/]*)?\/?$/i.test(rest) ? "" : null;
}
