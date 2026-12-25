import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addHighlight, readAnnotations } from "../src/annotations.ts";
import { addSnippet, addSource, addText, canReimport, reimportSource, undoReimport } from "../src/ingest/index.ts";
import { findItem, renameItem, setItemStatus } from "../src/items.ts";
import { readNotes, setNotes } from "../src/notes.ts";
import { tempLibrary } from "./helpers.ts";

// Reimport: the original is fetched again and its new text replaces the old in the same source.

const URL_ = "https://example.com/notes.md";
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
let page = "";
const serve = () => {
  globalThis.fetch = (async () => new Response(page, { headers: { "content-type": "text/markdown" } })) as unknown as typeof fetch;
};

const V1 = "# Spacing\n\nSpaced practice beats massed practice.\n\nSleep consolidates memory.\n\nTesting yourself is the strongest study move.\n";
const V2 = "# Spacing\n\nAn intro paragraph that is new.\n\nSpaced practice beats massed practice.\n\nTesting yourself is the strongest study move.\n";

describe("reimport", () => {
  test("re-anchors highlights that still match, removes the ones whose passage is gone, keeps the rest of the source", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const kept = addHighlight(item, { exact: "Spaced practice beats massed practice.", intent: "card" });
    const gone = addHighlight(item, { exact: "Sleep consolidates memory.", intent: "keep" });
    const asked = addHighlight(item, { exact: "Sleep consolidates", intent: "question" });
    await renameItem(lib, item.meta.id, "My spacing notes");
    await setItemStatus(lib, item.meta.id, "reading");

    page = V2;
    const r = await reimportSource(lib, item.meta.id);
    expect(r.changed).toBe(true);
    expect(r.removed.map((a) => a.id)).toEqual([gone.id]);
    const now = findItem(lib, item.meta.id);
    expect(now.body).toBe(V2);
    expect(now.meta.title).toBe("My spacing notes");
    expect(now.meta.status).toBe("reading");
    const anns = readAnnotations(now);
    // A question is his own words: kept even though its passage is gone.
    expect(anns.map((a) => a.id).sort()).toEqual([kept.id, asked.id].sort());
    const k = anns.find((a) => a.id === kept.id)!;
    expect(V2.slice(k.start, k.end)).toBe("Spaced practice beats massed practice.");
    expect(readFileSync(`${now.dir}/source.md`, "utf8")).toBe(V2);
  });

  test("a question whose passage was deleted is reported unplaced, not moved onto a passage written like it (F567)", async () => {
    const lib = await tempLibrary();
    const target = "The blue heron nests beside the river each spring.";
    const rival = "The grey heron nests beside the marsh each spring.";
    const river = "# River habitat\n\nObserve the northern river colony.\n\n" + target + "\n\nThese notes belong to the river survey.\n\n";
    const marsh = "# Marsh habitat\n\nObserve the southern marsh colony.\n\n" + rival + "\n\nThese notes belong to the marsh survey.\n";
    page = river + marsh;
    serve();
    const item = await addSource(lib, URL_);
    const q = addHighlight(item, { exact: target, intent: "question", note: "Why does the blue heron pick the river?" });
    page = marsh;
    const r = await reimportSource(lib, item.meta.id);
    expect(r.unplaced.map((a) => a.id)).toEqual([q.id]);
    const kept = readAnnotations(findItem(lib, item.meta.id)).find((a) => a.id === q.id)!;
    expect(kept.exact).toBe(target);
  });

  test("an original whose text is the same but whose author and date are new brings them in, and keeps the new original (F574)", async () => {
    const lib = await tempLibrary();
    const doc = (meta: string) => `---\ntitle: A learning guide\n${meta}---\n\n# A learning guide\n\nSpaced retrieval supports durable memory.\n`;
    page = doc("date: 2024-01-01\n");
    serve();
    const item = await addSource(lib, URL_);
    expect(item.meta.published).toBe("2024-01-01");
    page = doc("author: Ada Learner\ndate: 2025-02-03\n");
    const r = await reimportSource(lib, item.meta.id);
    expect(r.item.meta).toMatchObject({ author: "Ada Learner", published: "2025-02-03" });
    expect(r.item.body).toBe(item.body);
    expect(readFileSync(join(r.item.dir, "source.md"), "utf8")).toBe(page);
    // Undo puts the byline and date back as they were.
    const back = await undoReimport(lib, item.meta.id, r.step);
    expect(back.meta.author).toBeUndefined();
    expect(back.meta.published).toBe("2024-01-01");
  });

  test("the same text whose date is only written another way (a time added) is not news: nothing changes (F574)", async () => {
    const lib = await tempLibrary();
    const doc = (date: string) => `---\ntitle: A learning guide\ndate: ${date}\n---\n\n# A learning guide\n\nSpaced retrieval supports durable memory.\n`;
    page = doc("2024-01-01");
    serve();
    const item = await addSource(lib, URL_);
    page = doc("2024-01-01T09:30:00Z");
    const r = await reimportSource(lib, item.meta.id);
    expect(r.changed).toBe(false);
    expect(findItem(lib, item.meta.id).meta.published).toBe("2024-01-01");
  });

  test("undo puts back the old text and highlights, and running it again redoes", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const gone = addHighlight(item, { exact: "Sleep consolidates memory.", intent: "keep" });
    const kept = addHighlight(item, { exact: "Testing yourself", intent: "keep" });
    page = V2;
    const { step } = await reimportSource(lib, item.meta.id);
    await setItemStatus(lib, item.meta.id, "done");

    let back = await undoReimport(lib, item.meta.id);
    expect(back.body).toBe(V1);
    expect(back.meta.status).toBe("done"); // what he did since stays
    expect(readFileSync(`${back.dir}/source.md`, "utf8")).toBe(V1);
    let anns = readAnnotations(back);
    expect(anns.map((a) => a.id).sort()).toEqual([gone.id, kept.id].sort());
    expect(anns.every((a) => V1.slice(a.start, a.end) === a.exact)).toBe(true);

    back = await undoReimport(lib, item.meta.id, step);
    expect(back.body).toBe(V2);
    anns = readAnnotations(back);
    expect(anns.map((a) => a.id)).toEqual([kept.id]);
    expect(V2.slice(anns[0]!.start, anns[0]!.end)).toBe("Testing yourself");
  });

  test("two reimports undo one at a time: each Undo puts back the version and highlights its reimport replaced, and redo replays them in order (F362)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const gone = addHighlight(item, { exact: "Sleep consolidates memory.", intent: "keep", note: "Keep this sleep note." });
    page = V2;
    const first = await reimportSource(lib, item.meta.id);
    expect(first.removed.map((a) => a.id)).toEqual([gone.id]);
    const V3 = V2.replace("# Spacing", "# Spacing, updated");
    page = V3;
    const second = await reimportSource(lib, item.meta.id);
    expect(second.step).not.toBe(first.step);

    expect((await undoReimport(lib, item.meta.id, second.step)).body).toBe(V2);
    const back = await undoReimport(lib, item.meta.id, first.step);
    expect(back.body).toBe(V1);
    const g = readAnnotations(back).find((a) => a.id === gone.id);
    expect(g?.note).toBe("Keep this sleep note.");
    expect(V1.slice(g!.start, g!.end)).toBe("Sleep consolidates memory.");
    // Redo, in the order they were made.
    expect((await undoReimport(lib, item.meta.id, first.step)).body).toBe(V2);
    expect(readAnnotations(findItem(lib, item.meta.id)).some((a) => a.id === gone.id)).toBe(false);
    expect((await undoReimport(lib, item.meta.id, second.step)).body).toBe(V3);
  });

  test("a question whose passage is gone after a reimport is kept and reported, not lost silently (F364)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const asked = addHighlight(item, { exact: "Sleep consolidates memory.", intent: "question", note: "Why does sleep help?" });
    const stays = addHighlight(findItem(lib, item.meta.id), { exact: "Testing yourself", intent: "question" });
    page = V2;
    const r = await reimportSource(lib, item.meta.id);
    expect(r.removed).toEqual([]);
    expect(r.unplaced.map((a) => a.id)).toEqual([asked.id]);
    expect(readAnnotations(r.item).map((a) => a.id).sort()).toEqual([asked.id, stays.id].sort());
  });

  test("a step-less undo takes back the newest reimport not yet undone, so a second one goes on to the one before (review of #443)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    page = V2;
    await reimportSource(lib, item.meta.id);
    const V3 = V2.replace("# Spacing", "# Spacing, updated");
    page = V3;
    await reimportSource(lib, item.meta.id);
    expect((await undoReimport(lib, item.meta.id)).body).toBe(V2);
    expect((await undoReimport(lib, item.meta.id)).body).toBe(V1);
    await expect(undoReimport(lib, item.meta.id)).rejects.toThrow("no reimport");
  });

  test("a stash in the old flat layout is one step: undone without a step, and removed once a day old (review of #443)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    page = V2;
    const { step } = await reimportSource(lib, item.meta.id);
    // As an older Ore left it: the stash's files right in .ore/reimport/<id>/.
    const flat = join(lib.root, ".ore", "reimport", item.meta.id);
    for (const f of readdirSync(join(flat, step!))) renameSync(join(flat, step!, f), join(flat, f));
    rmdirSync(join(flat, step!));
    expect((await undoReimport(lib, item.meta.id)).body).toBe(V1);
    expect(readdirSync(flat).some((f) => f === "doc.md")).toBe(false);

    // Another left flat a week ago is removed by any reimport, of any source.
    const old = join(lib.root, ".ore", "reimport", "01OLDSOURCE0000000000000000");
    mkdirSync(old, { recursive: true });
    writeFileSync(join(old, "doc.md"), "---\ntitle: Old\n---\nOld text\n");
    writeFileSync(join(old, "highlights.json"), "[]");
    const week = Date.now() / 1000 - 7 * 86400;
    utimesSync(join(old, "doc.md"), week, week);
    page = V2;
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(true);
    expect(existsSync(old)).toBe(false);
  });

  test("a stash lives a day: any reimport removes the ones older, of every source, and keeps the rest (review of #443)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const a = await addSource(lib, URL_);
    page = V2;
    const first = await reimportSource(lib, a.meta.id);
    page = V1;
    const fresh = await reimportSource(lib, a.meta.id);
    const dir = (s: string) => join(lib.root, ".ore", "reimport", a.meta.id, s);
    const day = Date.now() / 1000 - 25 * 3600;
    utimesSync(dir(first.step!), day, day);
    page = "# Other\n\nA second source.\n";
    const b = await addSource(lib, "https://example.com/other.md");
    page = "# Other\n\nA second source, changed.\n";
    await reimportSource(lib, b.meta.id);
    expect(existsSync(dir(first.step!))).toBe(false);
    expect(existsSync(dir(fresh.step!))).toBe(true);
  });

  test("a highlight still at its offset whose context changed takes the new context, so the next open finds it at once (review of #443)", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const kept = addHighlight(item, { exact: "Spaced practice beats massed practice.", intent: "keep" });
    const V = V1.replace("Sleep consolidates memory.", "Naps consolidate memory too.");
    page = V;
    await reimportSource(lib, item.meta.id);
    const a = readAnnotations(findItem(lib, item.meta.id)).find((x) => x.id === kept.id)!;
    expect(a.start).toBe(kept.start);
    expect(a.suffix).toBe(V.slice(a.end, a.end + a.suffix.length));
    expect(a.suffix).toContain("Naps");
  });

  test("an unchanged original changes nothing; a source with no link can't be reimported", async () => {
    const lib = await tempLibrary();
    page = V1;
    serve();
    const item = await addSource(lib, URL_);
    const before = readFileSync(item.docPath, "utf8");
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
    expect(readFileSync(item.docPath, "utf8")).toBe(before);
    expect(undoReimport(lib, item.meta.id)).rejects.toThrow("no reimport");
    const pasted = await addText(lib, "Just some text");
    await expect(reimportSource(lib, pasted.meta.id)).rejects.toThrow("from a link or a file");
  });

  test("a file is read again from the copy kept with it, so a better reader fixes text it once got wrong", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, join(import.meta.dir, "fixtures/intake/files/textbook.pdf"));
    // The text an older reader made of it: a margin note glued into the line beside it.
    const old = readFileSync(item.docPath, "utf8").replace("The **testing effect**, found", "TheTesting effect testing effect, found");
    writeFileSync(item.docPath, old);
    const h = addHighlight(findItem(lib, item.meta.id), { exact: "found again and again since the 1900s", intent: "keep" });
    const r = await reimportSource(lib, item.meta.id);
    expect(r.changed).toBe(true);
    expect(r.item.body).toContain("The **testing effect**, found");
    expect(r.item.meta.title).toBe(item.meta.title);
    expect(readAnnotations(r.item).find((a) => a.id === h.id)?.status).not.toBe("deleted");
    expect((await undoReimport(lib, item.meta.id)).body).toContain("TheTesting effect");
  });

  // F181: Reimport is offered for every source with an original to read, so a recording is heard again
  // (D167), a Word file or a screenshot read again, by a better reader.
  const FILES = join(import.meta.dir, "fixtures/intake/files");
  const vtt = (lines: string[]) => "WEBVTT\n\n" + lines.map((w, i) => `00:00:${String(i * 10).padStart(2, "0")}.000 --> 00:00:${String(i * 10 + 9).padStart(2, "0")}.000\n${w}`).join("\n\n") + "\n";
  // F-new-reimport-recording: launching a freshly written script for each reply took
  // most of the test's time on the Mac. Run the same helper with a new reply instead.
  const dir = mkdtempSync(join(tmpdir(), "ore-tx-"));
  const transcribe = join(dir, "transcribe");
  writeFileSync(transcribe, `#!/bin/sh
exec < "$0.out"
read -r code
[ "$code" = 0 ] || exit "$code"
exec cat
`, { mode: 0o755 });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** The first line is the exit code (3: macOS too old), followed by the transcript. */
  const hears = (out: string | { code: number }) => {
    writeFileSync(`${transcribe}.out`, typeof out === "string" ? `0\n${out}` : `${out.code}\n`);
    process.env.ORE_TRANSCRIBE = transcribe;
  };
  const was = process.env.ORE_TRANSCRIBE;
  afterEach(() => {
    if (was === undefined) delete process.env.ORE_TRANSCRIBE;
    else process.env.ORE_TRANSCRIBE = was;
  });
  const recording = () => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-rec-")), "Lecture on recall.mp3");
    writeFileSync(f, new Uint8Array(4096).map((_, i) => i % 251));
    return f;
  };

  // F575: keep the suite's intended 30 s for this multi-format import.
  // Bun 1.4.4 resets the preloaded timeout between files.
  test("Reimport is offered for a link and for every file with its original kept, not for text, a snippet or a file whose original is gone (F181)", async () => {
    const lib = await tempLibrary();
    hears(vtt(["Retrieval makes memories last."]));
    const audio = await addSource(lib, recording());
    const word = await addSource(lib, join(FILES, "word-code.docx"));
    const shot = await addSource(lib, join(FILES, "screenshot.png")).catch(() => undefined); // OCR is the Mac's
    const pdf = await addSource(lib, join(FILES, "textbook.pdf"));
    page = V1;
    serve();
    const link = await addSource(lib, URL_);
    for (const i of [audio, word, pdf, link, ...(shot ? [shot] : [])]) expect([i.meta.title, canReimport(i)]).toEqual([i.meta.title, true]);
    const md = await addSource(lib, join(FILES, "obsidian-note.md"));
    const pasted = await addText(lib, "Just some text");
    const snip = (await addSnippet(lib, { text: "A passage he kept.", url: URL_ })).item;
    for (const i of [md, pasted, snip]) expect([i.meta.title, canReimport(i)]).toEqual([i.meta.title, false]);
    // Its original deleted in Finder: not offered, and a Reimport already on its way leaves the source as it was.
    unlinkSync(join(audio.dir, "source.mp3"));
    expect(canReimport(findItem(lib, audio.meta.id))).toBe(false);
    const before = readFileSync(audio.docPath, "utf8");
    // F5: it says the file is gone, not that the source never came from one.
    await expect(reimportSource(lib, audio.meta.id)).rejects.toThrow(/file it came from is no longer kept.*Add the file again/);
    expect(readFileSync(audio.docPath, "utf8")).toBe(before);
  }, 30_000);

  test("a recording is heard again from its kept audio: highlights on words still spoken stay, notes, title and status stay, Undo and redo swap (F181, D167)", async () => {
    const lib = await tempLibrary();
    hears(vtt(["Welcome to the lecture.", "Retrieval makes memories last.", "Sleep helps the memory settle.", "Cramming is the old way of the lecture hall."]));
    const item = await addSource(lib, recording());
    const audio = readFileSync(join(item.dir, "source.mp3"));
    const ino = statSync(join(item.dir, "source.mp3")).ino;
    await renameItem(lib, item.meta.id, "Lecture 4");
    await setItemStatus(lib, item.meta.id, "reading");
    await setNotes(lib, item.meta.id, "My own thoughts on recall.");
    const stays = addHighlight(findItem(lib, item.meta.id), { exact: "Retrieval makes memories last", intent: "keep" });
    const near = addHighlight(findItem(lib, item.meta.id), { exact: "Sleep helps the memory settle", intent: "keep" });
    const goes = addHighlight(findItem(lib, item.meta.id), { exact: "Cramming is the old way", intent: "keep" });
    const asked = addHighlight(findItem(lib, item.meta.id), { exact: "of the lecture hall", intent: "question", note: "Why did cramming last?" });
    // A better transcriber hears a line more rightly, and hears the last one as what was really said.
    hears(vtt(["Welcome to the lecture.", "Retrieval makes memories last.", "Sleep helps the memories settle overnight.", "Spacing beats a long night of study."]));
    const r = await reimportSource(lib, item.meta.id);
    expect(r.changed).toBe(true);
    expect(r.item.body).toContain("Sleep helps the memories settle overnight.");
    expect(r.item.meta).toMatchObject({ title: "Lecture 4", status: "reading" });
    expect(readNotes(r.item)).toBe("My own thoughts on recall.");
    const anns = readAnnotations(r.item);
    // Its passage gone, a highlight goes; a question is his own words and stays (D93).
    expect(anns.map((a) => a.id).sort()).toEqual([stays.id, near.id, asked.id].sort());
    expect(r.removed.map((a) => a.id)).toEqual([goes.id]);
    // The audio is the same original, still there to play, and its new transcript beside it.
    expect(readFileSync(join(item.dir, "source.mp3")).equals(audio)).toBe(true);
    expect(readFileSync(join(item.dir, "transcript.vtt"), "utf8")).toContain("overnight");
    // The kept audio (up to 200 MB) isn't written again: the same file, read in place.
    expect(statSync(join(item.dir, "source.mp3")).ino).toBe(ino);
    const back = await undoReimport(lib, item.meta.id);
    expect(back.body).toContain("Cramming is the old way");
    expect(readAnnotations(back).map((a) => a.id)).toContain(goes.id);
    expect(readFileSync(join(item.dir, "source.mp3")).equals(audio)).toBe(true);
    expect((await undoReimport(lib, item.meta.id, r.step)).body).toContain("overnight");
    expect(readNotes(findItem(lib, item.meta.id))).toBe("My own thoughts on recall.");
  });

  test("a recording that can't be heard again here, or is heard as silence, keeps its transcript and says why without a paste step (F181)", async () => {
    const lib = await tempLibrary();
    hears(vtt(["Retrieval makes memories last."]));
    const item = await addSource(lib, recording());
    addHighlight(findItem(lib, item.meta.id), { exact: "Retrieval makes memories last", intent: "keep" });
    const before = readFileSync(item.docPath, "utf8");
    for (const [out, says] of [[{ code: 3 }, "needs macOS 26"], ["WEBVTT\n\n", "Heard no speech"]] as const) {
      hears(out);
      const e = await reimportSource(lib, item.meta.id).then(() => undefined, (e: Error) => e);
      expect(e?.message).toContain(says);
      expect(e?.message).not.toContain("paste it here");
      expect(e?.message).toContain("transcript is as it was");
      expect(readFileSync(item.docPath, "utf8")).toBe(before);
      expect(readAnnotations(findItem(lib, item.meta.id))).toHaveLength(1);
    }
    expect(existsSync(join(lib.root, ".ore", "reimport", item.meta.id))).toBe(false);
    // The same for a recording added from its link: it is fetched again, then can't be heard.
    hears(vtt(["Retrieval makes memories last."]));
    globalThis.fetch = (async () => new Response(new Uint8Array(4096), { headers: { "content-type": "audio/mpeg" } })) as unknown as typeof fetch;
    const linked = await addSource(lib, "https://media.example.com/lecture-on-recall.mp3");
    hears({ code: 3 });
    const e = await reimportSource(lib, linked.meta.id).then(() => undefined, (e: Error) => e);
    expect(e?.message).toBe("Transcribing audio needs macOS 26 or later. Its transcript is as it was.");
  });

  test("a Word file is read again from its kept copy, so a better reader fixes what an older one got wrong (F181)", async () => {
    const lib = await tempLibrary();
    const item = await addSource(lib, join(FILES, "word-code.docx"));
    // What an older reader made of it: its code as a run of plain lines.
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace("```\ndef learn():\n    return 42\n```", "def learn(): return 42"));
    const h = addHighlight(findItem(lib, item.meta.id), { exact: "START OFFICE: retrieval improves memory.", intent: "keep" });
    const r = await reimportSource(lib, item.meta.id);
    expect(r.changed).toBe(true);
    expect(r.item.body).toContain("```\ndef learn():\n    return 42\n```");
    expect(readAnnotations(r.item).map((a) => a.id)).toEqual([h.id]);
    expect((await reimportSource(lib, item.meta.id)).changed).toBe(false);
  });
});

