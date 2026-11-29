// The stress library's limits and the titles of its extremes, for seed-stress.ts and the stress bench.

/** Each limit is several times the biggest Tyler has (2026-11-29: 67 sources, a 638 KB book, a ~2,000-word note).
 *  Raise one when his library or a bug passes it. */
export const LIMITS = {
  scale: 8, // seed-big ×8: ~1,900 sources over 14 skills, ~9,000 reviews
  bookMB: 6, // the 638 KB book that made the iPhone note lag (F922), ten times over; the Complete Shakespeare is ~5.5 MB
  bookHighlights: 1500,
  noteWords: 20000, // beside the big book: ten times his longest note
  textbookPages: 1000, // a PDF textbook: tables, formulas and code on every page
  videoHours: 6, // a lecture series or a long podcast, a cue every 3 s
  diagramShapes: 2000,
  backlog: 3000, // exercises overdue at once: months away from Review
};
export const STRESS_TITLES = {
  book: "The Stress Book of Everything",
  textbook: "A Thousand-Page Textbook of Statistics",
  video: "Six Hours of Lectures on Memory",
};

