import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { courseLessons, renameCourse, setCourseArchived, setCourseSkills } from "../src/courses.ts";
import { academyLessons, addCourse, isCourseUrl, type CoursePlan } from "../src/ingest/course.ts";
import { addSource, courseCoverFile } from "../src/ingest/index.ts";
import { createItem, findItem, listItems, setItemArchived, setItemStatus, updateItemMeta } from "../src/items.ts";
import { archiveSkill, fileItemSkills } from "../src/skills.ts";
import { tempLibrary } from "./helpers.ts";

const COURSE = `<html><head><title>AI Fluency: Framework and foundations · Claude Academy</title></head><body>
<h1>AI Fluency: Framework and foundations</h1>
<a href="/courses/ai-fluency/intro">Start course <svg></svg></a>
<a href="/courses/ai-fluency/intro"><span>1</span> Introduction to AI Fluency</a>
<a href="/courses/ai-fluency/the-4d-framework">The 4D Framework</a>
<a href="/courses/ai-fluency/capabilities">Capabilities &amp; limitations</a>
<a href="/courses/ai-fluency/certificate-of-completion">Course quiz <span>Quiz</span></a>
<a href="/courses/ai-fluency/activities">Additional activities</a>
<a href="/courses/ai-fluency/badge">Completion badge</a>
<a href="/courses/other/intro">Another course</a>
</body></html>`;

const page = (title: string) => `<html><head><title>${title}</title></head><body><article><h1>${title}</h1>${`<p>${title} explains one idea of the course in a paragraph long enough to read as an article.</p>`.repeat(6)}</article></body></html>`;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
/** Serves each lesson page; `down` lessons fail as an unreachable page would. */
function serve(down: Set<string>) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const slug = url.split("/").pop()!;
    if (down.has(slug)) return new Response("nope", { status: 503 });
    return new Response(page(slug), { headers: { "content-type": "text/html" } });
  }) as typeof fetch;
}

const plan: CoursePlan = {
  title: "AI Fluency",
  url: "https://academy.claude.com/courses/ai-fluency",
  lessons: ["intro", "delegation", "description"].map((s) => ({ title: s, url: `https://academy.claude.com/courses/ai-fluency/${s}` })),
};

describe("course links", () => {
  test("Claude Academy courses and lessons and YouTube playlists are courses; a video is not", () => {
    expect(isCourseUrl("https://academy.claude.com/courses/ai-fluency-framework-foundations")).toBe(true);
    expect(isCourseUrl("https://academy.claude.com/courses/ai-fluency-framework-foundations/the-4d-framework")).toBe(true);
    expect(isCourseUrl("https://www.youtube.com/playlist?list=PLabc_123")).toBe(true);
    expect(isCourseUrl("https://www.youtube.com/watch?v=W4Ua6XFfX9w")).toBe(false);
    expect(isCourseUrl("https://academy.claude.com/")).toBe(false);
  });

  test("lessons come in page order, once each, without the start button, quiz, badge or other courses", () => {
    const r = academyLessons(COURSE, "ai-fluency", "https://academy.claude.com");
    expect(r.title).toBe("AI Fluency: Framework and foundations");
    expect(r.lessons.map((l) => l.title)).toEqual(["Introduction to AI Fluency", "The 4D Framework", "Capabilities & limitations", "Additional activities"]);
    expect(r.lessons[1]!.url).toBe("https://academy.claude.com/courses/ai-fluency/the-4d-framework");
  });

  test("a course page of cards names each lesson by its own name, in the list's order, not a section card's", () => {
    const card = (slug: string, ...parts: string[]) => `<a href="/courses/ai-limits/${slug}"><span aria-hidden="true"><img src="/a.png" alt=""><span>\ue064</span></span>${parts.map((p) => `<span>${p}</span>`).join("")}<span aria-hidden="true">\ue020</span></a>`;
    const r = academyLessons(`<h1>AI limits</h1><a href="/courses/ai-limits/intro">Start course</a>${[
      card("intro", "Lesson 1 · How it learned", "15 min"),
      card("intro", "01", "Explain its habits", "See how training shapes an answer.", "Start at lesson 1"),
      card("memory", "02", "Keep it on track", "Put the facts where it looks.", "Start at lesson 3"),
      card("intro", "How it learned", "Lesson 1 · Read and watch · 15 min", "Start"),
      card("guessing", "2 + 2 and other guesses", "Lesson 2 · Practice · 5 min"),
      card("memory", "Working memory", "Lesson 3 · Read and watch · 23 min"),
      card("course-quiz", "Course Quiz", "Quiz · 8 min"),
    ].join("")}`, "ai-limits", "https://academy.claude.com");
    expect(r.lessons.map((l) => `${l.url.split("/").pop()}: ${l.title}`)).toEqual(["intro: How it learned", "guessing: 2 + 2 and other guesses", "memory: Working memory"]);
  });
});

