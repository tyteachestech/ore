import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addHighlight, anchorAnnotations } from "../src/annotations.ts";
import { addCourse, type CoursePlan } from "../src/ingest/course.ts";
import { addSource, embeddedVideo, reimportSource, transcriptOf } from "../src/ingest/index.ts";
import { cutsOffCaptions, readCaptions } from "../src/ingest/youtube.ts";
import { createItem, findItem, setItemArchived } from "../src/items.ts";
import { tempLibrary } from "./helpers.ts";

// A page with written text and a video (D92): one source holds the page's text, then the transcript.

const VTT = "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nWelcome to the platform tour.\n\n00:00:04.000 --> 00:00:08.000\nToday we call the API.\n";
const TEXT = `<p>${"The Claude Platform is the API, the SDKs and the console, the pieces you build with. ".repeat(10)}</p><h2>Three layers</h2><p>Primitives, infrastructure and controls.</p>`;
const embed = (id: string) => `<iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0"></iframe>`;
const article = (body: string) => `<html><head><title>Platform tour</title></head><body><article><h1>Platform tour</h1>${body}</article></body></html>`;

// A stand-in yt-dlp: prints the video's info with an English caption track the fetch below serves.
const realPath = process.env.PATH;
const realFetch = globalThis.fetch;
let log = "";
beforeAll(() => {
  const bin = mkdtempSync(join(tmpdir(), "ore-ytdlp-"));
  const info = JSON.stringify({ title: "Platform tour video", channel: "Anthropic", upload_date: "20261020", webpage_url: "https://www.youtube.com/watch?v=abcdefghijk", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] } });
  writeFileSync(join(bin, "yt-dlp"), `#!/bin/sh\necho x >> "${bin}/calls"\ncat <<'JSON'\n${info}\nJSON\n`);
  chmodSync(join(bin, "yt-dlp"), 0o755);
  process.env.PATH = `${bin}:${realPath}`;
  log = join(bin, "calls");
});
afterAll(() => {
  process.env.PATH = realPath;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});
/** How many times yt-dlp ran. */
const calls = () => (existsSync(log) ? readFileSync(log, "utf8").split("\n").length - 1 : 0);
function serve(pages: Record<string, string>, captions = VTT) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === "https://captions.test/en.vtt") return new Response(captions);
    const html = pages[url];
    return html ? new Response(html, { headers: { "content-type": "text/html" } }) : new Response("nope", { status: 404 });
  }) as typeof fetch;
}

describe("a page's video", () => {
  test("is the one YouTube video it embeds; none, or several, is no video", () => {
    expect(embeddedVideo(article(TEXT + embed("abcdefghijk")))).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    expect(embeddedVideo(article(TEXT + embed("abcdefghijk") + embed("abcdefghijk")))).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    expect(embeddedVideo(article(TEXT + embed("abcdefghijk") + embed("zyxwvutsrqp")))).toBeUndefined();
    expect(embeddedVideo(article(TEXT + `<iframe src="https://player.vimeo.com/video/1"></iframe>`))).toBeUndefined();
    expect(embeddedVideo(article(TEXT))).toBeUndefined();
    expect(embeddedVideo(article(`${TEXT}<!-- ${embed("zyxwvutsrqp")} -->${embed("abcdefghijk")}`))).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    expect(embeddedVideo(article(`${TEXT}<script>const open = "<!--";</script>${embed("abcdefghijk")}<!-- foot -->`))).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
    const video = { "@type": "VideoObject", embedUrl: "https://www.youtube.com/embed/abcdefghijk" };
    expect(embeddedVideo(ld({ "@graph": [null, video] }))).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    expect(embeddedVideo(ld(video) + embed("zyxwvutsrqp"))).toBeUndefined();
    expect(embeddedVideo(ld({ "@type": "ItemList", itemListElement: [video] }))).toBeUndefined();
    expect(embeddedVideo(ld({ ...video, embedUrl: "https://elsewhere.test/embed/abcdefghijk" }))).toBeUndefined();
  });
});

