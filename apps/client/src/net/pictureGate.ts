/**
 * Story 16.8 (AC 10): the city, street and effect pictures the start screen downloads in the background. A page opened
 * by a join link waits with them until it knows its room: a phone that is a TV's controller never draws a city. Any
 * other room, and every start of the game itself, lets them go.
 */
class PictureGate {
  private held = false;
  private waiting: (() => void) | null = null;

  hold(): void {
    this.held = true;
  }

  /** Starts the downloads now, or once the page may (a later call replaces an earlier one that still waits). */
  run(start: () => void): void {
    if (this.held) this.waiting = start;
    else start();
  }

  open(): void {
    this.held = false;
    const start = this.waiting;
    this.waiting = null;
    start?.();
  }
}
export const pictureGate = new PictureGate();
