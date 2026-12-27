// The `worst` test library (docs/guides/test-libraries.md): the realistic worst case for every value a screen draws,
// for `/break-ui`. Nothing here is nonsense: a paper with fifteen authors, a page saved with no title, a skill named
// "C", a question as long as a teacher writes one. The first rows of every list hold a different trouble each.
//   bun seed-worst.ts <root>          the worst case
//   bun seed-worst.ts <root> --one    one of everything: a skill, a source, a highlight, an exercise due (plurals, lone rows)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { addHighlight, addSkill, createItem, initLibrary, recordReview, setSkillLook, skillNotesPath, updateItemMeta, writeNewCard, type ItemType } from "../../../../packages/core/src/index.ts";

const root = process.argv[2]!;
const lib = { root };
await initLibrary(root, []);
const ago = (days: number) => new Date(Date.now() - days * 86400_000);
const iso = (days: number) => ago(days).toISOString().replace(/\.\d+Z$/, "Z");

type Source = { type?: ItemType; title: string; body: string; skills?: string[]; author?: string; url?: string; published?: string; days: number; status?: "inbox" | "reading" | "done"; pinned?: boolean };
async function source(s: Source) {
  const item = await createItem(lib, { type: s.type ?? "article", title: s.title, body: s.body, skills: s.skills ?? [], author: s.author, url: s.url });
  await updateItemMeta(lib, item.meta.id, (m) => ({
    ...m, captured_at: iso(s.days), status: s.status ?? "inbox", published: s.published,
    finished_at: s.status === "done" ? iso(Math.max(0, s.days - 1)) : undefined, pinned_at: s.pinned ? iso(1) : undefined,
  }));
  return item;
}
const exercise = (item: string, skills: string[], question: string, answer: string, rubric: string[] = []) =>
  writeNewCard(lib, { kind: rubric.length ? "prompt" : "card", item, skills, topics: [], content_type: rubric.length ? "concept" : "fact", question, answer, rubric });
const PARA = "Practice spread over days is remembered longer than the same practice in one sitting. The gap feels wasteful, because the second try is harder, and that effort is what makes the memory last.";
const text = (title: string, sections: number) => `# ${title}\n\n` + Array.from({ length: sections }, (_, i) => `## Part ${i + 1}\n\n${PARA}\n\n${PARA.replace("Practice", `In part ${i + 1}, practice`)}`).join("\n\n") + "\n";

if (process.argv.includes("--one")) {
  const skill = (await addSkill(lib, "Chess")).id;
  const item = await source({ title: "The Greek gift", body: `# The Greek gift\n\n${PARA}\n`, skills: [skill], days: 1, status: "reading" });
  addHighlight(item, { exact: "that effort is what makes the memory last", intent: "keep" }, lib);
  const card = exercise(item.meta.id, [skill], "What makes a memory last?", "The effort of the second try.");
  await recordReview(lib, card.meta.id, { rating: 3, confidence: 2, now: ago(9) });
  console.log(`seeded one ${root}`);
  process.exit(0);
}

const LONG = (await addSkill(lib, "Industrial-Organizational Psychology & Workplace Wellbeing Assessment", "Continuing professional development 2026/27")).id;
const C = (await addSkill(lib, "C", "Continuing professional development 2026/27")).id;
const VIET = (await addSkill(lib, "Đặng Thị Ngọc Hân's Vietnamese lessons", "Life")).id;
const BUSY = (await addSkill(lib, "Machine Learning", "Craft")).id;
const EMPTY = (await addSkill(lib, "Woodworking", "Life")).id; // nothing filed yet
const extra: string[] = [];
for (const name of ["Benachrichtigungseinstellungen", "Statistics", "R&D <management>", "Public Speaking"]) extra.push((await addSkill(lib, name)).id);
await setSkillLook(lib, BUSY, { icon: "mc:ai", color: "purple" });
await setSkillLook(lib, VIET, { icon: "mc:translate", color: "red" });

