// Seeds the stress library: Ore at its limits, each shape well past the worst Tyler's real library has, so a slow
// screen or a broken one shows here before it shows on his iPhone. `bun seed-stress.ts <empty folder>`.
// It is seed-big at ORE_SEED_SCALE=8 (a matured library: ~1,900 sources, months of reviews) plus the extremes below.
// All text is generated (nothing copyrighted) and the seed is fixed, so every run builds the same library.
// What each library is for: docs/guides/test-libraries.md. Why these sizes: LIMITS (stress-limits.ts).
import { $ } from "bun";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  addHighlight, createItem, readAnnotations, updateItemMeta, writeNewCard, type Intent,
} from "../../../../packages/core/src/index.ts";
import { vttToBody } from "../../../../packages/core/src/ingest/youtube.ts";
import { fileByYear } from "./file-by-year.ts";
import { recordMany, type SeedReview } from "./seed-reviews.ts";
import { LIMITS, STRESS_TITLES as STRESS } from "./stress-limits.ts";

const root = process.argv[2];
if (!root) throw new Error("usage: bun seed-stress.ts <empty folder>");
mkdirSync(root, { recursive: true });
if (readdirSync(root).length) throw new Error(`${root} isn't empty: the stress seed writes a library of its own`);
await $`bun ${join(import.meta.dir, "seed-big.ts")} ${root}`.env({ ...process.env, ORE_SEED_SCALE: String(LIMITS.scale) }).quiet();
const lib = { root };

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
const DAY = 86400_000;
const now = Date.now();
const ago = (d: number) => new Date(now - d * DAY).toISOString().replace(/\.\d+Z$/, "Z");
const WORDS = ["memory", "retrieval", "spacing", "practice", "the", "of", "a", "recall", "interleaving", "learner", "test", "forgetting", "curve", "schema", "chunk", "attention", "sleep", "feedback", "effort", "transfer"] as const;
const sentence = () => {
  const n = 8 + Math.floor(rnd() * 14);
  const w = Array.from({ length: n }, () => pick(WORDS));
  return `${w[0]![0]!.toUpperCase()}${w.join(" ").slice(1)} ${Math.floor(rnd() * 1e6)}.`;
};
const para = () => Array.from({ length: 4 + Math.floor(rnd() * 4) }, sentence).join(" ");

// The big book: chapters of sections of paragraphs until it reaches its size.
const bookParts: string[] = [`# ${STRESS.book}`];
let size = 0;
for (let c = 1; size < LIMITS.bookMB * 1e6; c++) {
  bookParts.push(`## Chapter ${c}: ${sentence().slice(0, 40)}`);
  for (let s = 1; s <= 6; s++) {
    bookParts.push(`### ${c}.${s} ${pick(WORDS)} and ${pick(WORDS)}`);
    for (let p = 0; p < 6; p++) {
      const t = para();
      bookParts.push(t);
      size += t.length;
    }
  }
}
const bookText = bookParts.join("\n\n") + "\n";
const book = await createItem(lib, { type: "epub", title: STRESS.book, body: bookText, skills: ["learning"], author: "Ana Ruiz" });
await updateItemMeta(lib, book.meta.id, (m) => ({ ...m, captured_at: ago(30), status: "reading", pinned_at: ago(1) }));
{
  const live = { ...book, body: bookText };
  const paras = bookParts.filter((p) => !p.startsWith("#"));
  // Spread through the whole book, each a whole sentence found from its own place on.
  let from = 0;
  for (let h = 0; h < LIMITS.bookHighlights; h++) {
    const p = paras[Math.floor(((h + rnd()) / LIMITS.bookHighlights) * paras.length)]!;
    const exact = p.split(/(?<=\.) /)[0]!;
    const at = bookText.indexOf(exact, from);
    if (at < 0) continue;
    from = at + exact.length;
    addHighlight(live, { exact, start: at, intent: pick<Intent>(["keep", "keep", "card", "question"]), note: rnd() < 0.15 ? "Does this hold for kids?" : undefined });
  }
  // His note beside it: headings, lists, a table and a diagram among 20,000 words.
  const note: string[] = [];
  for (let words = 0, i = 0; words < LIMITS.noteWords; i++) {
    const t = i % 10 === 0 ? `## Notes on chapter ${i / 10 + 1}` : i % 10 === 5 ? `- ${sentence()}\n- ${sentence()}\n- [ ] ${sentence()}` : para();
    note.push(t);
    words += t.split(/\s+/).length;
    if (i === 40) note.push("| Effect | Size |\n| --- | --- |\n| Testing | 0.5 |\n| Spacing | 0.6 |", "![Diagram](diagrams/everything.excalidraw)");
  }
  writeFileSync(join(book.dir, "notes.md"), note.join("\n\n") + "\n");
  mkdirSync(join(book.dir, "diagrams"), { recursive: true });
  const elements = Array.from({ length: LIMITS.diagramShapes }, (_, i) => ({
    id: `s${i}`, type: i % 5 === 4 ? "arrow" : i % 3 ? "rectangle" : "ellipse", x: (i % 50) * 180, y: Math.floor(i / 50) * 120,
    width: 150, height: 80, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2,
    roughness: 0, opacity: 100, seed: i + 1, version: 1, isDeleted: false, boundElements: [], groupIds: [], roundness: null,
    ...(i % 5 === 4 && { points: [[0, 0], [150, 80]] }),
  }));
  writeFileSync(join(book.dir, "diagrams", "everything.excalidraw"), JSON.stringify({ type: "excalidraw", version: 2, elements, appState: {}, files: {} }));
}

