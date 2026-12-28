// Seeds the month library: bun seed-month.ts <root>. The demo library (seed-demo.ts) with a real month of use on
// one skill, Teaching, on top: what a screen looks like once someone has lived in it. Nine sources added, read,
// marked and recalled; the exercises that came of them reviewed on the days they fell due; a skill note with
// three hard diagrams; a try at every stage from an idea to "it's mine"; questions open, half answered, answered
// from one source and from several; two Digs and the note's parts written from memory.
// Everything goes through core as the app would, each thing on its own day (the clock is moved, not the files).
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  addHighlight, addSnippet, addTry, answerQuestion, createItem, digIdeas, findItem, linkUrl, listItems, markTried, matchQuestion, planTry,
  readAnnotations, recordReview, reviseDig, setDiagram, setNotes, setRecall, setSkillLook, startDig, startSession, endSession, updateItemMeta, writeCardMeta, writeNewCard,
} from "../../../../packages/core/src/index.ts";
import { keepPartRecall, noteParts } from "../../../../packages/core/src/parts.ts";
import { fourRuns, howItGetsIn, howMuchToShow } from "./month-diagrams.ts";
import { picture } from "./month-covers.ts";
import { MONTH } from "./month-sources.ts";

const root = process.argv[2];
if (!root) throw new Error("usage: bun seed-month.ts <root>");
const demo = spawnSync("bun", [join(import.meta.dir, "seed-demo.ts"), root], { stdio: "inherit" });
if (demo.status) process.exit(demo.status);
const lib = { root }, skill = "teaching";

// The clock each step runs on: `day` days ago at `hour`, his time. Never later than now.
const DAY = 86400_000, Real = Date, now = Real.now();
let shift = 0;
globalThis.Date = class extends Real {
  constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(Real.now() + shift); }
  static override now() { return Real.now() + shift; }
} as unknown as DateConstructor;
const on = (day: number, hour = 8) => {
  const d = new Real(now - day * DAY);
  d.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0);
  shift = Math.min(d.getTime(), now - 60_000 * (24 - hour)) - Real.now();
};
const ai = (prompt: string) => ({ vendor: "claude", model: "demo", prompt_version: `${prompt}@demo` });

await setSkillLook(lib, skill, { goal: "Teach a 20-minute lesson a beginner can repeat back a week later", priority: "P1" });

// ---------- What he read ----------
const ids: Record<string, string> = {}, cards: { id: string; made: number }[] = [];
for (const s of MONTH) {
  on(s.day, 7.5);
  const item = await createItem(lib, { type: s.type, title: s.title, author: s.author, body: s.body, skills: [skill] });
  ids[s.id] = item.meta.id;
  writeFileSync(join(item.dir, "thumbnail.svg"), picture(s.pic).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '));
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, prequestions: s.prequestions.map((q) => ({ q })), enriched_at: new Date().toISOString(), ai: ai("enrich") }));
  const read = s.done ?? (s.place ? Math.max(1, s.day - 2) : null);
  if (read === null) continue;
  on(read, 8);
  for (const exact of s.keeps ?? []) addHighlight(item, { exact, intent: "keep" });
  for (const k of s.keys ?? []) {
    const mark = addHighlight(item, { exact: k.line, intent: "card" });
    const card = writeNewCard(lib, { kind: k.explain ? "prompt" : "card", content_type: k.explain ? "concept" : "fact", item: item.meta.id, skills: [skill], topics: [], question: k.q, answer: k.line, rubric: k.explain ?? [], annotation: mark.id });
    writeCardMeta(card, { ...card.meta, created: new Date().toISOString() });
    cards.push({ id: card.meta.id, made: read });
  }
  if (s.recall) await setRecall(lib, item.meta.id, s.recall);
  await updateItemMeta(lib, item.meta.id, (m) => ({ ...m, status: s.done === undefined ? "reading" : "done", opened_at: new Date().toISOString(), ...(s.done !== undefined && { finished_at: new Date().toISOString() }), ...(s.place && { reached: Math.floor(s.body.length * s.place) }) }));
}
const byTitle = (t: string) => listItems(lib).find((i) => i.meta.title === t)!;
const src = (id: string) => findItem(lib, ids[id]!);
const link = (id: string, words = src(id).meta.title) => `[${words}](${linkUrl({ kind: "item", id: ids[id]! })})`;

