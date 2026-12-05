// A tape: what the network answered while one link was imported, kept so the import can be run again on the same
// bytes while the site changes (media.json: feeds, videos, podcast episodes). `record` wraps fetch and keeps each
// answer; `replay` answers from the tape and fails any request it doesn't hold. A video's `yt-dlp -J` is kept too
// and given back by a stand-in yt-dlp. Sound is never kept: an episode's audio is replayed as a stub and "heard" by
// a stand-in transcriber, so a run tests finding the episode (its audio, title, show, date), not hearing it.
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Answer {
  status: number;
  /** Where it ended after redirects. */
  url: string;
  type: string;
  /** base64; absent for sound, or a body too big to keep (`gone`). */
  body?: string;
  sound?: boolean;
  gone?: boolean;
}
export interface Tape {
  link: string;
  saved: string;
  answers: Record<string, Answer>;
  /** `yt-dlp -J` for the link, without its formats and thumbnails (signed links that expire, and most of its size). */
  ytdlp?: string;
}

/** Past this an answer is taped as gone (status 599), and the import being recorded is given the same, so the
 *  baseline it writes is the one a replay gets. Big enough for a long podcast's whole feed (NPR's is ~6 MB). */
const MAX = 40_000_000;
const SOUND = /^audio\/|^video\//;
const SOUND_PATH = /\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|m4v|mov)(\?|$)/i;
/** A second of silence is enough for the stand-in to "hear". */
const STUB = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0]);
const HEARD = "WEBVTT\n\n00:00.000 --> 00:05.000\nThe episode's sound is not kept in the corpus.\n";

const keyOf = (input: string | URL | Request) => (typeof input === "string" ? input : input instanceof URL ? input.href : input.url);

function answer(a: Answer): Response {
  const body = a.sound ? STUB : a.body ? Buffer.from(a.body, "base64") : null;
  const res = new Response(a.gone ? null : body, { status: a.gone ? 599 : a.status, headers: a.type ? { "content-type": a.type } : {} });
  Object.defineProperty(res, "url", { value: a.url });
  return res;
}

/** Wraps fetch for one live import; `tape()` is what it saw. */
export function record(link: string): { tape: () => Tape; restore: () => void } {
  const real = globalThis.fetch;
  const answers: Record<string, Answer> = {};
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const res = await real(input, init);
    const type = res.headers.get("content-type") ?? "";
    const key = keyOf(input);
    if (SOUND.test(type) || SOUND_PATH.test(new URL(res.url || key).pathname)) {
      answers[key] = { status: res.status, url: res.url || key, type, sound: true };
      return answer(answers[key]);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    answers[key] = { status: res.status, url: res.url || key, type, ...(bytes.length > MAX ? { gone: true } : { body: Buffer.from(bytes).toString("base64") }) };
    return answer(answers[key]);
  }) as typeof fetch;
  return { tape: () => ({ link, saved: new Date().toISOString().slice(0, 10), answers }), restore: () => void (globalThis.fetch = real) };
}

/** Answers fetch from the tape, puts a stand-in yt-dlp first on the PATH, and hears any sound as one line. */
export async function replay(tape: Tape): Promise<void> {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const a = tape.answers[keyOf(input)];
    if (!a) throw new TypeError(`fetch failed: ${keyOf(input)} is not on the tape`);
    return answer(a);
  }) as typeof fetch;
  if (tape.ytdlp) standInYtDlp(tape.ytdlp);
  (await import("../src/ingest/audio.ts")).setTranscriber(async () => HEARD);
}

/** A yt-dlp that prints this `-J` answer, whatever it is asked. */
export function standInYtDlp(json: string): void {
  const dir = mkdtempSync(join(tmpdir(), "ore-ytdlp-"));
  writeFileSync(join(dir, "info.json"), json);
  writeFileSync(join(dir, "yt-dlp"), `#!/bin/sh\ncat "${join(dir, "info.json")}"\n`);
  chmodSync(join(dir, "yt-dlp"), 0o755);
  process.env.PATH = `${dir}:${process.env.PATH}`;
}

/** `yt-dlp -J` as kept: formats, thumbnails and headers dropped. */
export function keptInfo(json: string): string {
  const info = JSON.parse(json) as Record<string, unknown>;
  for (const k of ["formats", "requested_formats", "thumbnails", "http_headers", "requested_downloads", "heatmap"]) delete info[k];
  return JSON.stringify(info);
}
