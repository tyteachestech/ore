import { describe, expect, test } from "bun:test";
import { archiveSkill } from "../src/skills.ts";
import { addHighlight, findAnnotation, isQuestionOnly, readAnnotations, reviseAnnotation } from "../src/annotations.ts";
import { pendingHighlights } from "../src/ai/enrich.ts";
import { listCards, writeNewCard } from "../src/cards.ts";
import { addText } from "../src/ingest/index.ts";
import { findItem } from "../src/items.ts";
import { paths } from "../src/library.ts";
import { PLAN_CHANGED, USE_CHANGED } from "../src/marks.ts";
import { withLock } from "../src/lock.ts";
import { addTry, listTries, markTried, planTry, reflections, tryingNow, useCount } from "../src/tries.ts";
import { tempLibrary } from "./helpers.ts";

const ARTICLE = "# Openings\n\nOpen on the moment of change, then rewind to how we got there.\n\nKeep the rest.\n";

describe("tries: Apply highlights checked off with how it went (D127)", () => {
  test("listed under the source's skills, to try first; checking off records how it went", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const other = await addText(lib, "# Elsewhere\n\nA different skill.\n", { skills: ["ai"] });
    const it = findItem(lib, src.meta.id);
    const a = addHighlight(it, { exact: "Open on the moment of change", intent: "apply", note: "My next video's cold open" });
    const b = addHighlight(it, { exact: "Keep the rest.", intent: "apply" });
    addHighlight(findItem(lib, other.meta.id), { exact: "A different skill.", intent: "apply" });
    addHighlight(it, { exact: "rewind to how we got there", intent: "keep" });

    expect(listTries(lib, { skill: "storytelling" }).map((t) => [t.id, t.status, t.item_title])).toEqual([[b.id, "open", "Openings"], [a.id, "open", "Openings"]]);
    expect(listTries(lib).find((t) => t.id === a.id)?.passage_note).toBeUndefined(); // its note is the plan, shown as the plan
    const { tried, card } = await markTried(lib, a.id, { reflection: "  Hooked better; the rewind ran long.  " });
    expect(tried).toMatchObject({ status: "done", reflection: "Hooked better; the rewind ran long.", note: "My next video's cold open" });
    expect(card).toBe(true);
    expect(listTries(lib, { skill: "storytelling" }).map((t) => t.id)).toEqual([b.id, a.id]);
    expect(listTries(lib).length).toBe(3);
  });

  test("only a try checked off with a reflection waits for a card; Undo puts it back and drops the reflection", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply" });
    const pending = () => pendingHighlights(findItem(lib, src.meta.id), []).map((x) => x.id);
    expect(pending()).toEqual([]);
    expect((await markTried(lib, a.id, {})).card).toBe(false);
    expect(pending()).toEqual([]);
    await markTried(lib, a.id, { undo: true });
    expect(findAnnotation(lib, a.id).annotation.status).toBe("open");
    await markTried(lib, a.id, { reflection: "It worked." });
    expect(pending()).toEqual([a.id]);
    await markTried(lib, a.id, { undo: true });
    expect(findAnnotation(lib, a.id).annotation).toMatchObject({ status: "open" });
    expect(findAnnotation(lib, a.id).annotation.reflection).toBeUndefined();
    expect(pending()).toEqual([]);
  });

  test("a highlight of another type is not a try", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE);
    const k = addHighlight(findItem(lib, src.meta.id), { exact: "Keep the rest.", intent: "keep" });
    await expect(markTried(lib, k.id, { reflection: "x" })).rejects.toThrow(/not a try/);
  });

  test("Next time I'll… closes the round and opens the try again with the new plan; one highlight per idea (D148)", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const it = findItem(lib, src.meta.id);
    const a = addHighlight(it, { exact: "Open on the moment of change", intent: "apply", note: "My next video's cold open" });
    const pending = () => pendingHighlights(findItem(lib, src.meta.id), []).map((x) => x.id);

    const { tried, card } = await markTried(lib, a.id, { reflection: "Hooked better; the rewind ran long.", next: "  Cut the rewind to one line  " });
    expect(card).toBe(true);
    expect(tried).toMatchObject({ status: "open", note: "Cut the rewind to one line", uses: [{ plan: "My next video's cold open", reflection: "Hooked better; the rewind ran long." }] });
    expect(tried.reflection).toBeUndefined();
    // Still the same highlight: the reader paints the passage once, and the record of use is one idea.
    expect(readAnnotations(findItem(lib, src.meta.id)).filter((x) => x.intent === "apply").map((x) => x.id)).toEqual([a.id]);
    // The round he wrote up still gets its card, and the card asks after every round's lesson.
    expect(pending()).toEqual([a.id]);
    expect(reflections(tried)).toEqual(["Hooked better; the rewind ran long."]);

    // The second round: checked off, written up, re-planned again.
    await markTried(lib, a.id, { reflection: "One line was enough." });
    const third = (await markTried(lib, a.id, { reflection: "One line was enough.", next: "Try it on the podcast intro" })).tried;
    expect(third.uses?.map((u) => u.plan)).toEqual(["My next video's cold open", "Cut the rewind to one line"]);
    expect(reflections(third)).toEqual(["Hooked better; the rewind ran long.", "One line was enough."]);

    // One step back: the re-plan is undone, the last round is tried again as it was; another step back puts it to try.
    const back = (await markTried(lib, a.id, { undo: true })).tried;
    expect(back).toMatchObject({ status: "done", note: "Cut the rewind to one line", reflection: "One line was enough." });
    expect(back.uses?.length).toBe(1);
    const open = (await markTried(lib, a.id, { undo: true })).tried;
    expect(open).toMatchObject({ status: "open", note: "Cut the rewind to one line" });
    expect(open.reflection).toBeUndefined();
    expect(open.uses?.length).toBe(1);
  });
});

