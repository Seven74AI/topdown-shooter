/**
 * Story 9.22 (T3): the `status` FX atlas page — the picked ST-A status icons (designer "Reco" 2026-11-28), baked by
 * their own `stBake()` (`../telegraphs-r2-status.ts`): one dark badge and the glyph pictures of light the game's
 * `StatusIconView` composes (stars + swirl, three flame frames, drop + splash, chevron, two jaws, heart, cross, shield +
 * six sheen frames); and "no power" (`../status-off.ts`), badge and sign in one picture, for `MachineOffIcons`. Rendered by `npm run art:fx` into `apps/client/src/render/fx/atlas/status.{webp,json}`.
 */
import { bakeNoPower } from "../status-off";
import { stBake } from "../telegraphs-r2-status";

const a = await stBake();

export const frames: Record<string, HTMLCanvasElement> = {
  fx_status_badge_a: a.badge,
  fx_status_nopower_a: bakeNoPower(),
  fx_status_star_a: a.star,
  fx_status_swirl_a: a.swirl,
  fx_status_flame_0: a.flame[0] as HTMLCanvasElement,
  fx_status_flame_1: a.flame[1] as HTMLCanvasElement,
  fx_status_flame_2: a.flame[2] as HTMLCanvasElement,
  fx_status_drop_a: a.drop,
  fx_status_splash_a: a.splash,
  fx_status_chevron_a: a.chevron,
  fx_status_jaw_top: a.jawTop,
  fx_status_jaw_bot: a.jawBot,
  fx_status_heart_a: a.heart,
  fx_status_plus_a: a.plus,
  fx_status_shield_a: a.shield,
  fx_status_sheen_0: a.sheen[0] as HTMLCanvasElement,
  fx_status_sheen_1: a.sheen[1] as HTMLCanvasElement,
  fx_status_sheen_2: a.sheen[2] as HTMLCanvasElement,
  fx_status_sheen_3: a.sheen[3] as HTMLCanvasElement,
  fx_status_sheen_4: a.sheen[4] as HTMLCanvasElement,
  fx_status_sheen_5: a.sheen[5] as HTMLCanvasElement,
};
