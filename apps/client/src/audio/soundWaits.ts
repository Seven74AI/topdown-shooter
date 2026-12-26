/** Story 16.6: the TV's browser holds the sound back until a click (`startSoundUntouched`): its screens say so (`TvScreen`, `SoundNote`). */
let waits = false;
const listeners = new Set<(on: boolean) => void>();

export const soundWaits = {
  get: (): boolean => waits,
  set(on: boolean): void {
    if (waits === on) return;
    waits = on;
    for (const l of listeners) l(on);
  },
  subscribe(l: (on: boolean) => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