// A thousand-page textbook as a PDF imports: a heading per page, with a table, a formula and code on each.
const pages: string[] = [`# ${STRESS.textbook}`];
for (let p = 1; p <= LIMITS.textbookPages; p++) {
  if (p % 25 === 1) pages.push(`## Part ${Math.ceil(p / 25)}`);
  pages.push(`### ${p}. ${sentence().slice(0, 50)}`, para(), para(),
    `| n | mean | sd | p |\n| --- | --- | --- | --- |\n${Array.from({ length: 6 }, (_, r) => `| ${r * 10 + p} | ${(rnd() * 10).toFixed(2)} | ${rnd().toFixed(3)} | ${(rnd() / 10).toFixed(4)} |`).join("\n")}`,
    `$$\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i,\\quad s^2 = \\frac{1}{n-1}\\sum_{i=1}^{n}(x_i - \\bar{x})^2 + ${p}$$`,
    "```python\nimport numpy as np\nx = np.random.normal(size=" + p + ")\nprint(x.mean(), x.std(ddof=1))\n```", para());
}
const textbookText = pages.join("\n\n") + "\n";
const textbook = await createItem(lib, { type: "pdf", title: STRESS.textbook, body: textbookText, skills: ["learning", "ai"], author: "J. Chen" });
await updateItemMeta(lib, textbook.meta.id, (m) => ({ ...m, captured_at: ago(10), status: "reading" }));

// Six hours of lectures: a cue every 3 s, a chapter every 6 minutes.
const cues = (LIMITS.videoHours * 3600) / 3;
const ts = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.000`;
const vtt = `WEBVTT\n\n${Array.from({ length: cues }, (_, i) => `${ts(i * 3)} --> ${ts(i * 3 + 3)}\n${sentence()}`).join("\n\n")}\n`;
const chapters = Array.from({ length: (LIMITS.videoHours * 60) / 6 }, (_, i) => ({ start_time: i * 360, title: `Lecture ${Math.floor(i / 10) + 1}, part ${(i % 10) + 1}` }));
const video = await createItem(lib, {
  type: "youtube", title: STRESS.video, body: vttToBody(vtt, chapters), transcript: vtt, skills: ["learning"],
  url: "https://www.youtube.com/watch?v=stress00000",
});
await updateItemMeta(lib, video.meta.id, (m) => ({ ...m, captured_at: ago(5), status: "reading" }));

// The backlog: exercises on the book's highlights and the textbook, each last seen weeks ago, so all are due at once.
const marks = readAnnotations(book).filter((a) => a.intent === "card");
const seen: SeedReview[] = [];
for (let i = 0; i < LIMITS.backlog; i++) {
  const onBook = i % 2 === 0 && marks.length;
  const mark = onBook ? marks[i % marks.length] : undefined;
  const card = writeNewCard(lib, {
    kind: "card", item: onBook ? book.meta.id : textbook.meta.id, annotation: mark?.id, skills: ["learning"], topics: [],
    content_type: "fact", question: `What does part ${i + 1} say about ${pick(WORDS)}?`, answer: sentence(), rubric: [],
  });
  seen.push({ card, rating: pick([3, 3, 4, 2] as const), now: new Date(now - (12 + rnd() * 18) * DAY) });
}
recordMany(lib, seen);
fileByYear(root);

console.log(`stress library at ${root}: ${(bookText.length / 1e6).toFixed(1)} MB book, ${(textbookText.length / 1e6).toFixed(1)} MB textbook, ${cues} transcript cues, ${LIMITS.backlog} more exercises due`);