const AUTHORS = "Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin, Aleksandra Wiśniewska-Kowalczyk, Christopher Alexander Montgomery III, Seán O'Brien-Ó Súilleabháin, María José de la Cruz y Fernández, Konstantin Oberhauser-Wettstein, Đặng Thị Ngọc Hân and 王秀英";
const PAPER = "The effects of distributed practice and retrieval difficulty on the long-term retention of conceptual knowledge in undergraduate engineering students: a preregistered, multi-site randomized controlled trial with a twelve-month follow-up";
const all = [LONG, C, VIET, BUSY, ...extra];
const paper = await source({ title: PAPER, body: text(PAPER, 9), skills: all, author: AUTHORS, url: "https://example.org/articles/2025/the-effects-of-distributed-practice-and-retrieval-difficulty?utm_source=newsletter&utm_campaign=q3-launch", published: "2025-03-09", days: 0, status: "reading", pinned: true });
const letter = await source({ title: "Q", body: "# Q\n\nOne line.\n", days: 0, skills: [C] });
await source({ title: "Untitled", body: PARA + "\n", days: 0 });
await source({ title: "IMG_20250914_183022_HDR_portrait_edited_edited_final_v12", body: `# IMG\n\n${PARA}\n`, days: 1, skills: [LONG], author: "bartholomew.fitzgerald@northwind-industries-holdings.example.com" });
await source({ title: "When to use <script>alert(1)</script> &amp; **bold** in a `template`", body: text("Escaping", 2), days: 1, skills: [BUSY], author: "J" });
// Told apart only by what comes last, and two with one name.
for (const v of ["v11 [draft]", "v12 [approved by legal]"]) await source({ type: "pdf", title: `Q3 Board Deck with speaker notes and appendices for the learning programme review, FINAL (revised) ${v}`, body: text("Deck", 4), days: 2, skills: [LONG] });
for (const days of [3, 400]) await source({ title: "Introduction", body: text("Introduction", 1), days, skills: [BUSY], status: days > 30 ? "done" : "inbox", author: days > 30 ? "Dana" : undefined });
const book = await source({ type: "epub", title: "Mind: Volume II", body: `# Mind: Volume II\n\n${Array.from({ length: 60 }, (_, c) => `## ${c % 7 === 3 ? `Chapter ${c + 1}. In which the author sets out, at a length some readers have found excessive, every objection to the theory of the previous chapter` : `Chapter ${c + 1}`}\n\n${Array.from({ length: 14 }, () => PARA).join("\n\n")}`).join("\n\n")}\n`, days: 800, skills: [BUSY], author: "Gilbert Ryle", published: "1949-01-01", status: "reading" });
const dense = await source({ title: "Everything a page can hold", days: 4, skills: [BUSY], status: "reading", body: `# Everything a page can hold\n\n${PARA}\n\n### A heading long enough that it takes two lines in the page and more than two in the outline beside it\n\n| Condition | Immediate recall | One week | One month | Six months | Twelve months | Notes |\n| --- | --- | --- | --- | --- | --- | --- |\n| Massed | 81.4% | 42.0% | 27.9% | 18.3% | 12.1% | Students rated this the most effective |\n| Spaced | 75.0% | 64.2% | 55.8% | 49.0% | 44.7% | Students rated this the least effective |\n\n\`\`\`ts\nexport const nextInterval = (stability: number, desiredRetention: number, maximumInterval: number, enableFuzz: boolean): number => Math.min(maximumInterval, Math.round((stability / FACTOR) * (desiredRetention ** (1 / DECAY) - 1)));\n\`\`\`\n\n$$\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V \\quad\\text{where}\\quad \\text{MultiHead}(Q, K, V) = \\text{Concat}(\\text{head}_1, \\ldots, \\text{head}_h)W^O$$\n\nA link: https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved\n\n- One\n  - Two\n    - Three\n      - Four levels down, where the line has little room left and still has to say something worth reading\n\n> ${PARA}\n` });
for (let i = 0; i < 60; i++) await source({ title: ["Notes", "Gradient descent, step by step", "Why does regularisation work?", "Lecture"][i % 4] + ` ${i + 1}`, body: text("x", 1 + (i % 5)), days: 5 + i * 4, skills: [BUSY], status: (["done", "reading", "inbox"] as const)[i % 3], author: i % 2 ? "Ana Ruiz" : undefined });

const long2000 = Array.from({ length: 11 }, () => PARA).join(" ");
addHighlight(paper, { exact: "The gap feels wasteful, because the second try is harder", intent: "keep", note: long2000 }, lib);
addHighlight(dense, { exact: "that effort is what makes the memory last", intent: "question", note: "?" }, lib);
addHighlight(letter, { exact: "One line.", intent: "apply", note: "Next time I plan a week of classes, I'll put the same three questions at the start of Monday, Wednesday and the Monday after" }, lib);
for (let i = 1; i <= 9; i++) addHighlight(paper, { exact: `In part ${i}, practice spread over days is remembered longer`.replace("practice spread", "practice spread"), intent: i % 2 ? "keep" : "card" }, lib);
for (let c = 0; c < 40; c++) addHighlight(book, { exact: PARA.split(". ")[c % 2]!, intent: (["keep", "card", "question"] as const)[c % 3]!, start: book.body.indexOf(PARA, Math.floor((c / 40) * book.body.length)) }, lib);

const put = (path: string, words: string) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, words));
put(join(paper.dir, "notes.md"), `## What I take from it\n\n${long2000}\n\n- [ ] ${PARA}\n- [x] Ask Aleksandra\n`);
put(skillNotesPath(lib, LONG), `## ${PAPER}\n\n${PARA}\n\n| a | b |\n| --- | --- |\n| ${PARA} | 1 |\n`);