describe("adding a page with a video", () => {
  test("keeps the page's text, then the transcript, and plays the video", async () => {
    const lib = await tempLibrary();
    const url = "https://example.com/tour";
    serve({ [url]: article(TEXT + embed("abcdefghijk")) });
    const item = await addSource(lib, url);
    expect(item.meta.type).toBe("article");
    expect(item.meta.url).toBe(url);
    expect(item.meta.video).toBe("https://www.youtube.com/watch?v=abcdefghijk");
    // The transcript first, where the video sits, then the page's text after the marker the reader splits at.
    expect(item.body.indexOf("[00:00] Welcome")).toBeLessThan(item.body.indexOf("<!-- end of video transcript -->"));
    expect(item.body.indexOf("<!-- end of video transcript -->")).toBeLessThan(item.body.indexOf("Three layers"));
    expect(item.body).toContain("[00:00] Welcome to the platform tour.");
    const t = transcriptOf(findItem(lib, item.meta.id))!;
    expect(t.video).toBe("abcdefghijk");
    expect(t.words[0]).toEqual([0, "Welcome"]);
  });

  test("a shorter copy cannot replace the video transcript saved while a reimport was in flight", async () => {
    const lib = await tempLibrary();
    serve({});
    const item = await addSource(lib, "https://www.youtube.com/watch?v=abcdefghijk");
    const longer = VTT + "\n00:00:08.000 --> 00:00:10.000\nKeep the answer.\n";
    await expect(reimportSource(lib, item.meta.id, { turn: async (write) => {
      serve({}, longer);
      const full = await reimportSource(lib, item.meta.id);
      addHighlight(full.item, { exact: "Keep the answer.", intent: "keep" });
      return write();
    } })).rejects.toThrow(/transcript/);
    const current = findItem(lib, item.meta.id);
    expect(readFileSync(join(current.dir, "source.vtt"), "utf8")).toBe(longer);
    expect(anchorAnnotations(current).some((a) => a.exact === "Keep the answer." && a.anchor)).toBe(true);
    // A real edit may be shorter without being a cut-off start of the previous transcript.
    serve({}, VTT.replace("Welcome to the platform tour.", "A new tour."));
    expect((await reimportSource(lib, item.meta.id)).item.body).toContain("A new tour.");
  });

  // Codex's fourth round on the month 4 fixes: each of these replaced a whole transcript, and took his highlight.
  test("a copy with words missing never replaces the transcript he has, whatever else changed", async () => {
    const cue = (i: number, t: string) => `00:00:0${i}.000 --> 00:00:0${i + 1}.000\n${t}`;
    const talk = (...said: string[]) => ["WEBVTT", ...said.map((t, i) => cue(i, t))].join("\n\n");
    const whole = talk("Welcome to the tour.", "The answer is in the middle.", "The end of the talk.");
    const cuts = [talk("welcome to the tour", "The answer is in the middle."), talk("Welcome to the tour.", " ", "The end of the talk."), talk("Welcome to the tour.", "&#160;", "The end of the talk.")];
    const file = "https://example.com/talk.vtt";
    for (const url of ["https://www.youtube.com/watch?v=abcdefghijk", file]) {
      const lib = await tempLibrary();
      const send = (vtt: string) => (url === file ? serve({ [file]: vtt }) : serve({}, vtt));
      send(whole);
      const item = await addSource(lib, url);
      for (const cut of cuts) {
        send(cut);
        await expect(reimportSource(lib, item.meta.id)).rejects.toThrow(/transcript/);
        expect(findItem(lib, item.meta.id).body).toBe(item.body);
      }
      // The same words in new clothes are no loss.
      send(talk("welcome to the tour", "The answer is in the MIDDLE", "The end of the talk!"));
      expect((await reimportSource(lib, item.meta.id)).item.body).toContain("MIDDLE");
    }
  });

  test("a tidied copy comes in, and another track only with every word of the one he has", () => {
    const talk = (...said: string[]) => ["WEBVTT", ...said.map((t, i) => `00:00:0${i}.000 --> 00:00:0${i + 1}.000\n${t}`)].join("\n\n");
    const um = talk("So um welcome to the tour.", "We we begin now.");
    expect(cutsOffCaptions(um, talk("So welcome to the tour.", "We begin now."))).toBe(false);
    expect(cutsOffCaptions(um, talk("So um welcome to the tour.", "We we begin now"))).toBe(false);
    // Captions that rolled, and no longer do.
    expect(cutsOffCaptions(talk("hello everyone", "hello everyone\nwelcome to the tour", "welcome to the tour\nthe end"), talk("Hello everyone.", "Welcome to the tour.", "The end."))).toBe(false);
    // A repeated line cut short, its first copy in capitals.
    expect(cutsOffCaptions(talk("hello everyone", "hello everyone\nwelcome to the tour", "welcome to the tour\nthe end"), talk("Hello everyone", "hello everyone\nwelcome to the tour", "welcome to"))).toBe(true);
    // YouTube's own hearing of half the talk, or a language close to his.
    expect(readCaptions(talk("So hmm welcome to the tour."), [], um, true)).toBeUndefined();
    expect(readCaptions(talk("a casa de la mar", "e o barco"), [], talk("la casa de la mar", "y el barco"), true)).toBeUndefined();
    expect(readCaptions(talk("So, um, welcome to the tour.", "We, we begin now."), [], um, true)).toContain("We, we begin now.");
    expect(readCaptions(talk("Yes or nothing."), [], talk("Yes or no."), true)).toBeUndefined();
  });

  test("a captions file with a time that can't be read keeps every word, added or read again", async () => {
    const url = "https://example.com/talk.vtt";
    const file = (time: string, first = "Welcome to the tour.") => `WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n${first}\n\n${time}\nThe answer is here.\n`;
    for (const time of ["00:00:05,000 --> 00:00:07,000", "00:00:05.000 -->", "5.000 --> 7.000", "00:00:60.000 --> 00:01:02.000", "00:00:05:000 --> 00:00:07:000", "00:00:05.000 --> bad"]) {
      const lib = await tempLibrary();
      serve({ [url]: file(time) });
      const item = await addSource(lib, url);
      expect(item.body, time).toContain("The answer is here.");
      expect(item.body).not.toContain("NaN");
      serve({ [url]: file(time, "Welcome to our tour.") });
      expect((await reimportSource(lib, item.meta.id)).item.body).toMatch(/our tour\. The answer is here\./);
    }
    // A comment ends in an arrow too, and is not spoken.
    serve({ [url]: file("<!-- a note -->\nNot said.\n\n00:00:05.000 --> 00:00:07.000") });
    expect((await addSource(await tempLibrary(), url)).body).not.toContain("Not said");
    // The saved copy is read in its own encoding.
    const lib = await tempLibrary();
    const wide = (s: string) => new Uint8Array(Buffer.from(`\ufeff${s}`, "utf16le"));
    const send = (s: string) => void (globalThis.fetch = (async () => new Response(wide(s), { headers: { "content-type": "text/vtt" } })) as unknown as typeof fetch);
    send(file("00:00:05.000 --> 00:00:07.000"));
    const item = await addSource(lib, url);
    expect(item.body).toContain("The answer is here.");
    send(file("00:00:05.000 --> 00:00:07.000").split("\n\n").slice(0, 2).join("\n\n"));
    await expect(reimportSource(lib, item.meta.id)).rejects.toThrow(/transcript/);
  });

  test("a page's captions in another language never replace the ones he has", async () => {
    const page = "https://ocw.mit.edu/courses/tour/";
    const track = (lang: string) => `<track kind="captions" src="/${lang}.vtt" srclang="${lang}">`;
    const html = article(`${TEXT}<video data-setup='{"sources": [{"src": "https://www.youtube.com/embed/abcdefghijk"}]}'>${track("en")}${track("es")}</video>${embed("abcdefghijk")}`);
    const es = VTT.replace("Welcome to the platform tour.", "Bienvenidos a la visita.").replace("Today we call the API.", "Hoy llamamos a la API.");
    const lib = await tempLibrary();
    serve({ [page]: html, "https://ocw.mit.edu/en.vtt": VTT, "https://ocw.mit.edu/es.vtt": es }, "WEBVTT\n");
    const item = await addSource(lib, page);
    expect(item.body).toContain("Today we call the API.");
    serve({ [page]: html, "https://ocw.mit.edu/es.vtt": es }, "WEBVTT\n");
    await expect(reimportSource(lib, item.meta.id)).rejects.toThrow(/transcript/);
    expect(findItem(lib, item.meta.id).body).toBe(item.body);
    // With no copy to lose, it is better than none.
    expect((await addSource(await tempLibrary(), page)).body).toContain("Hoy llamamos");
  });

  test("a video whose first captions are empty or hold nothing to see gets the next ones", async () => {
    const good = "https://captions.test/auto.vtt";
    const bin = mkdtempSync(join(tmpdir(), "ore-ytdlp-"));
    writeFileSync(join(bin, "yt-dlp"), `#!/bin/sh\ncat <<'JSON'\n${JSON.stringify({ title: "Tour", webpage_url: "https://www.youtube.com/watch?v=abcdefghijk", language: "en", subtitles: { en: [{ ext: "vtt", url: "https://captions.test/en.vtt" }] }, automatic_captions: { "en-orig": [{ ext: "vtt", url: good }] } })}\nJSON\n`);
    chmodSync(join(bin, "yt-dlp"), 0o755);
    const path = process.env.PATH;
    process.env.PATH = `${bin}:${path}`;
    try {
      for (const nothing of ["WEBVTT\n", "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n&#160;\n", "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n\u200b\n"]) {
        serve({ [good]: VTT }, nothing);
        expect((await addSource(await tempLibrary(), "https://www.youtube.com/watch?v=abcdefghijk")).body).toContain("Today we call the API.");
        serve({ [good]: nothing }, nothing);
        await expect(addSource(await tempLibrary(), "https://www.youtube.com/watch?v=abcdefghijk")).rejects.toThrow(/transcript is empty/);
      }
    } finally {
      process.env.PATH = path;
    }
  });

  test("a video with one caption that can't be read comes in; read again, that track never replaces the copy he has", async () => {
    const cue = (i: number, t: string) => `00:00:0${i}.000 --> 00:00:0${i + 1}.000\n${t}`;
    const track = (odd: string, first = "Welcome to the tour.", last: string[] = []) => ["WEBVTT", cue(1, first), odd, cue(5, "The end of the talk."), ...last].join("\n\n");
    const url = "https://www.youtube.com/watch?v=abcdefghijk";
    for (const odd of [cue(3, ""), cue(3, "one\n\ntwo"), "00:00:04.000 --> 00:00:03.500\nhm", cue(3, "A --> B"), "blank last"]) {
      const made = (first?: string) => (odd === "blank last" ? track(cue(3, "Hm."), first, [cue(7, " ")]) : track(odd, first));
      const lib = await tempLibrary();
      serve({}, made());
      const item = await addSource(lib, url);
      expect(item.body).toContain("Welcome to the tour.");
      expect(item.body).toContain("The end of the talk.");
      // The same track is no loss; a changed one with the odd caption may be.
      expect((await reimportSource(lib, item.meta.id)).item.body).toContain("The end of the talk.");
      serve({}, made("Another start."));
      await expect(reimportSource(lib, item.meta.id)).rejects.toThrow(/transcript/);
      expect(findItem(lib, item.meta.id).body).toContain("Welcome to the tour.");
    }
    // One that stops inside its last cue is half a talk: refused, not saved as if it were whole.
    for (const cut of ["00:00:07.000 --> 00:00:08.000\n", "00:00:07.000 --> 00:0", "00:00:0"]) {
      serve({}, track(cue(3, "Hm."), undefined, [cut]));
      await expect(addSource(await tempLibrary(), url)).rejects.toThrow(/transcript/);
    }
    // One saved on the iPhone holds no words until the Mac brings them: any track is better.
    expect(readCaptions(track(cue(3, "")), [], "WEBVTT\n")).toContain("The end of the talk.");
    // A page's own captions, when YouTube's can't be read at all.
    const page = "https://ocw.mit.edu/courses/tour/";
    const player = `<video data-setup='{"sources": [{"src": "https://www.youtube.com/embed/abcdefghijk"}]}'><track kind="captions" src="/own.vtt" srclang="en"></video>`;
    serve({ [page]: article(TEXT + player.replace('"captions"', '"Captions"') + embed("abcdefghijk")), "https://ocw.mit.edu/own.vtt": track(cue(3, "In the middle.")) }, "WEBVTT\n");
    expect((await addSource(await tempLibrary(), page)).body).toContain("In the middle.");
  });

  test("a page that only wraps its video is the video; a plain page stays an article", async () => {
    const lib = await tempLibrary();
    serve({ "https://example.com/watch": article(`<p>Watch the tour of the Claude Platform below, in a short video with every piece explained by the team that builds it.</p>${"<p>A few words.</p>".repeat(4)}` + embed("abcdefghijk")), "https://example.com/read": article(TEXT) });
    const wrap = await addSource(lib, "https://example.com/watch");
    expect(wrap.meta.type).toBe("youtube");
    expect(wrap.body.startsWith("[00:00] Welcome")).toBe(true);
    const plain = await addSource(lib, "https://example.com/read");
    expect(plain.meta.type).toBe("article");
    expect(plain.meta.video).toBeUndefined();
  });
});

