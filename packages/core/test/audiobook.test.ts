import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { alignBook, attachAudiobook, removeAudiobook, restoreAudiobook } from "../src/audiobook.ts";
import { addSource, audioOf, findItem, updateItemMeta } from "../src/index.ts";
import { tempLibrary } from "./helpers.ts";

// An audiobook's words, as the speech engine heard them, matched to the book's own text (docs/design/audiobook-sync.md).

const BOOK = `# Chapter One

It was a bright cold day in April, and the clocks were striking thirteen. Winston Smith, his chin nuzzled into his breast in an effort to escape the vile wind, slipped quickly through the glass doors of Victory Mansions.

## Contents

1. Chapter One
2. Chapter Two

# Chapter Two

The hallway smelt of boiled cabbage and old rag mats. At one end of it a coloured poster, too large for indoor display, had been tacked to the wall.`;

const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** Heard as a narrator reads it: one word every 0.4 s, from `at`. */
const read = (s: string, at = 0) => words(s).map((w, i) => ({ t: at + i * 0.4, w }));

describe("alignBook", () => {
  test("every word read gets its own time, in order, and the times never go back", () => {
    const heard = [
      ...read("This is an Audible recording of Nineteen Eighty Four", 0),
      ...read("Chapter one. It was a bright cold day in April and the clocks were striking 13. Winston Smith his chin nuzzled into his breast in an effort to escape the vile wind slipped quickly through the glass doors of victory mansions.", 10),
      ...read("Chapter two. The hallway smelt of boiled cabbage and old rag mats. At one end of it a colored poster too large for indoor display had been tacked to the wall.", 40),
      ...read("End of chapter two", 60),
    ];
    const { words: timed, matched } = alignBook(BOOK, heard);
    // All but the table of contents, which no narrator reads.
    expect(matched).toBeGreaterThan(0.88);
    // The book's own words, as the page shows them, so the Reader finds each one.
    expect(timed.map((w) => w[1])).toEqual(words(BOOK.replace(/^#+ |^\d\. /gm, "")));
    for (let i = 1; i < timed.length; i++) expect(timed[i]![0]).toBeGreaterThanOrEqual(timed[i - 1]![0]);
    const at = (w: string) => timed.find((x) => x[1] === w)![0];
    expect(at("Winston")).toBeCloseTo(10 + 16 * 0.4, 5);
    expect(at("hallway")).toBeCloseTo(40 + 3 * 0.4, 5);
    // A word heard differently ("thirteen" as "13", "coloured" as "colored") sits between its neighbours.
    expect(at("thirteen.")).toBeGreaterThan(at("striking"));
    expect(at("thirteen.")).toBeLessThan(at("Winston"));
    expect(at("coloured")).toBeGreaterThan(at("a"));
  });

  test("a stretch the narrator skipped lights at once, at the word before it", () => {
    const heard = [
      ...read("Chapter one. It was a bright cold day in April and the clocks were striking thirteen. Winston Smith his chin nuzzled into his breast in an effort to escape the vile wind slipped quickly through the glass doors of victory mansions.", 0),
      ...read("Chapter two. The hallway smelt of boiled cabbage and old rag mats. At one end of it a coloured poster too large for indoor display had been tacked to the wall.", 120),
    ];
    const { words: timed } = alignBook(BOOK, heard);
    const contents = timed.findIndex((w) => w[1] === "Contents");
    const mansions = timed[contents - 1]!;
    expect(mansions[1]).toBe("Mansions.");
    // The table of contents was never read: it lights with "Mansions.", not spread over the two minutes after it.
    for (const w of timed.slice(contents, contents + 5)) expect(w[0]).toBe(mansions[0]);
  });

  test("what comes after the last word read (notes, an index, the next volume) gets no time: the page doesn't jump to the end", () => {
    const heard = read("Chapter one. It was a bright cold day in April and the clocks were striking thirteen. Winston Smith his chin nuzzled into his breast in an effort to escape the vile wind slipped quickly through the glass doors of victory mansions.");
    const { words: timed } = alignBook(BOOK, heard);
    expect(timed.at(-1)![1]).toBe("Mansions.");
  });

  test("another book's recording matches too little to keep", () => {
    const heard = read("Call me Ishmael. Some years ago never mind how long precisely having little or no money in my purse and nothing particular to interest me on shore I thought I would sail about a little and see the watery part of the world.");
    expect(alignBook(BOOK, heard).matched).toBeLessThan(0.3);
  });

  test("a long book stays quick", () => {
    const para = (i: number) => `Paragraph ${i} tells of the harbour at Kirkwall${i}, where the boats come in at dawn and the gulls follow them home.`;
    const book = Array.from({ length: 8000 }, (_, i) => para(i)).join("\n\n");
    const heard = read(book.replace(/\n+/g, " "));
    const start = performance.now();
    const { matched } = alignBook(book, heard);
    expect(matched).toBeGreaterThan(0.99);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

// Attaching: the Mac hears the recording (a stand-in helper here, ORE_TRANSCRIBE), checks it reads this
// book, and keeps the recording and what was heard beside the source.
describe("attachAudiobook", () => {
  const TEXT = "# The Harbour\n\nThe boats come in at dawn and the gulls follow them home. Old Magnus mends his nets beside the slipway while the kettle sings.\n\n## Evening\n\nBy dusk the harbour is quiet and the lamps are lit along the quay.";
  const cue = (i: number, text: string) => `00:00:${String(i * 5).padStart(2, "0")}.000 --> 00:00:${String(i * 5 + 5).padStart(2, "0")}.000\n${text}\n\n`;
  const stand = (vtt: string, then = "") => {
    const dir = mkdtempSync(join(tmpdir(), "ore-tx-"));
    writeFileSync(join(dir, "out.vtt"), vtt);
    writeFileSync(join(dir, "transcribe"), `#!/bin/sh\necho "progress 1" >&2; cat '${join(dir, "out.vtt")}'; ${then}\n`);
    chmodSync(join(dir, "transcribe"), 0o755);
    return join(dir, "transcribe");
  };
  const recording = (ext = "m4b") => {
    const f = join(mkdtempSync(join(tmpdir(), "ore-book-")), `harbour.${ext}`);
    writeFileSync(f, new Uint8Array(4096).fill(7));
    return f;
  };
  const was = process.env.ORE_TRANSCRIBE;
  afterEach(() => {
    if (was === undefined) delete process.env.ORE_TRANSCRIBE;
    else process.env.ORE_TRANSCRIBE = was;
  });
  const book = async () => {
    const lib = await tempLibrary();
    const md = join(mkdtempSync(join(tmpdir(), "ore-md-")), "harbour.md");
    writeFileSync(md, TEXT);
    return { lib, id: (await addSource(lib, md)).meta.id };
  };
  const READ = "WEBVTT\n\n" + cue(0, "The harbour.") + cue(1, "The boats come in at dawn and the gulls follow them home.") + cue(2, "Old Magnus mends his nets beside the slipway while the kettle sings.") + cue(3, "Evening.") + cue(4, "By dusk the harbor is quiet and the lamps are lit along the key.");

  test("the book's own words come back timed, and the recording plays from the source's folder", async () => {
    const { lib, id } = await book();
    process.env.ORE_TRANSCRIBE = stand(READ);
    expect(audioOf(findItem(lib, id), lib)).toBeNull();
    const r = await attachAudiobook(lib, id, recording());
    expect(r.heard).toBeGreaterThan(0.8);
    const item = findItem(lib, id);
    const audio = audioOf(item, lib)!;
    expect(audio.file).toBe(join(item.dir, "audiobook.m4b"));
    expect(readFileSync(audio.file)).toEqual(Buffer.from(new Uint8Array(4096).fill(7)));
    expect(audio.words.map((w) => w[1]).join(" ")).toContain("By dusk the harbour is quiet and the lamps are lit along the quay.");
    expect(audio.words.find((w) => w[1] === "Magnus")![0]).toBeGreaterThanOrEqual(10);
    expect(audio.words.find((w) => w[1] === "dusk")![0]).toBeGreaterThanOrEqual(20);
    // The book's text is untouched.
    expect(item.body.trim()).toBe(TEXT);
    // The match is kept in the index, and made again once the text changes (a cut, an edit).
    const kept = join(lib.root, ".index", "audiobooks", `${id}.json`);
    expect(JSON.parse(readFileSync(kept, "utf8")).words).toEqual(audio.words);
    writeFileSync(item.docPath, readFileSync(item.docPath, "utf8").replace("Old Magnus mends his nets beside the slipway while the kettle sings.", ""));
    const cut = audioOf(findItem(lib, id), lib)!.words.map((w) => w[1]);
    expect(cut).not.toContain("Magnus");
    expect(cut).toContain("dusk");
  });

  test("a second recording takes the first one's place; --remove takes it away", async () => {
    const { lib, id } = await book();
    process.env.ORE_TRANSCRIBE = stand(READ);
    await attachAudiobook(lib, id, recording("m4b"));
    await attachAudiobook(lib, id, recording("mp3"));
    const item = findItem(lib, id);
    expect(readdirSync(item.dir).filter((f) => f.startsWith("audiobook.")).sort()).toEqual(["audiobook.mp3", "audiobook.vtt"]);
    expect(removeAudiobook(lib, id)).toBe(true);
    expect(readdirSync(item.dir).filter((f) => f.startsWith("audiobook."))).toEqual([]);
    expect(audioOf(findItem(lib, id), lib)).toBeNull();
    // Taken away, not destroyed: Undo puts it back.
    expect(restoreAudiobook(lib, id)).toBe(true);
    expect(readdirSync(item.dir).filter((f) => f.startsWith("audiobook.")).sort()).toEqual(["audiobook.mp3", "audiobook.vtt"]);
    expect(audioOf(findItem(lib, id), lib)!.words.length).toBeGreaterThan(20);
    expect(restoreAudiobook(lib, id)).toBe(false);
  });

  test("the recording it already keeps can be given again (heard anew), and a copy that fails leaves the old one", async () => {
    const { lib, id } = await book();
    process.env.ORE_TRANSCRIBE = stand(READ);
    await attachAudiobook(lib, id, recording());
    const kept = join(findItem(lib, id).dir, "audiobook.m4b");
    await attachAudiobook(lib, id, kept);
    expect(readFileSync(kept).length).toBe(4096);
    // The file goes missing while it is heard: the copy fails after the listening, and the old recording stays.
    const gone = recording("mp3");
    process.env.ORE_TRANSCRIBE = stand(READ, `rm "$1"`);
    await expect(attachAudiobook(lib, id, gone)).rejects.toThrow();
    expect(readdirSync(findItem(lib, id).dir).filter((f) => /audiobook/.test(f)).sort()).toEqual(["audiobook.m4b", "audiobook.vtt"]);
  });

  test("a Feed preview is refused: there is no source to read along yet", async () => {
    const { lib, id } = await book();
    await updateItemMeta(lib, id, (m) => ({ ...m, preview: "A first paragraph." }));
    await expect(attachAudiobook(lib, id, recording())).rejects.toThrow(/Keep .* first/);
  });

  test("another book's recording is refused with the next step, and nothing is kept", async () => {
    const { lib, id } = await book();
    process.env.ORE_TRANSCRIBE = stand("WEBVTT\n\n" + cue(0, "Call me Ishmael. Some years ago, never mind how long precisely,") + cue(1, "having little or no money in my purse, I thought I would sail about a little."));
    await expect(attachAudiobook(lib, id, recording())).rejects.toThrow(/doesn’t read this text.*same book and edition/s);
    expect(readdirSync(findItem(lib, id).dir).filter((f) => f.startsWith("audiobook."))).toEqual([]);
  });

  // F-new-file-language: every book was heard in the Mac's own language, so another's matched nothing after an hour.
  test("a book in Spanish is heard in Spanish and matched; one in Japanese is refused before it is heard", async () => {
    const lib = await tempLibrary();
    const from = mkdtempSync(join(tmpdir(), "ore-md-"));
    const add = async (name: string, text: string) => {
      writeFileSync(join(from, name), text);
      return (await addSource(lib, join(from, name))).meta.id;
    };
    const lines = ["El puerto.", "Los barcos llegan al amanecer y las gaviotas los siguen hasta la casa.", "El viejo Magnus remienda sus redes junto a la rampa mientras canta la tetera.", "Al anochecer el puerto está en calma y las lámparas brillan a lo largo del muelle."];
    process.env.ORE_TRANSCRIBE = stand("WEBVTT\n\n" + lines.map((l, i) => cue(i, l)).join(""), `echo "$2" > '${join(from, "language")}'`);
    const id = await add("puerto.md", `# El puerto\n\n${lines.slice(1).join(" ")}`);
    expect((await attachAudiobook(lib, id, recording())).heard).toBeGreaterThan(0.8);
    expect(readFileSync(join(from, "language"), "utf8").trim()).toBe("es");
    expect(audioOf(findItem(lib, id), lib)!.words.find((w) => w[1] === "lámparas")![0]).toBeGreaterThanOrEqual(15);
    writeFileSync(join(from, "language"), "not heard");
    const ja = await add("minato.md", "# 港\n\n夜明けに船が帰ってきて、かもめがそのあとを追う。老いたマグヌスは網をつくろい、やかんが歌う。");
    await expect(attachAudiobook(lib, ja, recording())).rejects.toThrow(/can’t yet match a recording to 港.*Add the recording as its own source instead/);
    expect(readFileSync(join(from, "language"), "utf8")).toBe("not heard");
  });

  test("the same recording heard for a book in another language is heard again, in that language", async () => {
    const lib = await tempLibrary();
    const from = mkdtempSync(join(tmpdir(), "ore-md-"));
    const add = async (name: string, text: string) => {
      writeFileSync(join(from, name), text);
      return (await addSource(lib, join(from, name))).meta.id;
    };
    const parts = join(from, "parts");
    mkdirSync(parts);
    for (const n of ["1.mp3", "2.mp3"]) writeFileSync(join(parts, n), new Uint8Array(4096).fill(7));
    const lines = ["Los barcos llegan al amanecer y las gaviotas los siguen hasta la casa.", "El viejo Magnus remienda sus redes junto a la rampa mientras canta la tetera."];
    process.env.ORE_TRANSCRIBE = stand("WEBVTT\n\n" + lines.map((l, i) => cue(i, l)).join(""), `echo "$2" >> '${join(from, "languages")}'`);
    // Heard for an English book first: it doesn't match, and what was heard is kept for the next try.
    const english = await add("harbour.md", "# The harbour\n\nThe boats come home at dawn and the gulls follow them all the way to the house where old Magnus mends his nets.");
    await expect(attachAudiobook(lib, english, parts)).rejects.toThrow(/doesn’t read this text/);
    await attachAudiobook(lib, await add("puerto.md", `# El puerto\n\n${lines.join(" ")}`), parts);
    const heard = readFileSync(join(from, "languages"), "utf8").split("\n").slice(0, -1);
    expect(heard).toHaveLength(4);
    expect(heard.slice(2)).toEqual(["es", "es"]);
  });

  test("a file that isn't a recording, and a source with sound of its own, are refused", async () => {
    const { lib, id } = await book();
    const pdf = join(mkdtempSync(join(tmpdir(), "ore-x-")), "book.pdf");
    writeFileSync(pdf, "x");
    await expect(attachAudiobook(lib, id, pdf)).rejects.toThrow(/m4b, m4a, mp3/);
    await expect(attachAudiobook(lib, id, "/nowhere/book.m4b")).rejects.toThrow(/No file at/);
    process.env.ORE_TRANSCRIBE = stand(READ);
    const mp3 = join(mkdtempSync(join(tmpdir(), "ore-x-")), "episode.mp3");
    writeFileSync(mp3, new Uint8Array(64));
    const episode = await addSource(lib, mp3);
    await expect(attachAudiobook(lib, episode.meta.id, recording())).rejects.toThrow(/already has its own recording/);
  });

  // A book in many files (one mp3 a chapter): a folder, or the files themselves, attach as one book.
  describe("in parts", () => {
    const ONE = "WEBVTT\n\n" + cue(0, "The harbour.") + cue(1, "The boats come in at dawn and the gulls follow them home.") + cue(2, "Old Magnus mends his nets beside the slipway while the kettle sings.");
    const TWO = "WEBVTT\n\n" + cue(0, "Evening.") + cue(1, "By dusk the harbour is quiet and the lamps are lit along the quay.");
    /** Hears each file as the transcript named for it, and counts each hearing in `heard.log`. */
    const standParts = (by: Record<string, string>) => {
      const dir = mkdtempSync(join(tmpdir(), "ore-tx-"));
      for (const [name, vtt] of Object.entries(by)) writeFileSync(join(dir, `${name}.vtt`), vtt);
      writeFileSync(join(dir, "transcribe"), `#!/bin/sh\nn=$(basename "$1")\necho "$n" >> '${join(dir, "heard.log")}'\n[ -f '${dir}'/"$n.vtt" ] || { echo "no speech engine today" >&2; exit 1; }\necho "progress 1" >&2; cat '${dir}'/"$n.vtt"\n`);
      chmodSync(join(dir, "transcribe"), 0o755);
      return { bin: join(dir, "transcribe"), heard: () => readFileSync(join(dir, "heard.log"), "utf8").trim().split("\n") };
    };
    const folder = () => {
      const dir = join(mkdtempSync(join(tmpdir(), "ore-parts-")), "The Harbour");
      mkdirSync(dir);
      // Named as such folders are: 2 before 10, with a cover and a cue sheet beside them.
      writeFileSync(join(dir, "The Harbour - 2.mp3"), new Uint8Array(2048).fill(2));
      writeFileSync(join(dir, "The Harbour - 10.mp3"), new Uint8Array(1024).fill(10));
      writeFileSync(join(dir, "The Harbour.jpg"), "cover");
      writeFileSync(join(dir, "The Harbour.cue"), "cue");
      return dir;
    };
    const ours = (dir: string) => readdirSync(dir).filter((f) => f.startsWith("audiobook")).sort();

    test("discs in folders of their own read disc by disc, and a file given twice is one part", async () => {
      const { lib, id } = await book();
      process.env.ORE_TRANSCRIBE = standParts({ "01.mp3": ONE, "02.mp3": TWO }).bin;
      const root = mkdtempSync(join(tmpdir(), "ore-discs-"));
      for (const [disc, n, byte] of [["Disc 1", "01", 1], ["Disc 1", "02", 2], ["Disc 2", "01", 3]] as const) {
        mkdirSync(join(root, disc), { recursive: true });
        writeFileSync(join(root, disc, `${n}.mp3`), new Uint8Array(512 * byte).fill(byte));
      }
      const r = await attachAudiobook(lib, id, [join(root, "Disc 2"), join(root, "Disc 1"), join(root, "Disc 1", "02.mp3")]);
      expect(r.parts).toBe(3);
      const dir = findItem(lib, id).dir;
      expect(["01", "02", "03"].map((n) => readFileSync(join(dir, `audiobook-${n}.mp3`))[0])).toEqual([1, 2, 3]);
    });

    test("a folder of parts plays as one book: the parts in their order, each word timed on one timeline", async () => {
      const { lib, id } = await book();
      process.env.ORE_TRANSCRIBE = standParts({ "The Harbour - 2.mp3": ONE, "The Harbour - 10.mp3": TWO }).bin;
      const r = await attachAudiobook(lib, id, folder());
      expect(r.heard).toBeGreaterThan(0.8);
      const item = findItem(lib, id);
      expect(ours(item.dir)).toEqual(["audiobook-01.mp3", "audiobook-01.vtt", "audiobook-02.mp3", "audiobook-02.vtt"]);
      // Each part is the file given, byte for byte.
      expect(readFileSync(join(item.dir, "audiobook-01.mp3"))[0]).toBe(2);
      expect(readFileSync(join(item.dir, "audiobook-02.mp3"))[0]).toBe(10);
      const audio = audioOf(item, lib)!;
      expect(audio.file).toBe(join(item.dir, "audiobook-01.mp3"));
      expect(audio.parts!.map((p) => p.file)).toEqual([join(item.dir, "audiobook-01.mp3"), join(item.dir, "audiobook-02.mp3")]);
      // The second part starts after all the first one says (its last words begin at 0:10).
      const at = audio.parts![1]!.at;
      expect(audio.parts![0]!.at).toBe(0);
      expect(at).toBeGreaterThan(10);
      expect(audio.length!).toBeGreaterThan(at + 5);
      const t = (w: string) => audio.words.find((x) => x[1] === w)![0];
      expect(t("Magnus")).toBeGreaterThanOrEqual(10);
      expect(t("Magnus")).toBeLessThan(at);
      expect(t("dusk")).toBeGreaterThanOrEqual(at + 5);
      const times = audio.words.map((w) => w[0]);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      // The kept match gives the parts back too.
      expect(audioOf(findItem(lib, id), lib)!.parts).toEqual(audio.parts);
    });

    test("the files themselves can be given, in any order; one file after takes the parts' place; remove and put back move every part", async () => {
      const { lib, id } = await book();
      const dir = folder();
      process.env.ORE_TRANSCRIBE = standParts({ "The Harbour - 2.mp3": ONE, "The Harbour - 10.mp3": TWO }).bin;
      await attachAudiobook(lib, id, [join(dir, "The Harbour - 10.mp3"), join(dir, "The Harbour - 2.mp3")]);
      const item = findItem(lib, id);
      expect(readFileSync(join(item.dir, "audiobook-01.mp3"))[0]).toBe(2);
      expect(removeAudiobook(lib, id)).toBe(true);
      expect(ours(item.dir)).toEqual([]);
      expect(restoreAudiobook(lib, id)).toBe(true);
      expect(ours(item.dir).length).toBe(4);
      expect(audioOf(findItem(lib, id), lib)!.parts!.length).toBe(2);
      process.env.ORE_TRANSCRIBE = stand(READ);
      await attachAudiobook(lib, id, recording("m4b"));
      expect(ours(item.dir)).toEqual(["audiobook.m4b", "audiobook.vtt"]);
      expect(audioOf(findItem(lib, id), lib)!.parts).toBeUndefined();
    });

    test("a part that can't be heard keeps nothing, and the next try hears only what is left", async () => {
      const { lib, id } = await book();
      const dir = folder();
      const first = standParts({ "The Harbour - 2.mp3": ONE });
      process.env.ORE_TRANSCRIBE = first.bin;
      await expect(attachAudiobook(lib, id, dir)).rejects.toThrow(/Couldn’t transcribe/);
      expect(ours(findItem(lib, id).dir)).toEqual([]);
      const second = standParts({ "The Harbour - 10.mp3": TWO });
      process.env.ORE_TRANSCRIBE = second.bin;
      await attachAudiobook(lib, id, dir);
      expect(second.heard()).toEqual(["The Harbour - 10.mp3"]);
      expect(audioOf(findItem(lib, id), lib)!.parts!.length).toBe(2);
    });

    test("a folder with no sound in it is refused with the next step", async () => {
      const { lib, id } = await book();
      const dir = mkdtempSync(join(tmpdir(), "ore-empty-"));
      writeFileSync(join(dir, "book.pdf"), "x");
      await expect(attachAudiobook(lib, id, dir)).rejects.toThrow(/no sound files/i);
    });
  });
});
