import { parseFrontmatter } from "../frontmatter.ts";
// Imported as text so the bundled `ore` (one compiled file in the app) carries them.
import enrich from "./prompts/enrich.md" with { type: "text" };
import grade from "./prompts/grade.md" with { type: "text" };
import research from "./prompts/research.md" with { type: "text" };
import explain from "./prompts/explain.md" with { type: "text" };
import recap from "./prompts/recap.md" with { type: "text" };
import recallFeedback from "./prompts/recall-feedback.md" with { type: "text" };
import keyPoints from "./prompts/key-points.md" with { type: "text" };
import check from "./prompts/check.md" with { type: "text" };
import chat from "./prompts/chat.md" with { type: "text" };
import variant from "./prompts/variant.md" with { type: "text" };
import variantCheck from "./prompts/variant-check.md" with { type: "text" };
import leaveOut from "./prompts/leave-out.md" with { type: "text" };
import askLibrary from "./prompts/ask-library.md" with { type: "text" };
import tutor from "./prompts/tutor.md" with { type: "text" };
import judge from "./prompts/judge.md" with { type: "text" };
import compare from "./prompts/compare.md" with { type: "text" };
import dig from "./prompts/dig.md" with { type: "text" };
import tryLine from "./prompts/try-line.md" with { type: "text" };
import teachLine from "./prompts/teach-line.md" with { type: "text" };
import partRecall from "./prompts/part-recall.md" with { type: "text" };

export type PromptName = "enrich" | "grade" | "research" | "explain" | "recap" | "recall-feedback" | "key-points" | "check" | "chat" | "variant" | "variant-check" | "leave-out" | "ask-library" | "tutor" | "judge" | "compare" | "try-line" | "dig" | "teach-line" | "part-recall";

const TEXT: Record<PromptName, string> = { enrich, grade, research, explain, recap, "recall-feedback": recallFeedback, "key-points": keyPoints, check, chat, variant, "variant-check": variantCheck, "leave-out": leaveOut, "ask-library": askLibrary, tutor, judge, compare, "try-line": tryLine, dig, "teach-line": teachLine, "part-recall": partRecall };

const OVERRIDE: Partial<Record<PromptName, Prompt>> = {};
/** Evals only (`eval:tutor --against`): run `name` with this text, an older version to compare against; no text restores it. */
export function usePromptText(name: PromptName, raw?: string) {
  if (raw === undefined) delete OVERRIDE[name];
  else OVERRIDE[name] = parsePrompt(name, raw);
}

export interface Prompt {
  name: PromptName;
  version: string; // recorded as prompt_version, e.g. "enrich@1"
  text: string;
}

export function loadPrompt(name: PromptName): Prompt {
  const override = OVERRIDE[name];
  return override ? { ...override } : parsePrompt(name, TEXT[name]);
}

export function parsePrompt(name: PromptName, raw: string): Prompt {
  const { data, body } = parseFrontmatter(raw);
  const version = typeof data.version === "string" ? data.version.trim() : data.version;
  const validVersion = typeof version === "string" ? version.length > 0 : Number.isFinite(version);
  if (data.name !== name || !validVersion) {
    throw new Error(`prompt ${name}: missing or invalid name/version header`);
  }
  const text = body.trim();
  if (!text) throw new Error(`prompt ${name}: empty body`);
  return { name, version: `${name}@${version}`, text };
}
