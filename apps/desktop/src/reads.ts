/** A read that waits for saves to land first waits this long for one that never answers, then reads anyway: a
 *  save that hangs must not hold every later read of a screen for the session (F2170). */
export const HUNG = 10_000;
export const writesLanded = (writes: Promise<unknown>, max = HUNG): Promise<unknown> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([writes, new Promise((r) => (timer = setTimeout(r, max)))]).finally(() => clearTimeout(timer));
};