describe("tries: rounds without a write-up, and one card per idea (D148)", () => {
  test("Next time I'll… written over a plan that was changed elsewhere since is refused, and nothing is written", async () => {
    const lib = await tempLibrary();
    const { tried: t } = await addTry(lib, { skill: "storytelling", plan: "Open cold" });
    await planTry(lib, t.id, { plan: "Open on the ending" }); // the other device
    await expect(markTried(lib, t.id, { reflection: "It worked", next: "Shorter", ifPlan: "Open cold" })).rejects.toThrow(/plan changed/);
    expect(findAnnotation(lib, t.id).annotation).toMatchObject({ note: "Open on the ending" });
    expect(findAnnotation(lib, t.id).annotation.uses ?? []).toEqual([]);
    expect((await markTried(lib, t.id, { next: "Shorter", ifPlan: "Open on the ending" })).tried.note).toBe("Shorter");
  });

  test("Next time I'll… with nothing on how it went keeps the round with its plan only, and no card waits; one step back makes it tried as it was", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "Cold open" });
    const pending = () => pendingHighlights(findItem(lib, src.meta.id), []).map((x) => x.id);
    const { tried, card } = await markTried(lib, a.id, { next: "Open on the ending instead" });
    expect(card).toBe(false);
    expect(tried).toMatchObject({ status: "open", note: "Open on the ending instead", uses: [{ plan: "Cold open" }] });
    expect(tried.uses![0]!.reflection).toBeUndefined();
    expect(reflections(tried)).toEqual([]);
    expect(pending()).toEqual([]);
    expect(listTries(lib).map((t) => [t.id, t.status])).toEqual([[a.id, "open"]]);
    const back = (await markTried(lib, a.id, { undo: true })).tried;
    expect(back).toMatchObject({ status: "done", note: "Cold open" });
    expect(back.reflection).toBeUndefined();
    expect(back.uses).toEqual([]);
    // A try never tried has nothing to step back to: it stays to try.
    const b = addHighlight(findItem(lib, src.meta.id), { exact: "Keep the rest.", intent: "apply" });
    expect((await markTried(lib, b.id, { undo: true })).tried).toMatchObject({ status: "open" });
  });

  test("an idea gets one card however many rounds it goes: a second write-up after the card is drafted asks for no other", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "Cold open" });
    await markTried(lib, a.id, { reflection: "Hooked better.", next: "Shorter" });
    const cards = () => listCards(lib);
    expect(pendingHighlights(findItem(lib, src.meta.id), cards()).map((x) => x.id)).toEqual([a.id]);
    writeNewCard(lib, { kind: "prompt", item: src.meta.id, annotation: a.id, skills: ["storytelling"], topics: ["openings"], content_type: "procedure", question: "Cold open?", answer: "Hook first.", rubric: ["hook"] });
    expect(pendingHighlights(findItem(lib, src.meta.id), cards())).toEqual([]);
    const { tried, card } = await markTried(lib, a.id, { reflection: "Shorter worked.", next: "Podcast too" });
    expect(card).toBe(true); // the CLI starts an enrich, which then finds nothing new to draft for this idea
    expect(reflections(tried)).toEqual(["Hooked better.", "Shorter worked."]);
    expect(pendingHighlights(findItem(lib, src.meta.id), cards())).toEqual([]);
  });
});

