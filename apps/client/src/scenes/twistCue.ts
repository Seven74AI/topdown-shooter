import { twistKindOf, type Balance, type TwistKind, type World } from "@topdown/shared";
import type { HudModel } from "./hudModel";

/** Story 14.1: a twist's name (the banner's title and the line under the wave plate). */
export const TWIST_TITLE: Readonly<Record<TwistKind, string>> = { fog: "FOG", sprint: "SPRINT", double_event: "DOUBLE EVENT", bounty: "BOUNTY" };

/** What the twist does, with the balance's numbers (the banner's line). */
export function twistRule(kind: TwistKind, balance: Balance): string {
  const t = balance.waves.twists;
  switch (kind) {
    case "fog":
      return `You can only see ${t.fog.radiusM} m`;
    case "sprint":
      return `${Math.round(t.sprint.runnerShare * 100)}% are Runners · ${Math.round((1 - t.sprint.sizeMult) * 100)}% fewer zombies`;
    case "double_event":
      return "Two events in one wave";
    case "bounty":
      return `Kill the marked Brute: $${t.bounty.reward} each`;
  }
}

/**
 * The build phase must have run this long before the banner: online the phase comes with the newest state, but "Wave N
 * cleared" and the stage banner come 100-250 ms later (the render delay) and would replace it.
 */
export const TWIST_HOLD_MS = 600;

/** How long a coming twist's banner shows (it has two lines to read). */
export const TWIST_BANNER_MS = 2500;

/**
 * Story 14.1: the twist's words on the HUD, read from the World every frame (solo, online, a late join, a resumed run and
 * a woken tab alike, no event needed). `line`: the status line while nothing more urgent uses it. `update` says when to
 * show the banner: once per twist, as soon as no other banner shows: in the build phase before it, or in its wave for who
 * had no time to see it (everyone Ready at once, a late join). `wave`: the announced twist's wave. Texts are rebuilt on a change only.
 */
export class TwistCue {
  line = "";
  wave = 0;
  private kind = 0;
  private phase = "";
  private announcedWave = -1;
  private phaseSinceMs = 0;

  /** Returns the kind to announce now, or null. */
  update(world: Readonly<World>, otherBanner: boolean, nowMs: number): TwistKind | null {
    const current = world.twists.current;
    const phase = world.run.phase;
    const kind = phase === "build" || phase === "wave" ? twistKindOf(current) : null;
    if (current !== this.kind || phase !== this.phase) {
      if (phase !== this.phase) this.phaseSinceMs = nowMs;
      this.kind = current;
      this.phase = phase;
      this.line = !kind ? "" : `${phase === "build" ? "Next: " : ""}${TWIST_TITLE[kind]}`;
    }
    if (!kind || otherBanner || nowMs - this.phaseSinceMs < TWIST_HOLD_MS) return null;
    const wave = world.waves.number + (phase === "build" ? 1 : 0);
    if (this.announcedWave === wave) return null;
    this.announcedWave = wave;
    this.wave = wave;
    return kind;
  }

  reset(): void {
    this.line = "";
    this.kind = 0;
    this.phase = "";
    this.announcedWave = -1;
    this.phaseSinceMs = 0;
  }
}

/** The centre banner still shows at `nowMs` (`defaultMs`: the time of a banner without its own). */
export function bannerShowing(m: Readonly<Pick<HudModel, "bannerText" | "bannerAtMs" | "bannerShowMs">>, nowMs: number, defaultMs: number): boolean {
  return m.bannerText !== "" && nowMs - m.bannerAtMs < (m.bannerShowMs > 0 ? m.bannerShowMs : defaultMs);
}
