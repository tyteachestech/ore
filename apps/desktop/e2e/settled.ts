/** Told at each look how many `ore` calls are out and how many were ever made: whether the page is done. Quiet at two
 *  looks running, with no call made between them: an Undo that writes in steps is quiet for an instant between them
 *  (F3261), and one look can fall before the click is handled and the next in that instant. */
export function quietTwice() {
  let quiet = -1;
  return ([out, made]: readonly [number, number]) => {
    const was = quiet;
    quiet = out ? -1 : made;
    return !out && was === made;
  };
}