describe("adding a course", () => {
  test("a new course waits for its archived skill before publishing any lessons (F1773)", async () => {
    const lib = await tempLibrary();
    serve(new Set());
    await archiveSkill(lib, "learning", true);
    const blocked = join(lib.root, ".skills.yaml.icloud");
    writeFileSync(blocked, "unavailable");
    const add = () => addCourse(lib, plan, { skills: ["learning"] });
    const first = await add();
    expect(first.added).toEqual([]);
    expect(first.failed.map(f => f.part)).toEqual([1, 2, 3]);
    expect(first.failed[0]!.error).toContain("iCloud");
    expect(listItems(lib)).toEqual([]);
    rmSync(blocked);
    const next = await add();
    expect(next.added.map(i => i.meta.course!.part)).toEqual([1, 2, 3]);
    expect(next.revived).toEqual(["learning"]);
    expect(next.failed).toEqual([]);
  });

  test("each lesson becomes a source in course order; a retry adds only the lessons that failed", async () => {
    const lib = await tempLibrary();
    serve(new Set(["delegation"]));
    const first = await addCourse(lib, plan, { skills: ["ai"] });
    expect(first.added.map((i) => i.meta.course!.part)).toEqual([1, 3]);
    expect(first.failed.map((f) => f.part)).toEqual([2]);
    const id = first.course.id;
    const lesson = findItem(lib, first.added[0]!.meta.id);
    expect(lesson.meta.course).toEqual({ id, title: "AI Fluency", part: 1, url: plan.url });
    expect(lesson.meta.skills).toEqual(["ai"]);
    expect(lesson.meta.title).toBe("intro");

    serve(new Set());
    // Progress counts only the lessons this add fetches: the retry is 0 of 1, not 2 of 3.
    const steps: string[] = [];
    const again = await addCourse(lib, plan, { onLesson: (done, of, title) => steps.push(`${done}/${of} ${title}`) });
    expect(steps).toEqual(["0/1 delegation"]);
    expect(again.course.id).toBe(id);
    expect(again.kept).toBe(2);
    expect(again.added.map((i) => i.meta.course!.part)).toEqual([2]);
    expect(courseLessons(lib, id).map((l) => l.meta.title)).toEqual(["intro", "delegation", "description"]);
    expect((await addCourse(lib, plan)).added).toEqual([]);
  });

  test("a lesson with nothing on its page to read is named as failed, never saved as the page's footer", async () => {
    const lib = await tempLibrary();
    globalThis.fetch = (async (input: string | URL | Request) =>
      new Response(String(input).endsWith("/delegation")
        ? `<html><head><title>Try it out</title></head><body><main><h1>Try it out</h1><div role="group" aria-label="Guess the next word" data-living-embed="Guess the next word"><div aria-busy="true"><div role="status"><span>Loading</span></div></div></div></main><footer><p>© 2027 Course Makers</p></footer></body></html>`
        : page(String(input).split("/").pop()!), { headers: { "content-type": "text/html" } })) as typeof fetch;
    const { added, failed } = await addCourse(lib, plan);
    expect(added.map((i) => i.meta.title)).toEqual(["intro", "description"]);
    expect(failed).toEqual([{ part: 2, title: "delegation", error: expect.stringMatching(/^Found almost no text on academy\.claude\.com .*Open it in your browser/) }]);
  });

  // F1712
  test("a retry records its new, restored and differently filed lessons separately", async () => {
    const lib = await tempLibrary();
    serve(new Set(["delegation"]));
    const { added } = await addCourse(lib, plan, { skills: ["ai"] });
    const archived = added[0]!.meta.id;
    const active = added[1]!.meta.id;
    await fileItemSkills(lib, active, ["teaching"]);
    await setItemArchived(lib, archived, true);
    serve(new Set());
    await archiveSkill(lib, "learning", true);
    const retry = await addCourse(lib, plan, { skills: ["learning"] });
    expect(retry).toMatchObject({ revived: ["learning"] });
    expect(retry.restored).toEqual([archived]);
    expect(retry.added).toHaveLength(1);
    expect(Object.fromEntries(retry.filings.map((f) => [f.id, f.filed]))).toEqual({
      [archived]: ["teaching", "learning"],
      [active]: ["ai", "learning"],
      [retry.added[0]!.meta.id]: ["learning"],
    });
  });

  test("skills belong to the whole course: a retried lesson joins them, skills picked on a re-add file every lesson", async () => {
    const lib = await tempLibrary();
    serve(new Set(["delegation"]));
    const { course } = await addCourse(lib, plan, { skills: ["ai"] });
    serve(new Set());
    await addCourse(lib, plan);
    expect(courseLessons(lib, course.id).map((l) => l.meta.skills.join())).toEqual(["ai", "ai", "ai"]);
    expect(await addCourse(lib, plan, { skills: ["teaching"] })).toMatchObject({ added: [], filed: ["teaching"], restored: [] });
    expect(courseLessons(lib, course.id).map((l) => l.meta.skills.join())).toEqual(["ai,teaching", "ai,teaching", "ai,teaching"]);
    // An archived course added again comes back.
    await setCourseArchived(lib, course.id, true);
    expect((await addCourse(lib, plan, { skills: ["ai"] })).restored).toHaveLength(3);
    expect(courseLessons(lib, course.id)).toHaveLength(3);
  });

  test("getting the lessons a course lacks leaves the ones he archived where they are", async () => {
    const lib = await tempLibrary();
    serve(new Set(["description"]));
    const { course } = await addCourse(lib, plan);
    await setItemArchived(lib, courseLessons(lib, course.id)[0]!.meta.id, true);
    serve(new Set());
    const more = await addCourse(lib, plan, { update: true });
    expect([more.added.map((i) => i.meta.title), more.restored]).toEqual([["description"], []]);
    expect(courseLessons(lib, course.id).map((l) => l.meta.title)).toEqual(["delegation", "description"]);
  });

  test("a course added again says which lessons it brought back from Archived, so its Undo archives only those (F576)", async () => {
    const lib = await tempLibrary();
    serve(new Set());
    const { course } = await addCourse(lib, plan);
    const [one, two, three] = courseLessons(lib, course.id);
    await setItemArchived(lib, two!.meta.id, true);
    const again = await addCourse(lib, plan);
    expect(again.restored).toEqual([two!.meta.id]);
    // Undo of the add archives the lesson it brought back, the others as they were; Redo brings it back again.
    await setCourseArchived(lib, course.id, true, again.restored);
    expect(courseLessons(lib, course.id, { archived: true }).map((l) => !!l.meta.archived_at)).toEqual([false, true, false]);
    await setCourseArchived(lib, course.id, false, again.restored);
    expect(courseLessons(lib, course.id).map((l) => l.meta.id)).toEqual([one!.meta.id, two!.meta.id, three!.meta.id]);
  });

  test("the course page's own picture becomes the course's cover, saved once beside its first lesson", async () => {
    const lib = await tempLibrary();
    const PNG = new Uint8Array(200).fill(7);
    let pages = 0;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === plan.url) return pages++, new Response(`<html><head><meta property="og:image" content="/og/ai-fluency.png"></head><body></body></html>`, { headers: { "content-type": "text/html" } });
      if (url.endsWith("/og/ai-fluency.png")) return new Response(PNG, { headers: { "content-type": "image/png" } });
      return new Response(page(url.split("/").pop()!), { headers: { "content-type": "text/html" } });
    }) as typeof fetch;
    const { course } = await addCourse(lib, plan);
    const [first, ...rest] = courseLessons(lib, course.id);
    expect(courseCoverFile(first!)).toEndWith("course-cover.png");
    expect(rest.some((l) => courseCoverFile(l))).toBe(false);
    await addCourse(lib, plan);
    expect(pages).toBe(1);
  });

  test("rename, file and archive act on every lesson", async () => {
    const lib = await tempLibrary();
    serve(new Set());
    const { course } = await addCourse(lib, plan);
    await renameCourse(lib, course.id, "  AI Fluency basics ");
    await setCourseSkills(lib, course.id, ["ai", "teaching"]);
    expect(courseLessons(lib, course.id).every((l) => l.meta.course!.title === "AI Fluency basics" && l.meta.skills.join() === "ai,teaching")).toBe(true);
    expect(await setCourseArchived(lib, course.id, true)).toHaveLength(3);
    expect(listItems(lib)).toEqual([]);
    expect(() => courseLessons(lib, course.id)).toThrow();
    expect(await setCourseArchived(lib, course.id, false)).toHaveLength(3);
    expect(courseLessons(lib, course.id)).toHaveLength(3);
    await expect(renameCourse(lib, course.id, " ")).rejects.toThrow("a course needs a title");
  });
});

