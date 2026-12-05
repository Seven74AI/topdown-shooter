import { MAX_PLAYERS } from "@topdown/shared";

/** Story 9.10c: the looping weapon sounds a teammate can make (their recordings: 9.10's `LOOPS`). */
export type MateLoopId = "chainsaw" | "flamethrower" | "gas_torch";

/** A running teammate loop (positional; `move` follows them, `stop` fades it out). */
export interface MateLoopHandle {
  move(x: number, y: number): void;
  stop(): void;
}

/** Starts a teammate loop at (x, y); null when audio isn't running or the clip isn't loaded (retried next frame). */
export type MateLoopStart = (loop: MateLoopId, x: number, y: number) => MateLoopHandle | null;

/** The drawn teammates' state this frame (the World's players: position and status). */
export interface MatePlayer {
  readonly x: number;
  readonly y: number;
  readonly status: string;
}

type VisibilityDoc = Pick<Document, "addEventListener" | "removeEventListener" | "hidden">;

interface Slot {
  id: string;
  loop: MateLoopId | "";
  h: MateLoopHandle | null;
  seen: boolean;
}

/**
 * Story 9.10c (designer 2026-12-05 "a"): teammates' Chainsaw rev and flame loops, heard from where they stand. Phaser-free.
 *
 * - One loop slot per teammate (fixed `MAX_PLAYERS` slots, its own: the loop never takes one of their 2 one-shot voices
 *   nor is cut by their next shot), so all teammates hold at most `MAX_PLAYERS − 1` loops.
 * - Wanted while the teammate is on the drawn world (held / left players are off it), alive, and their weapon runs
 *   (`want`: their flame's weapon, else "chainsaw" while their saw cuts, else ""). A swap, going down / out, held or
 *   leaving stops it (one frame later at most); a hidden tab stops all at once (the frame loop sleeps while hidden).
 * - My own loops never come here (my id is skipped): they keep 9.10's path.
 * - No allocation per frame: fixed slots, the players walked with one bound callback; nodes only at a loop's start.
 */
export class MateLoops {
  private readonly slots: Slot[] = [];
  private localId = "";
  private hidden = false;
  private want: (id: string) => MateLoopId | "" = () => "";
  private readonly onVisibility = (): void => {
    if (this.doc?.hidden) this.stopAll();
  };
  private readonly visit = (p: MatePlayer, id: string): void => {
    if (id === this.localId) return;
    const want = this.hidden || p.status !== "alive" ? "" : this.want(id);
    let s = this.slotOf(id);
    if (want === "") {
      if (s) {
        s.seen = true;
        this.silence(s);
      }
      return;
    }
    if (!s) s = this.slotOf("");
    if (!s) return; // every slot taken: the cap holds
    s.id = id;
    s.seen = true;
    if (s.h && s.loop !== want) this.silence(s);
    if (!s.h) {
      s.h = this.start(want, p.x, p.y);
      s.loop = s.h ? want : "";
    } else s.h.move(p.x, p.y);
  };

  constructor(
    private readonly start: MateLoopStart,
    private readonly doc: VisibilityDoc | null = null,
  ) {
    for (let i = 0; i < MAX_PLAYERS; i++) this.slots.push({ id: "", loop: "", h: null, seen: false });
    this.doc?.addEventListener("visibilitychange", this.onVisibility);
  }

  /** Once per frame, after the frame's events (the flame and saw states are this frame's). */
  update(players: ReadonlyMap<string, MatePlayer>, localId: string, want: (id: string) => MateLoopId | "", hidden: boolean): void {
    this.localId = localId;
    this.want = want;
    this.hidden = hidden;
    for (const s of this.slots) s.seen = false;
    players.forEach(this.visit);
    for (const s of this.slots) {
      if (s.seen || s.id === "") continue;
      this.silence(s); // held, left, or dropped from the drawn world
      s.id = "";
    }
  }

  /** Scene shutdown, Back to lobby, a hidden tab: every teammate loop stops. */
  stopAll(): void {
    for (const s of this.slots) {
      this.silence(s);
      s.id = "";
    }
  }

  /** Scene shutdown: stops all and drops the visibility listener. */
  dispose(): void {
    this.stopAll();
    this.doc?.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Running teammate loops (tests). */
  get playing(): number {
    let n = 0;
    for (const s of this.slots) if (s.h) n++;
    return n;
  }

  /** The loop playing for `id`, or "" (tests). */
  loopOf(id: string): MateLoopId | "" {
    const s = this.slotOf(id);
    return s && s.h ? s.loop : "";
  }

  private slotOf(id: string): Slot | null {
    for (const s of this.slots) if (s.id === id) return s;
    return null;
  }

  private silence(s: Slot): void {
    s.h?.stop();
    s.h = null;
    s.loop = "";
  }
}

/**
 * Story 9.10c: the loop a teammate's weapon makes now: their flame's weapon (the Flamethrower's roar or the Gas torch's
 * hiss), else the Chainsaw's rev while it cuts, else none.
 */
export function mateLoopFor(flaming: string, sawRunning: boolean): MateLoopId | "" {
  if (flaming === "gas_torch") return "gas_torch";
  if (flaming !== "") return "flamethrower";
  return sawRunning ? "chainsaw" : "";
}

/**
 * Story 9.10c review L2: teammates' loops are off while the tab is hidden or, online, while MY link isn't ok (no patch
 * comes then, so the flame's fuel-staleness guard can't stop a roar whose flame_stopped was lost).
 */
export function mateLoopsMuted(hidden: boolean, online: boolean, linkStatus: string): boolean {
  return hidden || (online && linkStatus !== "ok");
}
