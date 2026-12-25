import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { release, tmpdir } from "node:os";
import { join } from "node:path";
import { madeThisRun } from "../cancel.ts";
import { run, swiftHelper } from "./swift.ts";

// Hearing speech (D96 phase 3): transcribed on the Mac with Apple's on-device speech recognition, into the same timed
// transcript a video or subtitle file gives. Apart from audio.ts, which reads episode pages and feeds: `ore` loads this
// file at every start (an audiobook's file types are part of the core), and the page reader audio.ts brings with it
// took a quarter of each call's time (test/cli-start.test.ts).

/** Audio file types the Mac transcribes. */
export const AUDIO_TYPES = ["mp3", "m4a", "wav", "aac", "aiff", "flac"];
/** Video files the Mac transcribes from their sound (lecture recordings, Zoom, downloaded courses). */
export const VIDEO_TYPES = ["mp4", "mov", "m4v"];

type Progress = (done: number, label?: string) => void;

type Hear = (data: Uint8Array, ext: string, onProgress?: Progress, language?: string) => Promise<string>;
let device: Hear | null = null;
/** A device that hears through its own shell instead of the Mac's helper: the iPhone app, whose shell
 *  runs Apple's on-device speech (apps/desktop/src/phone/core.ts). It gives WebVTT, or throws why not
 *  in its own words. */
export function setTranscriber(hear: Hear | null): void {
  device = hear;
}

/** The audio as WebVTT. `onProgress` gets 0..1 as it goes, and a line to show while the speech model
 *  downloads the first time. */
export async function transcribe(data: Uint8Array, ext: string, onProgress?: Progress, language?: string): Promise<string> {
  if (device) {
    const vtt = await device(data, ext, onProgress, language);
    if (!/-->/.test(vtt)) throw new Error("Heard no speech in that audio. If it has a transcript, copy it and paste it here instead.");
    return vtt;
  }
  const dir = mkdtempSync(join(tmpdir(), "ore-audio-"));
  madeThisRun(dir);
  try {
    const file = join(dir, `audio.${ext}`);
    writeFileSync(file, data);
    return await transcribeFile(file, onProgress, language);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The step every "couldn't hear it" message here ends with, for an add. A Reimport has a transcript
 *  already and keeps it, so it says that instead (`reimportSource`): keep the messages' last sentence
 *  matching this. */
export const PASTE_STEP = / If it has a transcript(?: or text)?, copy it and paste it here instead\.$/;

/** Whether this machine can hear speech at all, before anything downloads: the stand-in transcriber
 *  (ORE_TRANSCRIBE; set empty, none), a device's own shell (`setTranscriber`), else macOS 26 or later (Darwin 25), where Apple's SpeechAnalyzer
 *  is. Whether it has a model for the speech's language is only known by trying. */
export function canTranscribe(): boolean {
  if (device) return true;
  const stand = process.env.ORE_TRANSCRIBE;
  if (stand !== undefined) return stand !== "";
  return process.platform === "darwin" && Number(release().split(".")[0]) >= 25;
}

/** A sound or video file on disk as WebVTT, without reading it into memory (a lecture video can be
 *  gigabytes). `language` is the speech's language when known (a video's, "es"); else what the file itself names,
 *  else the Mac's. */
export async function transcribeFile(file: string, onProgress?: Progress, language?: string): Promise<string> {
  const bin = process.env.ORE_TRANSCRIBE ?? (process.platform === "darwin" ? await swiftHelper("transcribe") : null);
  if (!bin) throw new Error("Transcribing audio works on a Mac only. If it has a transcript, copy it and paste it here instead.");
  language ??= (await import("./language.ts")).soundLanguage(file);
  const vtt = await run(bin, language ? [file, language] : [file], (line) => {
    const p = line.match(/^progress ([\d.]+)/);
    if (p) onProgress?.(Number(p[1]));
    else if (line.startsWith("status ")) onProgress?.(0, line.slice(7));
  }).catch((e: Error & { code?: number }) => {
    throw new Error(
      e.code === 3
        ? "Transcribing audio needs macOS 26 or later. If it has a transcript, copy it and paste it here instead."
        : e.code === 4
          ? `Your Mac can’t transcribe speech in this language${language ? ` (${language})` : ""} yet. If it has a transcript, copy it and paste it here instead.`
          : `Couldn’t transcribe the audio (${e.message.split("\n").pop()}). If it has a transcript, copy it and paste it here instead.`,
    );
  });
  if (!/-->/.test(vtt)) throw new Error("Heard no speech in that audio. If it has a transcript, copy it and paste it here instead.");
  return vtt;
}