test("Undo of Archive course brings back only the lessons it archived, not one archived before (F573)", async () => {
  const lib = await tempLibrary();
  serve(new Set());
  const { course } = await addCourse(lib, plan);
  const [kept, put] = courseLessons(lib, course.id);
  await setItemArchived(lib, put!.meta.id, true);
  const archivedOf = () => courseLessons(lib, course.id, { archived: true }).map((l) => !!l.meta.archived_at);
  const changed = await setCourseArchived(lib, course.id, true);
  expect(archivedOf()).toEqual([true, true, true]);
  await setCourseArchived(lib, course.id, false, changed);
  expect(archivedOf()).toEqual([false, true, false]);
  expect(findItem(lib, kept!.meta.id).meta.archived_at).toBeUndefined();
});

test("Undo Archive Course can restore its lessons during an unrelated download (F1890)", async () => {
  const lib = await tempLibrary();
  const course = { id: "practice", title: "Practice", part: 1 };
  const lesson = await createItem(lib, { type: "markdown", title: "Lesson", course, body: "Recall." });
  const other = await createItem(lib, { type: "markdown", title: "Article", body: "Another subject." });
  const changed = await setCourseArchived(lib, course.id, true);
  renameSync(other.docPath, join(other.dir, ".doc.md.icloud"));
  expect(await setCourseArchived(lib, course.id, false, changed)).toEqual([lesson.meta.id]);
  expect(findItem(lib, lesson.meta.id).meta.archived_at).toBeUndefined();
  expect(await setCourseArchived(lib, course.id, true, changed)).toEqual(changed);
});

