// How long a memory stays strong, from FSRS (D479). No imports: the app draws the memory line with it.

/** A memory is strong while he is at least this likely to recall it. The line, its numbers and their hints all read
 *  this. It changes only what is shown: when an exercise comes back is the skill's own retention. */
export const STRONG = 0.9;

/** FSRS's forgetting curve, by the days it takes to fall to a chance. `decay`: the curve's own shape, below 0. */
const reach = (chance: number, decay: number) => chance ** (1 / decay) - 1;

/** Days a memory stays strong. FSRS's stability is the days it takes to fall to 90%. */
export const strongDays = (stability: number, decay: number) => (stability * reach(STRONG, decay)) / reach(0.9, decay);

/** The chance he recalls it `days` after a review that left it strong for `strong` days. */
export const chanceAfter = (days: number, strong: number, decay: number) => (strong > 0 ? (1 + (reach(STRONG, decay) * days) / strong) ** decay : 0);
