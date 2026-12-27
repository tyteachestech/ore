// One run at a time, with a limit: a call while one runs joins it, but a run older than `stale` is let go and the
// next call starts a fresh one. On the iPhone a call to the shell can be lost while iOS suspends the app, and its
// promise then never settles: without the limit every later sync waited on it for good (F1254).

export function singleFlight<T>(start: () => Promise<T>, stale: number, now: () => number = Date.now): (fresh?: boolean) => Promise<T> {
  let running: { p: Promise<T>; at: number } | null = null;
  // A manual request needs a pass that starts after the press. Several requests
  // waiting for the same run all join the one fresh pass.
  return function run(fresh = false): Promise<T> {
    if (running && now() - running.at < stale) {
      if (!fresh) return running.p;
      // Waits no longer than the run has left before it is stale: one that never answers can't hold the press.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const left = new Promise<void>((ok) => (timer = setTimeout(ok, stale - (now() - running!.at))));
      const next = () => (clearTimeout(timer), run());
      return Promise.race([running.p, left]).then(next, next);
    }
    const mine = { p: start(), at: now() };
    running = mine;
    void mine.p.then(
      () => running === mine && (running = null),
      () => running === mine && (running = null),
    );
    return mine.p;
  };
}

/** `p`, or a failure in `words` once `ms` have passed without an answer. */
export function withTimeout<T>(p: Promise<T>, ms: number, words: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error(words)), ms)))]).finally(() => clearTimeout(timer));
}

export class NoAnswer extends Error {}

/** `p`, or `NoAnswer` once the app has been awake `seconds` without one. Counted a second at a time: iOS stops the count
 *  while it suspends the app, so an hour away is one second, never a time-out for a call still being answered. */
export function answered<T>(p: Promise<T>, seconds: number, words: string): Promise<T> {
  let count: ReturnType<typeof setInterval> | undefined;
  return Promise.race([p, new Promise<never>((_, no) => (count = setInterval(() => --seconds <= 0 && no(new NoAnswer(words)), 1000)))]).finally(() => clearInterval(count));
}
