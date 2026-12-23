/** The city work under way in this process, one job after another (review LOW-1: rooms never add up their slices). */
let cityQueue: Promise<unknown> = Promise.resolve();
/** Runs a generated city's work in pieces, letting the process's rooms tick between them (Story 11.7). */
export function inSlices<T>(steps: Generator<void, T, void>): Promise<T> {
  const job = cityQueue.then(async () => {
    for (;;) {
      const r = steps.next();
      if (r.done) return r.value;
      await new Promise<void>((done) => setImmediate(done));
    }
  });
  cityQueue = job.catch(() => undefined);
  return job;
}