describe("the Forge: one try at a time, a plan with its cue, tries with no passage (D322)", () => {
  test("Undo restores just the pick it changed and leaves newer edits and picks alone", async () => {
    const lib = await tempLibrary();
    const { tried: t } = await addTry(lib, { skill: "storytelling", plan: "Draft a new ending" });
    const before = await planTry(lib, t.id, { pick: true });
    const again = await planTry(lib, t.id, { pick: true });
    await planTry(lib, t.id, { when: "After lunch" });
    const restore = () => planTry(lib, t.id, { undoPick: again.undoPick });
    expect((await restore()).tried).toMatchObject({ picked: before.tried.picked, when: "After lunch" });
    expect((await planTry(lib, t.id, { undoPick: before.undoPick })).tried.picked).toBeUndefined();
    const later = await planTry(lib, t.id, { pick: true });
    await expect(restore()).rejects.toThrow(/changed/);
    await expect(planTry(lib, t.id, { undoPick: later.tried.picked + "/invalid" })).rejects.toThrow(/invalid/);
    expect(findAnnotation(lib, t.id).annotation.picked).toBe(later.tried.picked);
  });

  test("one open try of a skill is active: the first he marked, then the one he picked last; a try that is his can't be picked", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const it = findItem(lib, src.meta.id);
    const a = addHighlight(it, { exact: "Open on the moment of change", intent: "apply" });
    const b = addHighlight(it, { exact: "Keep the rest.", intent: "apply" });
    const active = () => listTries(lib, { skill: "storytelling" }).filter((t) => t.active).map((t) => t.id);
    expect(active()).toEqual([a.id]);
    await planTry(lib, b.id, { pick: true });
    expect(active()).toEqual([b.id]);
    await planTry(lib, a.id, { pick: true });
    expect(active()).toEqual([a.id]);
    await markTried(lib, a.id, { reflection: "Mine now." });
    expect(active()).toEqual([b.id]);
    await expect(planTry(lib, a.id, { pick: true })).rejects.toThrow(/already yours/);
    expect(listTries(lib).some((t) => t.active)).toBe(false);
  });

  test("a plan is When, I'll and If; an empty field clears it; the passage's section comes with the try", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply" });
    await planTry(lib, a.id, { plan: " cold open first ", when: "I outline a video", obstacle: "short on time, then one line" });
    const [t] = listTries(lib, { skill: "storytelling" });
    expect(t).toMatchObject({ note: "cold open first", when: "I outline a video", obstacle: "short on time, then one line", section: "Openings" });
    // A `#` line in a code block above the passage is a comment there, never its section.
    const code = await addText(lib, "# Shell\n\n```sh\n# install first\nmake\n```\n\nRun it twice to be sure.\n", { skills: ["storytelling"] });
    const c = addHighlight(findItem(lib, code.meta.id), { exact: "Run it twice to be sure.", intent: "apply" });
    expect(listTries(lib, { skill: "storytelling" }).find((x) => x.id === c.id)?.section).toBe("Shell");
    await planTry(lib, a.id, { when: "", obstacle: " " });
    const again = findAnnotation(lib, a.id).annotation;
    expect([again.note, again.when, again.obstacle]).toEqual(["cold open first", undefined, undefined]);
  });

  test("uses count the rounds he closed and the last one once it is his", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "cold open" });
    const count = () => useCount(findAnnotation(lib, a.id).annotation);
    expect(count()).toBe(0);
    await markTried(lib, a.id, { reflection: "ok", next: "cold open" });
    await markTried(lib, a.id, { reflection: "better", again: true });
    expect(findAnnotation(lib, a.id).annotation).toMatchObject({ status: "open", note: "cold open", uses: [{ reflection: "ok" }, { plan: "cold open", reflection: "better" }] });
    expect(count()).toBe(2);
    await markTried(lib, a.id, { reflection: "easy" });
    expect(count()).toBe(3);
    // The day it became his stays when its plan is edited later.
    const at = findAnnotation(lib, a.id).annotation.done_at;
    expect(at).toBeDefined();
    await planTry(lib, a.id, { when: "first thing" });
    expect(findAnnotation(lib, a.id).annotation.done_at).toBe(at);
    await markTried(lib, a.id, { undo: true });
    expect(findAnnotation(lib, a.id).annotation.done_at).toBeUndefined();
  });

  test("a try typed in the Forge has no passage, is listed in its skill and stays out of the source lists", async () => {
    const lib = await tempLibrary();
    const { tried, item } = await addTry(lib, { skill: "storytelling", plan: " Read the script out loud ", when: "a draft is done" });
    expect(tried).toMatchObject({ intent: "apply", point: true, note: "Read the script out loud", when: "a draft is done", status: "open" });
    expect(listTries(lib, { skill: "storytelling" }).map((t) => [t.id, t.active, t.section])).toEqual([[tried.id, true, undefined]]);
    expect(isQuestionOnly(findItem(lib, item.meta.id))).toBe(true);
    expect(tried.rev).toBe(1); // written whole in one go: never a plain snippet for a moment
    await expect(addTry(lib, { skill: "storytelling", plan: "  " })).rejects.toThrow(/needs what/);
    await expect(planTry(lib, tried.id, { plan: "" })).rejects.toThrow(/needs what/);
  });
});