// ---------- Reviews, on the days they fell due ----------
const due = cards.map((c, i) => ({ ...c, next: c.made - 1, n: i })), missed = new Set([4, 9]);
for (let day = 31; day >= 1; day--) {
  if ([27, 19, 12, 7].includes(day)) continue; // days he didn't open it
  const today = due.filter((c) => c.next >= day);
  if (!today.length) continue;
  on(day, 7);
  const session = await startSession(lib, new Date());
  for (const [i, c] of today.entries()) {
    on(day, 7 + (i + 1) * 0.03);
    const miss = missed.delete(c.n);
    const r = await recordReview(lib, c.id, { rating: miss ? 1 : 3, confidence: miss ? 3 : 2, now: new Date(), elapsed_ms: 38_000, session: session.id });
    c.next = day - Math.max(1, Math.round((Date.parse(r.due_next) - Date.now()) / DAY));
  }
  on(day, 7.4);
  await endSession(lib, new Date());
}

// ---------- Tries, from an idea to his own ----------
const round = async (id: string, day: number, reflection: string, next?: string) => {
  on(day, 17);
  await markTried(lib, id, next ? { reflection, next } : { reflection, again: true });
};
const mark = async (from: string, exact: string, day: number, plan: { plan: string; when?: string; obstacle?: string }, pick = false) => {
  on(day, 8.5);
  const a = addHighlight(src(from), { exact, intent: "apply", note: plan.plan });
  if (plan.when || plan.obstacle || pick) await planTry(lib, a.id, { when: plan.when, obstacle: plan.obstacle, ...(pick && { pick: true }) });
  return a.id;
};
// Mine: used in three different rooms, and now simply how he teaches.
const gap = await mark("guess", "Pick a question about half the room could get partly right.", 31, { plan: "Ask one question they can't answer yet, before I explain anything", when: "When I open Thursday's workshop" }, true);
await round(gap, 28, "Asked something nobody could even start on. Silence, then someone made a joke. Too hard.", "Ask one about half of them could get partly right");
await round(gap, 21, "Six guesses, two nearly right. They leaned in when I gave the answer.", "Same, and write their guesses on the board");
await planTry(lib, gap, { when: "When I open the onboarding call" });
await round(gap, 14, "Worked on a call too. I typed their guesses into the chat and came back to them at the end.");
on(14, 17.5);
await markTried(lib, gap, { reflection: "I do this without thinking about it now. I plan the question before the slides." });
// Trying now: twice used, the plan sharper each time.
const fade = await mark("fade", "Starting from the end is what makes it safe: they reach the blank with everything they need already on the page.", 18, { plan: "Leave the last step of the second example blank", when: "When I show the budget example on Thursday", obstacle: "If someone shouts the answer, I'll ask them to write it down first" }, true);
await round(fade, 14, "Most of them finished it. Two stared at the page because my first example skipped a step.", "Say every step out loud in the first example, then blank the last one");
await round(fade, 7, "Eleven of fourteen filled it in without looking up. I should have taken another step away.", "Blank the last two steps in the third example");
await planTry(lib, fade, { when: "When I run the budget lesson on Thursday", pick: true });
// Used once.
const three = await mark("exit", "Read three aloud without names: one that has it, one that nearly has it, and one with the mistake you expected.", 14, { plan: "Read three lines aloud before I explain anything again", when: "When the last ten minutes start" });
await round(three, 7, "Good, but I read four and ran over by five minutes.", "Pick the three while they are still writing");
// Planned, never used.
await mark("wait", "The second pause tells the student to keep going.", 26, { plan: "Count to three after they answer, before I say anything", when: "When someone gives a short answer", obstacle: "If I want to jump in, I'll look at my notes" });
// Only an idea: no moment yet.
await mark("slots", "Say the new word only after they have met the thing.", 22, { plan: "Take the word \"accrual\" off the first slide" });
on(5, 12);
await addTry(lib, { skill, plan: "Record one lesson and time how long I talk" });