const lessonUrl = "https://academy.claude.com/courses/platform/what-is-it";
const plan: CoursePlan = { title: "Platform 101", url: "https://academy.claude.com/courses/platform", lessons: [{ title: "What is it?", url: lessonUrl, video: "https://www.youtube.com/watch?v=abcdefghijk" }] };

describe("a course lesson with a video", () => {
  test("holds the lesson page's text and the video's transcript", async () => {
    const lib = await tempLibrary();
    serve({ [lessonUrl]: article(TEXT) });
    const r = await addCourse(lib, plan);
    const lesson = r.added[0]!;
    expect(lesson.meta).toMatchObject({ type: "article", title: "What is it?", url: lessonUrl, video: "https://www.youtube.com/watch?v=abcdefghijk", author: undefined });
    expect(lesson.body).toContain("Three layers");
    expect(lesson.body.startsWith("Platform tour")).toBe(false); // the page's heading, not its text
    expect(lesson.body).toContain("## Video transcript\n\n[00:00] Welcome");
  });

  test("added before as a bare video, it gets the page's text on a re-add, keeping its highlights and id", async () => {
    const lib = await tempLibrary();
    const old = await createItem(lib, {
      type: "youtube", title: "What is it?", url: "https://www.youtube.com/watch?v=abcdefghijk", body: "[00:00] Welcome to the platform tour. Today we call the API.\n",
      source: { ext: "vtt", data: VTT }, course: { id: "c1", title: "Platform 101", part: 1, url: plan.url },
    });
    const hl = addHighlight(old, { exact: "Today we call the API.", intent: "keep" });
    serve({ [lessonUrl]: article(TEXT) });
    const before = calls();
    const r = await addCourse(lib, plan);
    expect(r.added).toEqual([]);
    expect(r.filled.map((i) => i.meta.id)).toEqual([old.meta.id]);
    expect(calls()).toBe(before); // the transcript it had is reused, not fetched again
    const now = findItem(lib, old.meta.id);
    expect(now.meta).toMatchObject({ type: "article", url: lessonUrl, video: "https://www.youtube.com/watch?v=abcdefghijk" });
    expect(now.body.indexOf("[00:00] Welcome")).toBeLessThan(now.body.indexOf("Three layers"));
    const a = anchorAnnotations(now).find((x) => x.id === hl.id)!;
    expect(now.body.slice(a.anchor!.start, a.anchor!.end)).toBe("Today we call the API.");
    expect(transcriptOf(now)!.video).toBe("abcdefghijk");
    // Once filled, a re-add leaves it be.
    expect((await addCourse(lib, plan)).filled).toEqual([]);
  });
});