describe("the rest of the apply loop: each use keeps its moment, and what he is trying now across skills (D324)", () => {
  test("a round closed with Again keeps the moment it was used in, so a new cue for the next use leaves the record as it was", async () => {
    const lib = await tempLibrary();
    const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
    const a = addHighlight(findItem(lib, src.meta.id), { exact: "Open on the moment of change", intent: "apply", note: "Cold open first" });
    await planTry(lib, a.id, { when: "outlining a video" });
    await markTried(lib, a.id, { reflection: "Hooked better.", again: true });
    await planTry(lib, a.id, { when: "writing a newsletter" });
    await markTried(lib, a.id, { again: true });
    const t = listTries(lib, { skill: "storytelling" })[0]!;
    expect(t.uses!.map((u) => [u.when, u.reflection])).toEqual([["outlining a video", "Hooked better."], ["writing a newsletter", undefined]]);
    expect(t.when).toBe("writing a newsletter");
  });

  test("trying now lists each skill's one active try, once, and none for a skill whose tries are all his", async () => {
    const lib = await tempLibrary();
    const both = await addText(lib, ARTICLE, { skills: ["storytelling", "ai"] });
    const a = addHighlight(findItem(lib, both.meta.id), { exact: "Open on the moment of change", intent: "apply" });
    const b = addHighlight(findItem(lib, both.meta.id), { exact: "Keep the rest.", intent: "apply" });
    expect(tryingNow(lib).map((t) => t.id)).toEqual([a.id]);
    await planTry(lib, b.id, { pick: true });
    expect(tryingNow(lib).map((t) => t.id)).toEqual([b.id]);
    await markTried(lib, a.id, {});
    await markTried(lib, b.id, {});
    expect(tryingNow(lib)).toEqual([]);
  });
});

// F2023
test("a plan edit compares only the lines it changes after taking the write lock", async () => {
  const lib = await tempLibrary();
  const { tried, item } = await addTry(lib, { skill: "learning", plan: "Outline", when: "Tuesday" });
  let pending!: ReturnType<typeof planTry>;
  await withLock(paths.lock(lib), () => {
    pending = planTry(lib, tried.id, { plan: "Draft", when: "Friday", ifFields: { plan: "Outline", when: "Tuesday" } });
    reviseAnnotation(item, tried, { note: "Draw the scene" }, "apply");
  });
  await expect(pending).rejects.toThrow(/plan changed/);
  expect(listTries(lib)[0]).toMatchObject({ note: "Draw the scene", when: "Tuesday", rev: 2 });
  await planTry(lib, tried.id, { when: "", ifFields: { when: "Tuesday" } });
  await planTry(lib, tried.id, { obstacle: "No paper", ifFields: { obstacle: "" } });
  await expect(planTry(lib, tried.id, { obstacle: "No pen", ifFields: { obstacle: "" } })).rejects.toThrow(/plan changed/);
  await expect(planTry(lib, tried.id, { when: "Friday", ifFields: { when: "Tuesday" } })).rejects.toThrow(/plan changed/);
  expect(listTries(lib)[0]).toMatchObject({ note: "Draw the scene", obstacle: "No paper", rev: 4 });
  expect(listTries(lib)[0]?.when).toBeUndefined();
});