// ---------- Questions ----------
const ask = async (day: number, text: string, from?: { id: string; exact: string }) => {
  on(day, 9);
  return from ? addHighlight(src(from.id), { exact: from.exact, intent: "question", note: text }).id : (await addSnippet(lib, { text, intent: "question", skills: [skill] })).annotation.id;
};
const say = async (q: string, day: number, text: string, item?: string, quote?: string, end: { done?: boolean; card?: boolean } = {}) => { on(day, 9.5); await answerQuestion(lib, q, { text, item: item && ids[item], quote, ...end }); };
// Answered from three sources and two lessons of his own: the last piece is the answer in one breath.
const q1 = await ask(30, "How do I know they learned it, and didn't just nod?");
await say(q1, 26, "Hands up tells me who is brave. If I wait three seconds I hear from people who usually say nothing.", "wait", "When teachers waited three seconds or more, answers got longer, more students offered one, and \"I don't know\" became rarer.");
await say(q1, 18, "Watch who fills the blank step without looking up. That is learning I can see from the front.", "fade", "When most of the room fills the last step without looking up, take away another.");
await say(q1, 14, "One written line from everyone, then read three back. It catches the ones who nod.", "exit", "An answer nobody reads is a test. An answer you read back is teaching.");
await say(q1, 7, "Not from their faces. I give everyone something to finish or write, look at all of it, and ask the same question a week later. If they can still answer, they learned it.", undefined, undefined, { done: true, card: true });
// Answered from one source.
const q2 = await ask(31, "Should I give the answer before or after they try?", { id: "guess", exact: "Then give the answer soon, while they still care." });
await say(q2, 31, "After. A wrong guess costs nothing if the right answer follows straight away.", "guess", "Then give the answer soon, while they still care.", { done: true });
// Half answered, with two sources that may finish it.
const q3 = await ask(26, "How long should I let a silence run before I step in?", { id: "wait", exact: "Three seconds feels much longer to the person standing up." });
await say(q3, 24, "At least three seconds. Past that, more people answer, and different ones.", "wait", "When teachers waited three seconds or more, answers got longer, more students offered one, and \"I don't know\" became rarer.");
await say(q3, 13, "In my own lesson ten seconds was fine because they were writing. Without writing it felt like a punishment.");
on(3, 8);
const quote = (id: string, words: string) => ({ quote: words, start: src(id).body.indexOf(words) });
await matchQuestion(lib, ids.silence!, q3, quote("silence", "A silence after a hard question can run ten seconds before it costs you anything, if people have something to do in it."));
await matchQuestion(lib, ids.cold!, q3, quote("cold", "Then ask the question first, wait, and say the name last."));
// Open, one source waiting.
const q4 = await ask(8, "What do I do when one student answers everything?");
on(6, 8);
await matchQuestion(lib, ids.cold!, q4, quote("cold", "Thank them, and tell them privately that you will come to them last."));
await matchQuestion(lib, ids.silence!, q4, quote("silence", "In rows, most of the talking comes from the front and centre."));
// Open, nothing on it yet; one asked years ago in the demo library stays as it was.
await ask(2, "Does any of this still work when the class is on video?");
for (const i of listItems(lib)) if (i.meta.title === "Feedback that lands") { on(9, 9); await matchQuestion(lib, ids.critique!, readAnnotations(i).find((a) => a.intent === "question")!.id, quote("critique", "End with one next move, small enough to try before the next critique.")); }