describe("adding a link again", () => {
  test("gives back the source already here, filed under the new skills too, instead of a second copy", async () => {
    const lib = await tempLibrary();
    serve(new Set());
    const url = "https://example.com/posts/retrieval";
    const first = await addSource(lib, url, { skills: ["ai"] });
    expect("kept" in first).toBe(false);
    const again = await addSource(lib, url, { skills: ["teaching"] });
    expect(again.kept).toBe(true);
    expect(again.meta.id).toBe(first.meta.id);
    expect(again.meta.skills).toEqual(["ai", "teaching"]);
    expect(again.filed).toEqual(["teaching"]);
    expect(listItems(lib)).toHaveLength(1);
  });

  test("brings an archived source back, and says so", async () => {
    const lib = await tempLibrary();
    serve(new Set());
    const url = "https://example.com/posts/retrieval";
    const first = await addSource(lib, url);
    await setItemArchived(lib, first.meta.id, true);
    const again = await addSource(lib, url, { skills: ["ai"] });
    expect(again.meta.id).toBe(first.meta.id);
    expect(again).toMatchObject({ kept: true, filed: ["ai"], restored: true });
    expect(listItems(lib).map((i) => i.meta.id)).toEqual([first.meta.id]);
  });
});


test("changed course plans match URLs, retain removed lessons and preserve saved progress", async () => {
  const lib = await tempLibrary();
  serve(new Set());
  const first = await addCourse(lib, plan);
  const original = first.added.map((i) => i.meta.id);
  await setItemStatus(lib, original[0]!, "done");
  const inserted = { title: "new", url: `${plan.url}/new` };
  const changed = { ...plan, lessons: [inserted, plan.lessons[2]!, plan.lessons[0]!] };
  const again = await addCourse(lib, changed);
  expect(again.failed).toEqual([]);
  expect(again.added.map((i) => i.meta.url)).toEqual([inserted.url]);
  const lessons = courseLessons(lib, first.course.id);
  expect(lessons.slice(0, 3).map((i) => i.meta.url)).toEqual(changed.lessons.map((l) => l.url));
  expect(lessons.map((i) => i.meta.id)).toEqual([again.added[0]!.meta.id, original[2]!, original[0]!, original[1]!]);
  for (const item of first.added) expect(findItem(lib, item.meta.id).body).toBe(item.body);
  expect(findItem(lib, original[0]!).meta.status).toBe("done");
  expect((await addCourse(lib, changed)).added).toEqual([]);
});