describe("reimporting a lesson added as a bare video", () => {
  test("reads its page again from the course, by its place in it, and keeps the highlights", async () => {
    const lib = await tempLibrary();
    const old = await createItem(lib, {
      type: "youtube", title: "What is it?", url: "https://www.youtube.com/watch?v=abcdefghijk", body: "[00:00] Welcome to the platform tour. Today we call the API.\n",
      source: { ext: "vtt", data: VTT }, course: { id: "c1", title: "Platform 101", part: 1, url: plan.url },
    });
    const hl = addHighlight(old, { exact: "Today we call the API.", intent: "keep" });
    serve({
      [plan.url]: `<html><head><title>Platform 101 · Claude Academy</title></head><body><h1>Platform 101</h1><a href="/courses/platform/what-is-it">What is it?</a></body></html>`,
      // The lesson's page preloads its own script, which names its video.
      "https://academy.claude.com/assets/v1/content/courses/platform/lessons/01-what-is-it/index-x1.js": `player({youtubeId:"abcdefghijk"})`,
      [lessonUrl]: article(TEXT).replace("</head>", `<link rel="modulepreload" href="/assets/v1/content/courses/platform/lessons/01-what-is-it/index-x1.js"></head>`),
    });
    const r = await reimportSource(lib, old.meta.id);
    expect(r.changed).toBe(true);
    expect(r.item.meta).toMatchObject({ type: "article", url: lessonUrl, video: "https://www.youtube.com/watch?v=abcdefghijk" });
    expect(r.item.body).toContain("Three layers");
    expect(r.item.body).toContain("## Video transcript\n\n[00:00] Welcome");
    const a = anchorAnnotations(r.item).find((x) => x.id === hl.id)!;
    expect(r.item.body.slice(a.anchor!.start, a.anchor!.end)).toBe("Today we call the API.");
  });
});


