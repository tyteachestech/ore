import { expect, test } from "bun:test";
import { pickTracks } from "../src/ingest/youtube.ts";

// Found by the transcript eval (2026-11-12): two videos whose human captions the import passed over.
const vtt = (url: string) => [{ ext: "json3", url: "x" }, { ext: "vtt", url }];

test("human captions named with more than their language are still the human captions", () => {
  // MIT OpenCourseWare's 18.06 lecture: its own captions are "en-qlPKC2UN_YU".
  expect(pickTracks({ language: "en", subtitles: { "en-qlPKC2UN_YU": vtt("human") }, automatic_captions: { "en-orig": vtt("auto"), en: vtt("auto2") } })[0]?.url).toBe("human");
  expect(pickTracks({ language: "en", subtitles: { "en-GB": vtt("gb"), en: vtt("plain") } })[0]?.url).toBe("plain");
});

test("a video with no language named reads the captions in its own language", () => {
  // A Spanish TEDx talk: yt-dlp gives language null, human "es" captions, automatic ones made in Spanish.
  expect(pickTracks({ language: null, subtitles: { es: vtt("human-es") }, automatic_captions: { "es-orig": vtt("auto-es"), en: vtt("translated"), fr: vtt("fr") } })[0]?.url).toBe("human-es");
  expect(pickTracks({ language: null, automatic_captions: { "es-orig": vtt("auto-es"), es: vtt("es2"), fr: vtt("fr") } })[0]?.url).toBe("auto-es");
  expect(pickTracks({ subtitles: { de: vtt("only"), live_chat: [{ ext: "json", url: "chat" }] } })[0]?.url).toBe("only");
});

test("English comes first, human before automatic, and nothing is still nothing", () => {
  expect(pickTracks({ language: "es", subtitles: { es: vtt("es"), en: vtt("en") } })[0]?.url).toBe("en");
  expect(pickTracks({ language: "es", subtitles: { es: vtt("es") }, automatic_captions: { en: vtt("translated") } })[0]?.url).toBe("es");
  expect(pickTracks({ language: "ja", automatic_captions: { en: vtt("translated") } })[0]?.url).toBe("translated");
  expect(pickTracks({ language: "en" })).toEqual([]);
  expect(pickTracks({ language: null, subtitles: { de: vtt("de"), fr: vtt("fr") } })).toEqual([]);
});

// F998: Vimeo's "logged-in" refusal reached him as yt-dlp's own line (--cookies, --netrc, a FAQ link)
// followed by "run brew upgrade yt-dlp", which fixes nothing about a login.
test("a video that needs a sign-in says so and what he can do, never the downloader's flags or an upgrade (F998)", async () => {
  const { videoError } = await import("../src/ingest/youtube.ts");
  const vimeo = "WARNING: x\nERROR: [vimeo] 76979871: The web client only works when logged-in. Use --cookies, --cookies-from-browser, --username and --password, --netrc-cmd, or --netrc (vimeo) to provide account credentials. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp  for how to manually pass cookies";
  const said = videoError(vimeo);
  expect(said).toBe("That video needs a sign-in to watch, so Ore can’t get it. If it has a transcript, copy it and paste it here instead.");
  for (const other of ["ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users.", "ERROR: [youtube] abc: Private video. Sign in if you've been granted access to this video", "ERROR: [x] 1: This video is only available for registered users. Use --cookies"]) expect(videoError(other)).toBe(said);
  // Anything else keeps its reason and the upgrade step, which is what fixes a site that changed.
  expect(videoError("ERROR: [youtube] abc: Video unavailable")).toBe("Couldn’t get that video: [youtube] abc: Video unavailable. Check the link; if it plays in the browser, run `brew upgrade yt-dlp` and try again.");
});

test("YouTube's bot check is not called a sign-in: it says to try again shortly", async () => {
  const { videoError } = await import("../src/ingest/youtube.ts");
  const said = videoError("ERROR: [youtube] abc: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ");
  expect(said).toContain("Try again in a few minutes");
  expect(said).not.toMatch(/needs a sign-in|--cookies/);
});
