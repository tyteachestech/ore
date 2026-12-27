/** He asked the system for less motion: a move he would only watch is skipped, and its end is there at once. */
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