const LONGQ = "A colleague says their team should replace its yearly two-day safety course with a ten-minute quiz every Monday, because “people forget it all anyway”. Using what the trial found about spacing, retrieval difficulty and the twelve-month follow-up, explain which part of that claim the evidence supports, which part it doesn't, and what you would want to measure before you agreed to the change.";
const RUBRIC = ["Says spacing helps most after a delay, not at once", "Says the harder second try is part of why it works, and that learners rate it as less effective while it is working better", "Names something the trial did not test: a safety course, working adults, or a quiz with no teaching before it", "Proposes a measure taken months later, not a score on the day", "Keeps the claim to undergraduates in engineering"];
const cards = [
  exercise(paper.meta.id, [LONG, BUSY, C], LONGQ, long2000, RUBRIC),
  exercise(paper.meta.id, [LONG], "n?", "12"),
  exercise(dense.meta.id, [BUSY], "Write the scaled dot-product attention formula: $\\text{Attention}(Q, K, V) =$ ?", "$\\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$"),
  exercise(dense.meta.id, [BUSY], "What does `nextInterval(stability, desiredRetention, maximumInterval, enableFuzz)` return when `stability` is larger than `maximumInterval`?", "`maximumInterval`"),
  exercise(dense.meta.id, [BUSY], "Which condition did the students in the multi-site trial rate as the most effective one?", "Massed practice, though it left them with 12.1% after twelve months against 44.7% for spaced practice, a difference they did not predict when they were asked"),
  exercise(letter.meta.id, [C], "Q", "A"),
  exercise(book.meta.id, [VIET], "“Đặng Thị Ngọc Hân” nghĩa là gì, và ẩn dụ nào được dùng?", "Ngọc Hân: viên ngọc quý"),
];
for (let i = 0; i < 240; i++) cards.push(exercise(book.meta.id, [i % 9 ? BUSY : LONG], `What does chapter ${i + 1} argue about practice?`, "That spreading it over days makes it last."));
for (const [i, c] of cards.entries()) await recordReview(lib, c.meta.id, { rating: 3, confidence: 2, now: ago(30 + (i % 50)) });
console.log(`seeded worst ${root}: skill with nothing in it ${EMPTY}`);