test("reimport reanchors highlights added after a hand edit with a stale body hash", async () => {
  const lib = await tempLibrary();
  page = V1;
  serve();
  const item = await addSource(lib, URL_);
  const extra = "A personal example written directly into the document.\n\nWhy do rivers meander?";
  writeFileSync(item.docPath, readFileSync(item.docPath, "utf8") + "\n" + extra + "\n");
  const edited = findItem(lib, item.meta.id);
  const gone = addHighlight(edited, { exact: "A personal example written directly into the document.", intent: "keep", note: "Remember this example." });
  const question = addHighlight(edited, { exact: "Why do rivers meander?", intent: "question", note: "How does this work?" });
  const kept = addHighlight(edited, { exact: "Sleep consolidates memory.", intent: "keep" });
  const result = await reimportSource(lib, item.meta.id);
  expect(result.changed).toBe(true);
  expect(result.removed.map(a => a.id)).toEqual([gone.id]);
  expect(result.unplaced.map(a => a.id)).toEqual([question.id]);
  expect(readAnnotations(result.item).map(a => a.id).sort()).toEqual([question.id, kept.id].sort());
  const back = await undoReimport(lib, item.meta.id, result.step);
  expect(back.body).toContain(extra);
  expect(readAnnotations(back).find(a => a.id === gone.id)?.note).toBe(gone.note);
});