test("a saved video lesson is the plan's by its video, however its link is written: it is not added twice", async () => {
  const lib = await tempLibrary();
  const url = "https://www.youtube.com/playlist?list=PLabc";
  const saved = await createItem(lib, { type: "youtube", title: "One", url: "https://youtu.be/abcdefghijk", body: "[00:00] words", skills: [], course: { id: "c1", title: "List", part: 1, url } });
  const again = await addCourse(lib, { title: "List", url, lessons: [{ title: "One", url: "https://www.youtube.com/watch?v=abcdefghijk" }] });
  expect([again.added, again.failed, again.kept]).toEqual([[], [], 1]);
  expect(listItems(lib).map((i) => i.meta.id)).toEqual([saved.meta.id]);
});

// F1628
test("overlapping adds claim one restoration and only their own filings", async () => {
  const lib = await tempLibrary();
  const url = "https://example.com/previously-archived";
  const item = await createItem(lib, { type: "article", title: "Practice", body: "Compare outcomes.", url });
  await setItemArchived(lib, item.meta.id, true);
  const receipts = await Promise.all(["learning", "teaching", "learning"].map((id) => addSource(lib, url, { skills: [id] })));
  expect(receipts.filter((r) => r.restored)).toHaveLength(1);
  expect(receipts.flatMap((r) => r.filed!).sort()).toEqual(["learning", "teaching"]);
  expect(findItem(lib, item.meta.id).meta.skills.toSorted()).toEqual(["learning", "teaching"]);
});