test("a rehearsal cannot rewrite a plan completed elsewhere even when its words still match", async () => {
  const lib = await tempLibrary();
  const { tried } = await addTry(lib, { skill: "learning", plan: "Sketch a diagram" });
  await markTried(lib, tried.id, { reflection: "The drawing helped." });
  const edit = { plan: "Write an essay", ifFields: { plan: "Sketch a diagram", status: "open" as const } };
  await expect(planTry(lib, tried.id, edit)).rejects.toThrow(/plan changed/);
  expect(listTries(lib)[0]).toMatchObject({ status: "done", note: "Sketch a diagram", reflection: "The drawing helped." });
  await markTried(lib, tried.id, { undo: true });
  expect((await planTry(lib, tried.id, edit)).tried.note).toBe("Write an essay");
});

test("Trying now links a shared plan to a visible skill and a typed plan directly to its Forge", async () => {
  const lib = await tempLibrary();
  const src = await addText(lib, ARTICLE, { skills: ["ai", "teaching"] });
  const a = addHighlight(findItem(lib, src.meta.id), { exact: "Keep the rest.", intent: "apply" });
  const { tried } = await addTry(lib, { skill: "learning", plan: "Draw it" });
  await archiveSkill(lib, "ai", true);
  const now = tryingNow(lib);
  expect(now.find((t) => t.id === a.id)?.activeSkill).toBe("teaching");
  expect(now.find((t) => t.id === tried.id)?.activeSkill).toBe("learning");
  await archiveSkill(lib, "teaching", true);
  expect(tryingNow(lib).map((t) => t.id).sort()).toEqual([tried.id, a.id].sort()); // Review still sees archived-only plans
});

test("a saved use can become part of how he works and reopen without inventing another use", async () => {
  const lib = await tempLibrary();
  const source = await addText(lib, ARTICLE, { skills: ["storytelling"] });
  const item = findItem(lib, source.meta.id);
  const a = addHighlight(item, { exact: "Open on the moment of change", intent: "apply" });
  const used = (await markTried(lib, a.id, { again: true, reflection: "Used it at work" })).tried;
  const done = (await markTried(lib, a.id, { undo: true })).tried;
  expect(useCount(done)).toBe(useCount(used));
  await new Promise(resolve => setTimeout(resolve, 5));
  const back = (await markTried(lib, a.id, { again: true, reflection: done.reflection })).tried;
  expect(back.uses).toEqual(used.uses);
});

test("the use saved last takes his words, a next plan or makes the try his, without adding a use or losing the plan he follows", async () => {
  const lib = await tempLibrary();
  const { tried: t } = await addTry(lib, { skill: "learning", plan: "Shoes by the door" });
  await expect(markTried(lib, t.id, { last: "", reflection: "None yet" })).rejects.toThrow("no saved use");
  const last = (await markTried(lib, t.id, { again: true })).tried.uses![0]!.ts;
  await expect(markTried(lib, t.id, { last: "2026-01-01T00:00:00Z", reflection: "Another day" })).rejects.toThrow("no saved use"); // the use he meant was taken back, and another saved
  // Undone and redone it is the same use, so his words find it.
  await markTried(lib, t.id, { undo: true });
  await markTried(lib, t.id, { undo: true });
  expect((await markTried(lib, t.id, { again: true, at: last })).tried.uses!.map((u) => u.ts)).toEqual([last]);
  await planTry(lib, t.id, { plan: "Shoes on the mat" }); // changed on the iPhone meanwhile
  await expect(markTried(lib, t.id, { last, reflection: "Ran", next: "Shoes and socks", ifPlan: "Shoes by the door" })).rejects.toThrow(PLAN_CHANGED);
  const worded = (await markTried(lib, t.id, { last, reflection: "Ran" })).tried;
  expect(worded).toMatchObject({ status: "open", note: "Shoes on the mat" });
  expect(worded.uses).toMatchObject([{ plan: "Shoes by the door", reflection: "Ran" }]);
  expect((await markTried(lib, t.id, { last, reflection: "" })).tried.uses![0]!.reflection).toBeUndefined();
  await markTried(lib, t.id, { last, reflection: "Ran", next: "Shoes and socks", ifPlan: "Shoes on the mat" });
  const his = (await markTried(lib, t.id, { last, mine: true })).tried;
  expect(his).toMatchObject({ status: "done", note: "Shoes and socks", reflection: "Ran", uses: [], used_under: { plan: "Shoes by the door" } });
  await expect(markTried(lib, t.id, { last, mine: true })).rejects.toThrow("no saved use"); // finished on another device first
  // "Try it again" keeps the use that made it his: its day, its words and the plan it was made under.
  const back = (await markTried(lib, t.id, { again: true, reflection: "Ran" })).tried;
  expect(back).toMatchObject({ status: "open", note: "Shoes and socks" });
  expect(back.uses).toMatchObject([{ ts: worded.uses![0]!.ts, plan: "Shoes by the door", reflection: "Ran" }]);
  expect(back.used_under).toBeUndefined();
});

