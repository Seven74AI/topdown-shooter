import { OBJECTIVE_KINDS, type ObjectiveKind } from "./objectiveState";

/**
 * Story 14.5: parses the dev switch (`DEV_OBJECTIVE=truck:1@4` on the server, `?objective=` in solo): prop, look index
 * (0 when left out) and wave. Anything else is null (the real draw).
 */
export function parseDevObjective(raw: string | null | undefined): { kind: ObjectiveKind; look: number; wave: number } | null {
  const m = /^([a-z]+)(?::(\d))?@(\d{1,3})$/.exec(raw?.trim() ?? "");
  if (!m || !(OBJECTIVE_KINDS as readonly string[]).includes(m[1] as string) || Number(m[3]) < 1) return null;
  return { kind: m[1] as ObjectiveKind, look: Number(m[2] ?? 0), wave: Number(m[3]) };
}
