import { twistKindOf, type TwistKind, type World } from "@topdown/shared";
import type { HudModel } from "./hudModel";

/** Story 14.1: what the player reads about a wave twist (banner title and line, and the line under the wave plate). */
export const TWIST_TEXT: Readonly<Record<TwistKind, { title: string; rule: string }>> = {
  fog: { title: "FOG", rule: "You can only see 10 m" },
  sprint: { title: "SPRINT", rule: "Half of them run, but there are fewer" },
  double_event: { title: "DOUBLE EVENT", rule: "Two events in one wave" },
  bounty: { title: "BOUNTY", rule: "Kill the marked Brute: $150 each" },
};

/** How long a coming twist's banner shows (it has two lines to read). */
export const TWIST_BANNER_MS = 2500;

/**
 * Story 14.1: the twist's words on the HUD, read from the World every frame (solo, online, a late join, a resumed run and
 * a woken tab alike, no event needed). `line`: the status line while nothing more urgent uses it. `update` says when to
 * show the banner: once per build phase, as soon as no other banner shows. Texts are rebuilt on a change only.
 */
export class TwistCue {
  line = "";
  private kind = 0;
  private phase = "";
  private announcedWave = -1;

  /** Returns the kind to announce now, or null. */
  update(world: Readonly<World>, otherBanner: boolean): TwistKind | null {
    const current = world.twists.current;
    const phase = world.run.phase;
    const kind = phase === "build" || phase === "wave" ? twistKindOf(current) : null;
    if (current !== this.kind || phase !== this.phase) {
      this.kind = current;
      this.phase = phase;
      const t = kind ? TWIST_TEXT[kind] : null;
      this.line = !t ? "" : `${phase === "build" ? "Next wave: " : ""}${t.title} · ${t.rule}`;
    }
    if (!kind || phase !== "build" || otherBanner) return null;
    const wave = world.waves.number + 1;
    if (this.announcedWave === wave) return null;
    this.announcedWave = wave;
    return kind;
  }

  reset(): void {
    this.line = "";
    this.kind = 0;
    this.phase = "";
    this.announcedWave = -1;
  }
}

/** The centre banner still shows at `nowMs` (`defaultMs`: the time of a banner without its own). */
export function bannerShowing(m: Readonly<Pick<HudModel, "bannerText" | "bannerAtMs" | "bannerShowMs">>, nowMs: number, defaultMs: number): boolean {
  return m.bannerText !== "" && nowMs - m.bannerAtMs < (m.bannerShowMs > 0 ? m.bannerShowMs : defaultMs);
}
