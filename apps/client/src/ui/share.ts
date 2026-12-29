/**
 * The invite link for a room code, on the page's own origin and base path (Caddy serves
 * `/j/<code>`, Story 2.2; the build's BASE_URL is "/" there, a subpath on GitHub Pages).
 */
export function shareLink(code: string, origin: string = location.origin, base: string = import.meta.env.BASE_URL ?? "/"): string {
  return `${origin}${base.endsWith("/") ? base : `${base}/`}j/${code}`;
}

/** Story 16.8: the page a TV opens (`/tv`), on the same address as the invite links. */
export function tvLink(origin: string = location.origin, base: string = import.meta.env.BASE_URL ?? "/"): string {
  return `${origin}${base.endsWith("/") ? base : `${base}/`}tv`;
}

/** Story 17.5a: the link a phone scans to sign in on a TV seat (or to take a guest seat's rewards), `/tv-link/<ticket id>`. */
export function tvLinkUrl(ticketId: string, origin: string = location.origin, base: string = import.meta.env.BASE_URL ?? "/"): string {
  return `${origin}${base.endsWith("/") ? base : `${base}/`}tv-link/${ticketId}`;
}

/** The browser APIs `share()` uses (injected in tests). */
export interface ShareApis {
  share?: (data: ShareData) => Promise<void>;
  clipboard?: { writeText(text: string): Promise<void> };
}

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

/** Copies the invite link. */
export const copyLink = (code: string, origin: string = location.origin, apis: ShareApis = navigator): Promise<boolean> => copyText(shareLink(code, origin), apis);

export async function copyText(text: string, apis: ShareApis = navigator): Promise<boolean> {
  if (!apis.clipboard) return false;
  try {
    await apis.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Opens the share sheet (Web Share API) where available, else copies the link ("Link copied"). */
export async function share(code: string, origin: string = location.origin, apis: ShareApis = navigator): Promise<ShareResult> {
  const url = shareLink(code, origin);
  if (typeof apis.share === "function") {
    try {
      await apis.share({ title: "Join my game", text: `Join my game: code ${code}`, url });
      return "shared";
    } catch (e) {
      if ((e as { name?: unknown }).name === "AbortError") return "cancelled";
      // Share refused (e.g. not allowed here): fall back to copying.
    }
  }
  return (await copyLink(code, origin, apis)) ? "copied" : "failed";
}
