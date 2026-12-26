/**
 * Story 16.8 (AC 7–9): the saved run a TV room's lobby opens, one at a time. The database answers late, so everything can
 * have changed by then: the latest tap wins, a claim nobody waits for any more is given back, and this room's claims and
 * releases run one after the other (a late release must never free a run this room has claimed again).
 */
export interface OpenRequest<Who> {
  /** The saved run's id. */
  readonly id: string;
  readonly by: Who;
}

export interface LobbyResumeDeps<Who, Opened, Refusal> {
  /** Claims and reads the save (the same path as a resume from the start screen), or says why not. Never rejects. */
  open(ask: OpenRequest<Who>): Promise<{ readonly ok: true; readonly run: Opened } | { readonly ok: false; readonly refusal: Refusal }>;
  /** The lobby still takes it from that player (still host, still in the lobby, nothing started). */
  current(ask: OpenRequest<Who>): boolean;
  /** The save is this lobby's now, or why it can't be (then it is given back). */
  take(ask: OpenRequest<Who>, run: Opened): Refusal | null;
  /** Gives a claimed run back. Never rejects. */
  release(id: string): Promise<void>;
  refuse(ask: OpenRequest<Who>, refusal: Refusal): void;
  /** Something threw: undoes what `take` did and says what to tell the player. The save is given back. Never throws. */
  failed(ask: OpenRequest<Who>, err: unknown): Refusal;
  /** The least time between two claims (ms): each one rebuilds a World to check the save. */
  readonly gapMs: number;
}

export class LobbyResume<Who, Opened, Refusal> {
  private wanted: OpenRequest<Who> | null = null;
  private working = false;
  private releases: Promise<void> = Promise.resolve();
  private openedAtMs = Number.NEGATIVE_INFINITY;

  constructor(private readonly deps: LobbyResumeDeps<Who, Opened, Refusal>) {}

  /** A run is being opened: Start waits for the answer. */
  get opening(): boolean {
    return this.wanted !== null;
  }

  ask(ask: OpenRequest<Who>): void {
    if (this.wanted?.id === ask.id && this.wanted.by === ask.by) return; // a double tap
    this.wanted = ask;
    if (!this.working) void this.work();
  }

  /** Nobody waits for the answer any more: a claim that still succeeds is given back. */
  cancel(): void {
    this.wanted = null;
  }

  release(id: string): void {
    this.releases = this.releases.then(() => this.deps.release(id));
  }

  private async work(): Promise<void> {
    this.working = true;
    try {
      while (this.wanted !== null) {
        const wait = this.openedAtMs + this.deps.gapMs - performance.now();
        if (wait > 0) await new Promise<void>((done) => setTimeout(done, wait));
        await this.releases;
        const ask = this.wanted as OpenRequest<Who> | null; // it can have changed in the waits
        if (ask === null) break;
        if (!this.deps.current(ask)) {
          this.wanted = null;
          break;
        }
        this.openedAtMs = performance.now();
        const r = await this.deps.open(ask);
        const newest = this.wanted === ask;
        if (newest) this.wanted = null;
        const wantedStill = newest && this.deps.current(ask);
        let refusal: Refusal | null = null;
        if (!r.ok) refusal = r.refusal;
        else if (wantedStill) {
          try {
            refusal = this.deps.take(ask, r.run);
          } catch (e) {
            refusal = this.deps.failed(ask, e);
          }
        }
        if (r.ok && (!wantedStill || refusal !== null)) this.release(ask.id);
        if (wantedStill && refusal !== null) this.deps.refuse(ask, refusal);
      }
    } finally {
      this.working = false;
    }
  }
}