test("a shifted pre-D92 lesson fills its own page and retains its new position, restoration and filing", async () => {
  const lib = await tempLibrary();
  const old = await createItem(lib, {
    type: "youtube", title: "What is it?", url: "https://www.youtube.com/watch?v=abcdefghijk", body: "[00:00] Welcome to the platform tour. Today we call the API.\n",
    source: { ext: "vtt", data: VTT }, course: { id: "c1", title: "Platform 101", part: 1, url: plan.url },
  });
  const highlight = addHighlight(old, { exact: "Today we call the API.", intent: "keep" });
  await setItemArchived(lib, old.meta.id, true);
  const intro = `${plan.url}/intro`;
  serve({ [intro]: article(TEXT.replaceAll("Three layers", "Introduction")), [lessonUrl]: article(TEXT) });
  const before = calls();
  const result = await addCourse(lib, { ...plan, lessons: [{ title: "Introduction", url: intro }, ...plan.lessons] }, { skills: ["ai"] });
  expect(result.failed).toEqual([]);
  expect(result.added.map((i) => i.meta.url)).toEqual([intro]);
  expect(result.filled.map((i) => i.meta.id)).toEqual([old.meta.id]);
  expect(calls()).toBe(before);
  const now = findItem(lib, old.meta.id);
  expect(now.meta).toMatchObject({ type: "article", url: lessonUrl, skills: ["ai"], course: { part: 2 } });
  expect(now.meta.archived_at).toBeUndefined();
  expect(now.body).toContain("Three layers");
  expect(anchorAnnotations(now).find((a) => a.id === highlight.id)?.anchor).toBeDefined();
});