// F1629
test("when missing lessons fail a course add still reports the lessons restored and filed", async () => {
  const { commands } = await import("../../cli/src/commands.ts");
  const lib = await tempLibrary();
  const course = { id: "fluency", title: "AI Fluency", url: plan.url };
  const saved = await createItem(lib, { type: "article", title: "Intro", body: "Practice.", url: plan.url + "/intro", course: { ...course, part: 1 }, skills: ["learning"] });
  await setItemArchived(lib, saved.meta.id, true);
  const before = process.env.ORE_LIBRARY;
  globalThis.fetch = Object.assign(async (url: unknown) => String(url) === plan.url ? new Response(COURSE) : new Response("Offline", { status: 503 }), { preconnect: realFetch.preconnect });
  try {
    process.env.ORE_LIBRARY = lib.root;
    const result = await commands.add!.run([plan.url], { course: true, skill: ["teaching"], "no-enrich": true, json: true });
    expect(result.exitCode).toBe(0); // A nonzero exit hides the receipt from the Mac.
    expect(result.data).toMatchObject({
      lessons: [], failed: [expect.anything(), expect.anything(), expect.anything()],
      restored: [saved.meta.id], filings: [{ id: saved.meta.id, filed: ["teaching"] }],
    });
    const nothing = await commands.add!.run([plan.url], { course: true, "no-enrich": true, json: true });
    // Nothing came in at all: the reasons still reach the Mac, and Terminal gets the failure (month rehearsal, course M1).
    expect(nothing.exitCode).toBe(0);
    expect((nothing.data as { failed: { error: string }[] }).failed[0]!.error).toContain("503");
    expect((await commands.add!.run([plan.url], { course: true, "no-enrich": true })).exitCode).toBe(1);
  } finally {
    if (before === undefined) delete process.env.ORE_LIBRARY;
    else process.env.ORE_LIBRARY = before;
  }
});

// F1710, F2062
for (const reordered of [false, true]) test(`a failed existing lesson preserves Undo for the others and retries only its changes (${reordered ? "new order" : "same order"})`, async () => {
  const lib = await tempLibrary();
  serve(new Set());
  const { added } = await addCourse(lib, plan, { skills: ["ai"] });
  const [first, second, last] = added;
  await setItemArchived(lib, first!.meta.id, true);
  await setItemArchived(lib, second!.meta.id, true);
  const blocked = join(second!.dir, ".doc.md.icloud");
  const saved = readFileSync(second!.docPath, "utf8");
  writeFileSync(blocked, "unavailable");
  const next = reordered ? { ...plan, lessons: [plan.lessons[0]!, plan.lessons[2]!, plan.lessons[1]!] } : plan;
  const partial = await addCourse(lib, next, { skills: ["learning"] });
  expect(partial.failed).toMatchObject([{ part: reordered ? 3 : 2, error: expect.stringMatching(/iCloud/) }]);
  expect(partial.restored).toEqual([first!.meta.id]);
  expect(partial.filings.map((f) => f.id).sort()).toEqual([first!.meta.id, last!.meta.id].sort());
  expect(readFileSync(second!.docPath, "utf8")).toBe(saved);
  expect(findItem(lib, second!.meta.id, { readOnly: true }).meta).toMatchObject({ skills: ["ai"], archived_at: expect.any(String) });
  rmSync(blocked);
  const retry = await addCourse(lib, next, { skills: ["learning"] });
  expect(retry.failed).toEqual([]);
  expect(retry.restored).toEqual([second!.meta.id]);
  expect(retry.filings).toMatchObject([{ id: second!.meta.id, filed: ["learning"] }]);
  expect(findItem(lib, second!.meta.id).meta.course?.part).toBe(reordered ? 3 : 2);
});

test("Get missing lessons leaves the skills of the lessons here as he set them", async () => {
  const lib = await tempLibrary();
  serve(new Set());
  const { course } = await addCourse(lib, plan, { skills: ["ai"] });
  const [one, two] = courseLessons(lib, course.id);
  await updateItemMeta(lib, one!.meta.id, (m) => ({ ...m, skills: ["ai", "teaching"] }));
  await updateItemMeta(lib, two!.meta.id, (m) => ({ ...m, skills: [] }));
  const before = courseLessons(lib, course.id).map((l) => l.meta.skills);
  await addCourse(lib, plan, { update: true });
  expect(courseLessons(lib, course.id).map((l) => l.meta.skills)).toEqual(before);
});