test("Undo of a use takes off that use alone: a later use, a plan written since and an earlier use stay", async () => {
  const lib = await tempLibrary();
  const { tried: t } = await addTry(lib, { skill: "learning", plan: "Shoes by the door" });
  const a = "2026-12-01T08:00:00.000Z", b = "2026-12-02T08:00:00.000Z", c = "2026-12-03T08:00:00.000Z";
  await markTried(lib, t.id, { again: true, at: a, reflection: "First" });
  await markTried(lib, t.id, { next: "Socks too", at: b, reflection: "Second" });
  await markTried(lib, t.id, { again: true, at: c, reflection: "On the iPhone" });
  const undo = { undo: true, last: b, reflection: "Second", next: "Socks too" };
  const back = (await markTried(lib, t.id, undo)).tried;
  expect(back).toMatchObject({ status: "open", note: "Socks too" }); // the later use was made under it
  expect(back.uses!.map((u) => u.reflection)).toEqual(["First", "On the iPhone"]);
  await expect(markTried(lib, t.id, undo)).rejects.toThrow(USE_CHANGED); // again, after a reply that was lost: "First" stays
  await expect(markTried(lib, t.id, { undo: true, last: c })).rejects.toThrow(USE_CHANGED); // its words were added since
  // Newest, and its plan still stands: the plan before it comes back. One written since stays.
  await markTried(lib, t.id, { next: "Bag packed", at: b });
  expect((await markTried(lib, t.id, { undo: true, last: b, next: "Bag packed" })).tried.note).toBe("Socks too");
  await markTried(lib, t.id, { next: "Bag packed", at: b });
  await planTry(lib, t.id, { plan: "Written on the iPhone" });
  expect((await markTried(lib, t.id, { undo: true, last: b, next: "Bag packed" })).tried.note).toBe("Written on the iPhone");
  // The use that made it his, and nothing else.
  await markTried(lib, t.id, { reflection: "Every day", at: b });
  const open = (await markTried(lib, t.id, { undo: true, last: b, reflection: "Every day", mine: true })).tried;
  expect(open).toMatchObject({ status: "open", note: "Written on the iPhone" });
  expect(open.uses!.map((u) => u.reflection)).toEqual(["First", "On the iPhone"]);
});

test("Undo of a use takes back the plan it made when the try had none before", async () => {
  const lib = await tempLibrary();
  const item = findItem(lib, (await addText(lib, "# Running\n\nLay your shoes out at night.\n")).meta.id);
  const t = addHighlight(item, { exact: "Lay your shoes out at night.", intent: "apply" });
  await markTried(lib, t.id, { reflection: "Went well", next: "New plan" });
  const last = readAnnotations(item)[0]!.uses!.at(-1)!.ts;
  const { tried } = await markTried(lib, t.id, { undo: true, last, reflection: "Went well", next: "New plan" });
  expect([tried.uses, tried.note]).toEqual([[], undefined]);
});

test("clearing a plan is refused too when the plan was changed since", async () => {
  const lib = await tempLibrary();
  const src = await addText(lib, ARTICLE, { skills: ["storytelling"] });
  const a = addHighlight(findItem(lib, src.meta.id), { exact: "Keep the rest.", intent: "apply" });
  const last = (await markTried(lib, a.id, { again: true })).tried.uses![0]!.ts;
  await markTried(lib, a.id, { last, next: "Cut the intro", ifPlan: "" });
  await planTry(lib, a.id, { plan: "Cut the outro" });
  await expect(markTried(lib, a.id, { last, next: "", ifPlan: "Cut the intro" })).rejects.toThrow(PLAN_CHANGED);
});