// ---------- The skill note ----------
on(6, 20);
const NOTE = `People learn from what they do with an idea, not from how well I said it. So a lesson is a plan for what *they* do every few minutes.

## How an explanation gets in

They can hold about four new things at once. Everything I say or show has to fit through that, and it only stays if it joins something they already know. Most of my mistakes are me filling the slots with words.

![How an explanation gets in](diagrams/how-it-gets-in.excalidraw)

- Cut what I can't draw. Say the new word after they've met the thing (${link("slots", "Teaching within four slots")})
- Start from something they already do, then change one part of it
- The week after matters more than the day itself

## Open with a gap

Ask before I tell. A question they can't answer yet gives the answer somewhere to land, even when every guess is wrong (${link("guess", "Prequestions")}).

- Pick one that half the room gets partly right. Too hard and they stop trying
- Write their guesses up, then come back to them at the end
- It only helps the thing I asked about, so ask about the main idea

## Show one, then hand it over

Do the first example out loud, all of it. Then take steps away from the end, one at a time (${link("fade", "Fading")}). I watch the blanks, not the clock.

![How much of the example to show](diagrams/how-much-to-show.excalidraw)

The trap is helping too long. The same example that saves a beginner slows down someone who has got it.

## Check it landed

"Any questions?" finds out who is brave. Everyone writes one line, I read three of them back: one right, one nearly, one with the mistake I expected (${link("exit", "One line before they leave")}).

| They write | It means | Next lesson opens with |
| --- | --- | --- |
| The idea in their own words | They have it | A harder case |
| The right words, no reason | Nearly | The same question, new example |
| The title of the lesson | They were being polite | The first example again |

## Feedback

Say what the piece is trying to do, then one next move. Praise about the person takes attention off the work.

- Wait three seconds after they answer. They usually keep going (${link("wait", "Wait time")})

## My twenty-minute lesson

The same budget lesson, four times. A week later I asked each group to explain it back.

![The same lesson, four times](diagrams/four-runs.excalidraw)

What moved it was less of me talking. The biggest jump came from making them finish the example, not from a better explanation.
`;
await setDiagram(lib, { skill }, "how-it-gets-in", howItGetsIn());
await setDiagram(lib, { skill }, "how-much-to-show", howMuchToShow());
await setDiagram(lib, { skill }, "four-runs", fourRuns());
await setNotes(lib, { skill }, NOTE);

// ---------- Written from memory ----------
const parts = noteParts(NOTE);
const recall = (day: number, part: string, text: string, came: number[], left: number[]) => {
  on(day, 20.5);
  const p = parts.find((x) => x.heading === part)!;
  keepPartRecall(lib, skill, { part, text, lines: p.lines, came, left_out: left, ai: ai("part-recall") }, new Date());
};
recall(20, "Open with a gap", "Ask first. A wrong guess still helps because the answer has somewhere to go. Not too hard.", [0, 1], [3]);
recall(5, "Open with a gap", "Ask before telling, about the main idea, something half of them can partly get. Put the guesses up and come back to them.", [0, 1, 2, 3], []);
recall(4, "Show one, then hand it over", "Whole example first, then blank the last step, then two.", [0], [1]);
for (const [day, own, nudge, text] of [
  [32, 3, 1, "A lesson has to have one idea. I explain it, show an example and ask if there are questions. Recall helps them keep it."],
  [16, 9, 3, "Open with a question they can't answer yet. They can hold about four things, so I cut everything else. Show one example all the way through, then leave the last step for them. Everyone writes one line at the end and I read three. Ask again a week later, because pulling it back out is what makes it last."],
] as const) {
  on(day, 21);
  const dig = await startDig(lib, skill, text, new Date());
  on(day, 21.2);
  await reviseDig(lib, skill, dig.id, (d) => ({ ...d, ideas: d.ideas.map((i, n) => ({ ...i, state: n < own ? "own" : n < own + nudge ? "nudge" : "missed" })), done_at: new Date().toISOString(), ask_ai: ai("dig"), ai: ai("dig") }));
}
await updateItemMeta(lib, byTitle("Live coding in class").meta.id, (m) => ({ ...m, status: "reading", opened_at: new Real(now - 4 * DAY).toISOString() }));

// Pictures as pixels, as an import leaves them: the iPhone's copy of the library carries no SVG.
const browser = await chromium.launch({ executablePath: process.env.ORE_CHROMIUM }), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
for (const i of listItems(lib)) {
  const at = join(i.dir, "thumbnail.svg");
  if (!existsSync(at)) continue; // a question or a try he typed has none
  await page.setContent(`<style>*{margin:0}svg{width:640px;height:360px;display:block}</style>${await Bun.file(at).text()}`);
  await page.screenshot({ path: join(i.dir, "thumbnail.jpg"), type: "jpeg", quality: 86 });
  rmSync(at);
}
await browser.close();
console.log(`month: ${MONTH.length} sources, ${cards.length} exercises, ${digIdeas(lib, skill).length} ideas in ${root}`);
