/**
 * Story 9.9 (review L3, re-review RR1-H1 / N1): how a music track that is fading in is held up to a bar line. No DOM
 * types here (the real-WebAudio check in tools/checks/musicFadeDomLayout.test.ts runs these exact functions in Chromium).
 */

/** The part of an AudioParam the hold uses. */
export interface FadeParam {
  cancelScheduledValues(t: number): unknown;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
}

/** A fade-in's level at `at` (linear 0.0001 → 1 over [from, to]). */
export function fadeInAt(at: number, from: number, to: number): number {
  if (at >= to) return 1;
  if (at <= from) return 0.0001;
  return 0.0001 + (1 - 0.0001) * ((at - from) / (to - from));
}
/**
 * Review L3 / RR1-H1: keeps a track's fade-in up to `t` and holds its level there, so a fade-out scheduled from `t`
 * starts where the track is (no jump to full, no early drop). Re-schedules the same fade-in line from now (or from the
 * fade's start when it lies ahead, RR1-N1) to `t` on every browser: Chromium's `cancelAndHoldAtTime` adds no hold point
 * once the fade-in has finished, so the next ramp would start from the fade-in's end, long before `t`.
 */
export function holdFadeIn(p: FadeParam, t: number, now: number, from: number, to: number): void {
  const at = Math.max(now, from);
  p.cancelScheduledValues(at);
  p.setValueAtTime(fadeInAt(at, from, to), at);
  p.linearRampToValueAtTime(fadeInAt(t, from, to), t);
}
